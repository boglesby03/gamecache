import itertools
import re
from decimal import Decimal

from gamecache.bgg_client import BGGClient
from gamecache.bgg_client import CacheBackendSqlite
from gamecache.models import BoardGame, CUSTOM_OVERRIDES, _override_ids

from datetime import datetime
from multidict import MultiDict

DATE_FORMAT = "%Y-%m-%d"
CACHE_TTL_SECONDS = 60 * 60 * 24 * 7

EXTRA_EXPANSIONS_GAME_ID=81913
UNPUBLISHED_PROTOTYPE=18291
BOX_OF_PROMOS=39378
BASE_GAME_OVERRIDES = _override_ids("base_game_ids")

class Downloader():
    def __init__(self, cache_bgg, debug=False, token=None):
        if cache_bgg:
            self.client = BGGClient(
                cache=CacheBackendSqlite(
                    path=f"gamecache-cache.sqlite",
                    ttl=CACHE_TTL_SECONDS,
                ),
                debug=debug,
                token=token,
            )
        else:
            self.client = BGGClient(
                debug=debug,
                token=token,
            )

    def collection(self, user_name, extra_params, plays_mindate=None, ignore_collection_cache=False):
        collection_data = []
        plays_data = []

        print("Retrieving collection")
        if isinstance(extra_params, list):
            for params in extra_params:
                collection_data += self.client.collection(
                    user_name=user_name,
                    ignore_cache=ignore_collection_cache,
                    **params,
                )
        else:
            collection_data = self.client.collection(
                user_name=user_name,
                ignore_cache=ignore_collection_cache,
                **extra_params,
            )

        # Filter collection to the types we're interested in
        # TODO Externalize this
        filtered_tags = ['own', 'preordered', 'wishlist']
        collection_data = list(filter(lambda item: any(tag in filtered_tags for tag in item.get("tags", [])), collection_data))

        # Dummy game for linking extra promos and accessories
        collection_data.append(_create_blank_collection(EXTRA_EXPANSIONS_GAME_ID, "ZZZ: Expansions without Game"))

        print("Begin retrieving accessory details")
        params = {"subtype": "boardgameaccessory"}
        accessory_collection = self.client.collection(
            user_name=user_name,
            ignore_cache=ignore_collection_cache,
            **params,
        )
        accessory_collection = list(filter(lambda item: any(tag in filtered_tags for tag in item.get("tags", [])), accessory_collection))

        accessory_collection_by_id = MultiDict()
        for acc in accessory_collection:
            accessory_collection_by_id.add(str(acc["id"]), acc)

        plays_data = self.client.plays(
            user_name=user_name,
            mindate=plays_mindate,
        )

        print("Begin retrieving game details")
        detail_ids = list(dict.fromkeys(
            [game_in_collection["id"] for game_in_collection in collection_data] +
            [game_in_collection["id"] for game_in_collection in accessory_collection]
        ))
        all_detail_data = self.client.game_list(detail_ids)
        game_list_data = [item for item in all_detail_data if item["type"] != "boardgameaccessory"]
        accessory_list_data = [item for item in all_detail_data if item["type"] == "boardgameaccessory"]

        collection_by_id = MultiDict();
        collection_by_copy_id = {}
        for item in collection_data:
            item["players"] = []
            collection_by_id.add(str(item["id"]), item)
            collection_by_copy_id[(str(item["id"]), item.get("collection_id"))] = item

        for play in plays_data:
            play_id = str(play["game"]["gameid"])
            if play_id in collection_by_id:
                play_date = datetime.strptime(play["played_date"], DATE_FORMAT)
                collection_by_id[play_id]["players"].extend(play["players"])

                current_last_played = collection_by_id[play_id].get("last_played")
                if current_last_played is None or play_date > current_last_played:
                    collection_by_id[play_id]["last_played"] = play_date

                current_first_played = collection_by_id[play_id].get("first_played")
                if current_first_played is None or play_date < current_first_played:
                    collection_by_id[play_id]["first_played"] = play_date

        games_data = list(filter(lambda x: x["type"] == "boardgame", game_list_data))
        expansions_data = list(filter(lambda x: x["type"] == "boardgameexpansion", game_list_data))

        game_data_by_id = {}
        expansion_data_by_id = {}

        for game in games_data:
            game["accessories_collection"] = []
            game["expansions_collection"] = []
            game_data_by_id[game["id"]] = game

            if game["id"] == UNPUBLISHED_PROTOTYPE:
                expansions_data.append(game)

        for expansion in expansions_data:
            expansion["accessories_collection"] = []
            expansion["expansions_collection"]  = []
            expansion_data_by_id[expansion["id"]] = expansion

        expansion_data_by_id = custom_expansion_mappings(expansion_data_by_id)

        for expansion_data in expansion_data_by_id.values():

            if is_promo_box(expansion_data) or is_base_game_override(expansion_data):
                game_data_by_id[expansion_data["id"]] = expansion_data
            for expansion in expansion_data["expansions"]:
                id = expansion["id"]
                if expansion["inbound"] and id in expansion_data_by_id:
                    expansion_data_by_id[id]["expansions_collection"].append(expansion_data)

        accessory_list_data = custom_accessories_mapping(accessory_list_data)

        for accessory_data in accessory_list_data:
            own_game = False
            for accessory in accessory_data["accessories"]:
                id = accessory["id"]
                if accessory["inbound"]:
                    if id in game_data_by_id:
                        game_data_by_id[id]["accessories_collection"].append(accessory_data)
                        own_game = True
                    elif id in expansion_data_by_id:
                        expansion_data_by_id[id]["accessories_collection"].append(accessory_data)
                        own_game = True
            if not own_game:
                game_data_by_id[EXTRA_EXPANSIONS_GAME_ID]["accessories_collection"].append(accessory_data)

        for expansion_data in expansion_data_by_id.values():
            own_base_game = False
            for expansion in expansion_data["expansions"]:
                id = expansion["id"]
                if expansion["inbound"]:
                    if id in game_data_by_id:
                        own_base_game = True
                        if not is_promo_box(expansion_data):
                            game_data_by_id[id]["expansions_collection"].append(expansion_data)
                            game_data_by_id[id]["expansions_collection"].extend(expansion_data_by_id[expansion_data["id"]]["expansions_collection"])
                            game_data_by_id[id]["accessories_collection"].extend(expansion_data_by_id[expansion_data["id"]]["accessories_collection"])
                    elif id in expansion_data_by_id:
                        own_base_game = True
            if not own_base_game:
                id = EXTRA_EXPANSIONS_GAME_ID
                expansion_data["suggested_numplayers"] = []
                game_data_by_id[id]["expansions_collection"].append(expansion_data)
                game_data_by_id[id]["expansions_collection"].extend(expansion_data_by_id[expansion_data["id"]]["expansions_collection"])
                game_data_by_id[id]["accessories_collection"].extend(expansion_data_by_id[expansion_data["id"]]["accessories_collection"])

        games_collection = list(filter(lambda x: x["id"] in game_data_by_id, collection_by_id.values()))

        games = [
            BoardGame(
                game_data_by_id[collection["id"]],
                collection,
                expansions=[
                    BoardGame(expansion_data, collection)
                    for expansion_data in _uniq(game_data_by_id[collection["id"]]["expansions_collection"])
                    for collection in collection_by_id.getall(str(expansion_data["id"]))
                ],
                accessories=[
                    BoardGame(accessory_data, collection)
                    for accessory_data in _uniq(game_data_by_id[collection["id"]]["accessories_collection"])
                    for collection in accessory_collection_by_id.getall(str(accessory_data["id"]))
                ]
            )
            for collection in games_collection
        ]

        newGames = []

        games = filter_games_by_collection_id(games)

        games = apply_integrates_copy_rules(games)
        games = apply_merged_game_rules(games)
        games = apply_application_group_rules(games)

        # Cleanup the game
        for game in games:

            game = filter_unpublished_expansions(game)

            for exp in game.expansions:
                exp.name = remove_prefix(exp.name, game)
            for exp in game.wl_exp:
                exp.name = remove_prefix(exp.name, game)
            for exp in game.po_exp:
                exp.name = remove_prefix(exp.name, game)
            for acc in game.accessories:
                acc.name = remove_prefix(acc.name, game)
            for acc in game.wl_acc:
                acc.name = remove_prefix(acc.name, game)
            for acc in game.po_acc:
                acc.name = remove_prefix(acc.name, game)
            contained_list = []
            for con in game.contained:
                if con["inbound"]:
                    con["name"] = remove_prefix(con["name"], game)
                    contained_list.append(con)
            game.contained = sorted(contained_list, key=lambda x: x["name"])

            integrates_list = []
            seen_integrates = set()
            for integrate in game.integrates:
                # Filter integrates to owned games
                id = str(integrate["id"])
                if id in collection_by_id:
                    integrate_collection_id = integrate.get("collection_id")
                    if integrate_collection_id is not None:
                        matched_collection = collection_by_copy_id.get((id, integrate_collection_id))
                        source_collections = [matched_collection] if matched_collection else [collection_by_id[id]]
                    else:
                        # No copy specified: expand to all owned copies so tags and
                        # wishlist/preorder status are preserved per copy.
                        source_collections = collection_by_id.getall(id)

                    for source_collection in source_collections:
                        integrate_copy = dict(integrate)
                        integrate_copy["collection_id"] = source_collection.get("collection_id")

                        integrate_key = (integrate_copy.get("id"), integrate_copy.get("collection_id"))
                        if integrate_key in seen_integrates:
                            continue

                        source_game = game_data_by_id.get(source_collection["id"])

                        integrate_name = integrate_copy.get("name") or source_collection.get("name") or (source_game and source_game.get("name"))
                        if not integrate_name:
                            continue

                        integrate_copy["name"] = remove_prefix(integrate_name, game)
                        integrate_copy["tags"] = source_collection["tags"]
                        integrate_copy["wishlist"] = game.calc_wishlist_priority(source_collection)
                        integrate_copy["year"] = integrate_copy.get("year") or (source_game and source_game.get("year"))
                        integrate_copy["rating"] = integrate_copy.get("rating") or (source_game and source_game.get("rating"))
                        integrate_copy["image"] = integrate_copy.get("image") or source_collection.get("image_version") or source_collection.get("image") or (source_game and source_game.get("image"))
                        integrate_copy["thumbnail"] = integrate_copy.get("thumbnail") or source_collection.get("thumbnail_version") or source_collection.get("thumbnail") or (source_game and source_game.get("thumbnail"))
                        integrates_list.append(integrate_copy)
                        seen_integrates.add(integrate_key)
            game.integrates = sorted(integrates_list, key=lambda x: x["name"])

            for reimps in game.reimplements:
                reimps["name"] = name_scrubber(reimps["name"])
                id = str(reimps["id"])
                if id in collection_by_id:
                    reimps["tags"] = collection_by_id[id]["tags"]
                    reimps["wishlist"] = collection_by_id[id]["wishlist_priority"]
                else:
                    reimps["tags"] = ["unowned"]

            for reimpby in game.reimplementedby:
                reimpby["name"] = name_scrubber(reimpby["name"])
                id = str(reimpby["id"])
                if id in collection_by_id:
                    reimpby["tags"] = collection_by_id[id]["tags"]
                    reimpby["wishlist"] = collection_by_id[id]["wishlist_priority"]
                else:
                    reimpby["tags"] = ["unowned"]

            game.name = name_scrubber(game.name)

            family_list = []
            for fam in game.families:
                newFam = family_filter(fam)
                if newFam:
                    family_list.append(newFam)
            game.families = family_list

            # Resort the list after updating the names
            game.expansions = sorted(game.expansions, key=sort_key)
            game.po_exp = sorted(game.po_exp, key=sort_key)
            game.wl_exp = sorted(game.wl_exp, key=sort_key)
            game.accessories = sorted(game.accessories, key=sort_key)
            game.po_acc = sorted(game.po_acc, key=sort_key)
            game.wl_acc = sorted(game.wl_acc, key=sort_key)
            game.contained = sorted(game.contained, key=sort_key)
            game.families = sorted(game.families, key=sort_key)
            game.integrates = sorted(game.integrates, key=sort_key)
            game.reimplements = sorted(game.reimplements, key=sort_key)
            game.reimplementedby = sorted(game.reimplementedby, key=sort_key)

        games.extend(newGames)

        return games

