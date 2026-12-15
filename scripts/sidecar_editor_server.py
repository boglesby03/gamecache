#!/usr/bin/env python3
"""Local server for sidecar editor with force digital-search API."""

from __future__ import annotations

import argparse
import copy
import gzip
import json
import sqlite3
import sys
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from scripts.sync_game_sidecar import (
    add_tabletop_simulator_official_dlc_links,
    annotate_online_statuses,
    annotate_tabletopia_statuses_and_notes,
    annotate_vassal_statuses_and_notes,
    annotate_yucata_notes,
    enrich_boardspace_links,
    enrich_brettspielwelt_links,
    enrich_forteller_narratives_links,
    enrich_tabletopia_links,
    enrich_tabletop_simulator_links,
    enrich_vassal_links,
    enrich_yucata_links,
    fetch_boardspace_catalog,
    fetch_brettspielwelt_catalog,
    fetch_forteller_narratives_catalog,
    fetch_tabletopia_game_catalog,
    fetch_vassal_project_catalog,
    fetch_yucata_game_urls,
    load_all_name_candidates,
    load_sidecar,
    normalize_tabletop_simulator_dlc_store_labels,
    normalize_tabletop_simulator_official_dlc_entries,
    normalize_tabletop_simulator_official_dlc_urls,
)
DEFAULT_SIDECAR = ROOT_DIR / "data" / "game_metadata_overrides.json"
DEFAULT_CUSTOM_OVERRIDES = ROOT_DIR / "data" / "custom_overrides.json"
DEFAULT_DB = ROOT_DIR / "gamecache.sqlite"


def _collect_platform_urls(entry: Dict[str, Any]) -> Set[str]:
    urls: Set[str] = set()
    for platform in ("android", "ios", "pc", "support"):
        items = entry.get(platform)
        if isinstance(items, dict):
            items = [items]
        if not isinstance(items, list):
            continue
        for item in items:
            if not isinstance(item, dict):
                continue
            url = str(item.get("url", "")).strip()
            if url:
                urls.add(url)
    return urls


def _build_single_candidate(
    game_id: str,
    entry: Dict[str, Any],
    all_name_candidates: Dict[str, Dict[str, Any]],
) -> Dict[str, Dict[str, Any]]:
    candidate = all_name_candidates.get(game_id)
    if isinstance(candidate, dict):
        name = str(candidate.get("name", "")).strip() or str(entry.get("name", "")).strip()
        alternates = candidate.get("alternate_names", [])
        alt_names = [str(v).strip() for v in alternates if str(v).strip()] if isinstance(alternates, list) else []
        return {
            game_id: {
                "id": game_id,
                "name": name,
                "alternate_names": alt_names,
            }
        }

    return {
        game_id: {
            "id": game_id,
            "name": str(entry.get("name", "")).strip(),
            "alternate_names": [],
        }
    }


