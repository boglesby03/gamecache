#!/usr/bin/env python3
"""Migrate legacy group rows to canonical objects and rebuild SQLite group tables."""

import argparse
from contextlib import closing
import gzip
import json
import re
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.gamecache.boardgame_groups import member_reference, sync_boardgame_groups, validate_boardgame_groups


def migrate_groups(custom):
    if "application_groups" not in custom:
        validate_boardgame_groups(custom.get("boardgame_groups", []))
        return custom
    if "boardgame_groups" in custom:
        raise ValueError("Both legacy and normalized groups exist; resolve before migrating")
    groups = {}
    used_ids = set()
    for row in custom["application_groups"]:
        key = (row["group"], row.get("relationship", "family"))
        if key not in groups:
            slug = re.sub(r"[^a-z0-9]+", "-", key[0].lower()).strip("-") or "group"
            group_id = slug
            suffix = 2
            while group_id in used_ids:
                group_id = f"{slug}-{suffix}"
                suffix += 1
            used_ids.add(group_id)
            groups[key] = {"id": group_id, "name": key[0], "relationship": key[1], "members": []}
        group = groups[key]
        member = {key: value for key, value in row.items() if key not in {"group", "relationship", "representative"}}
        group["members"].append(member)
        if row.get("representative"):
            if "representative" in group:
                raise ValueError(f"Multiple representatives for {group['name']}")
            group["representative"] = member_reference(member)
    for group in groups.values():
        group.setdefault("representative", member_reference(group["members"][0]))
    result = {
        key if key != "application_groups" else "boardgame_groups":
        value if key != "application_groups" else list(groups.values())
        for key, value in custom.items()
    }
    validate_boardgame_groups(result["boardgame_groups"])
    return result


def pin_legacy_copies(custom, conn):
    """Keep the exact copy chosen by the old database when names/IDs are ambiguous."""
    columns = {row[1] for row in conn.execute("PRAGMA table_info(games)")}
    if "application_groups" not in columns:
        return
    rows = [
        {"id": game_id, "name": name, "collectionId": collection_id, "groups": json.loads(groups or "[]")}
        for game_id, name, collection_id, groups in conn.execute(
            "SELECT id, name, collection_id, application_groups FROM games"
        )
    ]
    for group in custom["boardgame_groups"]:
        for member in group["members"]:
            if member.get("collectionId"):
                continue
            candidates = [
                row for row in rows
                if row["id"] == member["id"] and row["name"].casefold() == member.get("name", "").casefold()
            ]
            if len(candidates) <= 1:
                continue
            historical = [
                row for row in candidates
                if any(old["name"] == group["name"] and old["relationship"] == group["relationship"] for old in row["groups"])
            ]
            if len(historical) != 1:
                raise ValueError(f"Choose an exact collectionId for {member['name']} before migrating")
            was_representative = member_reference(member) == group["representative"]
            member["collectionId"] = historical[0]["collectionId"]
            if was_representative:
                group["representative"] = member_reference(member)
            print(f"Pinned {member['name']} to existing grouped copy {member['collectionId']}", file=sys.stderr)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--custom", type=Path, default=ROOT / "data/custom_overrides.json")
    parser.add_argument("--db", type=Path, default=ROOT / "gamecache.sqlite")
    parser.add_argument("--apply", action="store_true", help="Write JSON, SQLite and compressed SQLite; otherwise preview")
    args = parser.parse_args()
    original = json.loads(args.custom.read_text(encoding="utf-8"))
    custom = migrate_groups(original)
    if not args.db.is_file():
        raise ValueError(f"Database not found: {args.db}")
    with closing(sqlite3.connect(args.db if args.apply else ":memory:")) as conn, conn:
        if not args.apply:
            with closing(sqlite3.connect(args.db)) as source:
                source.backup(conn)
        if "application_groups" in original:
            pin_legacy_copies(custom, conn)
        summary = sync_boardgame_groups(conn, custom)
        if args.apply:
            columns = {row[1] for row in conn.execute("PRAGMA table_info(games)")}
            if "application_groups" in columns:
                conn.execute("ALTER TABLE games DROP COLUMN application_groups")
    if args.apply:
        temp = args.custom.with_suffix(".json.tmp")
        temp.write_text(json.dumps(custom, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        temp.replace(args.custom)
        compressed = Path(f"{args.db}.gz")
        temp = Path(f"{compressed}.tmp")
        with args.db.open("rb") as source, gzip.open(temp, "wb") as target:
            target.write(source.read())
        temp.replace(compressed)
    print(json.dumps({"applied": args.apply, **summary}, indent=2))


if __name__ == "__main__":
    main()
