"""Canonical boardgame groups and their collection memberships."""

import logging

logger = logging.getLogger(__name__)
RELATIONSHIPS = {"system", "family", "series", "sequel"}


def member_reference(member):
    if member.get("collectionId"):
        return {"id": member["id"], "collectionId": member["collectionId"]}
    return {"id": member["id"], "name": member.get("name", "")}


def validate_boardgame_groups(groups):
    if not isinstance(groups, list):
        raise ValueError("boardgame_groups must be a list")
    seen = set()
    for group in groups:
        if not isinstance(group, dict):
            raise ValueError("Each boardgame group must be an object")
        group_id = group.get("id")
        if not isinstance(group_id, str) or not group_id.strip() or group_id in seen:
            raise ValueError(f"Missing or duplicate boardgame group ID: {group_id}")
        seen.add(group_id)
        if not isinstance(group.get("name"), str) or not group["name"].strip():
            raise ValueError(f"Boardgame group {group_id} needs a name")
        if group.get("relationship") not in RELATIONSHIPS:
            raise ValueError(f"Invalid relationship for boardgame group {group_id}")
        members = group.get("members")
        if not isinstance(members, list) or not members:
            raise ValueError(f"Boardgame group {group_id} needs at least one member")
        references = []
        for member in members:
            if not isinstance(member, dict):
                raise ValueError(f"Each member of boardgame group {group_id} must be an object")
            if not isinstance(member.get("id"), int) or isinstance(member["id"], bool) or member["id"] <= 0:
                raise ValueError(f"Invalid BGG ID in boardgame group {group_id}")
            if "name" in member and not isinstance(member["name"], str):
                raise ValueError(f"Invalid member name in boardgame group {group_id}")
            collection_id = member.get("collectionId")
            if collection_id is not None and (
                not isinstance(collection_id, int) or isinstance(collection_id, bool) or collection_id <= 0
            ):
                raise ValueError(f"Invalid collection ID in boardgame group {group_id}")
            reference = member_reference(member)
            if reference in references:
                raise ValueError(f"Duplicate member in boardgame group {group_id}")
            references.append(reference)
        if group.get("representative") not in references:
            raise ValueError(f"Representative must reference a member of boardgame group {group_id}")


def sync_boardgame_groups(conn, custom):
    """Resolve selectors once and replace normalized tables in the caller's transaction."""
    groups = custom.get("boardgame_groups", [])
    validate_boardgame_groups(groups)
    rows = [
        {"collectionId": collection_id, "id": game_id, "name": name}
        for collection_id, game_id, name in conn.execute("SELECT collection_id, id, name FROM games")
    ]
    by_collection = {row["collectionId"]: row for row in rows}
    aliases = {rule["baseId"]: rule["id"] for rule in custom.get("merged_games", [])}
    by_id = {}
    for row in rows:
        by_id.setdefault(row["id"], []).append(row)
    warnings = []

    def resolve(member, group_name):
        if member.get("collectionId"):
            candidate = by_collection.get(member["collectionId"])
            if candidate and candidate["id"] == aliases.get(member["id"], member["id"]):
                return candidate["collectionId"]
        else:
            candidates = by_id.get(aliases.get(member["id"], member["id"]), [])
            exact = [
                row for row in candidates
                if row["name"].strip().casefold() == member.get("name", "").strip().casefold()
            ]
            if len(exact) == 1:
                return exact[0]["collectionId"]
            if not exact and len(candidates) == 1:
                return candidates[0]["collectionId"]
        warning = f"{group_name}: missing or ambiguous member {member.get('name', member['id'])}"
        warnings.append(warning)
        logger.warning(warning)
        return None

    conn.execute("""
        CREATE TABLE IF NOT EXISTS boardgame_groups (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            relationship TEXT NOT NULL CHECK (relationship IN ('system', 'family', 'series', 'sequel')),
            representative_collection_id INTEGER REFERENCES games(collection_id)
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS boardgame_group_members (
            group_id TEXT NOT NULL REFERENCES boardgame_groups(id) ON DELETE CASCADE,
            collection_id INTEGER NOT NULL REFERENCES games(collection_id),
            position INTEGER NOT NULL,
            PRIMARY KEY (group_id, collection_id),
            UNIQUE (group_id, position)
        )
    """)
    conn.execute("CREATE INDEX IF NOT EXISTS idx_boardgame_group_collection ON boardgame_group_members(collection_id)")
    conn.execute("DELETE FROM boardgame_group_members")
    conn.execute("DELETE FROM boardgame_groups")
    memberships = 0
    for group in groups:
        resolved = []
        representative = None
        for member in group["members"]:
            collection_id = resolve(member, group["name"])
            if collection_id is None:
                continue
            if collection_id not in resolved:
                resolved.append(collection_id)
            if member_reference(member) == group["representative"]:
                representative = collection_id
        if resolved and representative is None:
            representative = resolved[0]
            warning = f"{group['name']}: representative unavailable; using first available member"
            warnings.append(warning)
            logger.warning(warning)
        conn.execute(
            "INSERT INTO boardgame_groups VALUES (?, ?, ?, ?)",
            (group["id"], group["name"].strip(), group["relationship"], representative),
        )
        conn.executemany(
            "INSERT INTO boardgame_group_members VALUES (?, ?, ?)",
            [(group["id"], collection_id, position) for position, collection_id in enumerate(resolved)],
        )
        memberships += len(resolved)
    return {"boardgame_groups": len(groups), "boardgame_group_memberships": memberships, "warnings": warnings}