def get_name(obj):
    # Try to get name as attribute, fallback to dict key
    if hasattr(obj, 'name'):
        return obj.name
    elif isinstance(obj, dict) and "name" in obj:
        return obj["name"]
    else:
        raise ValueError("Object does not have a 'name' attribute or key.")

def sort_key(obj):
    s = get_name(obj)
    # Splits: prefix group (everything before first number), number group, then rest
    match = re.match(r'^(.*?)(\d+)(.*)$', s)
    if match:
        prefix = match.group(1).strip()
        num = int(match.group(2))
        suffix = match.group(3).strip()
        return (prefix.lower(), num, suffix.lower())
    else:
        # If no digits at all, just sort by the whole string, and number as "lowest"
        return (s.lower(), float('-inf'), "")

def _create_blank_collection(id, name):

    data = {
        "id": id,
        "name": name,
        "numplays": 0,
        "image": None,
        "image_version": None,
        "thumbnail": None,
        "thumbnail_version": None,
        "tags": ["own"],
        "comment": "",
        "wishlist_comment": "",
        "players": [],
        "version_name": "",
        "version_year": 0,
        "last_modified": "1970-01-01 00:00:00",
        "first_played": None,
        "last_played": None,
        "collection_id": id,
        "publisher_ids": [],
        "version_publisher": 0,
        "custom_version_year": 0,
    }

    return data