def force_search_game(
    game_id: str,
    entry_override: Optional[Dict[str, Any]] = None,
    sidecar_path: Path = DEFAULT_SIDECAR,
    db_path: Path = DEFAULT_DB,
    timeout: float = 6.0,
) -> Dict[str, Any]:
    game_id = str(game_id or "").strip()
    if not game_id.isdigit():
        raise ValueError("game_id must be numeric")

    data = load_sidecar(sidecar_path)
    games = data.setdefault("games", {})
    if not isinstance(games, dict):
        raise ValueError("sidecar games container is not an object")

    existing_entry = games.get(game_id)
    if not isinstance(existing_entry, dict):
        existing_entry = {}

    if isinstance(entry_override, dict):
        existing_entry = entry_override

    if not str(existing_entry.get("name", "")).strip():
        raise ValueError("selected game has no name; set a name before force-search")

    games[game_id] = existing_entry
    before_urls = _collect_platform_urls(existing_entry)

    all_name_candidates: Dict[str, Dict[str, Any]] = {}
    if db_path.exists():
        conn = sqlite3.connect(str(db_path))
        try:
            all_name_candidates = load_all_name_candidates(conn)
        finally:
            conn.close()

    single_candidate = _build_single_candidate(game_id, existing_entry, all_name_candidates)
    source_errors: Dict[str, str] = {}

    # Source runs are isolated so one timeout/error does not block others.
    try:
        yucata_map = fetch_yucata_game_urls(timeout=timeout)
        enrich_yucata_links(data, single_candidate, yucata_map)
        annotate_yucata_notes(data)
    except Exception as exc:
        source_errors["yucata"] = str(exc)

    tabletopia_premium_by_short_url: Dict[str, bool] = {}
    tabletopia_name_by_short_url: Dict[str, str] = {}
    try:
        tabletopia_map, tabletopia_premium_by_short_url, tabletopia_name_by_short_url = fetch_tabletopia_game_catalog(timeout=timeout)
        enrich_tabletopia_links(
            data,
            single_candidate,
            tabletopia_map,
            tabletopia_premium_by_short_url=tabletopia_premium_by_short_url,
            tabletopia_name_by_short_url=tabletopia_name_by_short_url,
        )
        annotate_tabletopia_statuses_and_notes(
            data,
            tabletopia_premium_by_short_url=tabletopia_premium_by_short_url,
            tabletopia_name_by_short_url=tabletopia_name_by_short_url,
        )
    except Exception as exc:
        source_errors["tabletopia"] = str(exc)

    try:
        vassal_map, vassal_title_by_slug = fetch_vassal_project_catalog(timeout=timeout)
        enrich_vassal_links(data, single_candidate, vassal_map, vassal_title_by_slug=vassal_title_by_slug)
        annotate_vassal_statuses_and_notes(data, vassal_title_by_slug=vassal_title_by_slug)
    except Exception as exc:
        source_errors["vassal"] = str(exc)

    try:
        enrich_tabletop_simulator_links(data, single_candidate, timeout=timeout)
        normalize_tabletop_simulator_dlc_store_labels(data)
        normalize_tabletop_simulator_official_dlc_urls(data)
        normalize_tabletop_simulator_official_dlc_entries(data)
        add_tabletop_simulator_official_dlc_links(
            data,
            single_candidate,
            timeout=timeout,
        )
    except Exception as exc:
        source_errors["tabletop_simulator"] = str(exc)

    try:
        brettspielwelt_map = fetch_brettspielwelt_catalog(timeout=timeout)
        enrich_brettspielwelt_links(data, single_candidate, brettspielwelt_map)
    except Exception as exc:
        source_errors["brettspielwelt"] = str(exc)

    try:
        boardspace_map = fetch_boardspace_catalog(timeout=timeout)
        enrich_boardspace_links(data, single_candidate, boardspace_map)
    except Exception as exc:
        source_errors["boardspace"] = str(exc)

    try:
        forteller_map = fetch_forteller_narratives_catalog(timeout=timeout)
        enrich_forteller_narratives_links(data, single_candidate, forteller_map)
    except Exception as exc:
        source_errors["forteller"] = str(exc)

    try:
        annotate_online_statuses(data, tabletopia_premium_by_short_url=tabletopia_premium_by_short_url)
    except Exception as exc:
        source_errors["status_normalization"] = str(exc)

    entry_after = games.get(game_id)
    if not isinstance(entry_after, dict):
        entry_after = {}

    after_urls = _collect_platform_urls(entry_after)
    added_urls = sorted(after_urls - before_urls)

    return {
        "ok": True,
        "game_id": game_id,
        "entry": copy.deepcopy(entry_after),
        "summary": {
            "added_urls_count": len(added_urls),
            "added_urls": added_urls,
            "source_errors": source_errors,
        },
    }

def _merge_json_relationships(primary_raw: Any, secondary_raw: Any, excluded_ids: Set[Any] = None) -> str:
    primary = json.loads(primary_raw or "[]")
    secondary = json.loads(secondary_raw or "[]")
    primary = primary if isinstance(primary, list) else []
    secondary = secondary if isinstance(secondary, list) else []
    excluded_ids = excluded_ids or set()
    merged = []
    seen: Set[Any] = set()
    for item in primary + secondary:
        item_id = item.get("id") if isinstance(item, dict) else None
        key = item_id if item_id is not None else repr(item)
        if item_id in excluded_ids or key in seen:
            continue
        seen.add(key)
        merged.append(item)
    return json.dumps(merged)

