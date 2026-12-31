(function () {
  "use strict";

  const state = {
    data: { games: {} },
    selectedId: null,
    dirty: false,
    shortDescriptionEditing: false,
    handle: null,
    coverArtById: {},
    coverArtLoaded: false,
    coverArtSource: "",
    dragContext: null,
    selectedStoreFilters: new Set(),
    sortMode: "name",
    addedOrder: [],
    forceSearchInFlight: false,
    overridesDirty: false,
    overridesHandle: null,
    overrideData: {},
    overrideCatalog: { games: {}, expansions: {}, accessories: {}, collections: {} },
    collectionGames: [],
    selectedBoardgameGroupId: null,
  };

  const els = {
    loadDefault: document.getElementById("load-default"),
    fileInput: document.getElementById("file-input"),
    downloadJson: document.getElementById("download-json"),
    savePickedFile: document.getElementById("save-picked-file"),
    newId: document.getElementById("new-id"),
    createGame: document.getElementById("create-game"),
    addMissingGames: document.getElementById("add-missing-games"),
    addMissingGamesStatus: document.getElementById("add-missing-games-status"),
    search: document.getElementById("search"),
    sortGames: document.getElementById("sort-games"),
    storeFilter: document.getElementById("store-filter"),
    clearStoreFilter: document.getElementById("clear-store-filter"),
    gameList: document.getElementById("game-list"),
    dirtyStatus: document.getElementById("dirty-status"),
    countStatus: document.getElementById("count-status"),
    emptyState: document.getElementById("empty-state"),
    editorForm: document.getElementById("editor-form"),
    fieldId: document.getElementById("field-id"),
    fieldName: document.getElementById("field-name"),
    fieldBggLink: document.getElementById("field-bgg-link"),
    fieldCoverImage: document.getElementById("field-cover-image"),
    fieldCoverFallback: document.getElementById("field-cover-fallback"),
    fieldCoverStatus: document.getElementById("field-cover-status"),
    fieldSqliteDisplayName: document.getElementById("field-sqlite-display-name"),
    fieldSqliteYear: document.getElementById("field-sqlite-year"),
    fieldSqliteRank: document.getElementById("field-sqlite-rank"),
    fieldSqliteRating: document.getElementById("field-sqlite-rating"),
    fieldSqlitePlayingTime: document.getElementById("field-sqlite-playing-time"),
    fieldSqliteMinAge: document.getElementById("field-sqlite-min-age"),
    fieldSqliteWeight: document.getElementById("field-sqlite-weight"),
    fieldSqliteStatus: document.getElementById("field-sqlite-status"),
    fieldSqliteWishlist: document.getElementById("field-sqlite-wishlist"),
    fieldSqliteNumowned: document.getElementById("field-sqlite-numowned"),
    fieldSqliteNumplays: document.getElementById("field-sqlite-numplays"),
    fieldShortDescriptionView: document.getElementById("field-short-description-view"),
    fieldShortDescription: document.getElementById("field-short-description"),
    shortDescriptionEdit: document.getElementById("short-description-edit"),
    shortDescriptionSave: document.getElementById("short-description-save"),
    rulebooksList: document.getElementById("rulebooks-list"),
    supplementalList: document.getElementById("supplemental-list"),
    crowdfundingList: document.getElementById("crowdfunding-list"),
    addRulebook: document.getElementById("add-rulebook"),
    addSupplemental: document.getElementById("add-supplemental"),
    addCrowdfunding: document.getElementById("add-crowdfunding"),
    forceSearchDigital: document.getElementById("force-search-digital"),
    forceSearchStatus: document.getElementById("force-search-status"),
    deleteGame: document.getElementById("delete-game"),
    docRowTemplate: document.getElementById("doc-row-template"),
    crowdfundingRowTemplate: document.getElementById("crowdfunding-row-template"),
    platformRowTemplate: document.getElementById("platform-row-template"),
    gamesTab: document.getElementById("games-tab"),
    overridesTab: document.getElementById("overrides-tab"),
    gamesTabPanel: document.getElementById("games-tab-panel"),
    overridesTabPanel: document.getElementById("overrides-tab-panel"),
    reloadOverrides: document.getElementById("reload-overrides"),
    resyncCustomData: document.getElementById("resync-custom-data"),
    saveOverrides: document.getElementById("save-overrides"),
    downloadOverrides: document.getElementById("download-overrides"),
    overridesStatus: document.getElementById("overrides-status"),
    overridesEditor: document.getElementById("overrides-editor"),
    overridesNavigation: document.getElementById("overrides-navigation"),
    boardgameGroupsTab: document.getElementById("boardgame-groups-tab"),
    boardgameGroupsPanel: document.getElementById("boardgame-groups-panel"),
    boardgameGroupsStatus: document.getElementById("boardgame-groups-status"),
    boardgameGroupSearch: document.getElementById("boardgame-group-search"),
    boardgameGroupList: document.getElementById("boardgame-group-list"),
    boardgameGroupDetail: document.getElementById("boardgame-group-detail"),
    resyncBoardgameGroups: document.getElementById("resync-boardgame-groups"),
  };

  const PLATFORM_KEYS = ["android", "ios", "pc", "support"];
  const SUPPORT_STORE_KEYS = new Set(["web", "dized", "rulepop", "forteller", "forteller narratives"]);
  const PLATFORM_FLAGS = ["owned", "online", "wishlisted", "preordered", "monthly_subscription"];
  const PLATFORM_STORE_OPTIONS = {
    android: ["Play Store", "BGG", "Humble", "Amazon Appstore", "Samsung Galaxy Store", "itch.io"],
    ios: ["App Store", "TestFlight", "itch.io"],
    pc: ["Steam", "Tabletopia", "Yucata", "VASSAL", "BrettspielWelt", "Boardspace", "BGA", "Epic", "EA app", "Ubisoft Connect", "GOG", "Microsoft Store", "itch.io", "Humble", "Amazon"],
    support: ["Web", "Rulepop", "Dized", "Forteller Narratives"],
    online: ["Tabletop Simulator", "Tabletopia", "Board Game Arena", "Yucata", "VASSAL", "BrettspielWelt", "Boiteajeux", "Subscrybe", "Boardspace"],
  };
  const CROWDFUNDING_SOURCES = [
    { value: "Gamefound", domain: "gamefound.com" },
    { value: "Kickstarter", domain: "kickstarter.com" },
    { value: "BackerKit", domain: "backerkit.com" },
    { value: "GMT P500", domain: "gmtgames.com" },
    { value: "Indiegogo", domain: "indiegogo.com" },
    { value: "Game On Tabletop", domain: "gameontabletop.com" },
    { value: "Verkami", domain: "verkami.com" },
    { value: "Spieleschmiede", domain: "spieleschmiede.com" },
    { value: "Wspieram", domain: "wspieram.to" },
    { value: "Ulule", domain: "ulule.com" },
    { value: "Giochistarter", domain: "giochistarter.it" },
    { value: "Zeczec", domain: "zeczec.com" },
    { value: "Modian", domain: "modian.com" },
    { value: "Catarse", domain: "catarse.me" },
    { value: "Tumblbug", domain: "tumblbug.com" },
  ];

  const OVERRIDE_SECTIONS = [
    { key: "promos", title: "Promo Items", description: "These are items that should be labeled as Promos", fields: [["id", "BGG ID", "number"], ["name", "Name", "text"]] },
    { key: "not_promos", title: "Not Promos", description: "These are items that are incorrectly being identified as Promos", fields: [["id", "BGG ID", "number"], ["name", "Game Name", "text"]] },
    { key: "custom_integrates", title: "Custom Integrations", description: "Adds or corrects a game's general \"integrates with\" relationship.", fields: [["id", "Source ID", "number"], ["name", "Source Name", "text"], ["baseId", "Target ID", "number"], ["baseName", "Target Name", "text"], ["inbound", "Inbound", "checkbox"]] },
    { key: "custom_integrates_copy", title: "Copy Integration Rules", description: "These are items that should integrate with other versions of the same item", fields: [["id", "Source ID", "number"], ["name", "Source Name", "text"], ["baseId", "Target ID", "number"], ["baseName", "Target Name", "text"], ["inbound", "Inbound", "checkbox"]] },
    { key: "merged_games", title: "Merged Editions", description: "Shows one edition while borrowing descriptive, ranking, and relationship data from another BGG entry. The first ID is the displayed edition.", fields: [["id", "Displayed Edition ID", "number"], ["name", "Displayed Edition Name", "text"], ["baseId", "Details Source ID", "number"], ["baseName", "Details Source Name", "text"], ["containsOriginal", "Contains Original", "checkbox"]] },
    { key: "base_game_ids", title: "Base Game IDs", description: "These are expansions that should be treated like base games", fields: [["id", "BGG ID", "number"], ["name", "Name", "text"]] },
    { key: "accessory_mappings", title: "Accessory Mappings", description: "These are custom mappings of accessories to base games", fields: [["id", "Accessory ID", "number"], ["name", "Accessory Name", "text"], ["baseId", "Base Game ID", "number"], ["baseName", "Base Game Name", "text"]] },
    { key: "expansion_mappings", title: "Expansion Mappings", description: "These are custom mappings of expansions to base games", fields: [["id", "Expansion ID", "number"], ["name", "Expansion Name", "text"], ["baseId", "Base Game ID", "number"], ["baseName", "Base Game Name", "text"]] },
    { key: "unpublished_collection_ids", title: "Unpublished Collection Links", description: "These are custom mappings to link Unpublished Game links as expansions to other existing games", fields: [["gameId", "Game ID", "number"], ["name", "Game Name", "text"], ["collectionId", "Collection ID", "number"], ["customName", "Custom Name", "text"]] },
  ];

  const GLOBE_ICON_URL = `data:image/svg+xml;utf8,${encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><defs><radialGradient id='o' cx='35%' cy='30%' r='70%'><stop offset='0%' stop-color='#8fe3ff'/><stop offset='100%' stop-color='#1e88e5'/></radialGradient></defs><circle cx='32' cy='32' r='30' fill='url(#o)'/><path fill='#43a047' d='M14 22c5-7 12-10 18-10 2 3 4 5 7 6 3 1 8 1 11 4 2 2 1 5-1 7-2 2-5 2-7 5-1 2 0 4-2 6-3 2-7 0-10-2-3-2-4-6-8-7-4-1-8 2-10-1-2-3 0-6 2-8z'/><path fill='#66bb6a' d='M21 46c3 2 7 5 12 5 6 0 11-3 15-7-1-2-2-5-5-6-4-1-7 2-10 3-5 2-8 1-12-2-3-2-6-1-8 1 1 2 4 4 8 6z'/><circle cx='22' cy='20' r='3' fill='#81c784'/></svg>"
  )}`;

  function getFaviconUrl(domain) {
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
  }

  function getCrowdfundingSource(url) {
    const hostname = String(url || "").toLowerCase();
    return CROWDFUNDING_SOURCES.find((source) => hostname.includes(source.domain))?.value || "";
  }

  function populateCrowdfundingSourceSelect(select, currentValue) {
    if (!select) return;
    select.innerHTML = "";
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Select source...";
    select.appendChild(placeholder);
    for (const source of CROWDFUNDING_SOURCES) {
      const option = document.createElement("option");
      option.value = source.value;
      option.textContent = source.value;
      select.appendChild(option);
    }
    const value = String(currentValue || "").trim();
    if (value && !CROWDFUNDING_SOURCES.some((source) => source.value === value)) {
      const custom = document.createElement("option");
      custom.value = value;
      custom.textContent = value;
      select.appendChild(custom);
    }
    select.value = value;
  }

  function updateCrowdfundingSourceIcon(row) {
    const icon = row.querySelector('[data-key="source-icon"]');
    const select = row.querySelector('[data-key="name-select"]');
    if (!icon || !select) return;
    const source = CROWDFUNDING_SOURCES.find((item) => item.value === select.value);
    icon.src = source ? getFaviconUrl(source.domain) : "";
    icon.classList.toggle("hidden", !source);
    icon.alt = source ? `${source.value} icon` : "";
  }

  function updateCrowdfundingSourceFromUrl(row) {
    const urlInput = row.querySelector('[data-key="url"]');
    const sourceSelect = row.querySelector('[data-key="name-select"]');
    if (!urlInput || !sourceSelect) return;

    const sourceName = getCrowdfundingSource(urlInput.value);
    if (sourceName) {
      sourceSelect.value = sourceName;
      updateCrowdfundingSourceIcon(row);
    }
  }

  function normalizeStoreKey(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function normalizeSearchText(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "");
  }

  function toStoreFilterLabel(key) {
    const parts = String(key || "").split(" ").filter(Boolean);
    if (parts.length === 0) return "Unknown";
    return parts
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
  }

  function getStoreFilterKey(rawStore, rawUrl) {
    const explicit = normalizeStoreKey(rawStore);
    if (explicit) return explicit;
    return detectStoreKeyFromUrl(rawUrl);
  }

  function getEntryStoreKeys(entry) {
    const keys = new Set();
    if (!entry || typeof entry !== "object") return keys;

    for (const platform of PLATFORM_KEYS) {
      const list = normalizePlatformEntries(entry[platform]);
      for (const item of list) {
        const key = getStoreFilterKey(item.store || "", item.url || "");
        if (key) keys.add(key);
      }
    }
    return keys;
  }

  function gameMatchesStoreFilter(entry) {
    if (!state.selectedStoreFilters || state.selectedStoreFilters.size === 0) return true;
    const keys = getEntryStoreKeys(entry);
    for (const selected of state.selectedStoreFilters) {
      if (keys.has(selected)) return true;
    }
    return false;
  }

  function syncSelectedStoreFiltersFromUI() {
    if (!els.storeFilter) return;
    const selected = new Set();
    Array.from(els.storeFilter.selectedOptions).forEach((option) => {
      const value = String(option.value || "").trim();
      if (value) selected.add(value);
    });
    state.selectedStoreFilters = selected;
  }

  function renderStoreFilterOptions() {
    if (!els.storeFilter) return;

    const selected = new Set(state.selectedStoreFilters || []);
    const stores = new Map();
    const ids = Object.keys(state.data.games || {});

    for (const id of ids) {
      const entry = normalizeEntry(state.data.games[id], "");
      for (const key of getEntryStoreKeys(entry)) {
        const current = stores.get(key);
        if (!current) {
          stores.set(key, { label: toStoreFilterLabel(key), count: 1 });
          continue;
        }
        current.count += 1;
      }
    }

    const sortedStores = Array.from(stores.entries()).sort((a, b) => a[1].label.localeCompare(b[1].label));
    els.storeFilter.innerHTML = "";
    for (const [key, info] of sortedStores) {
      const option = document.createElement("option");
      option.value = key;
      option.textContent = `${info.label} (${info.count})`;
      if (selected.has(key)) {
        option.selected = true;
      }
      els.storeFilter.appendChild(option);
    }

    state.selectedStoreFilters = new Set(
      Array.from(els.storeFilter.selectedOptions).map((option) => String(option.value || "").trim()).filter(Boolean)
    );
  }

  function normalizeUrl(url) {
    const trimmed = String(url || "").trim();
    if (!trimmed) return "";
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^www\./i.test(trimmed)) return `https://${trimmed}`;
    return trimmed;
  }

  function cleanCrowdfundingUrl(url) {
    const normalized = normalizeUrl(url);
    if (!normalized) return "";

    try {
      const parsed = new URL(normalized);
      const trackingParameters = [
        "dclid",
        "fbclid",
        "gclid",
        "gbraid",
        "igshid",
        "li_fat_id",
        "mc_cid",
        "mc_eid",
        "msclkid",
        "ref",
        "referrer",
        "s_cid",
        "twclid",
        "utm_id",
        "vero_conv",
        "vero_id",
        "wbraid",
      ];

      for (const key of Array.from(parsed.searchParams.keys())) {
        if (key.toLowerCase().startsWith("utm_") || trackingParameters.includes(key.toLowerCase())) {
          parsed.searchParams.delete(key);
        }
      }
      parsed.hash = "";
      return parsed.toString();
    } catch {
      return normalized;
    }
  }

  function getCrowdfundingUrlKey(url) {
    return cleanCrowdfundingUrl(url)
      .replace(/\/+(?=($|\?))/, "")
      .toLowerCase();
  }

  function isValidUrl(urlStr) {
    if (!urlStr || typeof urlStr !== "string") return false;
    try {
      new URL(normalizeUrl(urlStr));
      return true;
    } catch {
      return false;
    }
  }

  function isOnlineEntry(raw, store, url, note) {
    if (!raw || typeof raw !== "object") return false;
    if (raw.online === true || raw.state === "online") return true;

    const storeKey = normalizeStoreKey(store);
    const normalizedUrl = normalizeUrl(url).toLowerCase();

    if (storeKey === "yucata" || storeKey === "yucata de" || normalizedUrl.includes("yucata.de")) return true;
    if (storeKey === "vassal" || normalizedUrl.includes("vassalengine.org")) return true;
    if (storeKey === "brettspielwelt" || normalizedUrl.includes("brettspielwelt.de")) return true;
    if (storeKey === "boardspace" || normalizedUrl.includes("boardspace.net")) return true;
    if (storeKey === "bga" || storeKey === "board game arena" || normalizedUrl.includes("boardgamearena.com")) return true;

    return false;
  }

  function detectStoreKeyFromUrl(url) {
    const normalizedUrl = normalizeUrl(url);
    if (!normalizedUrl) return "";

    try {
      const parsedUrl = new URL(normalizedUrl);
      const host = parsedUrl.hostname.toLowerCase();
      const path = parsedUrl.pathname.toLowerCase();
      const fullUrl = normalizedUrl.toLowerCase();

      if (
        host.includes("tabletopsimulator.com") ||
        fullUrl.includes("tabletopsimulator") ||
        path.includes("/app/286160")
      ) return "tabletop simulator";

      if (host.includes("tabletopia.com")) return "tabletopia";
      if (host.includes("yucata.de")) return "yucata";
      if (host.includes("vassalengine.org")) return "vassal";
      if (host.includes("brettspielwelt.de")) return "brettspielwelt";
      if (host.includes("boardspace.net")) return "boardspace";
      if (host.includes("dized.com")) return "dized";
      if (host.includes("rulepop.com")) return "rulepop";
      if (host.includes("fortellergames.com") || host.includes("forteller.gg")) return "forteller narratives";
      if (host.includes("boardgamearena")) return "board game arena";
      if (host.includes("steampowered") || host.includes("steamcommunity")) return "steam";
      if (host.includes("epicgames")) return "epic";
      if (host.includes("gog.com")) return "gog";
      if (host.includes("itch.io")) return "itch io";
      if (host.includes("play.google.com")) return "play store";
      if (host.includes("apps.apple.com")) return "app store";
      if (host.includes("microsoft.com") || host.includes("xbox.com")) return "microsoft store";
      if (host.includes("humblebundle")) return "humble";
      if (host.includes("amazon.")) return "amazon";
      if (host.includes("boardgamegeek.com")) return "bgg";
    } catch (_error) {
      // Ignore parse errors and fall through.
    }

    return "";
  }

  function getStoreIconMeta(store, url) {
    const storeKey = normalizeStoreKey(store) || detectStoreKeyFromUrl(url);
    if (!storeKey) return null;

    const knownStores = {
      "board game arena": { label: "BGA", title: "Board Game Arena", iconUrl: "https://boardgamearena.com/favicon.ico" },
      "bga": { label: "BGA", title: "Board Game Arena", iconUrl: "https://boardgamearena.com/favicon.ico" },
      "steam": { label: "STEAM", title: "Steam", iconUrl: getFaviconUrl("store.steampowered.com") },
      "epic": { label: "EPIC", title: "Epic Games", iconUrl: getFaviconUrl("www.epicgames.com") },
      "epic games": { label: "EPIC", title: "Epic Games", iconUrl: getFaviconUrl("www.epicgames.com") },
      "gog": { label: "GOG", title: "GOG", iconUrl: getFaviconUrl("www.gog.com") },
      "itch io": { label: "ITCH", title: "itch.io", iconUrl: getFaviconUrl("itch.io") },
      "itchio": { label: "ITCH", title: "itch.io", iconUrl: getFaviconUrl("itch.io") },
      "tabletop simulator": { label: "TTS", title: "Tabletop Simulator", iconUrl: "https://cdn2.steamgriddb.com/icon/68230fb510baa246a67bf901c7f895ea/32/256x256.png" },
      "table top simulator": { label: "TTS", title: "Tabletop Simulator", iconUrl: "https://cdn2.steamgriddb.com/icon/68230fb510baa246a67bf901c7f895ea/32/256x256.png" },
      "tts": { label: "TTS", title: "Tabletop Simulator", iconUrl: "https://cdn2.steamgriddb.com/icon/68230fb510baa246a67bf901c7f895ea/32/256x256.png" },
      "tabletopia": { label: "TTOP", title: "Tabletopia", iconUrl: "https://tabletopia.com/favicon.ico" },
      "yucata": { label: "YUC", title: "Yucata", iconUrl: "https://www.yucata.de/favicon.ico" },
      "yucata de": { label: "YUC", title: "Yucata", iconUrl: "https://www.yucata.de/favicon.ico" },
      "vassal": { label: "VAS", title: "VASSAL", iconUrl: "https://vassalengine.org/favicon.ico" },
      "brettspielwelt": { label: "BSW", title: "BrettspielWelt", iconUrl: "https://www.brettspielwelt.de/favicon.ico" },
      "boardspace": { label: "BSP", title: "Boardspace", iconUrl: "https://boardspace.net/favicon.ico" },
      "dized": { label: "DIZED", title: "Dized", iconUrl: "https://app.dized.com/favicon.ico" },
      "rulepop": { label: "RP", title: "Rulepop", iconUrl: "https://rulepop.com/media/meta/favicon-32.png" },
      "forteller narratives": { label: "FORT", title: "Forteller Narratives", iconUrl: "https://fortellergames.com/cdn/shop/files/favicon.svg?crop=center&height=32&v=1687927219&width=32", bgColor: "#5b2aa6" },
      "forteller": { label: "FORT", title: "Forteller Narratives", iconUrl: "https://fortellergames.com/cdn/shop/files/favicon.svg?crop=center&height=32&v=1687927219&width=32", bgColor: "#5b2aa6" },
      "play store": { label: "PLAY", title: "Google Play", iconUrl: getFaviconUrl("play.google.com") },
      "google play": { label: "PLAY", title: "Google Play", iconUrl: getFaviconUrl("play.google.com") },
      "app store": { label: "APPLE", title: "App Store", iconUrl: getFaviconUrl("apps.apple.com") },
      "microsoft store": { label: "MS", title: "Microsoft Store", iconUrl: getFaviconUrl("www.microsoft.com") },
      "humble": { label: "HUMBLE", title: "Humble", iconUrl: "https://cdn.simpleicons.org/humblebundle" },
      "amazon": { label: "AMZ", title: "Amazon", iconUrl: getFaviconUrl("www.amazon.com") },
      "ea app": { label: "EA", title: "EA app", iconUrl: getFaviconUrl("www.ea.com") },
      "ubisoft connect": { label: "UBI", title: "Ubisoft Connect", iconUrl: getFaviconUrl("www.ubisoft.com") },
      "bgg": { label: "BGG", title: "BoardGameGeek", iconUrl: "https://cdn.simpleicons.org/boardgamegeek" },
      "web": { label: "WEB", title: "Web", iconUrl: GLOBE_ICON_URL },
    };

    if (knownStores[storeKey]) {
      return knownStores[storeKey];
    }

    const compact = storeKey
      .split(" ")
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .slice(0, 4)
      .toUpperCase() || "D";

    return {
      label: compact,
      title: String(store || storeKey).trim(),
      iconUrl: "",
    };
  }

  function updatePlatformRowIcon(row) {
    if (!row) return;

    const storeInput = row.querySelector('[data-key="store"]');
    const urlInput = row.querySelector('[data-key="url"]');
    if (!storeInput || !urlInput) return;

    const meta = getStoreIconMeta(storeInput.value, urlInput.value);

    row.querySelectorAll('[data-key="store-icon"], [data-key="view-store-icon"]').forEach((iconSlot) => {
      iconSlot.innerHTML = "";
      iconSlot.classList.remove("store-icon-badge");
      iconSlot.style.background = "";
      iconSlot.style.borderRadius = "";
      iconSlot.style.padding = "";

      if (!meta) {
        iconSlot.title = "";
        iconSlot.removeAttribute("aria-label");
        return;
      }

      if (meta.bgColor) {
        iconSlot.style.background = String(meta.bgColor);
        iconSlot.style.borderRadius = "6px";
        iconSlot.style.padding = "2px";
      }

      iconSlot.title = meta.title || "Store";
      iconSlot.setAttribute("aria-label", meta.title || "Store");

      if (meta.iconUrl) {
        const img = document.createElement("img");
        img.className = "store-icon-logo";
        img.src = meta.iconUrl;
        img.alt = meta.title || "Store icon";
        img.loading = "lazy";
        img.referrerPolicy = "no-referrer";
        img.addEventListener("error", () => {
          img.remove();
          iconSlot.textContent = meta.label || "D";
          iconSlot.classList.add("store-icon-badge");
        });
        iconSlot.appendChild(img);
      } else {
        iconSlot.textContent = meta.label || "D";
        iconSlot.classList.add("store-icon-badge");
      }
    });
  }

  function ensureGamesContainer(data) {
    if (!data || typeof data !== "object") {
      return { games: {} };
    }

    if (!data.games || typeof data.games !== "object" || Array.isArray(data.games)) {
      data.games = {};
    }

    return data;
  }

  function normalizeDocuments(raw) {
    if (!Array.isArray(raw)) return [];

    const docs = [];
    for (const item of raw) {
      let url = "";
      let name = "";

      if (typeof item === "string") {
        url = item.trim();
      } else if (item && typeof item === "object") {
        url = String(item.url || "").trim();
        name = String(item.name || "").trim();
      }

      if (!url) continue;
      const doc = { url };
      if (name) doc.name = name;
      if (item && typeof item === "object" && item.display_name) {
        doc.display_name = String(item.display_name).trim();
      }
      docs.push(doc);
    }

    return docs;
  }

  function normalizePlatformEntry(raw) {
    if (!raw || typeof raw !== "object") return null;

    const out = {};
    const store = String(raw.store || raw.service || raw.name || raw.label || "").trim();
    const url = String(raw.url || "").trim();

    // URL is required for digital implementations.
    if (!url) return null;

    if (store) out.store = store;
    if (url) out.url = url;

    const note = String(raw.note || raw.description || "").trim();
    if (note) out.note = note;

    for (const flag of PLATFORM_FLAGS) {
      if (raw[flag] === true) {
        out[flag] = true;
      }
    }

    if (raw.support_app === true || raw.state === "support_app") {
      out.support_app = true;
    }
    if (raw.monthly_subscription === true || raw.state === "monthly_subscription" || raw.state === "subscription") {
      out.monthly_subscription = true;
    }

    if (isOnlineEntry(raw, store, url, note)) {
      out.online = true;
    }

    if (raw.state === "wishlisted") {
      out.wishlisted = true;
    } else if (raw.state === "preordered") {
      out.preordered = true;
    } else if (raw.state === "online") {
      out.online = true;
    } else if (raw.state === "owned") {
      out.owned = true;
    }

    if (out.online === true && out.owned === true) {
      delete out.owned;
    }

    return Object.keys(out).length > 0 ? out : null;
  }

  function normalizePlatformEntries(raw) {
    const items = Array.isArray(raw) ? raw : (raw && typeof raw === "object" ? [raw] : []);
    return items.map(normalizePlatformEntry).filter(Boolean);
  }

  function isSupportPlatformEntry(entry) {
    if (!entry || typeof entry !== "object") return false;
    return Boolean(entry.support_app) ||
      entry.state === "support_app" ||
      SUPPORT_STORE_KEYS.has(normalizeStoreKey(entry.store || ""));
  }

  function getStoreOptions(platform) {
    return PLATFORM_STORE_OPTIONS[platform] || [];
  }

  function populateStoreSelect(select, platform, currentValue = "") {
    if (!select) return;

    const normalizedCurrentValue = String(currentValue || "").trim();
    const options = getStoreOptions(platform);
    select.innerHTML = "";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Select store...";
    select.appendChild(placeholder);

    options.forEach((optionValue) => {
      const option = document.createElement("option");
      option.value = optionValue;
      option.textContent = optionValue;
      select.appendChild(option);
    });

    if (normalizedCurrentValue && !options.includes(normalizedCurrentValue)) {
      const custom = document.createElement("option");
      custom.value = normalizedCurrentValue;
      custom.textContent = normalizedCurrentValue;
      select.appendChild(custom);
    }

    select.value = normalizedCurrentValue || options[0] || "";
  }

  function normalizeEntry(raw, fallbackName) {
    const entry = raw && typeof raw === "object" ? raw : {};

    const name = String(entry.name || fallbackName || "").trim();
    const shortDescription = String(entry.short_description || "").trim();
    const rulebooks = normalizeDocuments(entry.rulebooks);
    const supplementalFiles = normalizeDocuments(entry.supplemental_files);
    const crowdfundingLinks = normalizeCrowdfundingLinks(entry.crowdfunding_links, name);

    const normalized = {
      name,
      short_description: shortDescription,
      rulebooks,
      supplemental_files: supplementalFiles,
      crowdfunding_links: crowdfundingLinks,
    };

    for (const platform of PLATFORM_KEYS) {
      const p = normalizePlatformEntries(entry[platform]);
      if (p.length > 0) {
        normalized[platform] = p;
      }
    }

    return normalized;
  }

  function normalizeCrowdfundingLinks(raw, fallbackGameName = "") {
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((item) => {
      const source = item && typeof item === "object" ? String(item.site || item.name || "").trim() : "";
      const url = typeof item === "string" ? item.trim() : String(item?.url || "").trim();
      if (!url) return [];
      const title = item && typeof item === "object"
        ? String(item.name && item.site ? item.name : item.display_name || (source && !item.site ? fallbackGameName : item.name) || fallbackGameName).trim()
        : fallbackGameName;
      const link = { name: title || fallbackGameName, site: source, url };
      return link.name || link.site ? [link] : [];
    });
  }

  function getGameIdsFromJsonText(text) {
    const source = String(text || "");
    const gamesKey = source.search(/"games"\s*:/);
    if (gamesKey < 0) return [];

    const openingBrace = source.indexOf("{", gamesKey);
    if (openingBrace < 0) return [];

    const ids = [];
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let index = openingBrace; index < source.length; index += 1) {
      const character = source[index];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (character === "\\") {
          escaped = true;
        } else if (character === '"') {
          inString = false;
        }
        continue;
      }
      if (character === '"') {
        inString = true;
        if (depth !== 1) continue;

        const keyStart = index + 1;
        let keyEnd = keyStart;
        let keyEscaped = false;
        while (keyEnd < source.length) {
          if (keyEscaped) {
            keyEscaped = false;
          } else if (source[keyEnd] === "\\") {
            keyEscaped = true;
          } else if (source[keyEnd] === '"') {
            break;
          }
          keyEnd += 1;
        }
        const key = source.slice(keyStart, keyEnd);
        const remainder = source.slice(keyEnd + 1);
        if (/^\s*:\s*\{/.test(remainder) && /^\d+$/.test(key)) {
          ids.push(key);
        }
        continue;
      }
      if (character === "{") depth += 1;
      if (character === "}") {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    return ids;
  }

  function setAddedOrder(jsonText) {
    const ids = getGameIdsFromJsonText(jsonText);
    const currentIds = Object.keys(state.data.games || {});
    state.addedOrder = ids.filter((id, index) => currentIds.includes(id) && ids.indexOf(id) === index);
    for (const id of currentIds) {
      if (!state.addedOrder.includes(id)) state.addedOrder.push(id);
    }
  }

  function getIdsInAddedOrder() {
    const ids = Object.keys(state.data.games || {});
    const order = state.addedOrder || [];
    return [
      ...order.filter((id) => Object.prototype.hasOwnProperty.call(state.data.games, id)),
      ...ids.filter((id) => !order.includes(id)),
    ];
  }

  function getIdsInIdOrder() {
    return getIdsInAddedOrder().sort((a, b) => {
      const numericDifference = Number(a) - Number(b);
      return numericDifference || String(a).localeCompare(String(b));
    });
  }

  function getSortedIds() {
    const ids = Object.keys(state.data.games || {});
    if (state.sortMode === "last-added") {
      const fallbackOrder = getIdsInAddedOrder().reverse();
      const fallbackIndex = new Map(fallbackOrder.map((id, index) => [id, index]));
      ids.sort((a, b) => {
        const aDate = Date.parse(String((state.coverArtById[a] || {}).last_modified || ""));
        const bDate = Date.parse(String((state.coverArtById[b] || {}).last_modified || ""));
        const aHasDate = Number.isFinite(aDate);
        const bHasDate = Number.isFinite(bDate);

        if (aHasDate && bHasDate && aDate !== bDate) return bDate - aDate;
        if (aHasDate !== bHasDate) return aHasDate ? -1 : 1;
        return (fallbackIndex.get(a) || 0) - (fallbackIndex.get(b) || 0);
      });
      return ids;
    }
    ids.sort((a, b) => {
      const aEntry = state.data.games[a] || {};
      const bEntry = state.data.games[b] || {};
      const aName = String(aEntry.name || "").toLowerCase();
      const bName = String(bEntry.name || "").toLowerCase();

      if (aName && bName && aName !== bName) return aName.localeCompare(bName);
      if (aName && !bName) return -1;
      if (!aName && bName) return 1;

      const aNum = Number(a);
      const bNum = Number(b);
      if (Number.isFinite(aNum) && Number.isFinite(bNum)) return aNum - bNum;
      return a.localeCompare(b);
    });
    return ids;
  }

  function platformStats(entry) {
    let count = 0;
    for (const platform of PLATFORM_KEYS) {
      const p = entry[platform];
      if (Array.isArray(p)) {
        count += p.length;
      } else if (p && typeof p === "object" && Object.keys(p).length > 0) {
        count += 1;
      }
    }
    return count;
  }

  function gameSummary(entry) {
    const rb = Array.isArray(entry.rulebooks) ? entry.rulebooks.length : 0;
    const sf = Array.isArray(entry.supplemental_files) ? entry.supplemental_files.length : 0;
    const p = platformStats(entry);
    return `rb:${rb} sup:${sf} plat:${p}`;
  }

  function getCoverInfoForGameId(id) {
    if (!id) return null;
    const cover = state.coverArtById[String(id)];
    return cover && typeof cover === "object" ? cover : null;
  }

  function getCoverThumbnailForList(id) {
    const cover = getCoverInfoForGameId(id);
    if (!cover) return "";
    return String(cover.thumbnail || "").trim();
  }

  function setSelectedCoverStatus(message) {
    if (!els.fieldCoverStatus) return;
    els.fieldCoverStatus.textContent = message;
  }

  function isPresentValue(value) {
    return value !== null && value !== undefined && String(value).trim() !== "";
  }

  function formatIntegerValue(value) {
    const numberValue = Number(value);
    if (!Number.isFinite(numberValue) || numberValue <= 0) return "-";
    return Math.round(numberValue).toLocaleString();
  }

  function formatDecimalValue(value, digits = 2) {
    const numberValue = Number(value);
    if (!Number.isFinite(numberValue) || numberValue <= 0) return "-";
    return numberValue.toFixed(digits);
  }

  function formatDatabaseStatus(rawTags) {
    let tags = rawTags;
    if (typeof rawTags === "string") {
      try {
        tags = JSON.parse(rawTags);
      } catch (_error) {
        tags = rawTags.split(",");
      }
    }
    const normalizedTags = Array.isArray(tags)
      ? tags.map((tag) => String(tag || "").toLowerCase())
      : [];
    if (normalizedTags.includes("own")) return "Owned";
    if (normalizedTags.includes("preordered")) return "Preordered";
    if (normalizedTags.includes("unowned")) return "Digital Only";
    return "-";
  }

  function setMetaValue(element, value) {
    if (!element) return;
    element.textContent = value;
  }

  function renderSelectedSqliteDetails(id) {
    const cover = getCoverInfoForGameId(id);

    if (!cover) {
      setMetaValue(els.fieldSqliteDisplayName, "-");
      setMetaValue(els.fieldSqliteYear, "-");
      setMetaValue(els.fieldSqliteRank, "-");
      setMetaValue(els.fieldSqliteRating, "-");
      setMetaValue(els.fieldSqlitePlayingTime, "-");
      setMetaValue(els.fieldSqliteMinAge, "-");
      setMetaValue(els.fieldSqliteWeight, "-");
      setMetaValue(els.fieldSqliteStatus, "-");
      setMetaValue(els.fieldSqliteWishlist, "-");
      setMetaValue(els.fieldSqliteNumowned, "-");
      setMetaValue(els.fieldSqliteNumplays, "-");
      return;
    }

    const displayName = String(cover.name || "").trim();
    setMetaValue(els.fieldSqliteDisplayName, displayName || "-");
    setMetaValue(els.fieldSqliteYear, cover.year ? String(Math.round(cover.year)) : "-");
    setMetaValue(els.fieldSqliteRank, formatIntegerValue(cover.rank));
    setMetaValue(els.fieldSqliteRating, formatDecimalValue(cover.rating, 2));

    const playTime = formatIntegerValue(cover.playing_time);
    setMetaValue(els.fieldSqlitePlayingTime, playTime === "-" ? "-" : `${playTime} min`);

    const minAge = formatIntegerValue(cover.min_age);
    setMetaValue(els.fieldSqliteMinAge, minAge === "-" ? "-" : `${minAge}+`);

    setMetaValue(els.fieldSqliteWeight, formatDecimalValue(cover.weight, 2));
    setMetaValue(els.fieldSqliteStatus, formatDatabaseStatus(cover.tags));
    setMetaValue(els.fieldSqliteWishlist, String(cover.wishlist_priority || "-").trim() || "-");
    setMetaValue(els.fieldSqliteNumowned, formatIntegerValue(cover.numowned));
    setMetaValue(els.fieldSqliteNumplays, formatIntegerValue(cover.numplays));
  }

  function renderSelectedCover(id, entry) {
    if (!els.fieldCoverImage || !els.fieldCoverFallback) return;

    const cover = getCoverInfoForGameId(id);
    const imageUrl = cover ? String(cover.image || cover.thumbnail || "").trim() : "";
    renderSelectedSqliteDetails(id);

    if (imageUrl) {
      const titleName = String(entry && entry.name ? entry.name : "Game").trim() || "Game";
      els.fieldCoverImage.src = imageUrl;
      els.fieldCoverImage.alt = `${titleName} cover art`;
      els.fieldCoverImage.classList.remove("hidden");
      els.fieldCoverFallback.classList.add("hidden");
      setSelectedCoverStatus("");
      return;
    }

    els.fieldCoverImage.removeAttribute("src");
    els.fieldCoverImage.classList.add("hidden");
    els.fieldCoverFallback.classList.remove("hidden");

    if (!state.coverArtLoaded) {
      setSelectedCoverStatus("Loading cover art from SQLite...");
    } else {
      setSelectedCoverStatus("No cover found for this game in SQLite.");
    }
  }

  function parseConfigIniValue(rawValue) {
    const value = String(rawValue || "").trim();
    if (!value) return "";
    const quoteWrapped =
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"));
    return quoteWrapped ? value.slice(1, -1).trim() : value;
  }

  async function readGitHubRepoFromConfig() {
    try {
      const response = await fetch("config.ini", { cache: "no-store" });
      if (!response.ok) return "";
      const text = await response.text();
      const lines = text.split(/\r?\n/);
      for (const rawLine of lines) {
        const line = String(rawLine || "").trim();
        if (!line || line.startsWith("#")) continue;
        const match = line.match(/^github_repo\s*=\s*(.+)$/i);
        if (!match) continue;
        return parseConfigIniValue(match[1]);
      }
    } catch (error) {
      console.debug("Could not read config.ini for repo fallback.", error);
    }
    return "";
  }

  async function getDatabaseCandidates() {
    const candidates = [
      { url: "gamecache.sqlite.gz", source: "local gamecache.sqlite.gz" },
      { url: "mybgg.sqlite.gz", source: "local mybgg.sqlite.gz" },
    ];

    const repo = await readGitHubRepoFromConfig();
    if (repo) {
      candidates.push({
        url: `https://cors-proxy.mybgg.workers.dev/${repo}`,
        source: `GitHub repo ${repo}`,
      });
    }

    return candidates;
  }

  async function fetchDatabaseBytes(candidates) {
    for (const candidate of candidates) {
      try {
        const response = await fetch(candidate.url, { cache: "no-store" });
        if (!response.ok) continue;
        const rawBytes = new Uint8Array(await response.arrayBuffer());
        let bytes = rawBytes;

        if (window.fflate && typeof window.fflate.gunzipSync === "function") {
          try {
            bytes = window.fflate.gunzipSync(rawBytes);
          } catch (_error) {
            // Some sources may already return decompressed SQLite bytes.
            bytes = rawBytes;
          }
        }

        return { bytes, source: candidate.source };
      } catch (_error) {
        // Try the next candidate.
      }
    }

    return null;
  }

  async function loadCoverArtIndexFromSqlite() {
    if (!window.initSqlJs) {
      console.warn("SQL.js was not loaded; cover art lookup is disabled.");
      state.coverArtLoaded = true;
      refreshBoardgameMemberSearch();
      return;
    }

    try {
      const SQL = await window.initSqlJs({
        locateFile: (file) => `sqljs/${file}`,
      });

      const candidates = await getDatabaseCandidates();
      const dbPayload = await fetchDatabaseBytes(candidates);

      if (!dbPayload) {
        state.coverArtLoaded = true;
        refreshBoardgameMemberSearch();
        if (state.selectedId) {
          renderSelectedCover(state.selectedId, getSelectedEntry());
        }
        return;
      }

      const db = new SQL.Database(dbPayload.bytes);
      const covers = {};
      const collectionGames = [];
      const statement = db.prepare(`
        SELECT collection_id, id, name, image, thumbnail, year, rank, rating, playing_time, min_age, weight, tags, wishlist_priority, expansions, accessories, wl_exp, wl_acc, po_exp, po_acc, numowned, numplays, last_modified
        FROM games
      `);

      while (statement.step()) {
        const row = statement.getAsObject();
        const id = String(row.id || "").trim();
        const image = String(row.image || "").trim();
        const thumbnail = String(row.thumbnail || "").trim();
        if (!id) continue;
        const gameName = String(row.name || "").trim();
        collectionGames.push({ id: Number(row.id), collectionId: Number(row.collection_id), name: gameName });
        if (gameName) state.overrideCatalog.games[id] = gameName;
        if (row.collection_id !== undefined && row.collection_id !== null) {
          state.overrideCatalog.collections[String(row.collection_id)] = gameName;
        }
        for (const [column, catalog] of [
          ["expansions", state.overrideCatalog.expansions],
          ["wl_exp", state.overrideCatalog.expansions],
          ["po_exp", state.overrideCatalog.expansions],
          ["accessories", state.overrideCatalog.accessories],
          ["wl_acc", state.overrideCatalog.accessories],
          ["po_acc", state.overrideCatalog.accessories],
        ]) {
          try {
            const related = JSON.parse(row[column] || "[]");
            if (Array.isArray(related)) {
              for (const item of related) {
                if (item && item.id && item.name) catalog[String(item.id)] = String(item.name);
              }
            }
          } catch (_error) {
            // Ignore malformed relationship metadata.
          }
        }
        covers[id] = {
          name: String(row.name || "").trim(),
          image,
          thumbnail,
          year: row.year,
          rank: row.rank,
          rating: row.rating,
          playing_time: row.playing_time,
          min_age: row.min_age,
          weight: row.weight,
          tags: row.tags,
          wishlist_priority: row.wishlist_priority,
          numowned: row.numowned,
          numplays: row.numplays,
          last_modified: row.last_modified,
        };
      }

      statement.free();
      db.close();

      state.coverArtById = covers;
      state.collectionGames = collectionGames;
      state.coverArtSource = dbPayload.source;
      state.coverArtLoaded = true;

      renderGameList();
      if (Object.keys(state.overrideData).length > 0) {
        state.overrideData = collectOverrides();
        renderOverridesEditor();
      }
      refreshBoardgameMemberSearch();
      if (state.selectedId) {
        renderSelectedCover(state.selectedId, getSelectedEntry());
      }
    } catch (error) {
      console.warn("Failed to load cover art from SQLite.", error);
      state.coverArtLoaded = true;
      refreshBoardgameMemberSearch();
      if (state.selectedId) {
        renderSelectedCover(state.selectedId, getSelectedEntry());
      }
    }
  }

  function setDirty(nextDirty) {
    state.dirty = !!nextDirty;
    els.dirtyStatus.textContent = state.dirty ? "Unsaved changes" : "Saved";
    els.dirtyStatus.classList.toggle("dirty", state.dirty);
    els.dirtyStatus.classList.toggle("clean", !state.dirty);
  }

  function updateCountStatus() {
    const count = Object.keys(state.data.games || {}).length;
    els.countStatus.textContent = `${count} game${count === 1 ? "" : "s"}`;
  }

  function renderGameList() {
    const term = normalizeSearchText(els.search.value);
    const ids = getSortedIds();

    renderStoreFilterOptions();

    els.gameList.innerHTML = "";

    const fragment = document.createDocumentFragment();
    for (const id of ids) {
      const entry = normalizeEntry(state.data.games[id], "");
      if (!gameMatchesStoreFilter(entry)) continue;
      const name = entry.name || "(unnamed)";
      const haystack = normalizeSearchText(`${id} ${name}`);
      if (term && !haystack.includes(term)) continue;

      const li = document.createElement("li");
      li.className = "game-item";
      if (state.selectedId === id) li.classList.add("active");
      li.dataset.id = id;

      const rowTop = document.createElement("div");
      rowTop.className = "game-item-row";

      const listCoverUrl = getCoverThumbnailForList(id);
      if (listCoverUrl) {
        const cover = document.createElement("img");
        cover.className = "game-item-cover";
        cover.src = listCoverUrl;
        cover.alt = `${name} cover`;
        cover.loading = "lazy";
        cover.referrerPolicy = "no-referrer";
        rowTop.appendChild(cover);
      }

      const textWrap = document.createElement("div");
      textWrap.className = "game-item-text";

      const nameDiv = document.createElement("div");
      nameDiv.className = "name";
      nameDiv.textContent = `${name}`;

      const metaDiv = document.createElement("div");
      metaDiv.className = "meta";
      metaDiv.textContent = `${id} • ${gameSummary(entry)}`;

      textWrap.appendChild(nameDiv);
      textWrap.appendChild(metaDiv);
      rowTop.appendChild(textWrap);
      li.appendChild(rowTop);
      fragment.appendChild(li);
    }

    els.gameList.appendChild(fragment);
    updateCountStatus();
  }

  function renderDocList(target, docs) {
    target.innerHTML = "";

    for (const doc of docs) {
      addDocRow(target, doc, { editing: false, hasSaved: true });
    }
  }

  function renderPlatformList(platform, entries, defaultNote = "") {
    const target = document.querySelector(`[data-platform-list="${platform}"]`);
    if (!target || !els.platformRowTemplate) return;

    target.innerHTML = "";
    const list = Array.isArray(entries) ? entries : [];

    if (list.length === 0) return;

    for (const entry of list) {
      addPlatformRow(platform, entry, { editing: false, hasSaved: true, defaultNote });
    }
  }

  function refreshDuplicatePlatformUrls() {
    const rows = Array.from(els.editorForm.querySelectorAll(".platform-row"));
    const rowsByUrl = new Map();

    for (const row of rows) {
      const input = row.querySelector('[data-key="url"]');
      const url = normalizeUrl(input?.value || "").toLowerCase();

      // Check URL validity
      if (input && input.value.trim()) {
        const isValid = isValidUrl(input.value.trim());
        input.classList.toggle("error-malformed", !isValid);
      } else {
        input?.classList.remove("error-malformed");
      }

      if (!url) continue;
      const matchingRows = rowsByUrl.get(url) || [];
      matchingRows.push(row);
      rowsByUrl.set(url, matchingRows);
    }

    for (const row of rows) {
      const input = row.querySelector('[data-key="url"]');
      const url = normalizeUrl(input?.value || "").toLowerCase();
      const duplicate = Boolean(url && (rowsByUrl.get(url) || []).length > 1);
      row.classList.toggle("duplicate-url", duplicate);
      if (input) {
        input.classList.toggle("duplicate-url", duplicate);
        input.setAttribute("aria-invalid", duplicate ? "true" : "false");
        input.title = duplicate ? "This URL is used more than once for this game." : "";
      }
    }
  }

  function refreshDuplicateCrowdfundingUrls() {
    const rows = Array.from(els.crowdfundingList.querySelectorAll(".crowdfunding-row"));
    const rowsByUrl = new Map();

    for (const row of rows) {
      const input = row.querySelector('[data-key="url"]');
      const url = getCrowdfundingUrlKey(input?.value || "");

      if (input && input.value.trim()) {
        input.classList.toggle("error-malformed", !isValidUrl(input.value.trim()));
      } else {
        input?.classList.remove("error-malformed");
      }

      if (!url) continue;
      const matchingRows = rowsByUrl.get(url) || [];
      matchingRows.push(row);
      rowsByUrl.set(url, matchingRows);
    }

    for (const row of rows) {
      const input = row.querySelector('[data-key="url"]');
      const url = getCrowdfundingUrlKey(input?.value || "");
      const duplicate = Boolean(url && (rowsByUrl.get(url) || []).length > 1);
      row.classList.toggle("duplicate-url", duplicate);
      if (input) {
        input.classList.toggle("duplicate-url", duplicate);
        input.setAttribute("aria-invalid", duplicate ? "true" : "false");
        input.title = duplicate ? "This crowdfunding URL is already used for this game." : "";
      }
    }
  }

  function getPlatformState(entry) {
    if (!entry || typeof entry !== "object") return "";
    if (entry.monthly_subscription === true) return "monthly_subscription";
    if (entry.support_app === true) return "support_app";
    if (SUPPORT_STORE_KEYS.has(normalizeStoreKey(entry.store || ""))) return "support_app";
    if (entry.preordered === true) return "preordered";
    if (entry.wishlisted === true) return "wishlisted";
    if (entry.online === true || isOnlineEntry(entry, entry.store || "", entry.url || "", entry.note || "")) return "online";
    return "";
  }

  function readDocList(target) {
    const docs = [];
    const rows = target.querySelectorAll(".doc-row");

    for (const row of rows) {
      if (row.dataset.editing === "true") {
        const currentDoc = readDocRowInputs(row);
        if (currentDoc) {
          docs.push(currentDoc);
          continue;
        }
        if (row.dataset.hasSaved === "true") {
          const savedDoc = readSavedRowPayload(row);
          if (savedDoc && savedDoc.url) docs.push(savedDoc);
        }
        continue;
      }

      const doc = readDocRowInputs(row);
      if (!doc) continue;
      docs.push(doc);
    }

    return docs;
  }

  function readPlatformList(platform) {
    const target = document.querySelector(`[data-platform-list="${platform}"]`);
    if (!target) return [];

    const entries = [];
    target.querySelectorAll('.platform-row').forEach((row) => {
      if (row.dataset.editing === "true") {
        if (row.dataset.hasSaved === "true") {
          const savedEntry = readSavedRowPayload(row);
          if (savedEntry && savedEntry.url) entries.push(savedEntry);
        }
        return;
      }

      const entry = readPlatformRowInputs(row);
      if (entry) entries.push(entry);
    });

    return entries;
  }

  function getSelectedEntry() {
    if (!state.selectedId) return null;
    return normalizeEntry(state.data.games[state.selectedId], "");
  }

  function showEditor(show) {
    els.emptyState.classList.toggle("hidden", show);
    els.editorForm.classList.toggle("hidden", !show);
    if (!show && els.fieldBggLink) {
      els.fieldBggLink.classList.add("hidden");
      els.fieldBggLink.removeAttribute("href");
    }
    if (!show) {
      state.shortDescriptionEditing = false;
    }
  }

  function getSavedShortDescriptionValue() {
    return String(els.fieldShortDescription?.dataset.savedValue || "").trim();
  }

  function updateShortDescriptionViewText() {
    if (!els.fieldShortDescriptionView) return;
    const savedValue = getSavedShortDescriptionValue();
    els.fieldShortDescriptionView.textContent = savedValue || "No short description yet.";
  }

  function setShortDescriptionEditing(editing) {
    state.shortDescriptionEditing = !!editing;

    if (!els.fieldShortDescription || !els.fieldShortDescriptionView || !els.shortDescriptionEdit || !els.shortDescriptionSave) {
      return;
    }

    if (!state.shortDescriptionEditing) {
      els.fieldShortDescription.value = getSavedShortDescriptionValue();
    }

    els.fieldShortDescription.disabled = !state.shortDescriptionEditing;
    els.fieldShortDescription.classList.toggle("hidden", !state.shortDescriptionEditing);
    els.fieldShortDescriptionView.classList.toggle("hidden", state.shortDescriptionEditing);
    els.shortDescriptionEdit.classList.toggle("hidden", state.shortDescriptionEditing);
    els.shortDescriptionSave.classList.toggle("hidden", !state.shortDescriptionEditing);

    updateShortDescriptionViewText();
  }

  function initializeShortDescription(value) {
    if (!els.fieldShortDescription) return;
    const normalized = String(value || "").trim();
    els.fieldShortDescription.dataset.savedValue = normalized;
    els.fieldShortDescription.value = normalized;
    setShortDescriptionEditing(false);
  }

  function saveShortDescription() {
    if (!els.fieldShortDescription) return;
    const normalized = String(els.fieldShortDescription.value || "").trim();
    els.fieldShortDescription.dataset.savedValue = normalized;
    setShortDescriptionEditing(false);
    commitEditorToState();
  }

  function updateBggDetailLink(id) {
    if (!els.fieldBggLink) return;
    const gameId = String(id || "").trim();
    if (!/^\d+$/.test(gameId)) {
      els.fieldBggLink.classList.add("hidden");
      els.fieldBggLink.removeAttribute("href");
      return;
    }

    const href = `https://boardgamegeek.com/boardgame/${gameId}`;
    els.fieldBggLink.href = href;
    els.fieldBggLink.title = href;
    els.fieldBggLink.setAttribute("aria-label", `View game ${gameId} on BoardGameGeek`);
    els.fieldBggLink.classList.remove("hidden");
  }

  function populateEditor(id) {
    const rawEntry = state.data.games[id];
    const entry = normalizeEntry(rawEntry, "");

    els.fieldId.value = id;
    els.fieldName.value = entry.name || "";
    updateBggDetailLink(id);
    initializeShortDescription(entry.short_description || "");
    renderSelectedCover(id, entry);

    renderDocList(els.rulebooksList, entry.rulebooks || []);
    renderDocList(els.supplementalList, entry.supplemental_files || []);
    renderDocList(els.crowdfundingList, entry.crowdfunding_links || []);
    refreshDuplicateCrowdfundingUrls();

    for (const platform of PLATFORM_KEYS) {
      const platformEntries = normalizePlatformEntries(entry[platform]);
      renderPlatformList(
        platform,
        platform === "pc"
          ? platformEntries.filter((item) => !isSupportPlatformEntry(item))
          : platform === "support"
            ? [
                ...platformEntries,
                ...normalizePlatformEntries(entry.pc).filter(isSupportPlatformEntry),
              ]
            : platformEntries,
        entry.name
      );
    }
    refreshDuplicatePlatformUrls();

    showEditor(true);
  }

  function collectEditorEntry() {
    const entry = {
      name: String(els.fieldName.value || "").trim(),
      short_description: getSavedShortDescriptionValue(),
      rulebooks: readDocList(els.rulebooksList),
      supplemental_files: readDocList(els.supplementalList),
      crowdfunding_links: readDocList(els.crowdfundingList),
    };

    for (const platform of PLATFORM_KEYS) {
      const platformEntries = readPlatformList(platform);
      if (platformEntries.length > 0) {
        entry[platform] = platformEntries;
      }
    }

    return normalizeEntry(entry, "");
  }

  function commitEditorToState() {
    if (!state.selectedId) return;
    state.data.games[state.selectedId] = collectEditorEntry();
    setDirty(true);
    renderGameList();
  }

  function selectGame(id) {
    state.selectedId = id;
    populateEditor(id);
    refreshForceSearchAvailability();
    renderGameList();
  }

  function createOrOpenById() {
    const raw = String(els.newId.value || "").trim();
    if (!/^\d+$/.test(raw)) {
      alert("BGG id must be numeric.");
      return;
    }

    const id = String(Number(raw));
    if (!state.data.games[id]) {
      state.data.games[id] = normalizeEntry({ name: "" }, "");
      state.addedOrder = state.addedOrder || [];
      state.addedOrder.push(id);
      setDirty(true);
    }

    selectGame(id);
    els.newId.value = "";
  }

  function addMissingDatabaseGames() {
    if (!state.coverArtLoaded) {
      if (els.addMissingGamesStatus) els.addMissingGamesStatus.textContent = "Database is still loading...";
      return;
    }

    const games = state.data.games || {};
    const missingIds = Object.keys(state.coverArtById).filter((id) => !Object.prototype.hasOwnProperty.call(games, id));
    for (const id of missingIds) {
      const databaseGame = state.coverArtById[id] || {};
      games[id] = normalizeEntry({ name: databaseGame.name || "" }, "");
      state.addedOrder = state.addedOrder || [];
      state.addedOrder.push(id);
    }

    if (missingIds.length > 0) {
      setDirty(true);
      renderGameList();
    }
    if (els.addMissingGamesStatus) {
      els.addMissingGamesStatus.textContent = missingIds.length > 0
        ? `Added ${missingIds.length} database game${missingIds.length === 1 ? "" : "s"}.`
        : "No missing database games.";
    }
  }

  async function loadFromDefaultFile(options = {}) {
    const silent = !!options.silent;
    try {
      const resp = await fetch("data/game_metadata_overrides.json", { cache: "no-store" });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const text = await resp.text();
      const data = JSON.parse(text);
      state.data = ensureGamesContainer(data);
      setAddedOrder(text);
      state.selectedId = null;
      state.handle = null;
      setDirty(false);
      showEditor(false);
      refreshForceSearchAvailability();
      renderGameList();
    } catch (err) {
      if (!silent) {
        alert("Could not load data/game_metadata_overrides.json. Use Import JSON instead.");
      }
      console.error(err);
    }
  }

  async function importJsonFile(file) {
    const text = await file.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (err) {
      alert("Invalid JSON file.");
      return;
    }

    state.data = ensureGamesContainer(data);
    setAddedOrder(text);
    state.selectedId = null;
    state.handle = null;
    setDirty(false);
    showEditor(false);
    refreshForceSearchAvailability();
    renderGameList();
  }

  function downloadJson() {
    triggerJsonDownload();
  }

  function setOverridesStatus(message, kind = "") {
    for (const status of [els.overridesStatus, els.boardgameGroupsStatus]) {
      status.textContent = String(message || "");
      status.classList.remove("success", "error");
      if (kind === "success" || kind === "error") {
        status.classList.add(kind);
      }
    }
  }

  function setOverridesDirty(dirty) {
    state.overridesDirty = Boolean(dirty);
    if (state.overridesDirty) {
      setOverridesStatus("Unsaved override changes.", "error");
    } else {
      setOverridesStatus("Overrides loaded.", "success");
    }
  }

  async function loadOverrides() {
    if (state.overridesDirty && !confirm("Discard unsaved custom overrides and boardgame group changes?")) return;
    try {
      const response = await fetch("data/custom_overrides.json", { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      state.overrideData = data && typeof data === "object" ? data : {};
      state.overrideData.boardgame_groups ||= [];
      renderOverridesEditor();
      renderBoardgameGroups();
      state.overridesHandle = null;
      setOverridesDirty(false);
    } catch (error) {
      setOverridesStatus(`Could not load data/custom_overrides.json: ${error.message}`, "error");
    }
  }

  function refreshBoardgameMemberSearch() {
    document.getElementById("boardgame-member-search")?.dispatchEvent(new Event("input"));
  }

  function boardgameMemberReference(member) {
    return member.collectionId
      ? { id: member.id, collectionId: member.collectionId }
      : { id: member.id, name: member.name || "" };
  }

  function sameBoardgameMember(left, right) {
    if (!left || !right || left.id !== right.id) return false;
    return left.collectionId || right.collectionId
      ? left.collectionId === right.collectionId
      : (left.name || "") === (right.name || "");
  }

  function getBoardgameMemberCandidates() {
    const candidates = [...state.collectionGames];
    const databaseIds = new Set(candidates.map(game => String(game.id)));
    for (const [id, entry] of Object.entries(state.data.games || {})) {
      if (databaseIds.has(String(id))) continue;
      candidates.push({
        id: Number(id),
        name: String(entry?.name || "").trim(),
        sidecarOnly: true,
      });
    }
    return candidates;
  }

  function validateBoardgameGroups(groups) {
    if (!Array.isArray(groups)) throw new Error("Boardgame groups must be a list.");
    const ids = new Set();
    for (const group of groups) {
      if (!group.id || ids.has(group.id)) throw new Error("Boardgame group IDs must be unique.");
      ids.add(group.id);
      if (!group.name?.trim()) throw new Error("Every boardgame group needs a name.");
      if (!["system", "family", "series", "sequel"].includes(group.relationship)) {
        throw new Error(`Choose a relationship for ${group.name}.`);
      }
      if (!Array.isArray(group.members) || !group.members.length) {
        throw new Error(`Add at least one member to ${group.name}.`);
      }
      group.members.forEach((member, index) => {
        if (!Number.isInteger(member.id) || member.id <= 0 ||
            (member.collectionId !== undefined && (!Number.isInteger(member.collectionId) || member.collectionId <= 0))) {
          throw new Error(`Invalid member ID in ${group.name}.`);
        }
        if (group.members.slice(0, index).some(other => sameBoardgameMember(member, other))) {
          throw new Error(`Duplicate member in ${group.name}.`);
        }
      });
      if (!group.members.some(member => sameBoardgameMember(member, group.representative))) {
        throw new Error(`Choose a representative from ${group.name}'s members.`);
      }
    }
  }

  function getSelectedBoardgameGroup() {
    return (state.overrideData.boardgame_groups || []).find(group => group.id === state.selectedBoardgameGroupId);
  }

  function renderBoardgameGroupList() {
    const query = normalizeSearchText(els.boardgameGroupSearch.value);
    els.boardgameGroupList.replaceChildren();
    const groups = [...(state.overrideData.boardgame_groups || [])]
      .sort((left, right) => left.name.localeCompare(right.name));
    for (const group of groups) {
      if (query && !normalizeSearchText(`${group.name} ${group.relationship}`).includes(query)) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "boardgame-group-choice";
      button.classList.toggle("active", group.id === state.selectedBoardgameGroupId);
      button.setAttribute("aria-pressed", String(group.id === state.selectedBoardgameGroupId));
      const name = document.createElement("strong");
      name.textContent = group.name || "Untitled group";
      const count = document.createElement("span");
      count.textContent = `${group.members.length} members · ${group.relationship}`;
      button.append(name, count);
      button.addEventListener("click", () => {
        state.selectedBoardgameGroupId = group.id;
        renderBoardgameGroups();
      });
      els.boardgameGroupList.appendChild(button);
    }
    if (!els.boardgameGroupList.children.length) {
      const empty = document.createElement("p");
      empty.textContent = groups.length ? "No matching groups." : "Create your first boardgame group.";
      els.boardgameGroupList.appendChild(empty);
    }
  }

  function renderBoardgameGroups() {
    const groups = state.overrideData.boardgame_groups || [];
    if (!getSelectedBoardgameGroup()) state.selectedBoardgameGroupId = groups[0]?.id || null;
    renderBoardgameGroupList();
    const detail = els.boardgameGroupDetail;
    detail.replaceChildren();
    const group = getSelectedBoardgameGroup();
    if (!group) {
      detail.textContent = "Create a group to start organizing your boardgames.";
      return;
    }

    const fields = document.createElement("div");
    fields.className = "boardgame-group-fields";
    const nameLabel = document.createElement("label");
    nameLabel.textContent = "Group name";
    const name = document.createElement("input");
    name.value = group.name;
    name.id = "boardgame-group-name";
    name.addEventListener("input", () => {
      group.name = name.value;
      setOverridesDirty(true);
      renderBoardgameGroupList();
    });
    nameLabel.appendChild(name);
    const relationshipLabel = document.createElement("label");
    relationshipLabel.textContent = "Relationship";
    const relationship = document.createElement("select");
    relationship.id = "boardgame-group-relationship";
    for (const [value, text] of [
      ["system", "System - interoperable games"],
      ["family", "Family - closely related games"],
      ["series", "Series - shared lineage"],
      ["sequel", "Sequel - follow-up games"],
    ]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = text;
      relationship.appendChild(option);
    }
    relationship.value = group.relationship;
    relationship.addEventListener("change", () => {
      group.relationship = relationship.value;
      setOverridesDirty(true);
      renderBoardgameGroupList();
    });
    relationshipLabel.appendChild(relationship);
    const removeGroup = document.createElement("button");
    removeGroup.type = "button";
    removeGroup.className = "btn danger";
    removeGroup.textContent = "Delete group";
    removeGroup.addEventListener("click", () => {
      if (!confirm(`Delete boardgame group "${group.name}"? Games will not be deleted.`)) return;
      state.overrideData.boardgame_groups = groups.filter(item => item.id !== group.id);
      setOverridesDirty(true);
      renderBoardgameGroups();
    });
    fields.append(nameLabel, relationshipLabel, removeGroup);

    const heading = document.createElement("h3");
    heading.textContent = "Members";
    const help = document.createElement("p");
    help.className = "panel-help";
    help.textContent = "Select one representative for collapsed system and family groups. Removing a member never deletes the game.";
    const members = document.createElement("div");
    members.id = "boardgame-group-members";
    members.className = "boardgame-group-members";
    members.setAttribute("aria-label", "Group members");
    const searchLabel = document.createElement("label");
    searchLabel.textContent = "Add games from your collection";
    const search = document.createElement("input");
    search.type = "search";
    search.id = "boardgame-member-search";
    search.placeholder = "Search by name, BGG ID, or collection ID...";
    searchLabel.appendChild(search);
    const results = document.createElement("div");
    results.id = "boardgame-member-results";
    results.className = "boardgame-member-results";
    results.setAttribute("aria-label", "Collection search results");

    function renderMembers() {
      heading.textContent = `Members (${group.members.length})`;
      members.replaceChildren();
      group.members.forEach((member, index) => {
        const row = document.createElement("div");
        row.className = "boardgame-member-row";
        const choice = document.createElement("label");
        choice.className = "boardgame-representative";
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = "boardgame-representative";
        radio.checked = sameBoardgameMember(member, group.representative);
        const memberLabel = `${member.name}${member.collectionId ? ` copy ${member.collectionId}` : ""}`;
        radio.setAttribute("aria-label", `Use ${memberLabel} as representative`);
        radio.addEventListener("change", () => {
          group.representative = boardgameMemberReference(member);
          setOverridesDirty(true);
        });
        const info = document.createElement("span");
        const title = document.createElement("strong");
        title.textContent = member.name || `BGG ${member.id}`;
        const ids = document.createElement("small");
        ids.textContent = `BGG ${member.id}${member.collectionId ? ` · Copy ${member.collectionId}` : " · Matched by name"}`;
        info.append(title, ids);
        choice.append(radio, info);
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "btn mini ghost";
        remove.textContent = "Remove";
        remove.setAttribute("aria-label", `Remove ${memberLabel} from group`);
        remove.addEventListener("click", () => {
          const wasRepresentative = sameBoardgameMember(member, group.representative);
          group.members.splice(index, 1);
          if (wasRepresentative) {
            group.representative = group.members[0] ? boardgameMemberReference(group.members[0]) : null;
          }
          setOverridesDirty(true);
          renderMembers();
          renderResults();
          renderBoardgameGroupList();
        });
        row.append(choice, remove);
        members.appendChild(row);
      });
      if (!group.members.length) members.textContent = "No members yet. Search below to add games.";
    }

    function isMember(game) {
      return group.members.some(member => {
        if (member.collectionId) return member.collectionId === game.collectionId;
        const alias = (state.overrideData.merged_games || []).find(rule => rule.baseId === member.id);
        return (alias?.id || member.id) === game.id && member.name === game.name;
      });
    }

    function renderResults() {
      results.replaceChildren();
      const query = normalizeSearchText(search.value);
      const message = document.createElement("p");
      message.className = "panel-help";
      results.appendChild(message);
      const candidates = getBoardgameMemberCandidates();
      if (!candidates.length) {
        message.textContent = state.coverArtLoaded
          ? "No games are available. Reload the editor with a local gamecache.sqlite or create a game on the Games tab."
          : "Loading collection...";
        return;
      }
      if (!query) {
        message.textContent = "Search your collection to add members. Exact copies are shown separately.";
        return;
      }
      const matches = candidates.filter(game =>
        normalizeSearchText(`${game.name} ${game.id} ${game.collectionId || ""}`).includes(query) &&
        !isMember(game)
      ).sort((left, right) =>
        left.name.localeCompare(right.name) ||
        (Number(left.collectionId) || 0) - (Number(right.collectionId) || 0)
      );
      message.textContent = matches.length === 0
        ? "No matching games are available to add."
        : matches.length > 40
          ? `${matches.length} matches. Showing the first 40; refine your search for more.`
          : `${matches.length} matching games available to add.`;
      for (const game of matches.slice(0, 40)) {
        const row = document.createElement("div");
        row.className = "boardgame-member-row";
        const info = document.createElement("span");
        const title = document.createElement("strong");
        title.textContent = game.name || `BGG ${game.id}`;
        const ids = document.createElement("small");
        ids.textContent = game.collectionId
          ? `BGG ${game.id} · Copy ${game.collectionId}`
          : `BGG ${game.id} · Sidecar only; collection copy will be resolved after the next database update`;
        info.append(title, ids);
        const add = document.createElement("button");
        add.type = "button";
        add.className = "btn mini";
        add.textContent = "Add";
        add.setAttribute("aria-label", game.collectionId
          ? `Add ${game.name} copy ${game.collectionId}`
          : `Add ${game.name || `BGG ${game.id}`} as a sidecar-only member`);
        add.addEventListener("click", () => {
          const { sidecarOnly: _sidecarOnly, ...member } = game;
          group.members.push(member);
          if (!group.representative) group.representative = boardgameMemberReference(game);
          setOverridesDirty(true);
          renderMembers();
          renderResults();
          renderBoardgameGroupList();
          search.focus();
        });
        row.append(info, add);
        results.appendChild(row);
      }
    }

    search.addEventListener("input", renderResults);
    renderMembers();
    renderResults();
    detail.append(fields, heading, help, members, searchLabel, results);
  }

  function renderOverridesEditor() {
    els.overridesNavigation.innerHTML = "";
    for (const section of OVERRIDE_SECTIONS) {
      const link = document.createElement("a");
      link.className = "override-nav-link";
      link.href = `#override-${section.key}`;
      link.textContent = section.title;
      link.addEventListener("click", (event) => {
        event.preventDefault();
        document.getElementById(`override-${section.key}`)?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
        els.overridesNavigation.querySelectorAll(".active").forEach((item) => item.classList.remove("active"));
        link.classList.add("active");
      });
      els.overridesNavigation.appendChild(link);
    }

    els.overridesEditor.innerHTML = "";
    for (const section of OVERRIDE_SECTIONS) {
      const wrapper = document.createElement("section");
      wrapper.className = "override-section";
      wrapper.id = `override-${section.key}`;
      wrapper.dataset.overrideKey = section.key;
      const head = document.createElement("div");
      head.className = "override-section-head";
      const title = document.createElement("h3");
      title.textContent = section.title;
      const description = document.createElement("p");
      description.className = "override-section-description";
      description.textContent = section.description;
      const add = document.createElement("button");
      add.type = "button";
      add.className = "btn mini";
      add.dataset.action = "add-override";
      add.textContent = "Add";
      const titleGroup = document.createElement("div");
      titleGroup.className = "override-title-group";
      const titleLine = document.createElement("div");
      titleLine.className = "override-title-line";
      titleLine.appendChild(title);
      if (section.key === "unpublished_collection_ids") {
        const unpublishedLink = document.createElement("a");
        unpublishedLink.className = "override-header-link";
        unpublishedLink.href = "https://boardgamegeek.com/boardgame/18291/unpublished-prototype/mygames/collection";
        unpublishedLink.target = "_blank";
        unpublishedLink.rel = "noopener noreferrer";
        unpublishedLink.title = "Open unpublished game on BoardGameGeek";
        unpublishedLink.setAttribute("aria-label", "Open unpublished game on BoardGameGeek");
        const icon = document.createElement("span");
        icon.className = "material-symbols-rounded";
        icon.setAttribute("aria-hidden", "true");
        icon.textContent = "public";
        unpublishedLink.appendChild(icon);
        titleLine.append(unpublishedLink);
      }
      titleGroup.append(titleLine, description);
      head.append(titleGroup, add);
      const columns = document.createElement("div");
      columns.className = `override-columns override-fields-${section.fields.length}`;
      for (const [_key, label] of section.fields) {
        const column = document.createElement("span");
        column.textContent = label;
        columns.appendChild(column);
      }
      columns.appendChild(document.createElement("span"));
      const list = document.createElement("div");
      list.className = "override-list";
      const values = Array.isArray(state.overrideData[section.key]) ? [...state.overrideData[section.key]] : [];
      values.sort((left, right) => {
        const leftName = typeof left === "object"
          ? String(left.customName || left.name || left.baseName || "")
          : "";
        const rightName = typeof right === "object"
          ? String(right.customName || right.name || right.baseName || "")
          : "";
        const nameOrder = leftName.localeCompare(rightName, undefined, { sensitivity: "base" });
        if (nameOrder !== 0) return nameOrder;
        const leftId = typeof left === "object" ? Number(left.id ?? left.gameId ?? left.collectionId) : Number(left);
        const rightId = typeof right === "object" ? Number(right.id ?? right.gameId ?? right.collectionId) : Number(right);
        return leftId - rightId;
      });
      values.forEach((value) => list.appendChild(createOverrideRow(section, value, false)));
      wrapper.append(head, columns, list);
      els.overridesEditor.appendChild(wrapper);
    }
  }

  function getOverrideIdCatalog(section, key) {
    let catalog;
    if (["promos", "not_promos", "base_game_ids"].includes(section.key)) catalog = state.overrideCatalog.expansions;
    else if (section.key === "expansion_mappings" && key === "id") catalog = state.overrideCatalog.expansions;
    else if (section.key === "accessory_mappings" && key === "id") catalog = state.overrideCatalog.accessories;
    else if (section.key === "unpublished_collection_ids" && key === "collectionId") catalog = state.overrideCatalog.collections;
    else catalog = state.overrideCatalog.games;

    const merged = { ...catalog };
    const idField = key === "baseId" ? "baseId" : key === "collectionId" ? "collectionId" : key === "gameId" ? "gameId" : "id";
    const nameField = key === "baseId" ? "baseName" : "customName" === key ? "customName" : "name";
    for (const item of state.overrideData[section.key] || []) {
      if (item && item[idField] !== undefined && item[nameField]) {
        merged[String(item[idField])] = String(item[nameField]);
      }
    }
    return merged;
  }

  function getOverrideNameField(section, key) {
    if (section.key === "digital_implementations") return "Digital Implementations";
    if (section.key === "unpublished_collection_ids" && key === "gameId") return "name";
    if (key === "baseId") return "baseName";
    return "name";
  }

  function getOverrideNameCatalog(section, key) {
    if (["promos", "not_promos", "base_game_ids"].includes(section.key)) return state.overrideCatalog.expansions;
    const idField = key === "baseName"
      ? "baseId"
      : section.key === "unpublished_collection_ids" && key === "name"
        ? "gameId"
        : "id";
    return getOverrideIdCatalog(section, idField);
  }

  function createOverrideRow(section, value = {}, editing = false) {
    if (section.key === "base_game_ids" && (typeof value !== "object" || value === null)) {
      value = { id: value };
    }
    const row = document.createElement("div");
    row.className = `override-row override-fields-${section.fields.length}`;
    row.dataset.overrideKey = section.key;
    row.dataset.editing = editing ? "true" : "false";
    for (const [key, label, type] of section.fields) {
      const field = document.createElement("label");
      const fieldLabel = document.createElement("span");
      fieldLabel.textContent = label;
      const input = document.createElement("input");
      input.type = type === "checkbox" ? "checkbox" : type;
      input.dataset.field = key;
      input.setAttribute("aria-label", label);
      if (type === "checkbox") input.checked = Boolean(value[key]);
      else input.value = value[key] ?? "";
      if (type === "number") {
        const catalog = getOverrideIdCatalog(section, key);
        const datalistId = `override-${section.key}-${key}-ids`;
        let datalist = document.getElementById(datalistId);
        if (!datalist) {
          datalist = document.createElement("datalist");
          datalist.id = datalistId;
          document.body.appendChild(datalist);
        }
        datalist.innerHTML = "";
        for (const [id, name] of Object.entries(catalog)) {
          const option = document.createElement("option");
          option.value = id;
          option.label = name;
          datalist.appendChild(option);
        }
        input.setAttribute("list", datalistId);
        input.addEventListener("input", () => {
          const name = catalog[input.value];
          if (!name) return;
          const nameInput = row.querySelector(`[data-field="${getOverrideNameField(section, key)}"]`);
          if (nameInput && !nameInput.value.trim()) nameInput.value = name;
        });
      } else if (type === "text" && ["name", "baseName"].includes(key)) {
        const catalog = getOverrideNameCatalog(section, key);
        const datalistId = `override-${section.key}-${key}-names`;
        let datalist = document.getElementById(datalistId);
        if (!datalist) {
          datalist = document.createElement("datalist");
          datalist.id = datalistId;
          document.body.appendChild(datalist);
        }
        datalist.innerHTML = "";
        const seenNames = new Set();
        for (const name of Object.values(catalog)) {
          if (seenNames.has(name)) continue;
          seenNames.add(name);
          const option = document.createElement("option");
          option.value = name;
          datalist.appendChild(option);
        }
        input.setAttribute("list", datalistId);
        input.addEventListener("input", () => {
          const match = Object.entries(catalog).find(([_id, name]) => name.toLowerCase() === input.value.trim().toLowerCase());
          if (!match) return;
          const idField = key === "baseName"
            ? "baseId"
            : section.key === "unpublished_collection_ids" && key === "name"
              ? "gameId"
              : "id";
          const idInput = row.querySelector(`[data-field="${idField}"]`);
          if (idInput && !idInput.value.trim()) idInput.value = match[0];
        });
      }
      if (type === "number" && ["id", "baseId", "gameId"].includes(key)) {
        input.classList.add("override-id-input");
      }
      field.append(fieldLabel, input);
      if (type === "number" && ["id", "baseId", "gameId"].includes(key)) {
        const link = document.createElement("a");
        link.className = "override-id-link";
        link.href = getOverrideIdUrl(section, key, input.value);
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = input.value || "-";
        link.title = "Open on BoardGameGeek";
        link.setAttribute("aria-label", `Open BGG ID ${input.value}`);
        field.appendChild(link);
      }
      row.appendChild(field);
    }
    const comment = document.createElement("label");
    comment.className = "override-comment";
    const commentLabel = document.createElement("span");
    commentLabel.textContent = "Comment";
    const commentInput = document.createElement("input");
    commentInput.className = "override-comment-input";
    commentInput.type = "text";
    commentInput.value = value.comment || "";
    commentInput.placeholder = "Comment (optional)";
    commentInput.setAttribute("aria-label", "Comment");
    const commentValue = document.createElement("span");
    commentValue.className = "override-comment-value";
    commentValue.textContent = value.comment || "";
    comment.append(commentLabel, commentInput, commentValue);
    row.appendChild(comment);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn mini danger override-remove";
    remove.dataset.action = "remove-override";
    remove.title = "Remove override";
    remove.setAttribute("aria-label", "Remove override");
    const removeIcon = document.createElement("span");
    removeIcon.className = "material-symbols-rounded";
    removeIcon.setAttribute("aria-hidden", "true");
    removeIcon.textContent = "delete";
    remove.appendChild(removeIcon);
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "btn mini ghost override-edit";
    edit.dataset.action = "edit-override";
    edit.title = "Edit override";
    edit.setAttribute("aria-label", "Edit override");
    const editIcon = document.createElement("span");
    editIcon.className = "material-symbols-rounded";
    editIcon.setAttribute("aria-hidden", "true");
    editIcon.textContent = "edit";
    edit.appendChild(editIcon);

    const save = document.createElement("button");
    save.type = "button";
    save.className = "btn mini override-save";
    save.dataset.action = "save-override";
    save.title = "Save override";
    save.setAttribute("aria-label", "Save override");
    const saveIcon = document.createElement("span");
    saveIcon.className = "material-symbols-rounded";
    saveIcon.setAttribute("aria-hidden", "true");
    saveIcon.textContent = "save";
    save.appendChild(saveIcon);

    const actions = document.createElement("div");
    actions.className = "override-actions";
    actions.append(edit, save, remove);
    row.appendChild(actions);
    setOverrideRowEditing(row, editing);
    return row;
  }

  function getOverrideIdUrl(section, key, value) {
    const resource = section.key === "expansion_mappings" && key === "id"
      ? "boardgameexpansion"
      : "boardgame";
    return `https://boardgamegeek.com/${resource}/${encodeURIComponent(value)}`;
  }

  function setOverrideRowEditing(row, editing) {
    row.dataset.editing = editing ? "true" : "false";
    row.querySelectorAll("input").forEach((input) => {
      input.disabled = !editing;
      if (input.classList.contains("override-id-input")) {
        const link = input.parentElement.querySelector(".override-id-link");
        if (link && input.value) {
          const definition = OVERRIDE_SECTIONS.find((item) => item.key === row.dataset.overrideKey);
          link.href = getOverrideIdUrl(definition, input.dataset.field, input.value);
          link.textContent = input.value;
          link.setAttribute("aria-label", `Open BGG ID ${input.value}`);
        }
      }
    });
    const commentInput = row.querySelector(".override-comment-input");
    const commentValue = row.querySelector(".override-comment-value");
    if (commentInput && commentValue) {
      commentInput.disabled = !editing;
      commentValue.textContent = commentInput.value.trim();
      commentValue.classList.toggle("hidden", editing || !commentInput.value.trim());
    }
    row.querySelector('[data-action="edit-override"]').classList.toggle("hidden", editing);
    row.querySelector('[data-action="save-override"]').classList.toggle("hidden", !editing);
  }

  function collectOverrides() {
    const output = { ...state.overrideData };
    for (const section of OVERRIDE_SECTIONS) {
      const wrapper = els.overridesEditor.querySelector(`[data-override-key="${section.key}"]`);
      if (!wrapper) continue;
      const rows = Array.from(wrapper.querySelectorAll(".override-row"));
      output[section.key] = rows.map((row) => {
        if (section.key === "base_game_ids") {
          const item = { id: Number(row.querySelector('[data-field="id"]').value) };
          const name = row.querySelector('[data-field="name"]')?.value.trim();
          if (name) item.name = name;
          const comment = row.querySelector(".override-comment-input").value.trim();
          if (comment) item.comment = comment;
          return item;
        }
        const value = {};
        for (const [key, _label, type] of section.fields) {
          const input = row.querySelector(`[data-field="${key}"]`);
          if (type === "checkbox") {
            if (input.checked) value[key] = true;
          }
          else if (type === "number") {
            if (input.value.trim()) value[key] = Number(input.value);
          }
          else if (input.value.trim()) value[key] = input.value.trim();
        }
        const comment = row.querySelector(".override-comment-input").value.trim();
        if (comment) value.comment = comment;
        return value;
      });
    }
    return output;
  }

  function getOverridesPayload() {
    try {
      const data = collectOverrides();
      validateBoardgameGroups(data.boardgame_groups || []);
      for (const section of OVERRIDE_SECTIONS) {
        for (const item of data[section.key]) {
          const fields = section.key === "base_game_ids"
            ? [typeof item === "object" ? item.id : item]
            : section.fields
              .filter((field) => field[2] === "number" && field[0] !== "collectionId")
              .map((field) => item[field[0]]);
          if (fields.some((value) => !Number.isInteger(value) || value <= 0)) {
            throw new Error(`Invalid numeric ID in ${section.title}`);
          }
        }
      }
      return `${JSON.stringify(data, null, 2)}\n`;
    } catch (error) {
      setOverridesStatus(error.message, "error");
      return null;
    }
  }

  function downloadOverrides() {
    const payload = getOverridesPayload();
    if (!payload) return;
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "custom_overrides.json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setOverridesDirty(false);
    setOverridesStatus("Download created. Place custom_overrides.json in data/, then resync to update the collection.", "success");
  }

  async function saveOverrides() {
    const payload = getOverridesPayload();
    if (!payload) return;
    if (!window.showSaveFilePicker) {
      downloadOverrides();
      return;
    }

    try {
      if (!state.overridesHandle) {
        state.overridesHandle = await window.showSaveFilePicker({
          suggestedName: "custom_overrides.json",
          types: [{ description: "JSON", accept: { "application/json": [".json"] } }],
        });
      }
      const writable = await state.overridesHandle.createWritable();
      await writable.write(payload);
      await writable.close();
      setOverridesDirty(false);
      setOverridesStatus("Custom overrides saved. Resync Custom Data to update the collection.", "success");
    } catch (error) {
      if (error && error.name === "AbortError") return;
      setOverridesStatus(`Could not save overrides: ${error.message}`, "error");
    }
  }

  async function resyncCustomData() {
    if (state.dirty || state.overridesDirty) {
      setOverridesStatus("Save your JSON changes before resyncing custom data.", "error");
      return;
    }
    els.resyncCustomData.disabled = true;
    els.resyncBoardgameGroups.disabled = true;
    setOverridesStatus("Resyncing custom data into gamecache.sqlite...", "success");
    try {
      const response = await fetch("/api/resync-custom-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error || `HTTP ${response.status}`);
      }
      const summary = payload.summary || {};
      const warningCount = Array.isArray(summary.warnings) ? summary.warnings.length : 0;
      setOverridesStatus(
        `Custom data synced: ${summary.metadata_updated || 0} metadata records, ${summary.boardgame_groups || 0} boardgame groups, ${summary.boardgame_group_memberships || 0} memberships, ${summary.editions_merged || 0} editions merged.${warningCount ? ` Warnings: ${summary.warnings.join("; ")}` : ""}`,
        "success"
      );
    } catch (error) {
      setOverridesStatus(`Could not resync custom data: ${error.message}`, "error");
    } finally {
      els.resyncCustomData.disabled = false;
      els.resyncBoardgameGroups.disabled = false;
    }
  }

  function setEditorTab(tab) {
    const overridesActive = tab === "overrides";
    const groupsActive = tab === "boardgame-groups";
    els.gamesTab.classList.toggle("active", tab === "games");
    els.overridesTab.classList.toggle("active", overridesActive);
    els.boardgameGroupsTab.classList.toggle("active", groupsActive);
    els.gamesTabPanel.classList.toggle("hidden", tab !== "games");
    els.overridesTabPanel.classList.toggle("hidden", !overridesActive);
    els.boardgameGroupsPanel.classList.toggle("hidden", !groupsActive);
  }

  function onOverridesEditorClick(event) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const section = button.closest(".override-section");
    if (!section) return;
    const key = section.dataset.overrideKey;
    const definition = OVERRIDE_SECTIONS.find((item) => item.key === key);
    if (!definition) return;

    if (button.dataset.action === "add-override") {
      section.querySelector(".override-list").appendChild(createOverrideRow(definition, {}, true));
      setOverridesDirty(true);
    } else if (button.dataset.action === "edit-override") {
      setOverrideRowEditing(button.closest(".override-row"), true);
    } else if (button.dataset.action === "save-override") {
      setOverrideRowEditing(button.closest(".override-row"), false);
      setOverridesDirty(true);
    } else if (button.dataset.action === "remove-override") {
      button.closest(".override-row").remove();
      setOverridesDirty(true);
    }
  }

  function exportSortedData() {
    const output = { games: {} };
    const ids = getIdsInIdOrder();
    for (const id of ids) {
      output.games[id] = normalizeEntry(state.data.games[id], "");
    }
    return output;
  }

  async function saveToPickedFile() {
    return saveJsonToFile();
  }

  function buildJsonPayload() {
    const entries = getIdsInIdOrder().map((id) => {
      const key = JSON.stringify(id);
      const valueLines = JSON.stringify(normalizeEntry(state.data.games[id], ""), null, 2).split("\n");
      const value = [
        `    ${key}: ${valueLines[0]}`,
        ...valueLines.slice(1).map((line) => `    ${line}`),
      ].join("\n");
      return value;
    });
    return `{
  "games": {
${entries.join(",\n")}
  }
}\n`;
  }

  function triggerJsonDownload() {
    const payload = buildJsonPayload();
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "game_metadata_overrides.json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    URL.revokeObjectURL(url);
    setDirty(false);
  }

  async function saveJsonToFile() {
    if (!window.showSaveFilePicker) {
      triggerJsonDownload();
      return;
    }

    try {
      if (!state.handle) {
        state.handle = await window.showSaveFilePicker({
          suggestedName: "game_metadata_overrides.json",
          types: [{
            description: "JSON",
            accept: { "application/json": [".json"] },
          }],
        });
      }

      const writable = await state.handle.createWritable();
      const payload = buildJsonPayload();
      await writable.write(payload);
      await writable.close();
      setDirty(false);
    } catch (err) {
      if (err && err.name === "AbortError") return;
      console.error(err);
      triggerJsonDownload();
    }
  }

  function addDocRow(target, entry = {}, options = {}) {
    const editing = options.editing !== false;
    const hasSaved = options.hasSaved === true;
    const isCrowdfunding = target.id === "crowdfunding-list";
    const template = isCrowdfunding ? els.crowdfundingRowTemplate : els.docRowTemplate;
    const row = template.content.firstElementChild.cloneNode(true);
    row.dataset.docKind = isCrowdfunding ? "crowdfunding" : "document";

    if (isCrowdfunding) {
      const sourceSelect = row.querySelector('[data-key="name-select"]');
      const sourceName = entry.site || getCrowdfundingSource(entry.url);
      populateCrowdfundingSourceSelect(sourceSelect, sourceName);
      row.querySelector('[data-key="display-name"]').value = entry.name || "";
      sourceSelect.addEventListener("change", () => updateCrowdfundingSourceIcon(row));
      row.querySelector('[data-key="url"]').addEventListener("input", () => updateCrowdfundingSourceFromUrl(row));
    } else {
      row.querySelector('[data-key="name"]').value = entry.name || "";
    }
    row.querySelector('[data-key="url"]').value = entry.url || "";
    updateCrowdfundingSourceIcon(row);
    if (hasSaved) {
      writeSavedRowPayload(row, readDocRowInputs(row));
    }
    row.dataset.hasSaved = hasSaved ? "true" : "false";
    setRowEditing(row, editing);
    enableRowDragging(row);

    target.appendChild(row);
    return row;
  }

  function getPlatformDefaultEntry(platform = "pc") {
    if (platform === "support") {
      return { name: "Web", url: "", store: "Web", state: "support_app" };
    }
    return { name: "Tabletop Simulator", url: "", store: "Tabletop Simulator", state: "online" };
  }

  function addPlatformRow(platform, entry = {}, options = {}) {
    const target = document.querySelector(`[data-platform-list="${platform}"]`);
    if (!target || !els.platformRowTemplate) return;

    const row = els.platformRowTemplate.content.firstElementChild.cloneNode(true);
    const editing = options.editing !== false;
    const hasSaved = options.hasSaved === true;

    row.dataset.platform = platform;
    populateStoreSelect(row.querySelector('[data-key="store"]'), platform, entry.store || "");
    row.querySelector('[data-key="url"]').value = entry.url || "";
    row.querySelector('[data-key="state"]').value = getPlatformState(entry);
    row.querySelector('[data-key="note"]').value = entry.note || options.defaultNote || "";
    if (hasSaved) {
      writeSavedRowPayload(row, readPlatformRowInputs(row));
    }
    row.dataset.hasSaved = hasSaved ? "true" : "false";
    target.appendChild(row);
    setRowEditing(row, editing);
    enableRowDragging(row);
    updatePlatformRowIcon(row);
    return row;
  }

  function writeSavedRowPayload(row, payload) {
    row.dataset.savedPayload = payload ? JSON.stringify(payload) : "";
  }

  function readSavedRowPayload(row) {
    try {
      return row.dataset.savedPayload ? JSON.parse(row.dataset.savedPayload) : null;
    } catch (_error) {
      return null;
    }
  }

  function readDocRowInputs(row) {
    const nameInput = row.querySelector('[data-key="name"]');
    const sourceSelect = row.querySelector('[data-key="name-select"]');
    const name = row.dataset.docKind === "crowdfunding"
      ? String(row.querySelector('[data-key="display-name"]')?.value || "").trim()
      : String(nameInput?.value || "").trim();
    const url = String(row.querySelector('[data-key="url"]').value || "").trim();
    if (!url) return null;
    const doc = { url };
    if (name) doc.name = name;
    if (row.dataset.docKind === "crowdfunding") {
      const site = String(sourceSelect?.value || "").trim();
      if (site) doc.site = site;
    }
    return doc;
  }

  function readPlatformRowInputs(row) {
    const store = String(row.querySelector('[data-key="store"]').value || "").trim();
    const url = String(row.querySelector('[data-key="url"]').value || "").trim();
    const stateValue = String(row.querySelector('[data-key="state"]').value || "").trim();
    const note = String(row.querySelector('[data-key="note"]').value || "").trim();

    if (!url) return null;

    const entry = {};
    if (store) entry.store = store;
    entry.url = url;
    if (note) entry.note = note;
    if (stateValue === "monthly_subscription") {
      entry.monthly_subscription = true;
    } else if (stateValue === "support_app") {
      entry.support_app = true;
    } else if (stateValue === "wishlisted") {
      entry.wishlisted = true;
    } else if (stateValue === "preordered") {
      entry.preordered = true;
    } else if (stateValue === "online") {
      entry.online = true;
    } else {
      entry.owned = true;
    }
    if (row.dataset.platform === "support") {
      delete entry.owned;
      if (!entry.monthly_subscription && !entry.support_app) {
        entry.support_app = true;
      }
    }
    return entry;
  }

  function updateRowLinkPreview(row) {
    const link = row.querySelector('[data-key="view-link"]');
    const urlInput = row.querySelector('[data-key="url"]');
    if (!link || !urlInput) return;

    const value = normalizeUrl(urlInput.value || "");
    if (!value || row.dataset.editing === "true") {
      link.classList.add("hidden");
      link.removeAttribute("href");
      return;
    }

    link.href = value;
    link.title = value;
    link.setAttribute("aria-label", `Open link: ${value}`);
    link.classList.remove("hidden");
  }

  function getStateLabel(stateValue) {
    const value = String(stateValue || "").trim();
    if (!value) return "Owned";
    if (value === "monthly_subscription") return "Subscribe";
    if (value === "support_app") return "Support App";
    if (value === "wishlisted") return "Wishlisted";
    if (value === "preordered") return "Preordered";
    if (value === "online") return "Online";
    return value;
  }

  function updateDocRowView(row) {
    const nameTarget = row.querySelector('[data-key="view-name"]');
    const urlTarget = row.querySelector('[data-key="view-url"]');
    if (!nameTarget || !urlTarget) return;

    const name = row.dataset.docKind === "crowdfunding"
      ? String(row.querySelector('[data-key="display-name"]')?.value || "").trim()
      : String(row.querySelector('[data-key="name"]').value || "").trim();
    const url = normalizeUrl(row.querySelector('[data-key="url"]').value || "");
    const displayName = String(row.querySelector('[data-key="display-name"]')?.value || "").trim();

    nameTarget.textContent = name || "Document link";
    urlTarget.textContent = url || "No URL";
    const displayNameTarget = row.querySelector('[data-key="view-display-name"]');
    if (displayNameTarget) {
      displayNameTarget.textContent = displayName;
      displayNameTarget.classList.toggle("hidden", row.dataset.docKind !== "crowdfunding" || !displayName);
    }
    const sourceIcon = row.querySelector('[data-key="view-source-icon-image"]');
    const sourceName = String(row.querySelector('[data-key="name-select"]')?.value || "").trim();
    const source = CROWDFUNDING_SOURCES.find((item) => item.value === sourceName);
    if (sourceIcon) {
      sourceIcon.src = source ? getFaviconUrl(source.domain) : "";
      sourceIcon.classList.toggle("hidden", row.dataset.docKind !== "crowdfunding" || !source);
      sourceIcon.alt = source ? `${source.value} icon` : "";
    }
  }

  function updatePlatformRowView(row) {
    const storeTarget = row.querySelector('[data-key="view-store"]');
    const statusTarget = row.querySelector('[data-key="view-status"]');
    const noteTarget = row.querySelector('[data-key="view-note"]');
    const urlTarget = row.querySelector('[data-key="view-url"]');
    if (!storeTarget || !statusTarget || !noteTarget || !urlTarget) return;

    const store = String(row.querySelector('[data-key="store"]').value || "").trim();
    const stateValue = String(row.querySelector('[data-key="state"]').value || "").trim();
    const note = String(row.querySelector('[data-key="note"]').value || "").trim();
    const url = normalizeUrl(row.querySelector('[data-key="url"]').value || "");

    storeTarget.textContent = store || "Unspecified Store";
    statusTarget.textContent = getStateLabel(stateValue);
    noteTarget.textContent = note;
    noteTarget.classList.toggle("hidden", !note);
    urlTarget.textContent = url || "No URL";
  }

  function updateRowViewPreview(row) {
    if (row.classList.contains("doc-row")) {
      updateDocRowView(row);
      return;
    }
    if (row.classList.contains("platform-row")) {
      updatePlatformRowView(row);
    }
  }

  function setRowEditing(row, editing) {
    row.dataset.editing = editing ? "true" : "false";

    const rowView = row.querySelector('[data-key="row-view"]');
    if (rowView) {
      rowView.classList.toggle("hidden", editing);
    }

    row.querySelectorAll("input, select").forEach((input) => {
      input.disabled = !editing;
    });

    row.querySelectorAll('button[data-action="edit-row"]').forEach((button) => {
      button.classList.toggle("hidden", editing);
    });
    row.querySelectorAll('button[data-action="save-row"]').forEach((button) => {
      button.classList.toggle("hidden", !editing);
    });

    updateRowViewPreview(row);
    updateRowLinkPreview(row);
  }

  function moveRow(row, direction) {
    const parent = row && row.parentElement;
    if (!parent) return false;

    if (direction === "up") {
      const previous = row.previousElementSibling;
      if (!previous) return false;
      parent.insertBefore(row, previous);
      return true;
    }

    if (direction === "down") {
      const next = row.nextElementSibling;
      if (!next) return false;
      parent.insertBefore(next, row);
      return true;
    }

    return false;
  }

  function clearDragMarkers() {
    document.querySelectorAll('.doc-row.drop-before, .doc-row.drop-after, .platform-row.drop-before, .platform-row.drop-after').forEach((el) => {
      el.classList.remove("drop-before", "drop-after");
    });
  }

  function enableRowDragging(row) {
    if (!row) return;

    const handles = row.querySelectorAll('[data-action="drag-handle"]');
    if (!handles.length) return;

    row.draggable = false;

    handles.forEach((handle) => {
      handle.draggable = true;

      handle.addEventListener("dragstart", (event) => {
        const sourceRow = handle.closest(".doc-row, .platform-row");
        if (!sourceRow) return;

        state.dragContext = {
          row: sourceRow,
          rowType: sourceRow.classList.contains("doc-row") ? "doc" : "platform",
          parent: sourceRow.parentElement,
        };

        sourceRow.classList.add("is-dragging");
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", "reorder");
        }
      });

      handle.addEventListener("dragend", () => {
        if (state.dragContext && state.dragContext.row) {
          state.dragContext.row.classList.remove("is-dragging");
        }
        state.dragContext = null;
        clearDragMarkers();
      });
    });

    row.addEventListener("dragover", (event) => {
      const drag = state.dragContext;
      if (!drag || drag.row === row) return;

      const sameType = (drag.rowType === "doc" && row.classList.contains("doc-row")) ||
        (drag.rowType === "platform" && row.classList.contains("platform-row"));
      if (!sameType || drag.parent !== row.parentElement) return;

      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = "move";
      }

      clearDragMarkers();
      const rect = row.getBoundingClientRect();
      const insertAfter = (event.clientY - rect.top) > rect.height / 2;
      row.classList.add(insertAfter ? "drop-after" : "drop-before");
    });

    row.addEventListener("dragleave", (event) => {
      if (!row.contains(event.relatedTarget)) {
        row.classList.remove("drop-before", "drop-after");
      }
    });

    row.addEventListener("drop", (event) => {
      const drag = state.dragContext;
      if (!drag || drag.row === row) return;

      const sameType = (drag.rowType === "doc" && row.classList.contains("doc-row")) ||
        (drag.rowType === "platform" && row.classList.contains("platform-row"));
      if (!sameType || drag.parent !== row.parentElement) return;

      event.preventDefault();

      const rect = row.getBoundingClientRect();
      const insertAfter = (event.clientY - rect.top) > rect.height / 2;
      if (insertAfter) {
        row.insertAdjacentElement("afterend", drag.row);
      } else {
        row.insertAdjacentElement("beforebegin", drag.row);
      }

      drag.row.classList.remove("is-dragging");
      state.dragContext = null;
      clearDragMarkers();
      commitEditorToState();
    });
  }

  function onDocListClick(event) {
    const btn = event.target.closest("button[data-action]");
    if (!btn) return;

    const row = btn.closest(".doc-row");
    if (!row) return;
    const action = btn.dataset.action;

    if (action === "move-up" || action === "move-down") {
      const moved = moveRow(row, action === "move-up" ? "up" : "down");
      if (moved) {
        refreshDuplicatePlatformUrls();
        commitEditorToState();
      }
      return;
    }

    if (action === "remove") {
      row.remove();
      refreshDuplicatePlatformUrls();
      refreshDuplicateCrowdfundingUrls();
      commitEditorToState();
      return;
    }

    if (action === "swap-fields" && row.dataset.docKind === "crowdfunding") {
      const displayNameInput = row.querySelector('[data-key="display-name"]');
      const urlInput = row.querySelector('[data-key="url"]');
      if (displayNameInput && urlInput) {
        const tmp = displayNameInput.value;
        displayNameInput.value = urlInput.value;
        urlInput.value = tmp;
        updateCrowdfundingSourceFromUrl(row);
        refreshDuplicateCrowdfundingUrls();
        updateRowViewPreview(row);
      }
      return;
    }

    if (action === "edit-row") {
      setRowEditing(row, true);
      return;
    }

    if (action === "save-row") {
      if (row.dataset.docKind === "crowdfunding") {
        const urlInput = row.querySelector('[data-key="url"]');
        if (!urlInput || !isValidUrl(urlInput.value.trim())) {
          refreshDuplicateCrowdfundingUrls();
          alert("Crowdfunding rows need a valid URL before saving.");
          return;
        }
        urlInput.value = cleanCrowdfundingUrl(urlInput.value);
        updateCrowdfundingSourceFromUrl(row);
        refreshDuplicateCrowdfundingUrls();
        if (row.classList.contains("duplicate-url")) {
          alert("This crowdfunding URL is already used for this game.");
          return;
        }
      }
      const payload = readDocRowInputs(row);
      if (!payload) {
        alert("Document rows need a URL before saving.");
        return;
      }
      writeSavedRowPayload(row, payload);
      row.dataset.hasSaved = "true";
      setRowEditing(row, false);
      commitEditorToState();
    }
  }

  function onPlatformListClick(event) {
    const btn = event.target.closest("button[data-action]");
    if (!btn) return;

    const row = btn.closest(".platform-row");
    if (!row) return;
    const action = btn.dataset.action;

    if (action === "move-up" || action === "move-down") {
      const moved = moveRow(row, action === "move-up" ? "up" : "down");
      if (moved) {
        commitEditorToState();
      }
      return;
    }

    if (action === "remove") {
      row.remove();
      commitEditorToState();
      return;
    }

    if (action === "edit-row") {
      setRowEditing(row, true);
      return;
    }

    if (action === "swap-fields") {
      const noteInput = row.querySelector('[data-key="note"]');
      const urlInput = row.querySelector('[data-key="url"]');
      if (noteInput && urlInput) {
        const tmp = noteInput.value;
        noteInput.value = urlInput.value;
        urlInput.value = tmp;
        refreshDuplicatePlatformUrls();
      }
      return;
    }

    if (action === "save-row") {
      const payload = readPlatformRowInputs(row);
      if (!payload) {
        alert("Platform rows need a URL before saving.");
        return;
      }
      writeSavedRowPayload(row, payload);
      row.dataset.hasSaved = "true";
      setRowEditing(row, false);
      updatePlatformRowIcon(row);
      refreshDuplicatePlatformUrls();
      commitEditorToState();
    }
  }

  function onFormInput(event) {
    if (!state.selectedId) return;

    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement)) {
      return;
    }

    if (target === els.fieldShortDescription) {
      return;
    }

    const docRow = target.closest(".doc-row");
    const platformRow = target.closest(".platform-row");

    if (docRow || platformRow) {
      if (platformRow && (target.matches('[data-key="store"]') || target.matches('[data-key="url"]'))) {
        updatePlatformRowIcon(platformRow);
      }
      if (platformRow) refreshDuplicatePlatformUrls();
      if (docRow?.dataset.docKind === "crowdfunding") refreshDuplicateCrowdfundingUrls();
      updateRowViewPreview(docRow || platformRow);
      updateRowLinkPreview(docRow || platformRow);
      return;
    }

    commitEditorToState();
  }

  function onListClick(event) {
    const item = event.target.closest(".game-item");
    if (!item) return;
    selectGame(item.dataset.id);
  }

  function deleteSelectedGame() {
    if (!state.selectedId) return;
    const id = state.selectedId;
    if (!confirm(`Delete entry ${id}?`)) return;

    delete state.data.games[id];
    state.addedOrder = (state.addedOrder || []).filter((addedId) => addedId !== id);
    state.selectedId = null;
    showEditor(false);
    setDirty(true);
    refreshForceSearchAvailability();
    renderGameList();
  }

  function setForceSearchStatus(message, kind = "") {
    if (!els.forceSearchStatus) return;
    els.forceSearchStatus.textContent = String(message || "");
    els.forceSearchStatus.classList.remove("success", "error");
    if (kind === "success" || kind === "error") {
      els.forceSearchStatus.classList.add(kind);
    }
  }

  function setForceSearchBusy(busy) {
    state.forceSearchInFlight = !!busy;
    if (els.forceSearchDigital) {
      els.forceSearchDigital.disabled = state.forceSearchInFlight || !state.selectedId;
      if (state.forceSearchInFlight) {
        els.forceSearchDigital.textContent = "Searching...";
      } else {
        els.forceSearchDigital.textContent = "Force Digital Search (All Sources)";
      }
    }
  }

  function refreshForceSearchAvailability() {
    if (!els.forceSearchDigital) return;
    if (state.forceSearchInFlight) return;
    els.forceSearchDigital.disabled = !state.selectedId;
  }

  async function forceSearchDigitalImplementations() {
    if (!state.selectedId || state.forceSearchInFlight) return;

    commitEditorToState();
    const gameId = String(state.selectedId || "").trim();
    const beforeEntry = normalizeEntry(state.data.games[gameId], "");
    const beforeSerialized = JSON.stringify(beforeEntry);

    setForceSearchBusy(true);
    setForceSearchStatus("Searching all digital sources for this game...");

    try {
      const response = await fetch("/api/force-digital-search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
        },
        body: JSON.stringify({
          game_id: gameId,
          entry: beforeEntry,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.ok !== true) {
        const detail = String((payload && payload.error) || `HTTP ${response.status}`);
        throw new Error(detail);
      }

      const mergedEntry = normalizeEntry(payload.entry || {}, beforeEntry.name || "");
      state.data.games[gameId] = mergedEntry;
      const afterSerialized = JSON.stringify(mergedEntry);
      if (beforeSerialized !== afterSerialized) {
        setDirty(true);
      }

      populateEditor(gameId);
      renderGameList();

      const addedCount = Number((payload.summary && payload.summary.added_urls_count) || 0);
      const sourceErrors = payload.summary && payload.summary.source_errors ? payload.summary.source_errors : {};
      const errorCount = Object.keys(sourceErrors || {}).length;
      if (addedCount > 0) {
        const suffix = errorCount > 0 ? ` (${errorCount} source timeout/error)` : "";
        setForceSearchStatus(`Added ${addedCount} link${addedCount === 1 ? "" : "s"}${suffix}.`, "success");
      } else {
        const suffix = errorCount > 0 ? ` (${errorCount} source timeout/error)` : "";
        setForceSearchStatus(`No new links found${suffix}.`);
      }
    } catch (error) {
      console.error(error);
      const message = String(error && error.message ? error.message : "Unknown error");
      setForceSearchStatus(`Search failed: ${message}`, "error");
      if (message.includes("Failed to fetch") || message.includes("404")) {
        alert(
          "Force search API is unavailable. Start the editor using:\n\n" +
          "python scripts/sidecar_editor_server.py --port 8000\n\n" +
          "Then open http://localhost:8000/sidecar-editor.html"
        );
      }
    } finally {
      setForceSearchBusy(false);
    }
  }

  function bindEvents() {
    els.loadDefault.addEventListener("click", () => loadFromDefaultFile());

    els.fileInput.addEventListener("change", async (event) => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      await importJsonFile(file);
      event.target.value = "";
    });

    els.downloadJson.addEventListener("click", downloadJson);
    els.savePickedFile.addEventListener("click", saveToPickedFile);
    els.createGame.addEventListener("click", createOrOpenById);
    if (els.addMissingGames) {
      els.addMissingGames.addEventListener("click", addMissingDatabaseGames);
    }
    els.search.addEventListener("input", renderGameList);
    if (els.sortGames) {
      els.sortGames.addEventListener("change", () => {
        state.sortMode = els.sortGames.value === "last-added" ? "last-added" : "name";
        renderGameList();
      });
    }
    if (els.storeFilter) {
      els.storeFilter.addEventListener("change", () => {
        syncSelectedStoreFiltersFromUI();
        renderGameList();
      });
    }
    if (els.clearStoreFilter) {
      els.clearStoreFilter.addEventListener("click", () => {
        state.selectedStoreFilters = new Set();
        if (els.storeFilter) {
          Array.from(els.storeFilter.options).forEach((option) => {
            option.selected = false;
          });
        }
        renderGameList();
      });
    }
    els.gameList.addEventListener("click", onListClick);
    els.deleteGame.addEventListener("click", deleteSelectedGame);
    if (els.forceSearchDigital) {
      els.forceSearchDigital.addEventListener("click", forceSearchDigitalImplementations);
    }

    els.addRulebook.addEventListener("click", () => {
      addDocRow(els.rulebooksList, {}, { editing: true, hasSaved: false });
    });

    if (els.shortDescriptionEdit) {
      els.shortDescriptionEdit.addEventListener("click", () => {
        setShortDescriptionEditing(true);
        if (els.fieldShortDescription) {
          els.fieldShortDescription.focus();
          els.fieldShortDescription.select();
        }
      });
    }

    if (els.shortDescriptionSave) {
      els.shortDescriptionSave.addEventListener("click", saveShortDescription);
    }

    els.addSupplemental.addEventListener("click", () => {
      addDocRow(els.supplementalList, {}, { editing: true, hasSaved: false });
    });

    els.addCrowdfunding.addEventListener("click", () => {
      const gameName = String(els.fieldName.value || "").trim();
      addDocRow(els.crowdfundingList, { name: gameName }, { editing: true, hasSaved: false });
      refreshDuplicateCrowdfundingUrls();
    });

    document.querySelectorAll('.collapsible-section > summary button').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.preventDefault();
        const card = button.closest(".collapsible-section");
        if (card instanceof HTMLDetailsElement) {
          card.open = true;
        }
      }, true);
    });

    document.querySelectorAll('button[data-action="add-platform-entry"]').forEach((button) => {
      button.addEventListener('click', () => {
        const gameName = state.selectedId && state.data.games[state.selectedId]
          ? String(state.data.games[state.selectedId].name || '').trim()
          : '';
        addPlatformRow(button.dataset.platform, getPlatformDefaultEntry(button.dataset.platform), { editing: true, hasSaved: false, defaultNote: gameName });
      });
    });

    els.rulebooksList.addEventListener("click", onDocListClick);
    els.supplementalList.addEventListener("click", onDocListClick);
    els.crowdfundingList.addEventListener("click", onDocListClick);
    document.querySelectorAll('[data-platform-list]').forEach((target) => {
      target.addEventListener('click', onPlatformListClick);
    });
    els.editorForm.addEventListener("input", onFormInput);
    els.editorForm.addEventListener("change", onFormInput);

    els.gamesTab.addEventListener("click", () => setEditorTab("games"));
    els.overridesTab.addEventListener("click", () => setEditorTab("overrides"));
    els.boardgameGroupsTab.addEventListener("click", () => setEditorTab("boardgame-groups"));
    els.boardgameGroupSearch.addEventListener("input", renderBoardgameGroupList);
    document.getElementById("create-boardgame-group").addEventListener("click", () => {
      if (!Array.isArray(state.overrideData.boardgame_groups)) {
        setOverridesStatus("Load custom overrides before creating a boardgame group.", "error");
        return;
      }
      const group = {
        id: crypto.randomUUID(),
        name: "",
        relationship: "system",
        members: [],
        representative: null,
      };
      state.overrideData.boardgame_groups.push(group);
      state.selectedBoardgameGroupId = group.id;
      els.boardgameGroupSearch.value = "";
      setOverridesDirty(true);
      renderBoardgameGroups();
      document.getElementById("boardgame-group-name").focus();
    });
    document.getElementById("save-boardgame-groups").addEventListener("click", saveOverrides);
    document.getElementById("reload-boardgame-groups").addEventListener("click", loadOverrides);
    document.getElementById("download-boardgame-groups").addEventListener("click", downloadOverrides);
    els.resyncBoardgameGroups.addEventListener("click", resyncCustomData);
    els.reloadOverrides.addEventListener("click", loadOverrides);
    els.resyncCustomData.addEventListener("click", resyncCustomData);
    els.saveOverrides.addEventListener("click", saveOverrides);
    els.downloadOverrides.addEventListener("click", downloadOverrides);
    els.overridesEditor.addEventListener("click", onOverridesEditorClick);
    els.overridesEditor.addEventListener("input", () => setOverridesDirty(true));

    window.addEventListener("beforeunload", (event) => {
      if (!state.dirty && !state.overridesDirty) return;
      event.preventDefault();
      event.returnValue = "";
    });
  }

  async function init() {
    state.data = { games: {} };
    setDirty(false);
    bindEvents();
    showEditor(false);
    renderGameList();
    setForceSearchBusy(false);
    refreshForceSearchAvailability();
    await loadFromDefaultFile({ silent: true });
    await loadOverrides();
    if (Object.keys(state.overrideData).length > 0) {
      renderOverridesEditor();
    }
    loadCoverArtIndexFromSqlite();
  }

  init();
})();