def _uniq(lst):
    lst = sorted(lst, key=lambda x: x['id'])
    for _, grp in itertools.groupby(lst, lambda d: (d['id'])):
        yield list(grp)[0]

def _json_safe_value(value):
    if isinstance(value, Decimal):
        return float(value)
    return value

def _item_id(item):
    if isinstance(item, dict):
        return item.get("id")
    return getattr(item, "id", None)

def _merge_unique_items(primary, secondary, excluded_ids=None):
    excluded_ids = excluded_ids or set()
    merged = {}
    for item in list(primary or []) + list(secondary or []):
        item_id = _item_id(item)
        if item_id in excluded_ids:
            continue
        key = item_id if item_id is not None else id(item)
        if key not in merged:
            merged[key] = item
    return list(merged.values())

def _relationship_snapshot(game):
    snapshot = {
        "id": game.id,
        "name": game.name,
        "inbound": True,
    }
    for field in (
        "image", "thumbnail", "rating", "average", "year", "rank",
        "usersrated", "numowned", "tags", "wishlist_priority",
        "collection_id", "version_name", "version_year",
    ):
        value = getattr(game, field, None)
        if value not in (None, "", [], -1):
            snapshot["wishlist" if field == "wishlist_priority" else field] = _json_safe_value(value)
    return snapshot

