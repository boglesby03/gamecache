"""Run with: env/bin/python -m unittest scripts.test_boardgame_groups"""

import copy
import gzip
import json
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from scripts.gamecache.boardgame_groups import member_reference, sync_boardgame_groups, validate_boardgame_groups
from scripts.gamecache.models import BoardGame
from scripts.gamecache.sqlite_indexer import SqliteIndexer
from scripts.migrate_boardgame_groups import migrate_groups, pin_legacy_copies
from scripts.sidecar_editor_server import resync_custom_data


def custom_groups():
    members = [{"id": 10, "name": "First", "collectionId": 100}, {"id": 20, "name": "Second"}]
    return {
        "boardgame_groups": [{
            "id": "test-system",
            "name": "Test System",
            "relationship": "system",
            "members": members,
            "representative": member_reference(members[1]),
        }]
    }


class BoardgameGroupTests(unittest.TestCase):
    def setUp(self):
        self.conn = sqlite3.connect(":memory:")
        self.addCleanup(self.conn.close)
        self.conn.execute("CREATE TABLE games (collection_id INTEGER PRIMARY KEY, id INTEGER, name TEXT)")
        self.conn.executemany("INSERT INTO games VALUES (?, ?, ?)", [
            (100, 10, "First"), (101, 10, "First"), (200, 20, "Second"), (300, 30, "Unrelated")
        ])

    def test_exact_copies_and_representative_are_preserved(self):
        summary = sync_boardgame_groups(self.conn, custom_groups())
        self.assertEqual(summary["warnings"], [])
        self.assertEqual(summary["boardgame_group_memberships"], 2)
        self.assertEqual(self.conn.execute("SELECT representative_collection_id FROM boardgame_groups").fetchone(), (200,))
        self.assertEqual(self.conn.execute(
            "SELECT collection_id FROM boardgame_group_members ORDER BY position"
        ).fetchall(), [(100,), (200,)])

    def test_missing_exact_copy_never_attaches_a_different_copy(self):
        custom = custom_groups()
        custom["boardgame_groups"][0]["members"][0]["collectionId"] = 999
        with self.assertLogs("scripts.gamecache.boardgame_groups", level="WARNING"):
            summary = sync_boardgame_groups(self.conn, custom)
        self.assertEqual(summary["boardgame_group_memberships"], 1)
        self.assertIn("missing or ambiguous member First", summary["warnings"][0])

    def test_ambiguous_names_are_reported_and_not_guessed(self):
        custom = custom_groups()
        del custom["boardgame_groups"][0]["members"][0]["collectionId"]
        with self.assertLogs("scripts.gamecache.boardgame_groups", level="WARNING"):
            summary = sync_boardgame_groups(self.conn, custom)
        self.assertEqual(summary["boardgame_group_memberships"], 1)

    def test_merged_aliases_resolve_and_unavailable_representative_is_reported(self):
        custom = custom_groups()
        custom["merged_games"] = [{"baseId": 1, "id": 10}]
        group = custom["boardgame_groups"][0]
        group["members"][0]["id"] = 1
        group["members"][1]["id"] = 999
        group["representative"] = member_reference(group["members"][1])
        with self.assertLogs("scripts.gamecache.boardgame_groups", level="WARNING"):
            summary = sync_boardgame_groups(self.conn, custom)
        self.assertEqual(len(summary["warnings"]), 2)
        self.assertEqual(self.conn.execute("SELECT representative_collection_id FROM boardgame_groups").fetchone(), (100,))

    def test_rebuild_updates_renames_removes_members_and_deletes_groups(self):
        custom = custom_groups()
        sync_boardgame_groups(self.conn, custom)
        custom["boardgame_groups"][0]["name"] = "Renamed"
        custom["boardgame_groups"][0]["members"].pop(0)
        sync_boardgame_groups(self.conn, custom)
        sync_boardgame_groups(self.conn, custom)
        self.assertEqual(self.conn.execute("SELECT id, name FROM boardgame_groups").fetchall(), [("test-system", "Renamed")])
        self.assertEqual(self.conn.execute("SELECT collection_id FROM boardgame_group_members").fetchall(), [(200,)])
        sync_boardgame_groups(self.conn, {"boardgame_groups": []})
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM boardgame_groups").fetchone(), (0,))
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM boardgame_group_members").fetchone(), (0,))

    def test_invalid_groups_are_rejected_before_replacing_existing_groups(self):
        custom = custom_groups()
        sync_boardgame_groups(self.conn, custom)
        for change in (
            lambda group: group.update(representative={"id": 999}),
            lambda group: group.update(relationship="invalid"),
            lambda group: group["members"].append(copy.deepcopy(group["members"][0])),
            lambda group: group.update(members=[]),
        ):
            invalid = copy.deepcopy(custom)
            change(invalid["boardgame_groups"][0])
            with self.assertRaises(ValueError):
                sync_boardgame_groups(self.conn, invalid)
        self.assertEqual(self.conn.execute("SELECT COUNT(*) FROM boardgame_group_members").fetchone(), (2,))

    def test_migration_preserves_other_overrides_and_pins_historical_copy(self):
        original = {
            "promos": [{"id": 99}],
            "application_groups": [
                {"group": "First", "relationship": "system", "id": 10, "name": "First", "representative": True},
                {"group": "First", "relationship": "system", "id": 20, "name": "Second"},
            ],
        }
        self.conn.execute("ALTER TABLE games ADD COLUMN application_groups TEXT DEFAULT '[]'")
        self.conn.execute(
            "UPDATE games SET application_groups = ? WHERE collection_id = 101",
            (json.dumps([{"name": "First", "relationship": "system"}]),),
        )
        migrated = migrate_groups(original)
        pin_legacy_copies(migrated, self.conn)
        self.assertEqual(migrated["promos"], original["promos"])
        self.assertNotIn("application_groups", migrated)
        self.assertEqual(migrated["boardgame_groups"][0]["members"][0]["collectionId"], 101)
        self.assertEqual(migrated["boardgame_groups"][0]["representative"]["collectionId"], 101)
        self.assertEqual(migrate_groups(migrated), migrated)
        summary = sync_boardgame_groups(self.conn, migrated)
        self.assertEqual(summary["boardgame_group_memberships"], 2)
        self.assertEqual(summary["warnings"], [])

    def test_multiple_groups_keep_separate_relationships_and_single_representatives(self):
        custom = custom_groups()
        second = copy.deepcopy(custom["boardgame_groups"][0])
        second.update(id="same-name-family", relationship="family")
        custom["boardgame_groups"].append(second)
        summary = sync_boardgame_groups(self.conn, custom)
        self.assertEqual(summary["boardgame_groups"], 2)
        self.assertEqual(summary["boardgame_group_memberships"], 4)
        custom["boardgame_groups"][0]["representative"] = None
        with self.assertRaises(ValueError):
            validate_boardgame_groups(custom["boardgame_groups"])