def _database_relationship_snapshot(row: sqlite3.Row) -> Dict[str, Any]:
    snapshot = {
        "id": row["id"],
        "name": row["name"],
        "inbound": True,
    }
    for field in (
        "image", "thumbnail", "rating", "average", "year", "rank",
        "usersrated", "numowned", "tags", "wishlist_priority",
        "collection_id", "version_name", "version_year",
    ):
        value = row[field]
        if field == "tags":
            try:
                value = json.loads(value or "[]")
            except json.JSONDecodeError:
                continue
        if value not in (None, "", [], -1):
            snapshot["wishlist" if field == "wishlist_priority" else field] = value
    return snapshot

def resync_custom_data(
    sidecar_path: Path = DEFAULT_SIDECAR,
    custom_path: Path = DEFAULT_CUSTOM_OVERRIDES,
    db_path: Path = DEFAULT_DB,
) -> Dict[str, Any]:
    if not db_path.exists():
        raise ValueError(f"Database not found: {db_path}")

    with sidecar_path.open("r", encoding="utf-8") as source:
        payload = json.load(source)
    games_payload = payload.get("games", {}) if isinstance(payload, dict) else {}
    with custom_path.open("r", encoding="utf-8") as source:
        custom = json.load(source)
    merge_rules = custom.get("merged_games", []) if isinstance(custom, dict) else []

    from scripts.gamecache.sqlite_indexer import SqliteIndexer
    from scripts.gamecache import sqlite_indexer

    indexer = SqliteIndexer.__new__(SqliteIndexer)
    previous_custom = sqlite_indexer.CUSTOM_OVERRIDES
    sqlite_indexer.CUSTOM_OVERRIDES = custom
    try:
        merged_sidecar = indexer._load_digital_versions(str(sidecar_path))
    finally:
        sqlite_indexer.CUSTOM_OVERRIDES = previous_custom
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    try:
        columns = {row[1] for row in conn.execute("PRAGMA table_info(games)")}
        if "short_description" not in columns:
            conn.execute("ALTER TABLE games ADD COLUMN short_description TEXT DEFAULT ''")
        if "merged_editions" not in columns:
            conn.execute("ALTER TABLE games ADD COLUMN merged_editions TEXT DEFAULT '[]'")
        if "application_groups" not in columns:
            conn.execute("ALTER TABLE games ADD COLUMN application_groups TEXT DEFAULT '[]'")

        metadata_updated = 0
        for game_id, entry in games_payload.items():
            normalized = indexer._normalize_digital_entry(
                merged_sidecar.get(str(game_id), entry),
                str(entry.get("name", "")),
            )
            cursor = conn.execute(
                "UPDATE games SET digital_versions = ?, short_description = ? WHERE id = ?",
                (
                    json.dumps(normalized),
                    normalized.get("short_description", ""),
                    int(game_id),
                ),
            )
            metadata_updated += cursor.rowcount

        merged = 0
        hidden = 0
        warnings: List[str] = []
        for rule in merge_rules:
            display_id = int(rule.get("id", 0))
            details_id = int(rule.get("baseId", 0))
            display = conn.execute("SELECT * FROM games WHERE id = ?", (display_id,)).fetchone()
            details = conn.execute("SELECT * FROM games WHERE id = ?", (details_id,)).fetchone()
            if not display:
                continue
            if details:
                merged_contained = _merge_json_relationships(
                    display["contained"], details["contained"]
                )
                source_is_contained = rule.get("containsOriginal") is True or any(
                    item.get("id") == details_id
                    for item in json.loads(merged_contained)
                    if isinstance(item, dict) and item.get("inbound") is True
                )
                snapshot_fields = (
                    "description", "year", "weight", "weightRating",
                    "rating", "usersrated", "average", "rank", "other_ranks",
                    "playing_time", "min_age", "players", "numowned",
                    "image", "thumbnail", "tags", "wishlist_priority",
                    "collection_id", "version_name", "version_year",
                )
                snapshots = []
                for role, row in (("Displayed edition", display), ("Details source", details)):
                    snapshot = {"role": role, "id": row["id"], "name": row["name"]}
                    for field in snapshot_fields:
                        value = row[field]
                        if field in {"players", "other_ranks", "tags"}:
                            parsed = json.loads(value or "[]")
                            if parsed:
                                snapshot[field] = parsed
                        elif value not in (None, "", 0, -1):
                            snapshot[field] = value
                    snapshots.append(snapshot)

                update_fields = (
                    "description", "categories", "mechanics", "players", "weight",
                    "playing_time", "min_age", "rank", "weightRating", "other_ranks",
                    "usersrated", "numowned", "rating", "average", "suggested_age",
                    "year", "artists", "designers", "publishers", "families",
                    "reimplements", "reimplementedby", "integrates", "contained",
                )
                values = {}
                for field in update_fields:
                    display_value = display[field]
                    details_value = details[field]
                    if field in {"categories", "mechanics", "players", "artists", "designers", "publishers", "families", "reimplements", "reimplementedby", "integrates", "contained", "other_ranks"}:
                        has_value = bool(json.loads(display_value or "[]"))
                    else:
                        has_value = display_value not in (None, "", 0, -1)
                    values[field] = display_value if has_value else details_value
                contained = json.loads(details["contained"] or "[]")
                contained_ids = {
                    item.get("id")
                    for item in contained
                    if isinstance(item, dict) and item.get("inbound") is True
                }
                for field in ("expansions", "po_exp", "wl_exp", "accessories", "po_acc", "wl_acc"):
                    values[field] = _merge_json_relationships(
                        display[field], details[field], contained_ids
                    )
                for field in ("reimplements", "reimplementedby", "integrates", "contained"):
                    values[field] = _merge_json_relationships(
                        display[field],
                        details[field],
                        {display_id} if field == "contained" else {display_id, details_id},
                    )
                if not source_is_contained:
                    values["reimplements"] = _merge_json_relationships(
                        json.dumps([_database_relationship_snapshot(details)]),
                        values["reimplements"],
                    )
                if rule.get("containsOriginal") is True:
                    values["contained"] = _merge_json_relationships(
                        json.dumps([_database_relationship_snapshot(details)]),
                        values["contained"],
                    )
                values["merged_editions"] = json.dumps(snapshots)
                assignments = ", ".join(f"{field} = ?" for field in values)
                conn.execute(
                    f"UPDATE games SET {assignments} WHERE id = ?",
                    (*values.values(), display_id),
                )
                merged += 1
                conn.execute("DELETE FROM games WHERE id = ?", (details_id,))
                hidden += 1
            elif not conn.execute("SELECT 1 FROM games WHERE id = ?", (details_id,)).fetchone():
                merged_values = {}
                excluded_ids = {display_id, details_id}
                for field in ("reimplements", "reimplementedby", "integrates", "contained"):
                    merged_values[field] = _merge_json_relationships(
                        display[field],
                        "[]",
                        {display_id} if field == "contained" else excluded_ids,
                    )
                source_snapshots = json.loads(display["merged_editions"] or "[]")
                source_snapshot = next(
                    (item for item in source_snapshots if item.get("id") == details_id),
                    None,
                )
                source_is_contained = rule.get("containsOriginal") is True or any(
                    item.get("id") == details_id
                    for item in json.loads(merged_values["contained"])
                    if isinstance(item, dict) and item.get("inbound") is True
                )
                if not source_is_contained:
                    merged_values["reimplements"] = _merge_json_relationships(
                        json.dumps([{
                            "id": details_id,
                            "name": (
                                source_snapshot.get("name")
                                if source_snapshot
                                else rule.get("baseName", "")
                            ),
                            "inbound": True,
                            "rating": source_snapshot.get("rating") if source_snapshot else None,
                            "average": source_snapshot.get("average") if source_snapshot else None,
                            "rank": source_snapshot.get("rank") if source_snapshot else None,
                            "usersrated": source_snapshot.get("usersrated") if source_snapshot else None,
                            "numowned": source_snapshot.get("numowned") if source_snapshot else None,
                            "image": source_snapshot.get("image") if source_snapshot else None,
                            "thumbnail": source_snapshot.get("thumbnail") if source_snapshot else None,
                            "year": source_snapshot.get("year") if source_snapshot else None,
                            "tags": source_snapshot.get("tags") if source_snapshot else [],
                            "wishlist": source_snapshot.get("wishlist") if source_snapshot else "",
                        }]),
                        merged_values["reimplements"],
                    )
                if rule.get("containsOriginal") is True:
                    merged_values["contained"] = _merge_json_relationships(
                        json.dumps([{
                            "id": details_id,
                            "name": (
                                source_snapshot.get("name")
                                if source_snapshot
                                else rule.get("baseName", "")
                            ),
                            "inbound": True,
                            "rating": source_snapshot.get("rating") if source_snapshot else None,
                            "image": source_snapshot.get("image") if source_snapshot else None,
                            "thumbnail": source_snapshot.get("thumbnail") if source_snapshot else None,
                            "year": source_snapshot.get("year") if source_snapshot else None,
                            "tags": source_snapshot.get("tags") if source_snapshot else [],
                        }]),
                        merged_values["contained"],
                    )
                conn.execute(
                    "UPDATE games SET reimplements = ?, reimplementedby = ?, integrates = ?, contained = ? WHERE id = ?",
                    (
                        merged_values["reimplements"],
                        merged_values["reimplementedby"],
                        merged_values["integrates"],
                        merged_values["contained"],
                        display_id,
                    ),
                )
                warnings.append(
                    f"{rule.get('name', display_id)} source #{details_id} is already absent"
                )

        conn.execute("UPDATE games SET application_groups = '[]'")
        merged_aliases = {
            int(rule.get("baseId")): int(rule.get("id"))
            for rule in merge_rules
            if str(rule.get("baseId", "")).isdigit() and str(rule.get("id", "")).isdigit()
        }
        all_rows = list(conn.execute("SELECT * FROM games"))
        rows_by_id: Dict[int, List[sqlite3.Row]] = {}
        for row in all_rows:
            rows_by_id.setdefault(row["id"], []).append(row)

        group_members: Dict[Tuple[str, str], List[int]] = {}
        group_representatives: Dict[Tuple[str, str], str] = {}
        group_representative_collections: Dict[Tuple[str, str], int] = {}
        for rule in custom.get("application_groups", []) if isinstance(custom.get("application_groups"), list) else []:
            game_id = int(rule.get("id", 0) or 0)
            game_id = merged_aliases.get(game_id, game_id)
            collection_id = int(rule.get("collectionId", 0) or 0)
            group_name = str(rule.get("group", "")).strip()
            relationship = str(rule.get("relationship", "family")).strip().lower()
            if relationship not in {"system", "family", "sequel", "series"}:
                relationship = "family"
            if game_id and group_name:
                candidates = rows_by_id.get(game_id, [])
                exact_name = str(rule.get("name", "")).strip().casefold()
                row = next(
                    (
                        candidate for candidate in candidates
                        if (not collection_id or candidate["collection_id"] == collection_id)
                        and (not exact_name or str(candidate["name"]).casefold() == exact_name)
                    ),
                    candidates[0] if candidates else None,
                )
                if not row:
                    continue
                member_id = int(row["collection_id"] or row["id"])
                group_key = (group_name, relationship)
                group_members.setdefault(group_key, []).append(member_id)
                if rule.get("representative") is True:
                    group_representatives[group_key] = str(row["name"]).casefold()
                    group_representative_collections[group_key] = member_id

        rows_by_collection_id = {
            int(row["collection_id"] or row["id"]): row
            for row in all_rows
        }
        for member_collection_id, row in rows_by_collection_id.items():
            groups = []
            for (group_name, relationship), member_ids in group_members.items():
                unique_ids = list(dict.fromkeys(member_ids))
                if member_collection_id not in unique_ids:
                    continue
                members = [
                    _database_relationship_snapshot(rows_by_collection_id[member_id])
                    for member_id in unique_ids
                    if member_id != member_collection_id and member_id in rows_by_collection_id
                ]
                groups.append({
                    "name": group_name,
                    "relationship": relationship,
                    "representativeName": group_representatives.get(
                        (group_name, relationship),
                        str(rows_by_collection_id[unique_ids[0]]["name"]).casefold(),
                    ),
                    "representativeCollectionId": group_representative_collections.get(
                        (group_name, relationship),
                        unique_ids[0],
                    ),
                    "members": members,
                })
            conn.execute(
                "UPDATE games SET application_groups = ? WHERE collection_id = ?",
                (json.dumps(groups), row["collection_id"]),
            )
        application_group_memberships = sum(len(ids) for ids in group_members.values())

        conn.execute("DELETE FROM games_fts")
        conn.execute("""
            INSERT INTO games_fts (
                collection_id, id, name, description, categories, mechanics, tags, expansions,
                alternate_names, comment, wishlist_comment, artists, designers, publishers, year,
                accessories, families, reimplements, reimplementedby, integrates, wl_exp, wl_acc,
                po_exp, po_acc, contained, other_ranks, version_name
            )
            SELECT collection_id, id, name, description, categories, mechanics, tags, expansions,
                   alternate_names, comment, wishlist_comment, artists, designers, publishers, year,
                   accessories, families, reimplements, reimplementedby, integrates, wl_exp, wl_acc,
                   po_exp, po_acc, contained, other_ranks, version_name
            FROM games
        """)
        conn.commit()
        conn.execute("PRAGMA wal_checkpoint(FULL)")
    finally:
        conn.close()

    compressed_path = Path(f"{db_path}.gz")
    temp_path = compressed_path.with_suffix(f"{compressed_path.suffix}.tmp")
    with db_path.open("rb") as source, gzip.open(temp_path, "wb") as target:
        target.write(source.read())
    temp_path.replace(compressed_path)

    return {
        "ok": True,
        "summary": {
            "metadata_updated": metadata_updated,
            "editions_merged": merged,
            "source_editions_hidden": hidden,
            "application_group_memberships": application_group_memberships,
            "warnings": warnings,
        },
    }


class SidecarEditorHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def end_headers(self) -> None:
        # The editor is frequently changed during local development; avoid a
        # stale browser copy hiding new tabs or form controls.
        if self.path.split("?", 1)[0].endswith((".html", ".css", ".js", ".json")):
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
            self.send_header("Pragma", "no-cache")
        super().end_headers()

    def _send_json(self, payload: Dict[str, Any], status: int = HTTPStatus.OK) -> None:
        body = json.dumps(payload, ensure_ascii=True).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self) -> None:
        if self.path == "/api/resync-custom-data":
            try:
                result = resync_custom_data()
            except (OSError, json.JSONDecodeError, sqlite3.Error, ValueError) as exc:
                self._send_json(
                    {"ok": False, "error": str(exc)},
                    status=HTTPStatus.INTERNAL_SERVER_ERROR,
                )
                return
            self._send_json(result, status=HTTPStatus.OK)
            return

        if self.path != "/api/force-digital-search":
            self._send_json({"ok": False, "error": "Not found"}, status=HTTPStatus.NOT_FOUND)
            return

        try:
            content_length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            content_length = 0

        raw = self.rfile.read(content_length) if content_length > 0 else b"{}"
        try:
            payload = json.loads(raw.decode("utf-8") or "{}")
        except Exception:
            self._send_json({"ok": False, "error": "Invalid JSON body"}, status=HTTPStatus.BAD_REQUEST)
            return

        game_id = str(payload.get("game_id", "")).strip()
        entry = payload.get("entry")
        timeout = payload.get("timeout", 6.0)
        try:
            timeout_value = float(timeout)
        except Exception:
            timeout_value = 6.0

        try:
            result = force_search_game(
                game_id=game_id,
                entry_override=entry if isinstance(entry, dict) else None,
                timeout=max(0.5, timeout_value),
            )
        except ValueError as exc:
            self._send_json({"ok": False, "error": str(exc)}, status=HTTPStatus.BAD_REQUEST)
            return
        except Exception as exc:
            self._send_json({"ok": False, "error": str(exc)}, status=HTTPStatus.INTERNAL_SERVER_ERROR)
            return

        self._send_json(result, status=HTTPStatus.OK)


def main() -> int:
    parser = argparse.ArgumentParser(description="Serve sidecar editor with force digital-search API")
    parser.add_argument("--host", default="127.0.0.1", help="Host to bind (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8000, help="Port to bind (default: 8000)")
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.host, args.port), SidecarEditorHandler)
    print(f"Serving {ROOT_DIR} at http://{args.host}:{args.port}")
    print("Open http://localhost:8000/sidecar-editor.html")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