def _has_merge_value(value):
    if value is None:
        return False
    if isinstance(value, str):
        return bool(value.strip())
    if isinstance(value, (list, dict, tuple, set)):
        return bool(value)
    if isinstance(value, (int, float, Decimal)):
        return value not in (0, -1)
    return True

def apply_application_group_rules(games):
    """Populate bidirectional application-group relationships without merging records."""
    rules = CUSTOM_OVERRIDES.get("application_groups", [])
    if not rules:
        return games

    games_by_id = {}
    games_by_name = {}
    for game in games:
        games_by_id.setdefault(game.id, []).append(game)
        games_by_name.setdefault(str(game.name).strip().casefold(), []).append(game)

    memberships = {}
    representatives = {}
    merged_aliases = {
        rule.get("baseId"): rule.get("id")
        for rule in CUSTOM_OVERRIDES.get("merged_games", [])
        if rule.get("baseId") is not None and rule.get("id") is not None
    }
    for rule in rules:
        game_id = merged_aliases.get(rule.get("id"), rule.get("id"))
        exact_name = str(rule.get("name", "")).strip().casefold()
        collection_id = int(rule.get("collectionId", 0) or 0)
        exact_game = next(
            (
                candidate
                for candidate in games_by_name.get(exact_name, [])
                if not collection_id or candidate.collection_id == collection_id
            ),
            games_by_name.get(exact_name, [None])[0],
        )
        if exact_game:
            game_id = exact_game.id
        group_name = str(rule.get("group", "")).strip()
        relationship = str(rule.get("relationship", "family")).strip().lower()
        if game_id is None or not group_name:
            continue
        if relationship not in {"system", "family", "sequel", "series"}:
            relationship = "family"
        member_key = (
            str(exact_game.collection_id)
            if exact_game
            else str(collection_id or game_id)
        )
        group_key = (group_name, relationship)
        memberships.setdefault(group_key, []).append(member_key)
        if rule.get("representative") is True:
            representatives[group_key] = member_key

    for game in games:
        game.application_groups = []

    for (group_name, relationship), member_ids in memberships.items():
        unique_ids = list(dict.fromkeys(member_ids))
        for member_key in unique_ids:
            members = []
            for other_key in unique_ids:
                if other_key == member_key:
                    continue
                other = next(
                    (
                        candidate
                        for candidates in games_by_name.values()
                        for candidate in candidates
                        if str(candidate.collection_id) == other_key
                    ),
                    None,
                )
                if other:
                    members.append(_relationship_snapshot(other))
            game = next(
                (
                    candidate
                    for candidates in games_by_name.values()
                    for candidate in candidates
                    if str(candidate.collection_id) == member_key
                ),
                None,
            )
            if not game:
                continue
            representative_key = representatives.get((group_name, relationship), unique_ids[0])
            representative_game = next(
                (
                    candidate
                    for candidates in games_by_name.values()
                    for candidate in candidates
                    if str(candidate.collection_id) == representative_key
                ),
                game,
            )
            game.application_groups.append({
                "name": group_name,
                "relationship": relationship,
                "representativeName": str(representative_game.name).casefold(),
                "representativeCollectionId": getattr(
                    representative_game,
                    "collection_id",
                    None,
                ),
                "members": members,
            })

    return games