class IndexerGroupIntegrationTests(unittest.TestCase):
    def test_migration_checkpoints_wal_before_compressing_database(self):
        with tempfile.TemporaryDirectory() as directory:
            db = Path(directory) / "games.sqlite"
            custom = Path(directory) / "custom.json"
            custom.write_text(json.dumps(custom_groups()), encoding="utf-8")
            conn = sqlite3.connect(db)
            conn.execute("PRAGMA journal_mode = WAL")
            conn.execute("CREATE TABLE games (collection_id INTEGER PRIMARY KEY, id INTEGER, name TEXT)")
            conn.executemany("INSERT INTO games VALUES (?, ?, ?)", [(100, 10, "First"), (200, 20, "Second")])
            conn.commit()
            conn.close()
            command = [
                sys.executable, str(Path(__file__).with_name("migrate_boardgame_groups.py")),
                "--custom", str(custom), "--db", str(db), "--apply",
            ]
            for _ in range(2):
                result = subprocess.run(command, capture_output=True, text=True, check=True)
                self.assertEqual(json.loads(result.stdout)["boardgame_group_memberships"], 2)
                self.assertEqual(gzip.decompress(Path(f"{db}.gz").read_bytes()), db.read_bytes())

    def test_full_index_and_sidecar_resync_produce_identical_normalized_groups(self):
        custom = custom_groups()
        with tempfile.TemporaryDirectory() as directory:
            db = Path(directory) / "games.sqlite"
            sidecar = Path(directory) / "sidecar.json"
            overrides = Path(directory) / "custom.json"
            sidecar.write_text('{"games": {}}', encoding="utf-8")
            overrides.write_text(json.dumps(custom), encoding="utf-8")
            indexer = SqliteIndexer(str(db), extract_colors=False, digital_versions_path=str(sidecar))
            games = []
            for collection_id, game_id, name in [(100, 10, "First"), (200, 20, "Second")]:
                game = Mock(spec=BoardGame)
                game.todict.return_value = {"id": game_id, "collection_id": collection_id, "name": name}
                games.append(game)
            with patch("scripts.gamecache.sqlite_indexer.CUSTOM_OVERRIDES", custom):
                indexer.add_objects(games)
            with sqlite3.connect(db) as conn:
                before = (
                    conn.execute("SELECT * FROM boardgame_groups").fetchall(),
                    conn.execute("SELECT * FROM boardgame_group_members").fetchall(),
                )
                self.assertEqual(len(before[1]), 2)
                self.assertNotIn("application_groups", [row[1] for row in conn.execute("PRAGMA table_info(games)")])
            result = resync_custom_data(sidecar, overrides, db)
            self.assertEqual(result["summary"]["boardgame_group_memberships"], 2)
            self.assertEqual(result["summary"]["warnings"], [])
            with sqlite3.connect(db) as conn:
                after = (
                    conn.execute("SELECT * FROM boardgame_groups").fetchall(),
                    conn.execute("SELECT * FROM boardgame_group_members").fetchall(),
                )
            self.assertEqual(before, after)
            self.assertEqual(gzip.decompress(Path(f"{db}.gz").read_bytes()), db.read_bytes())


if __name__ == "__main__":
    unittest.main()