def apply_merged_game_rules(games):
    """Merge base-edition detail data into a displayed edition and hide the base record."""
    rules = CUSTOM_OVERRIDES.get("merged_games", [])
    if not rules:
        return games

    games_by_id = {}
    for game in games:
        games_by_id.setdefault(game.id, []).append(game)

    merged_ids_to_remove = set()
    detail_fields = (
        "description",
        "categories",
        "mechanics",
        "families",
        "artists",
        "designers",
        "publishers",
        "players",
        "weight",
        "weightRating",
        "year",
        "playing_time",
        "min_age",
        "rank",
        "other_ranks",
        "usersrated",
        "numowned",
        "average",
        "rating",
        "suggested_age",
    )
    relationship_fields = (
        "contained",
        "reimplements",
        "reimplementedby",
        "integrates",
    )
    expansion_fields = (
        "expansions",
        "po_exp",
        "wl_exp",
        "accessories",
        "po_acc",
        "wl_acc",
    )

    for rule in rules:
        display_id = rule.get("id")
        details_id = rule.get("baseId")
        display_games = games_by_id.get(display_id, [])
        detail_games = games_by_id.get(details_id, [])
        if not display_games or not detail_games:
            continue

        details = detail_games[0]
        for display in display_games:
            source_is_contained = rule.get("containsOriginal") is True or any(
                _item_id(item) == details.id
                for item in (
                    list(getattr(display, "contained", []) or []) +
                    list(getattr(details, "contained", []) or [])
                )
                if not isinstance(item, dict) or item.get("inbound") is True
            )
            snapshots = []
            for role, edition in (("Displayed edition", display), ("Details source", details)):
                snapshot = {
                    "role": role,
                    "id": edition.id,
                    "name": edition.name,
                }
                for field in (
                    "description", "year", "weight", "weightRating",
                    "rating", "usersrated", "average", "rank", "other_ranks",
                    "playing_time", "min_age", "players", "numowned",
                    "image", "thumbnail", "tags", "wishlist_priority",
                    "collection_id", "version_name", "version_year",
                ):
                    value = getattr(edition, field, None)
                    if value not in (None, "", [], -1):
                        snapshot[field] = _json_safe_value(value)
                snapshots.append(snapshot)
            display.merged_editions = snapshots

            for field in detail_fields:
                if (
                    hasattr(details, field)
                    and not _has_merge_value(getattr(display, field, None))
                ):
                    setattr(display, field, getattr(details, field))

            for field in relationship_fields:
                display_items = getattr(display, field, [])
                detail_items = getattr(details, field, [])
                merged_items = _merge_unique_items(
                    display_items,
                    detail_items,
                    {display.id} if field == "contained" else {display.id, details.id},
                )
                if field == "reimplements" and not source_is_contained:
                    merged_items = _merge_unique_items(
                        [_relationship_snapshot(details)],
                        merged_items,
                    )
                setattr(display, field, merged_items)

            if rule.get("containsOriginal") is True:
                display.contained = _merge_unique_items(
                    [_relationship_snapshot(details)],
                    display.contained,
                )

            contained_ids = {
                _item_id(item)
                for item in getattr(display, "contained", [])
                if _item_id(item) is not None and (
                    not isinstance(item, dict) or item.get("inbound") is True
                )
            }
            for field in expansion_fields:
                setattr(
                    display,
                    field,
                    _merge_unique_items(
                        getattr(display, field, []),
                        getattr(details, field, []),
                        contained_ids,
                    ),
                )

            for owned_field, preordered_field, wishlist_field in (
                ("expansions", "po_exp", "wl_exp"),
                ("accessories", "po_acc", "wl_acc"),
            ):
                seen_ids = set(contained_ids)
                for field in (owned_field, preordered_field, wishlist_field):
                    unique_items = []
                    for item in getattr(display, field, []):
                        item_id = _item_id(item)
                        if item_id in seen_ids:
                            continue
                        seen_ids.add(item_id)
                        unique_items.append(item)
                    setattr(display, field, unique_items)

            display.tags = list(dict.fromkeys(
                list(getattr(display, "tags", [])) + list(getattr(details, "tags", []))
            ))

        merged_ids_to_remove.add(details_id)

    if not merged_ids_to_remove:
        return games
    return [game for game in games if game.id not in merged_ids_to_remove]

def apply_integrates_copy_rules(games):
    """
    Apply custom integrate rules by ID.

    Each rule links source games to owned copies of a target game ID.
    Rule formats supported:
    - {"id": SOURCE_ID, "baseId": TARGET_ID}
    - {"searchId": SOURCE_ID, "integrateId": TARGET_ID}
    """

    rules = BoardGame.get_custom_integrates_copy_mappings()
    if not rules:
        return games

    games_by_id = {}
    for game in games:
        games_by_id.setdefault(game.id, []).append(game)

    for rule in rules:
        source_id = rule.get("id", rule.get("searchId"))
        target_id = rule.get("baseId", rule.get("integrateId"))

        if source_id is None or target_id is None:
            continue

        source_games = games_by_id.get(source_id, [])
        target_games = games_by_id.get(target_id, [])
        if not source_games or not target_games:
            continue

        for source_game in source_games:
            existing_ids = {
                (item.get("id"), item.get("collection_id"))
                for item in source_game.integrates
                if isinstance(item, dict) and item.get("id") is not None
            }

            for target_game in target_games:
                # Never add a game as an integration of itself (same collection copy).
                if target_game.collection_id == source_game.collection_id:
                    continue
                target_key = (target_game.id, target_game.collection_id)
                if target_key in existing_ids:
                    continue

                source_game.integrates.append({
                    "id": target_game.id,
                    "collection_id": target_game.collection_id,
                    "inbound": rule.get("inbound", False),
                    "name": target_game.name,
                    "year": _json_safe_value(target_game.year),
                    "rating": _json_safe_value(target_game.rating),
                    "image": target_game.image,
                    "thumbnail": target_game.thumbnail,
                })
                existing_ids.add(target_key)

    return games

def custom_accessories_mapping(accessories):
    acc_map = CUSTOM_OVERRIDES.get("accessory_mappings", [])

    for new_acc in acc_map:
        for acc in accessories:
            if new_acc["id"] == acc["id"]:
                acc["accessories"].append({"id": new_acc["baseId"], "inbound": True})

    return accessories

# This maps a specific game to the instance of Unpub to keep
# The game should also be mapped to Unpub expansion
# game.id : expansion.collection_id
unpub_map = {
    item["gameId"]: item["collectionId"]
    for item in CUSTOM_OVERRIDES.get("unpublished_collection_ids", [])
    if "gameId" in item and "collectionId" in item
}

def filter_unpublished_expansions(game):
    """this will remove extra unpublished prototypes"""

    if game.id in unpub_map.keys():
        filtered_expansions = []
        for exp in game.wl_exp:  # look in WL because you can't own something that is Unpublished
            if exp.id == UNPUBLISHED_PROTOTYPE:
                if exp.collection_id == unpub_map[game.id]:
                    filtered_expansions.append(exp)
            else:
                filtered_expansions.append(exp)
        game.wl_exp = filtered_expansions

    return game

def filter_games_by_collection_id(games):
    """
    Filters a list of games by removing any game whose collection_id matches
    one of the values in the unpub_map.

    Args:
        games (list): A list of game dictionaries.

    Returns:
        list: The filtered list of games.
    """
    # Get all collection_ids from the unpub_map values
    collection_ids_to_filter = set(unpub_map.values())

    # Filter the games
    filtered_games = [
        game for game in games if game.collection_id not in collection_ids_to_filter
    ]

    return filtered_games

def custom_expansion_mappings(expansions):
    """add custom expansions mappings, because sometimes BGG is wrong"""
    exp_map = CUSTOM_OVERRIDES.get("expansion_mappings", [])

    for exp in exp_map:
        expansions[exp["id"]]["expansions"].append({"id": exp["baseId"], "inbound": True})

    return expansions

# May want to make other changes to the family similar to the prefix logic
def family_filter(family):
    """Filter out Admin messages"""

    group = family["name"].split(":")[0]
    if group == "Admin":
        return None

    return family

def is_promo_box(game):
    """Ignore the Deutscher Spielepreile Goodie Boxes and Brettspiel Adventskalender as expansions and treat them like base games"""

    # This is fixed. Mislabeled Marvel Zombies Promo Box, and Marvel/DC Unit Promo boxes - these shouldn't be labeled this way
    if game["id"] in (356731, 339182, 386892, 425907):
        return False

    # return game["id"] in (178656, 191779, 204573, 231506, 256951, 205611, 232298, 257590, 286086)
    # Change this to look for board game family 39378 (Box of Promos)
    return any(BOX_OF_PROMOS == family["id"] for family in game["families"])

def is_base_game_override(game):
    """Treat selected expansions like base games without changing expansion linkage behavior."""
    return game["id"] in BASE_GAME_OVERRIDES

articles = ['A', 'An', 'The']
def move_article_to_end(orig):
    """Move articles to the end of the title for proper title sorting"""

    if orig == None or orig == "":
        return orig

    new_title = orig
    title = new_title.split()
    if title[0] in articles:
        new_title = ' '.join(title[1:]) + ", " + title[0]

    return new_title

def move_article_to_start(orig):
    """Move the article back to the front for string comparison"""

    if orig == None or orig == "":
        return orig

    new_title = orig
    title = orig.split(", ")
    if title[-1] in articles:
        new_title = title[-1] + " " + ", ".join(title[:-1])
    return new_title

def name_scrubber(title):

    # Legendary
    new_title = re.sub(r"(Legendary(?: Encounters)?:) (?:An?)?\s*(.*) Deck Building Game",
                     r"\1 \2", title, flags=re.IGNORECASE)
    # Funkoverse
    new_title = re.sub(r"Funkoverse Strategy Game", "Funkoverse", new_title)

    # We know it's a board game
    new_title = re.sub(r"(?<!\bof )(The\s*)?Board\s*games?\s*", "", new_title, flags=re.IGNORECASE)

    new_title = re.sub(r"(.*): A Zombicide Game", r"\1", new_title)

    new_title = re.sub(r"\s\s+", " ", new_title)

    new_title = new_title.strip()

    new_title = move_article_to_end(new_title)

    if len(new_title) == 0:
        return title

    return new_title


def remove_prefix(expansion, game_details):
    """rules for cleaning up linked items to remove duplicate data, such as the title being repeated on every expansion"""

    new_exp = move_article_to_start(expansion)

    game_titles = game_details.alternate_names
    titles = [x.lower() for x in game_titles]
    titles.sort(key=len, reverse=True)

    new_exp_lower = new_exp.lower()
    for title in titles:
        if new_exp_lower == title:
            continue
        elif new_exp_lower.startswith(title) and not new_exp[len(title)].isalpha():
            new_exp = new_exp[len(title):]
            break

    # Fix consistency with different '-' being used.
    new_exp = re.sub(r"\–", "-", new_exp)
    # Remove special characters left
    new_exp = re.sub(r"^[\s:-]+", "", new_exp)

    # Relabel Promos
    new_exp = re.sub(r"(.*?)(?<!&|\d) Promo(?:tion(?:al)?)?s?:?(?:[\s-]*(?:(?:Box|Card|Deck|Pack|Set|Character)s?)?)+\s*\s*[\)\]]?\s*(.*)",
                    r"\1 \2", new_exp, flags=re.IGNORECASE)

    # Expansions don't need to be labeled Expansion
    # TODO what about "Age of Expansion" or just "Expansion" (Legendary Encounters: Alien - Expansion)?
    # new_exp = re.sub(r"\s*(?:Mini|Micro)?[\s-]*Expansion\s*(?:Pack)?\s*", "", new_exp)
    # Pack sorting
    new_exp = re.sub(r"(.*?)\s*(Hero|Scenario|Ally|Villain|Mythos|Figure|Army|Faction|Investigator|Companion App|Reinforcement|Character)\s*(?:Starter|-)?\s*(?:Card|Deck|Packet|Pack|Set)(?:\s-)*(\s*#?\s*\d*)", r"\2\3: \1", new_exp)
    # Scenarios
    new_exp = re.sub(r"(.*)\s(Scenario)s?\s*", r"\2: \1", new_exp)
    # Remove Boardgame or Board Game from the title
    # Carve out the oddly titled "Apropos of Board Games"
    new_exp = re.sub(r"(?<!\bof )(The\s*)?Board\s*games?\s*\b", " ", new_exp, flags=re.IGNORECASE)
    # Massive Darkness
    new_exp = re.sub(r"Heroes & Monster Set", "Hero Set", new_exp)
    # Heroic Bystanders
    new_exp = re.sub(r"(.*)\s*Heroic Bystander\s*(.*)", r"Heroic Bystander: \1\2", new_exp)
    # Marvel Masterpiece
    new_exp = re.sub(r"Marvel Masterpiece Trading Card:\s*(.*)", r"\1 [Alt Art]", new_exp)
    # Marvel Zombies
    new_exp = re.sub(r"(.*)(?:: )?A Zombicide Game", r"\1", new_exp)
    # Brettspiel Adventskalender
    new_exp = re.sub(r"Brettspiel Adventskalender", "Brettspiel", new_exp, flags=re.IGNORECASE)
    # Welcome to...
    new_exp = re.sub(r"\s*Thematic Neighborhood", "", new_exp)
    # Thanos Risings
    new_exp = re.sub(r"Thanos Rising: Avengers Infinity War", "Thanos Rising", new_exp)
    # Barkham Horror
    new_exp = re.sub(r"Barkham Horror: The Card Game", "Barkham Horror", new_exp)
    # Isle of Skye
    new_exp = re.sub(r"Isle of Skye: From Chieftain to King", "Isle of Skye", new_exp)
    # Fleet: The Dice Game
    new_exp = re.sub(r"Second Edition\) \– ", "Second Edition ", new_exp)
    # Funkoverse
    new_exp = re.sub(r"Funkoverse Strategy Game", "Funkoverse", new_exp)
    # Shorten Fan Expansions to just [Fan]
    new_exp = re.sub(r"\s*\(?Fan expans.*", " [Fan]", new_exp, flags=re.IGNORECASE)
    # Wingspan Bird Packs
    new_exp = re.sub(r"\s*Fan[\s-]*Designed\s*Birds?\s*(.*)", r"\1 [Fan]", new_exp, flags=re.IGNORECASE)
    # Ticket to Ride Map Collection Titles are too long
    new_exp = re.sub(r"\s*Map Collection: Volume ", "Map Pack ", new_exp, flags=re.IGNORECASE)
    # Remove leading whitespace and special characters
    new_exp = re.sub(r"^[^\w\"'`]+", "", new_exp)
    # Empty parenthesis
    new_exp = re.sub(r"\s*\(\s*\)\s*", "", new_exp)
    # Remove trailing special characters
    new_exp = re.sub(r"[\s,:\(\[\-]+$", "", new_exp)
    # If there is still a dash (secondary delimiter), swap it to a colon
    new_exp = re.sub(r" \- ", ": ", new_exp)
    # Edge case where multiple ":" are in a row
    new_exp = re.sub(r"\s*:\s[:\s]*", ": ", new_exp)
    # extra space around (
    new_exp = re.sub(r"( [(]) ", "\1", new_exp)

    new_exp = move_article_to_end(new_exp)

    # Lazy fix to move tags back to the end of the name
    new_exp = re.sub(r"( \[(?:Fan)\]), (.*)", r",\2\1", new_exp)

    # collapse any remaining multi-spaces
    new_exp = re.sub(r"\s\s+", " ", new_exp)

    new_exp = new_exp.strip()

    # If we ended up removing everything - then just reset to what it started with
    if len(new_exp) == 0:
        tmp_title = re.sub(r"^(.*?)\s*([\(?:\[]?Promo(?:tion(?:al)?)?s?:?(?:[\s-]*(?:(?:Box|Card|Deck|Pack|Set|Character)s?)+)+)\s*[\)\]]?\s*(.*)$",
                           r"\2", expansion, flags=re.IGNORECASE)
        if len(tmp_title) > 0:
            return tmp_title
        return expansion

    return new_exp
