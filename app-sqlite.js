// Configuration loaded from HTML data attributes
const CONFIG = (() => {
  return {
    GAMES_PER_PAGE: 60,
    MAX_DESCRIPTION_LENGTH: 400,
    GAUGE_RADIUS: 10,
    COMPLEXITY_THRESHOLDS: [1.5, 2.5, 3.5, 4.5],
    COMPLEXITY_NAMES: ['Light', 'Light Medium', 'Medium', 'Medium Heavy', 'Heavy'],
    PLAYING_TIMES: ['< 30min', '30min - 1h', '1-2h', '2-3h', '3-4h', '> 4h'],
    WISHLIST_NAMES: ['Must Have', 'Love to Have', 'Like to Have', 'Thinking About It', 'Don\'t Buy', 'Own', 'PreOrdered'],
    SORT_OPTIONS: [
      { value: 'name', text: 'Name (A-Z)' },
      { value: 'rank', text: 'BGG Rank' },
      { value: 'rating', text: 'Rating' },
      { value: 'numowned', text: 'Most Owned' },
      { value: 'numrated', text: 'Most Rated' },
      { value: 'lastmod', text: 'Last Modified' }
    ]
  };
})();

// Legacy constants for compatibility
let GAMES_PER_PAGE = CONFIG.GAMES_PER_PAGE;
const MAX_DESCRIPTION_LENGTH = CONFIG.MAX_DESCRIPTION_LENGTH;
const GAUGE_RADIUS = CONFIG.GAUGE_RADIUS;

// Expansions shown in a game's details before the "show all" toggle kicks in
const VISIBLE_EXPANSIONS = 9;

const NO_IMAGE_AVAILABLE = 'https://cf.geekdo-images.com/zxVVmggfpHJpmnJY9j-k1w__original/img/eBeOyAv08r-qFkQmVKhtBg_netU=/0x0/filters:format(jpeg)/pic1657689.jpg'

// Global state
let db = null;
let allGames = [];
let filteredGames = [];
let currentPage = 1;
let hoverWrapper;
let imgPopup;
let lastRunDate = null;
let overflowGroupCounter = 0;
const expandedBoardgameGroups = new Set();
const boardgameGroupsByCollection = new Map();

const DIGITAL_PLATFORMS = ['android', 'ios', 'pc'];
const STATUS_LABELS = {
  unowned: 'Digital Only',
};

const GLOBE_ICON_URL = `data:image/svg+xml;utf8,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><defs><radialGradient id='o' cx='35%' cy='30%' r='70%'><stop offset='0%' stop-color='#8fe3ff'/><stop offset='100%' stop-color='#1e88e5'/></radialGradient></defs><circle cx='32' cy='32' r='30' fill='url(#o)'/><path fill='#43a047' d='M14 22c5-7 12-10 18-10 2 3 4 5 7 6 3 1 8 1 11 4 2 2 1 5-1 7-2 2-5 2-7 5-1 2 0 4-2 6-3 2-7 0-10-2-3-2-4-6-8-7-4-1-8 2-10-1-2-3 0-6 2-8z'/><path fill='#66bb6a' d='M21 46c3 2 7 5 12 5 6 0 11-3 15-7-1-2-2-5-5-6-4-1-7 2-10 3-5 2-8 1-12-2-3-2-6-1-8 1 1 2 4 4 8 6z'/><circle cx='22' cy='20' r='3' fill='#81c784'/></svg>"
)}`;

function formatStatusLabel(status) {
  return STATUS_LABELS[status] || status;
}

// Utility functions
function showError(message) {
  const container = document.getElementById('hits');
  const template = document.getElementById('error-template');
  const clone = template.content.cloneNode(true);
  clone.querySelector('.error-message').textContent = message;
  container.innerHTML = '';
  container.appendChild(clone);
}

function createElement(tag, attributes = {}, textContent = '') {
  const element = document.createElement(tag);
  Object.entries(attributes).forEach(([key, value]) => {
    if (key === 'className') {
      element.className = value;
    } else {
      element.setAttribute(key, value);
    }
  });
  if (textContent) element.textContent = textContent;
  return element;
}

function createTagChipsContainer(chips) {
  if (!chips || chips.length === 0) return '';
  const template = document.getElementById('tag-chips-container-template');
  const clone = template.content.cloneNode(true);
  const container = clone.querySelector('.tag-chips');
  container.innerHTML = chips;
  return container.outerHTML;
}

function normalizeDigitalUrl(url) {
  const trimmed = String(url || '').trim();
  if (!trimmed) return '';

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  if (/^www\./i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  return trimmed;
}

function normalizeStoreKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function getFaviconUrl(domain) {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
}

const CROWDFUNDING_SOURCES = [
  { value: 'Gamefound', domain: 'gamefound.com' },
  { value: 'Kickstarter', domain: 'kickstarter.com' },
  { value: 'BackerKit', domain: 'backerkit.com' },
  { value: 'GMT P500', domain: 'gmtgames.com' },
  { value: 'Indiegogo', domain: 'indiegogo.com' },
  { value: 'Game On Tabletop', domain: 'gameontabletop.com' },
  { value: 'Verkami', domain: 'verkami.com' },
  { value: 'Spieleschmiede', domain: 'spieleschmiede.com' },
  { value: 'Wspieram', domain: 'wspieram.to' },
  { value: 'Ulule', domain: 'ulule.com' },
  { value: 'Giochistarter', domain: 'giochistarter.it' },
  { value: 'Zeczec', domain: 'zeczec.com' },
  { value: 'Modian', domain: 'modian.com' },
  { value: 'Catarse', domain: 'catarse.me' },
  { value: 'Tumblbug', domain: 'tumblbug.com' },
];

function getCrowdfundingSourceMeta(source, url) {
  const sourceKey = normalizeStoreKey(source);
  const matchedSource = CROWDFUNDING_SOURCES.find((item) => normalizeStoreKey(item.value) === sourceKey);
  if (matchedSource) {
    return {
      title: matchedSource.value,
      iconUrl: getFaviconUrl(matchedSource.domain),
      label: matchedSource.value.slice(0, 4).toUpperCase()
    };
  }

  try {
    const hostname = new URL(normalizeDigitalUrl(url)).hostname;
    if (hostname) {
      return {
        title: source || hostname,
        iconUrl: getFaviconUrl(hostname),
        label: String(source || hostname).slice(0, 4).toUpperCase()
      };
    }
  } catch (_error) {
    // Use the text fallback for malformed URLs.
  }

  return source ? { title: source, label: source.slice(0, 4).toUpperCase() } : null;
}

function detectStoreKeyFromUrl(url) {
  const normalizedUrl = normalizeDigitalUrl(url);
  if (!normalizedUrl) return '';

  try {
    const parsedUrl = new URL(normalizedUrl);
    const host = parsedUrl.hostname.toLowerCase();
    const path = parsedUrl.pathname.toLowerCase();
    const fullUrl = normalizedUrl.toLowerCase();

    // Detect Tabletop Simulator first so Steam-hosted TTS URLs don't resolve as generic Steam.
    if (
      host.includes('tabletopsimulator.com') ||
      fullUrl.includes('tabletopsimulator') ||
      path.includes('/app/286160')
    ) return 'tabletop simulator';

    if (host.includes('tabletopia.com')) return 'tabletopia';
    if (host.includes('yucata.de')) return 'yucata';
    if (host.includes('vassalengine.org')) return 'vassal';
    if (host.includes('brettspielwelt.de')) return 'brettspielwelt';
    if (host.includes('boardspace.net')) return 'boardspace';
    if (host.includes('dized.com')) return 'dized';
    if (host.includes('rulepop.com')) return 'rulepop';
    if (host.includes('fortellergames.com') || host.includes('forteller.gg')) return 'forteller narratives';

    if (host.includes('boardgamearena')) return 'board game arena';
    if (host.includes('steampowered') || host.includes('steamcommunity')) return 'steam';
    if (host.includes('epicgames')) return 'epic';
    if (host.includes('gog.com')) return 'gog';
    if (host.includes('itch.io')) return 'itch io';
    if (host.includes('tabletop-simulator')) return 'tabletop simulator';
    if (host.includes('play.google.com')) return 'play store';
    if (host.includes('apps.apple.com')) return 'app store';
    if (host.includes('microsoft.com') || host.includes('xbox.com')) return 'microsoft store';
    if (host.includes('humblebundle')) return 'humble';
    if (host.includes('amazon.')) return 'amazon';
    if (host.includes('boardgamegeek.com')) return 'bgg';
  } catch (_error) {
    // Ignore invalid URL parse errors and fall through.
  }

  return '';
}

function getDigitalStoreMeta(store, url, platform) {
  const storeKey = normalizeStoreKey(store) || detectStoreKeyFromUrl(url);
  if (!storeKey) return null;

  const knownStores = {
    'board game arena': { label: 'BGA', title: 'Board Game Arena', iconUrl: 'https://boardgamearena.com/favicon.ico' },
    'bga': { label: 'BGA', title: 'Board Game Arena', iconUrl: 'https://boardgamearena.com/favicon.ico' },
    'steam': { label: 'STEAM', title: 'Steam', iconUrl: getFaviconUrl('store.steampowered.com') },
    'epic': { label: 'EPIC', title: 'Epic Games', iconUrl: getFaviconUrl('www.epicgames.com') },
    'epic games': { label: 'EPIC', title: 'Epic Games', iconUrl: getFaviconUrl('www.epicgames.com') },
    'gog': { label: 'GOG', title: 'GOG', iconUrl: getFaviconUrl('www.gog.com') },
    'itch io': { label: 'ITCH', title: 'itch.io', iconUrl: getFaviconUrl('itch.io') },
    'itchio': { label: 'ITCH', title: 'itch.io', iconUrl: getFaviconUrl('itch.io') },
    'tabletop simulator': { label: 'TTS', title: 'Tabletop Simulator', iconUrl: 'https://cdn2.steamgriddb.com/icon/68230fb510baa246a67bf901c7f895ea/32/256x256.png' },
    'table top simulator': { label: 'TTS', title: 'Tabletop Simulator', iconUrl: 'https://cdn2.steamgriddb.com/icon/68230fb510baa246a67bf901c7f895ea/32/256x256.png' },
    'tts': { label: 'TTS', title: 'Tabletop Simulator', iconUrl: 'https://cdn2.steamgriddb.com/icon/68230fb510baa246a67bf901c7f895ea/32/256x256.png' },
    'tabletopia': { label: 'TTOP', title: 'Tabletopia', iconUrl: 'https://tabletopia.com/favicon.ico' },
    'yucata': { label: 'YUC', title: 'Yucata', iconUrl: 'https://www.yucata.de/favicon.ico' },
    'yucata de': { label: 'YUC', title: 'Yucata', iconUrl: 'https://www.yucata.de/favicon.ico' },
    'vassal': { label: 'VAS', title: 'VASSAL', iconUrl: 'https://vassalengine.org/favicon.ico' },
    'brettspielwelt': { label: 'BSW', title: 'BrettspielWelt', iconUrl: 'https://www.brettspielwelt.de/favicon.ico' },
    'boardspace': { label: 'BSP', title: 'Boardspace', iconUrl: 'https://boardspace.net/favicon.ico' },
    'dized': { label: 'DIZED', title: 'Dized', iconUrl: 'https://app.dized.com/favicon.ico' },
    'rulepop': { label: 'RP', title: 'Rulepop', iconUrl: 'https://rulepop.com/media/meta/favicon-32.png' },
    'forteller narratives': { label: 'FORT', title: 'Forteller Narratives', iconUrl: 'https://fortellergames.com/cdn/shop/files/favicon.svg?crop=center&height=32&v=1687927219&width=32', bgColor: '#5b2aa6' },
    'forteller': { label: 'FORT', title: 'Forteller Narratives', iconUrl: 'https://fortellergames.com/cdn/shop/files/favicon.svg?crop=center&height=32&v=1687927219&width=32', bgColor: '#5b2aa6' },
    'play store': { label: 'PLAY', title: 'Google Play', iconUrl: getFaviconUrl('play.google.com') },
    'google play': { label: 'PLAY', title: 'Google Play', iconUrl: getFaviconUrl('play.google.com') },
    'app store': { label: 'APPLE', title: 'App Store', iconUrl: getFaviconUrl('apps.apple.com') },
    'microsoft store': { label: 'MS', title: 'Microsoft Store', iconUrl: getFaviconUrl('www.microsoft.com') },
    'humble': { label: 'HUMBLE', title: 'Humble', iconUrl: 'https://cdn.simpleicons.org/humblebundle' },
    'amazon': { label: 'AMZ', title: 'Amazon', iconUrl: getFaviconUrl('www.amazon.com') },
    'ea app': { label: 'EA', title: 'EA app', iconUrl: getFaviconUrl('www.ea.com') },
    'ubisoft connect': { label: 'UBI', title: 'Ubisoft Connect', iconUrl: getFaviconUrl('www.ubisoft.com') },
    'bgg': { label: 'BGG', title: 'BoardGameGeek', iconUrl: 'https://cdn.simpleicons.org/boardgamegeek' },
    'web': { label: 'WEB', title: 'Web', iconUrl: GLOBE_ICON_URL },
  };

  if (storeKey && knownStores[storeKey]) {
    return knownStores[storeKey];
  }

  if (storeKey) {
    const compact = storeKey
      .split(' ')
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .slice(0, 4)
      .toUpperCase() || 'D';
    return {
      label: compact,
      title: String(store || storeKey).trim(),
      icon: platform === 'android' ? 'android' : platform === 'ios' ? 'phone_iphone' : 'desktop_windows',
    };
  }
}

function normalizeDigitalPlatformEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;

  const store = String(
    entry.store ||
    entry.service ||
    entry.name ||
    entry.label ||
    ''
  ).trim();
  const url = normalizeDigitalUrl(entry.url || '');

  // URL is required for digital implementations.
  if (!url) return null;

  const normalized = {};
  if (store) normalized.store = store;
  if (url) normalized.url = url;

  const note = String(entry.note || entry.description || '').trim();
  if (note) normalized.note = note;

  ['owned', 'online', 'wishlisted', 'preordered', 'monthly_subscription'].forEach((flag) => {
    if (Boolean(entry[flag])) {
      normalized[flag] = true;
    }
  });

  if (Boolean(entry.support_app) || entry.state === 'support_app') {
    normalized.support_app = true;
  }
  if (Boolean(entry.monthly_subscription) || entry.state === 'monthly_subscription' || entry.state === 'subscription') {
    normalized.monthly_subscription = true;
  }

  const storeKey = normalizeStoreKey(store);
  const normalizedUrl = normalizeDigitalUrl(url).toLowerCase();
  const isYucata = storeKey === 'yucata' || storeKey === 'yucata de' || normalizedUrl.includes('yucata.de');
  const isVassal = storeKey === 'vassal' || normalizedUrl.includes('vassalengine.org');
  const isBrettspielwelt = storeKey === 'brettspielwelt' || normalizedUrl.includes('brettspielwelt.de');
  const isBoardspace = storeKey === 'boardspace' || normalizedUrl.includes('boardspace.net');
  const isBga = storeKey === 'bga' || storeKey === 'board game arena' || normalizedUrl.includes('boardgamearena.com');

  if (Boolean(entry.online) || entry.state === 'online' || isYucata || isVassal || isBrettspielwelt || isBoardspace || isBga) {
    normalized.online = true;
  }

  if (normalized.online === true && normalized.owned === true) {
    delete normalized.owned;
  }

  return Object.keys(normalized).length > 0 ? normalized : null;
}

function normalizeDigitalPlatformEntries(rawValue) {
  const items = Array.isArray(rawValue) ? rawValue : (rawValue && typeof rawValue === 'object' ? [rawValue] : []);
  return items
    .map(normalizeDigitalPlatformEntry)
    .filter(Boolean);
}

function isSupportClientEntry(entry) {
  if (!entry || typeof entry !== 'object') return false;
  const storeKey = normalizeStoreKey(entry.store || '');
  return Boolean(entry.support_app || entry.supportApp) ||
    entry.state === 'support_app' ||
    storeKey === 'web' ||
    storeKey === 'dized' ||
    storeKey === 'rulepop' ||
    storeKey === 'forteller' ||
    storeKey === 'forteller narratives';
}

function readDigitalEntry(game) {
  const saved = game && game.digital_versions && typeof game.digital_versions === 'object'
    ? game.digital_versions
    : {};
  const fallbackName = String((game && game.name) || '').trim();
  const entry = {
    name: String(saved.name || fallbackName || '').trim(),
    short_description: String(saved.short_description || '').trim(),
    platforms: {},
    crowdfunding_links: Array.isArray(saved.crowdfunding_links) ? saved.crowdfunding_links : []
  };

  DIGITAL_PLATFORMS.forEach((platform) => {
    entry.platforms[platform] = normalizeDigitalPlatformEntries(saved[platform]);
  });
  entry.platforms.support = normalizeDigitalPlatformEntries(saved.support);

  return entry;
}

function renderDigitalVersionsSection(clone, game) {
  const digitalSection = clone.querySelector('.digital-versions-section');
  if (!digitalSection) return;

  const list = digitalSection.querySelector('.digital-version-list');
  if (!list) return;

  const entry = readDigitalEntry(game);
  const platformMeta = {
    online: { label: 'Online', icon: 'public' },
    android: { label: 'Android', icon: 'android' },
    ios: { label: 'iOS', iconUrl: 'https://cdn.simpleicons.org/apple' },
    pc: { label: 'PC', icon: 'desktop_windows' },
    support: { label: 'Support Apps & Instructions', icon: 'support_agent' },
  };
  const platformDisplayOrder = ['support', 'pc', 'android', 'ios', 'online'];

  function getDigitalItemPriority(item) {
    if (item.owned) return 0;
    if (item.online) return 1;
    if (item.supportApp) return 2;
    if (item.preordered) return 3;
    if (item.wishlisted) return 4;
    if (item.monthlySubscription) return 5;
    return 6;
  }

  const itemsByPlatform = {};
  DIGITAL_PLATFORMS.forEach((platform) => {
    const entries = entry.platforms[platform] || [];
    itemsByPlatform[platform] = entries
      .map((service) => ({
        storeMeta: getDigitalStoreMeta(service.store, service.url, platform),
        platform,
        label: platformMeta[platform].label,
        icon: platformMeta[platform].icon,
        store: String(service.store || '').trim(),
        note: String(service.note || game.name || '').trim(),
        owned: Boolean(service.owned),
        wishlisted: Boolean(service.wishlisted),
        preordered: Boolean(service.preordered),
        online: Boolean(service.online),
        monthlySubscription: Boolean(service.monthly_subscription),
        supportApp: Boolean(service.support_app),
        url: normalizeDigitalUrl(service.url || ''),
      }))
      .filter((item) => item.owned || item.online || item.wishlisted || item.preordered || item.monthlySubscription || item.supportApp || item.url || item.store || item.note)
      .sort((a, b) => {
        const priorityDiff = getDigitalItemPriority(a) - getDigitalItemPriority(b);
        if (priorityDiff !== 0) return priorityDiff;

        const aStore = String(a.store || (a.storeMeta && a.storeMeta.title) || '').toLowerCase();
        const bStore = String(b.store || (b.storeMeta && b.storeMeta.title) || '').toLowerCase();
        if (aStore !== bStore) return aStore.localeCompare(bStore);

        return String(a.note || '').toLowerCase().localeCompare(String(b.note || '').toLowerCase());
      });
  });

  const toDisplayItem = (service, platform) => ({
    storeMeta: getDigitalStoreMeta(service.store, service.url, platform),
    platform,
    label: platformMeta[platform].label,
    icon: platformMeta[platform].icon,
    store: String(service.store || '').trim(),
    note: String(service.note || game.name || '').trim(),
    owned: Boolean(service.owned),
    wishlisted: Boolean(service.wishlisted),
    preordered: Boolean(service.preordered),
    online: Boolean(service.online),
    monthlySubscription: Boolean(service.monthly_subscription),
    supportApp: Boolean(service.support_app),
    url: normalizeDigitalUrl(service.url || ''),
  });

  itemsByPlatform.support = (entry.platforms.support || [])
    .map((service) => toDisplayItem(service, 'support'));
  itemsByPlatform.support.push(...DIGITAL_PLATFORMS.flatMap((platform) =>
    (itemsByPlatform[platform] || [])
      .filter((item) => isSupportClientEntry(item))
      .map((item) => ({ ...item, platform: 'support', label: 'Support Apps & Instructions' }))
  ));
  DIGITAL_PLATFORMS.forEach((platform) => {
    itemsByPlatform[platform] = (itemsByPlatform[platform] || []).filter((item) => !isSupportClientEntry(item));
  });
  itemsByPlatform.support.sort((a, b) => {
    const priorityDiff = getDigitalItemPriority(a) - getDigitalItemPriority(b);
    if (priorityDiff !== 0) return priorityDiff;
    return String(a.store || '').localeCompare(String(b.store || ''));
  });

  itemsByPlatform.online = DIGITAL_PLATFORMS.flatMap((platform) =>
    (itemsByPlatform[platform] || [])
      .filter((item) => item.online)
      .map((item) => ({ ...item, platform: 'online', label: 'Online' }))
  );
  DIGITAL_PLATFORMS.forEach((platform) => {
    itemsByPlatform[platform] = (itemsByPlatform[platform] || []).filter((item) => !item.online);
  });

  const hasItems = platformDisplayOrder.some((platform) => (itemsByPlatform[platform] || []).length > 0);
  if (!hasItems) {
    digitalSection.style.display = 'none';
    return;
  }

  digitalSection.style.display = 'block';
  list.innerHTML = '';
  list.classList.add('digital-platform-groups');

  platformDisplayOrder.forEach((platform) => {
    const platformItems = itemsByPlatform[platform] || [];
    if (platformItems.length === 0) return;

    const group = createElement('div', { className: 'digital-platform-group' });
    const header = createElement('div', { className: 'digital-platform-header' });
    let headerIcon;
    if (platformMeta[platform].iconUrl) {
      headerIcon = createElement('img', {
        className: 'digital-platform-logo',
        src: platformMeta[platform].iconUrl,
        alt: `${platformMeta[platform].label} icon`,
        loading: 'lazy',
        referrerpolicy: 'no-referrer'
      });
    } else {
      headerIcon = createElement('span', { className: 'material-symbols-rounded icon-small' }, platformMeta[platform].icon);
    }
    const headerLabel = createElement('span', { className: 'digital-platform-title' }, platformMeta[platform].label);
    header.appendChild(headerIcon);
    header.appendChild(headerLabel);
    group.appendChild(header);

    const platformList = createElement('div', { className: 'digital-platform-list' });

    platformItems.forEach((item) => {
      const tag = item.url ? 'a' : 'span';
      let statusClass = 'status-owned';
      if (item.monthlySubscription) {
        statusClass = 'status-monthly-subscription';
      } else if (item.online) {
        statusClass = 'status-online';
      } else if (item.supportApp) {
        statusClass = 'status-support-app';
      } else if (item.preordered) {
        statusClass = 'status-preordered';
      } else if (item.wishlisted) {
        statusClass = 'status-wishlisted';
      }

      const statusText = item.monthlySubscription
        ? 'Subscribe'
        : item.online
          ? 'Online'
        : item.supportApp
          ? 'Support App'
          : item.preordered
            ? 'Preordered'
            : item.wishlisted
              ? 'Wishlisted'
              : item.owned
                ? 'Owned'
                : '';

      const hasVisibleLabel = Boolean(item.note || item.storeMeta || item.store);
      const attrs = {
        className: `digital-version-item ${statusClass}${item.url ? '' : ' no-link'}${hasVisibleLabel ? ' has-label' : ''}`,
        title: `${item.store || ''}${item.store && statusText ? ' • ' : ''}${statusText || ''}`,
        'aria-label': `${item.store || ''}${item.store && statusText ? ' ' : ''}${statusText || ''}`
      };
      if (item.url) {
        attrs.href = item.url;
        attrs.target = '_blank';
        attrs.rel = 'noopener noreferrer';
      }

      const el = createElement(tag, attrs);

      const storeIconWrapper = createElement('span', {
        className: 'digital-store-icon',
        title: (item.storeMeta && item.storeMeta.title) || item.store || '',
        'aria-label': (item.storeMeta && item.storeMeta.title) || item.store || 'Store'
      });

      if (item.storeMeta && item.storeMeta.bgColor) {
        storeIconWrapper.style.background = String(item.storeMeta.bgColor);
        storeIconWrapper.style.borderRadius = '6px';
        storeIconWrapper.style.padding = '2px';
      }

      if (item.storeMeta && item.storeMeta.iconUrl) {
        const storeIcon = createElement('img', {
          className: 'digital-store-logo',
          src: item.storeMeta.iconUrl,
          alt: (item.storeMeta && item.storeMeta.title) || item.store || 'Store icon',
          loading: 'lazy',
          referrerpolicy: 'no-referrer'
        });
        storeIcon.addEventListener('error', () => {
          storeIcon.remove();
          if (!storeIconWrapper.textContent) {
            const fallbackLabel = (item.storeMeta && item.storeMeta.label) || (item.store ? item.store.slice(0, 4).toUpperCase() : 'D');
            storeIconWrapper.textContent = fallbackLabel;
            storeIconWrapper.classList.add('digital-store-badge');
          }
        });
        storeIconWrapper.appendChild(storeIcon);
      } else {
        const fallbackLabel = (item.storeMeta && item.storeMeta.label) || (item.store ? item.store.slice(0, 4).toUpperCase() : 'D');
        storeIconWrapper.textContent = fallbackLabel;
        storeIconWrapper.classList.add('digital-store-badge');
      }

      el.appendChild(storeIconWrapper);

      if (item.note) {
        const label = createElement('span', { className: 'digital-version-label' }, item.note);
        el.appendChild(label);
      }

      platformList.appendChild(el);
    });

    group.appendChild(platformList);
    list.appendChild(group);
  });
}

function renderCrowdsourcedLinksSection(clone, game) {
  const linksSection = clone.querySelector('.crowdsourced-links-section');
  if (!linksSection) return;

  const linksContainer = linksSection.querySelector('.crowdsourced-links-container');
  if (!linksContainer) return;

  const entry = readDigitalEntry(game);
  const links = entry.crowdfunding_links || [];

  if (!links || links.length === 0) {
    linksSection.style.display = 'none';
    return;
  }

  linksSection.style.display = 'block';
  linksContainer.innerHTML = '';

  links.forEach((link) => {
    const linkObj = typeof link === 'string' ? { url: link } : link;
    const url = String(linkObj.url || '').trim();
    const source = String(linkObj.site || linkObj.source || linkObj.name || '').trim();
    const label = String(linkObj.name || linkObj.display_name || linkObj.label || linkObj.title || url).trim();

    if (!url) return;

    const linkEl = createElement('a', {
      href: url,
      target: '_blank',
      rel: 'noopener noreferrer',
      className: 'digital-version-item crowdsourced-link has-label',
      title: source || label,
      'aria-label': `${source || label}: ${label}`
    });

    const sourceMeta = getCrowdfundingSourceMeta(source, url);
    const iconWrapper = createElement('span', {
      className: 'digital-store-icon',
      title: sourceMeta ? sourceMeta.title : '',
      'aria-label': sourceMeta ? sourceMeta.title : 'Crowdsourced link'
    });
    if (sourceMeta && sourceMeta.iconUrl) {
      const icon = createElement('img', {
        className: 'digital-store-logo',
        src: sourceMeta.iconUrl,
        alt: `${sourceMeta.title} icon`,
        loading: 'lazy',
        referrerpolicy: 'no-referrer'
      });
      icon.addEventListener('error', () => {
        icon.remove();
        if (!iconWrapper.textContent) {
          iconWrapper.textContent = sourceMeta.label;
          iconWrapper.classList.add('digital-store-badge');
        }
      });
      iconWrapper.appendChild(icon);
    } else if (sourceMeta) {
      iconWrapper.textContent = sourceMeta.label;
      iconWrapper.classList.add('digital-store-badge');
    }
    linkEl.appendChild(iconWrapper);

    const labelSpan = createElement('span', {
      className: 'digital-version-label'
    }, label);
    linkEl.appendChild(labelSpan);

    linksContainer.appendChild(linkEl);
  });
}

// Core application functions
function loadINI(path, callback) {
  fetch(path)
    .then(response => response.text())
    .then(text => {
      const config = {};
      const lines = text.split('\n');

      for (const line of lines) {
        const trimmed = line.trim();
        // Skip empty lines and comments
        if (!trimmed || trimmed.startsWith('#')) continue;

        // Parse key = value pairs
        const equalIndex = trimmed.indexOf('=');
        if (equalIndex > 0) {
          const key = trimmed.substring(0, equalIndex).trim();
          let value = trimmed.substring(equalIndex + 1).trim();

          // Remove quotes if present
          if ((value.startsWith('"') && value.endsWith('"')) ||
              (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
          }

          config[key] = value;
        }
      }

      // Transform flat config into nested structure expected by the app
      const settings = {
        title: config.title || "GameCache",
        games_per_page: config.games_per_page,
        bgg: {
          username: config.bgg_username
        },
        github: {
          repo: config.github_repo,
        }
      };

      callback(settings);
    })
    .catch(error => console.error('Error loading config:', error));
}

async function initializeDatabase(settings) {
  try {
    const SQL = await initSqlJs({
      //locateFile: file => `https://cdn.jsdelivr.net/npm/sql.js@1.14.1/dist/${file}`
      locateFile: file => `sqljs/${file}`
    });

    const isDev = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    // Use existing CORS proxy host
    const dbUrl = isDev ? './gamecache.sqlite.gz' :
      `https://cors-proxy.mybgg.workers.dev/${settings.github.repo}`;

    console.log(`Loading database from: ${dbUrl}`);

    let response = await fetch(dbUrl, { cache: 'no-store' });
    if (!response.ok && isDev) {
      // In development, fall back to the legacy local artifact name
      const legacyDbUrl = './mybgg.sqlite.gz';
      console.warn(`Primary database URL failed (${dbUrl}), trying legacy local file: ${legacyDbUrl}`);
      response = await fetch(legacyDbUrl, { cache: 'no-store' });
    }
    if (!response.ok) {
      throw new Error(`Failed to fetch database: ${response.status} ${response.statusText}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    const dbData = fflate.gunzipSync(bytes);
    db = new SQL.Database(dbData);
    console.log('Database loaded successfully');

    loadAllGames();
    loadMetadata();
    initializeUI();

  } catch (error) {
    console.error('Error initializing database:', error);

    let userMessage = 'Failed to load your board game database. ';

    if (error.message.includes('404') || error.message.includes('Failed to fetch')) {
      userMessage += 'This usually means:\n\n' +
        '• You haven\'t run the setup script yet (python scripts/download_and_index.py --cache_bgg)\n' +
        '• The database upload failed\n' +
        '• GitHub Pages isn\'t enabled or is still setting up (can take 10-15 minutes)\n\n' +
        'Try running the script again, and make sure GitHub Pages is enabled in your repository settings.';
    } else if (error.message.includes('gzip')) {
      userMessage += 'The database file appears to be corrupted. Try running the setup script again.';
    } else {
      userMessage += `Technical error: ${error.message}`;
    }

    showError(userMessage);
  }
}

function parsePlayerCount(countStr) {
  if (!countStr) return { min: 0, max: 0, open: false };
  let s = String(countStr).trim();

  if (s.endsWith('+')) {
    const numPart = s.slice(0, -1);
    const min = parseInt(numPart, 10);
    if (String(min) === numPart) {
      return { min: min, max: Infinity, open: true };
    }
  }

  const rangeMatch = s.match(/^(\d+)[–-](\d+)$/);
  if (rangeMatch) {
    const min = parseInt(rangeMatch[1], 10);
    const max = parseInt(rangeMatch[2], 10);
    return { min: min, max: max, open: false };
  }

  const num = parseInt(s, 10);
  if (!isNaN(num)) {
    if (String(num) === s) {
      return { min: num, max: num, open: false };
    }
  }

  return { min: 0, max: 0, open: false };
}

function ftsSearch(query) {
  const rawQuery = String(query || '').trim();
  if (!rawQuery) return [];
  if (rawQuery.length < 2) return [];

  // Keep exact phrase search for precise matches.
  const exactPhraseQuery = `"${rawQuery.replace(/"/g, '""')}"`;

  // Build an FTS prefix query so partial tokens (e.g. "simi") can match "similo".
  const tokens = rawQuery
    .split(/\s+/)
    .map(token => token.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean);

  const prefixQuery = tokens.length > 0
    ? tokens.map(token => `${token}*`).join(' AND ')
    : null;

  // Fallback for contains-style matches in the game name.
  const likeQuery = `%${rawQuery.replace(/[\\%_]/g, '\\$&')}%`;

  const foundIds = new Set();

  function runSearch(sql, params) {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    while (stmt.step()) {
      foundIds.add(stmt.getAsObject().id);
    }
    stmt.free();
  }

  runSearch(`SELECT id FROM games_fts WHERE games_fts MATCH ?`, [exactPhraseQuery]);

  if (prefixQuery) {
    runSearch(`SELECT id FROM games_fts WHERE games_fts MATCH ?`, [prefixQuery]);
  }

  runSearch(`SELECT id FROM games WHERE name LIKE ? ESCAPE '\\' COLLATE NOCASE`, [likeQuery]);
  runSearch(`SELECT id FROM games_fts WHERE soundex(name) = soundex(?)`, [rawQuery]);

  return Array.from(foundIds);
}

function loadAllGames() {
  let hasDigitalVersionsColumn = false;
  let hasShortDescriptionColumn = false;
  let hasMergedEditionsColumn = false;
  const schemaStmt = db.prepare(`PRAGMA table_info(games)`);
  while (schemaStmt.step()) {
    const col = schemaStmt.getAsObject();
    if (col.name === 'digital_versions') {
      hasDigitalVersionsColumn = true;
    }
    if (col.name === 'short_description') hasShortDescriptionColumn = true;
    if (col.name === 'merged_editions') hasMergedEditionsColumn = true;
  }
  schemaStmt.free();

  const digitalColumnSelect = hasDigitalVersionsColumn
    ? 'digital_versions'
    : "'{}' as digital_versions";
  const shortDescriptionColumnSelect = hasShortDescriptionColumn
    ? 'short_description'
    : "'' as short_description";
  const mergedEditionsColumnSelect = hasMergedEditionsColumn
    ? 'merged_editions'
    : "'[]' as merged_editions";

  const stmt = db.prepare(`
    SELECT collection_id, id, name, description, categories, mechanics, players, weight,
           playing_time, min_age, rank, usersrated, numowned, rating,
           numplays, image, thumbnail, tags, previous_players, expansions, color, unixepoch(last_modified) as last_modified,
           publishers, designers, artists, year, wishlist_priority, accessories, po_exp, po_acc, wl_exp, wl_acc,
           alternate_names, comment, wishlist_comment, families, reimplements, reimplementedby, integrates, contained,
           weightRating, other_ranks, average, suggested_age, first_played, last_played, version_name, version_year,
           rulebook_urls, ${digitalColumnSelect}, ${shortDescriptionColumnSelect}, ${mergedEditionsColumnSelect}
    FROM games
    ORDER BY name
  `);

  allGames = [];
  while (stmt.step()) {
    const row = stmt.getAsObject();

    row.weight = parseFloat(row.weight);

    try {
      row.categories = JSON.parse(row.categories || '[]');
      row.mechanics = JSON.parse(row.mechanics || '[]');
      row.players = JSON.parse(row.players || '[]');
      row.tags = JSON.parse(row.tags || '[]');
      row.previous_players = JSON.parse(row.previous_players || '[]');
      row.expansions = JSON.parse(row.expansions || '[]');
      row.accessories = JSON.parse(row.accessories || '[]');
      row.publishers = JSON.parse(row.publishers || '[]');
      row.designers = JSON.parse(row.designers || '[]');
      row.artists = JSON.parse(row.artists || '[]');
      row.po_exp = JSON.parse(row.po_exp || '[]');
      row.po_acc = JSON.parse(row.po_acc || '[]');
      row.wl_exp = JSON.parse(row.wl_exp || '[]');
      row.wl_acc = JSON.parse(row.wl_acc || '[]');
      row.alternate_names = JSON.parse(row.alternate_names || '[]');
      row.families = JSON.parse(row.families || '[]');
      row.reimplements = JSON.parse(row.reimplements || '[]');
      row.reimplementedby = JSON.parse(row.reimplementedby || '[]');
      row.integrates = JSON.parse(row.integrates || '[]');
      row.contained = JSON.parse(row.contained || '[]');
      row.other_ranks = JSON.parse(row.other_ranks, '[]');
      row.rulebook_urls = JSON.parse(row.rulebook_urls || '[]');
      row.digital_versions = JSON.parse(row.digital_versions || '{}');
      row.merged_editions = JSON.parse(row.merged_editions || '[]');
    } catch (e) {
      console.warn('Error parsing JSON for game:', row.id, e);
    }

    allGames.push(row);
  }
  stmt.free();

  loadBoardgameGroups();
  filteredGames = [...allGames];
  console.log(`Loaded ${allGames.length} games.`);
}

function loadBoardgameGroups() {
  boardgameGroupsByCollection.clear();
  const tables = db.exec("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('boardgame_groups', 'boardgame_group_members')");
  if ((tables[0]?.values.length || 0) !== 2) {
    console.warn('Boardgame group tables are missing; regenerate or migrate the database to enable grouping.');
    return;
  }
  const groups = new Map();
  const stmt = db.prepare(`
    SELECT g.id, g.name, g.relationship, g.representative_collection_id, m.collection_id
    FROM boardgame_groups g
    JOIN boardgame_group_members m ON m.group_id = g.id
    ORDER BY g.id, m.position
  `);
  while (stmt.step()) {
    const row = stmt.getAsObject();
    if (!groups.has(row.id)) {
      groups.set(row.id, {
        id: row.id,
        name: row.name,
        relationship: row.relationship,
        representativeCollectionId: String(row.representative_collection_id),
        memberIds: [],
      });
    }
    const group = groups.get(row.id);
    const collectionId = String(row.collection_id);
    group.memberIds.push(collectionId);
    const memberships = boardgameGroupsByCollection.get(collectionId) || [];
    memberships.push(group);
    boardgameGroupsByCollection.set(collectionId, memberships);
  }
  stmt.free();
  groups.forEach(group => { group.memberCount = group.memberIds.length; });
}

function loadMetadata() {
  try {
    const stmt = db.prepare(`
      SELECT key, value FROM metadata WHERE key = 'last_run_date'
    `);

    if (stmt.step()) {
      const row = stmt.getAsObject();
      lastRunDate = row.value;
      console.log(`Last run date loaded: ${lastRunDate}`);
    }
    stmt.free();
  } catch (e) {
    console.warn('Metadata table not found or error reading metadata:', e);
  }
}

function initializeUI() {
  setupSearchBox();
  setupFilters();
  setupSorting();

  const initialState = getFiltersFromURL();
  updateUIFromState(initialState);
  applyFiltersAndSort(initialState);
  updateResults();
  updateStats();

  window.addEventListener('popstate', (event) => {
    const state = event.state || getFiltersFromURL();
    updateUIFromState(state);
    applyFiltersAndSort(state);
    updateResults();
    updateStats();
  });

  window.addEventListener('resize', positionOpenGameDetailsInViewport);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', positionOpenGameDetailsInViewport);
    window.visualViewport.addEventListener('scroll', positionOpenGameDetailsInViewport);
  }
}

function handleMoreButtonClick(button) {
  const teaserText = button.closest('.teaser-text');
  if (!teaserText) return;

  const fullText = teaserText.getAttribute('data-full-text');

  if (button.textContent === 'more') {
    const template = document.getElementById('less-button-template');
    const clone = template.content.cloneNode(true);
    teaserText.innerHTML = escapeHtml(fullText) + ' ' + clone.querySelector('button').outerHTML;
  } else {
    teaserText.innerHTML = getTeaserText(fullText, true);
  }
}

function setupSearchBox() {
  const input = document.getElementById('search-input');
  const clearButton = document.getElementById('clear-button');

  // Show/hide the clear button based on input value
  input.addEventListener('input', debounce((event) => {
    clearButton.style.display = event.target.value ? 'block' : 'none'; // Show/hide clear button

    // Call the debounced `onFilterChange`
    onFilterChange(event);
  }, 300));

  // Clear the input field when the clear button is clicked
  clearButton.addEventListener('click', () => {
    input.value = ''; // Clear input
    clearButton.style.display = 'none'; // Hide the button
    input.focus(); // Refocus on the input field
    input.dispatchEvent(new Event('input')); // Trigger any input listeners
  });
}

function setupSorting() {
  const sortContainer = document.getElementById('sort-by');
  const select = createElement('select', {
    id: 'sort-select',
    name: 'sort-by'
  });

  const options = [
    { value: 'name', text: 'Name (A-Z)' },
    { value: 'rank', text: 'BGG Rank' },
    { value: 'rating', text: 'Rating' },
    { value: 'numowned', text: 'Most Owned' },
    { value: 'numrated', text: 'Most Rated' },
    { value: 'lastmod', text: 'Last Modified' },
  ];

  options.forEach(({ value, text }) => {
    const option = createElement('option', { value }, text);
    select.appendChild(option);
  });

  sortContainer.appendChild(select);
  select.addEventListener('change', onFilterChange);
}

function setupFilters() {
  setupCategoriesFilter();
  setupMechanicsFilter();
  setupPlayersFilter();
  setupWeightFilter();
  setupPlayingTimeFilter();
  setupMinAgeFilter();
  setupPreviousPlayersFilter();
  setupNumPlaysFilter();
  setupPublisherFilter();
  setupDesignerFilter();
  setupArtistFilter();
  setupYearFilter();
  setupStatusFilter();
  setupWishlistFilter();
  setupDigitalFilter();
  setupCrowdfundingSiteFilter();
  setupDigitalOnlyToggle();
  setupAgeRangeFilter();
  setupClearAllButton();
  setupFiltersToggle();

  // Ensure player sub-options are hidden initially
  hideAllPlayerSubOptions();

  // Ensure "Any" is checked by default for players filter
  ensurePlayerAnyIsSelected();
}

function setupFiltersToggle() {
  const toggle = document.getElementById('filters-toggle');
  const controls = document.getElementById('filter-controls');
  if (!toggle || !controls) return;

  const setExpanded = (expanded) => {
    toggle.setAttribute('aria-expanded', String(expanded));
    controls.hidden = !expanded;
    toggle.querySelector('.filters-toggle-chevron').textContent = expanded ? 'expand_less' : 'expand_more';
    localStorage.setItem('filters-expanded', String(expanded));
  };

  const savedState = localStorage.getItem('filters-expanded');
  setExpanded(savedState !== 'false');
  toggle.addEventListener('click', () => {
    setExpanded(toggle.getAttribute('aria-expanded') !== 'true');
  });
}

function hideAllPlayerSubOptions() {
  const allPlayerLabels = document.querySelectorAll('#facet-players label.filter-item[data-level]');
  allPlayerLabels.forEach(label => {
    const level = parseInt(label.dataset.level, 10);
    if (level > 0) {
      label.style.display = 'none';
    }
  });
}

function ensurePlayerAnyIsSelected() {
  const playersContainer = document.getElementById('facet-players');
  if (!playersContainer) return;

  const anyInput = playersContainer.querySelector('input[value="any"]');
  if (anyInput && !anyInput.checked) {
    anyInput.checked = true;
  }

  // Make sure all sub-options are hidden when "Any" is selected
  hideAllPlayerSubOptions();
}

function setupCategoriesFilter() {
  const categoryCounts = {};
  allGames.forEach(game => {
    game.categories.forEach(cat => {
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    });
  });

  const sortedCategories = Object.keys(categoryCounts).sort();
  const items = sortedCategories.map(cat => ({
    label: cat,
    value: cat,
    count: categoryCounts[cat]
  }));

  // Only create the filter if there are categories
  if (items.length > 0) {
    createRefinementFilter('facet-categories', 'Categories', items, 'categories', false, true);
  } else {
    // Hide the filter container if no items
    const container = document.getElementById('facet-categories');
    if (container) {
      container.style.display = 'none';
    }
  }
}

function setupMechanicsFilter() {
  const mechanicCounts = {};
  allGames.forEach(game => {
    game.mechanics.forEach(mech => {
      mechanicCounts[mech] = (mechanicCounts[mech] || 0) + 1;
    });
  });

  const sortedMechanics = Object.keys(mechanicCounts).sort();
  const items = sortedMechanics.map(mech => ({
    label: mech,
    value: mech,
    count: mechanicCounts[mech]
  }));

  // Only create the filter if there are mechanics
  if (items.length > 0) {
    createRefinementFilter('facet-mechanics', 'Mechanics', items, 'mechanics', false, true);
  } else {
    // Hide the filter container if no items
    const container = document.getElementById('facet-mechanics');
    if (container) {
      container.style.display = 'none';
    }
  }
}

function setupPlayersFilter() {
  const playerCounts = new Set();
  allGames.forEach(game => {
    game.players.forEach(([count, type]) => {
      if (type === 'not recommended') return;

      const { min, max } = parsePlayerCount(count);
      if (min > 0) {
        const upper = isFinite(max) ? max : min;
        for (let i = min; i <= upper; i++) {
          playerCounts.add(i);
        }
      }
    });
  });

  const sortedPlayers = Array.from(playerCounts).sort((a, b) => a - b);

  const playerItems = [{
    label: 'Any',
    value: 'any',
    default: true,
    count: allGames.length,
    level: 0
  }];

  // Add main player count options and their sub-options
  sortedPlayers.forEach(p => {
    const mainCount = allGames.filter(game => {
      return game.players.some(([playerCount, type]) => {
        if (type === 'not recommended') return false;
        const { min, max } = parsePlayerCount(playerCount);
        return p >= min && p <= max;
      });
    }).length;

    // Main player count option
    playerItems.push({
      label: `${p} player${p === 1 ? '' : 's'}`,
      value: p.toString(),
      count: mainCount,
      level: 0
    });

    // Sub-options for different recommendation types
    const recommendationTypes = ['best', 'recommended', 'expansion'];
    recommendationTypes.forEach(recType => {
      const typeCount = allGames.filter(game => {
        return game.players.some(([playerCount, type]) => {
          if (type !== recType) return false;
          const { min, max } = parsePlayerCount(playerCount);
          return p >= min && p <= max;
        });
      }).length;

      if (typeCount > 0) {
        const typeLabel = recType === 'best' ? 'Best with' :
                         recType === 'recommended' ? 'Recommended with' :
                         'Expansions allow';

        playerItems.push({
          label: `${typeLabel} ${p} player${p === 1 ? '' : 's'}`,
          value: `${p}-${recType}`,
          count: typeCount,
          level: 1,
          parentValue: p.toString()
        });
      }
    });
  });

  createRefinementFilter('facet-players', 'Number of players', playerItems, 'players', true);
}

function setupWeightFilter() {
  const weightCounts = {};
  allGames.forEach(game => {
    if (game.weight) {
      const name = getComplexityName(game.weight);
      if (name) {
        weightCounts[name] = (weightCounts[name] || 0) + 1;
      }
    }
  });

  const items = CONFIG.COMPLEXITY_NAMES.map(name => ({
    label: name,
    value: name,
    count: weightCounts[name] || 0
  }));

  // Check if all items have zero count (effectively empty filter)
  const hasAnyItems = items.some(item => item.count > 0);
  if (hasAnyItems) {
    createRefinementFilter('facet-weight', 'Complexity', items, 'weight');
  } else {
    // Hide the filter container if no items have counts
    const container = document.getElementById('facet-weight');
    if (container) {
      container.style.display = 'none';
    }
  }
}

function setupPlayingTimeFilter() {
  const timeCounts = {};
  allGames.forEach(game => {
    if (game.playing_time) {
      timeCounts[game.playing_time] = (timeCounts[game.playing_time] || 0) + 1;
    }
  });

  const items = CONFIG.PLAYING_TIMES.map(time => ({
    label: time,
    value: time,
    count: timeCounts[time] || 0
  }));

  // Check if all items have zero count (effectively empty filter)
  const hasAnyItems = items.some(item => item.count > 0);
  if (hasAnyItems) {
    createRefinementFilter('facet-playing-time', 'Playing time', items, 'playing_time');
  } else {
    // Hide the filter container if no items have counts
    const container = document.getElementById('facet-playing-time');
    if (container) {
      container.style.display = 'none';
    }
  }
}

function setupMinAgeFilter() {
  const ageRanges = [{
    label: 'Any age',
    min: 0,
    max: 100,
    default: true
  }, {
    label: '< 5 years',
    min: 0,
    max: 4
  }, {
    label: '< 7 years',
    min: 0,
    max: 6
  }, {
    label: '< 9 years',
    min: 0,
    max: 8
  }, {
    label: '< 11 years',
    min: 0,
    max: 10
  }, {
    label: '< 13 years',
    min: 0,
    max: 12
  }, {
    label: '< 15 years',
    min: 0,
    max: 14
  }, {
    label: '15+',
    min: 15,
    max: 100
  }];

  const items = ageRanges.map(range => {
    const count = allGames.filter(game => {
      if (range.default) return true;
      return game.min_age >= range.min && game.min_age <= range.max;
    }).length;
    return {
      ...range,
      count: range.default ? allGames.length : count
    };
  });

  createRefinementFilter('facet-min-age', 'Min age', items, 'min_age', true);
}

function setupAgeRangeFilter() {
  const { min: minAge, max: maxAge } = getAgeRangeBounds(false);

  // Initialize a slider refinement filter
  createSliderRefinementFilter('facet-age-range', 'Min age', minAge, maxAge, 'age');
}

function getAgeValueForFilter(game, useCommunityAge = false) {
  if (useCommunityAge) {
    const suggestedAge = Number(game.suggested_age);
    if (Number.isFinite(suggestedAge) && suggestedAge > 0) {
      return Math.round(suggestedAge);
    }
  }

  const minAge = Number(game.min_age);
  if (Number.isFinite(minAge) && minAge > 0) {
    return minAge;
  }

  return null;
}

function getAgeRangeBounds(useCommunityAge = false) {
  const values = allGames
    .map(game => getAgeValueForFilter(game, useCommunityAge))
    .filter(value => value !== null);

  if (values.length === 0) {
    return { min: 0, max: 0 };
  }

  return {
    min: Math.min(...values),
    max: Math.max(...values)
  };
}

function updateAgeRangeSliderBounds(resetToBounds = true) {
  const sliderDropdown = document.getElementById('facet-age-range');
  if (!sliderDropdown) return;

  const useCommunityAge = Boolean(document.getElementById('age-community-toggle')?.checked);
  const { min, max } = getAgeRangeBounds(useCommunityAge);

  sliderDropdown.setAttribute('data-min', String(min));
  sliderDropdown.setAttribute('data-max', String(max));

  const summaryTitle = sliderDropdown.querySelector('summary .filter-title');
  if (summaryTitle) {
    summaryTitle.textContent = useCommunityAge ? 'Min age (Community)' : 'Min age';
  }

  if (resetToBounds) {
    resetSlider('facet-age-range', false);
  }
}

function setupPreviousPlayersFilter() {
  const playerCounts = {};
  allGames.forEach(game => {
    game.previous_players.forEach(player => {
      playerCounts[player] = (playerCounts[player] || 0) + 1;
    });
  });

  const sortedPlayers = Object.keys(playerCounts).sort();
  const items = sortedPlayers.map(player => ({
    label: player,
    value: player,
    count: playerCounts[player]
  }));

  // Only create the filter if there are previous players
  if (items.length > 0) {
    createRefinementFilter('facet-previous-players', 'Previous players', items, 'previous_players');
  } else {
    // Hide the filter container if no items
    const container = document.getElementById('facet-previous-players');
    if (container) {
      container.style.display = 'none';
    }
  }
}

function setupNumPlaysFilter() {
  const playRanges = [{
    label: 'Any',
    min: 0,
    max: 9999,
    default: true
  }, {
    label: 'Unplayed (0)',
    min: 0,
    max: 0
  }, {
    label: '1-5 plays',
    min: 1,
    max: 5
  }, {
    label: '6-10 plays',
    min: 6,
    max: 10
  }, {
    label: '11+ plays',
    min: 11,
    max: 9999
  }];

  const items = playRanges.map(range => {
    const count = allGames.filter(game => {
      if (range.default) return true;
      return game.numplays >= range.min && game.numplays <= range.max;
    }).length;
    return {
      ...range,
      count: range.default ? allGames.length : count
    };
  });

  createRefinementFilter('facet-numplays', 'Number of plays', items, 'numplays', true);
}

function setupPublisherFilter() {
  const publisherCounts = {};
  allGames.forEach(game => {
    game.publishers.forEach(pub => {
      publisherCounts[pub.name] = (publisherCounts[pub.name] || 0) + 1;
    });
  });

  const sortedPublishers = Object.keys(publisherCounts).sort();
  // This lets you sort the publishers by count, but it's difficult to use without search
  // const entries = Object.entries(publisherCounts);
  // const sortedEntries = entries.sort((a, b) => { return b[1] - a[1]; });
  // const sortedPublishers = sortedEntries.map(entry => entry[0]);
  const items = sortedPublishers.map(pub => ({
    label: pub,
    value: pub,
    count: publisherCounts[pub]
  }));

  // Only create the filter if there are publishers
  if (items.length > 0) {
    createRefinementFilter('facet-publishers', 'Publishers', items, 'publishers', false, true );
  } else {
    // Hide the filter container if no items
    const container = document.getElementById('facet-publishers');
    if (container) {
      container.style.display = 'none';
    }
  }
}

function setupDesignerFilter() {
  const designerCounts = {};
  allGames.forEach(game => {
    game.designers.forEach(des => {
      designerCounts[des.name] = (designerCounts[des.name] || 0) + 1;
    });
  });

  const sortedDesigners = Object.keys(designerCounts).sort();
  const items = sortedDesigners.map(des => ({
    label: des,
    value: des,
    count: designerCounts[des]
  }));

  // Only create the filter if there are publishers
  if (items.length > 0) {
    createRefinementFilter('facet-designers', 'Designers', items, 'designers', false, true );
  } else {
    // Hide the filter container if no items
    const container = document.getElementById('facet-designers');
    if (container) {
      container.style.display = 'none';
    }
  }
}

function setupArtistFilter() {
  const artistCounts = {};
  allGames.forEach(game => {
    game.artists.forEach(art => {
      artistCounts[art.name] = (artistCounts[art.name] || 0) + 1;
    });
  });

  const sortedArtists = Object.keys(artistCounts).sort();
  const items = sortedArtists.map(art => ({
    label: art,
    value: art,
    count: artistCounts[art]
  }));

  // Only create the filter if there are artists
  if (items.length > 0) {
    createRefinementFilter('facet-artists', 'Artists', items, 'artists', false, true );
  } else {
    // Hide the filter container if no items
    const container = document.getElementById('facet-artists');
    if (container) {
      container.style.display = 'none';
    }
  }
}

function setupYearFilter() {
  const yearCounts = {};
  allGames.forEach(game => {
    if (game.year) {
      yearCounts[game.year] = (yearCounts[game.year] || 0) + 1;
    }
  });

  const sortedYears = Object.keys(yearCounts).sort();
  sortedYears.reverse();
  const items = sortedYears.map(yr => ({
    label: yr,
    value: yr,
    count: yearCounts[yr]
  }));

  // Check if all items have zero count (effectively empty filter)
  const hasAnyItems = items.some(item => item.count > 0);
  if (hasAnyItems) {
    createRefinementFilter('facet-years', 'Year', items, 'years');
  } else {
    // Hide the filter container if no items have counts
    const container = document.getElementById('facet-years');
    if (container) {
      container.style.display = 'none';
    }
  }
}

function setupStatusFilter() {
  const statusCounts = {};
  allGames.forEach(game => {
    game.tags.forEach(stat => {
      statusCounts[stat] = (statusCounts[stat] || 0) + 1;
    });
  });

  const sortedStatus = Object.keys(statusCounts).sort();
  const items = sortedStatus.map(stat => ({
    label: formatStatusLabel(stat),
    value: stat,
    count: statusCounts[stat]
  }));

  // Only create the filter if there are status
  if (items.length > 0) {
    createRefinementFilter('facet-status', 'Status', items, 'status');
  } else {
    // Hide the filter container if no items
    const container = document.getElementById('facet-status');
    if (container) {
      container.style.display = 'none';
    }
  }
}

function setupWishlistFilter() {
  const wishlistCounts = {};
  allGames.forEach(game => {
    if (game.wishlist_priority) {
      wishlistCounts[game.wishlist_priority] = (wishlistCounts[game.wishlist_priority] || 0) + 1;
    }
  });

  const items = CONFIG.WISHLIST_NAMES.map(wl => ({
    label: wl,
    value: wl,
    count: wishlistCounts[wl]
  }));

  // Only create the filter if there are wishlist levels
  if (items.length > 0) {
    createRefinementFilter('facet-wishlist', 'Wishlist', items, 'wishlist');
  } else {
    // Hide the filter container if no items
    const container = document.getElementById('facet-wishlist');
    if (container) {
      container.style.display = 'none';
    }
  }
}

function gameDigitalFlags(game) {
  const entry = readDigitalEntry(game);
  const supportEntries = [
    ...(entry.platforms.support || []),
    ...DIGITAL_PLATFORMS.flatMap(platform =>
      (entry.platforms[platform] || []).filter(isSupportClientEntry)
    ),
  ];

  const platforms = {};
  DIGITAL_PLATFORMS.forEach((platform) => {
    const platformEntries = entry.platforms[platform] || [];
    const implementationEntries = platformEntries.filter(item => !isSupportClientEntry(item));
    platforms[platform] = {
      any: implementationEntries.some(item => !item.online),
      owned: implementationEntries.some(item => Boolean(item.owned)),
      wishlisted: implementationEntries.some(item => Boolean(item.wishlisted)),
      preordered: implementationEntries.some(item => Boolean(item.preordered)),
      monthlySubscription: implementationEntries.some(item => Boolean(item.monthly_subscription)),
      supportApp: platformEntries.some(isSupportClientEntry),
      link: implementationEntries.some(item => Boolean(item.url)),
    };
  });

  const hasOnline = DIGITAL_PLATFORMS.some(platform =>
    (entry.platforms[platform] || []).some(item => !isSupportClientEntry(item) && Boolean(item.online))
  );
  const hasAnyPlatform = DIGITAL_PLATFORMS.some(platform => platforms[platform].any) || hasOnline;
  const hasOwned = DIGITAL_PLATFORMS.some(platform => platforms[platform].owned);
  const hasWishlisted = DIGITAL_PLATFORMS.some(platform => platforms[platform].wishlisted);
  const hasPreordered = DIGITAL_PLATFORMS.some(platform => platforms[platform].preordered);
  const hasMonthlySubscription = DIGITAL_PLATFORMS.some(platform => platforms[platform].monthlySubscription);
  const hasSupportApp = supportEntries.length > 0;
  const hasLink = DIGITAL_PLATFORMS.some(platform => platforms[platform].link);

  return {
    platforms,
    hasOwned,
    hasWishlisted,
    hasPreordered,
    hasMonthlySubscription,
    hasSupportApp,
    hasLink,
    hasOnline,
    hasAny: hasAnyPlatform,
  };
}

function setupDigitalFilter() {
  const counts = { any: 0, online: 0, 'support-app': 0 };
  DIGITAL_PLATFORMS.forEach((platform) => {
    counts[platform] = 0;
    counts[`${platform}-owned`] = 0;
    counts[`${platform}-wishlisted`] = 0;
    counts[`${platform}-preordered`] = 0;
    counts[`${platform}-monthly-subscription`] = 0;
    counts[`${platform}-support-app`] = 0;
  });

  allGames.forEach(game => {
    const flags = gameDigitalFlags(game);
    if (flags.hasAny) counts.any += 1;
    if (flags.hasOnline) counts.online += 1;
    if (flags.hasSupportApp) counts['support-app'] += 1;
    DIGITAL_PLATFORMS.forEach((platform) => {
      const platformFlags = flags.platforms[platform];
      if (platformFlags.any) counts[platform] += 1;
      if (platformFlags.owned) counts[`${platform}-owned`] += 1;
      if (platformFlags.wishlisted) counts[`${platform}-wishlisted`] += 1;
      if (platformFlags.preordered) counts[`${platform}-preordered`] += 1;
      if (platformFlags.monthlySubscription) counts[`${platform}-monthly-subscription`] += 1;
      if (platformFlags.supportApp) counts[`${platform}-support-app`] += 1;
    });
  });

  const platformLabels = { pc: 'PC', android: 'Android', ios: 'iOS' };
  const items = [{ label: 'All Digital Games', value: 'any', count: counts.any }];
  items.push({ label: 'Online', value: 'online', count: counts.online });
  items.push({ label: 'Support Apps', value: 'support-app', count: counts['support-app'] });
  DIGITAL_PLATFORMS.forEach((platform) => {
    items.push({ label: platformLabels[platform], value: platform, count: counts[platform] });
    items.push({ label: `${platformLabels[platform]} Owned`, value: `${platform}-owned`, count: counts[`${platform}-owned`] });
    items.push({ label: `${platformLabels[platform]} Wishlisted`, value: `${platform}-wishlisted`, count: counts[`${platform}-wishlisted`] });
    items.push({ label: `${platformLabels[platform]} Preordered`, value: `${platform}-preordered`, count: counts[`${platform}-preordered`] });
    items.push({ label: `${platformLabels[platform]} Monthly Subscription`, value: `${platform}-monthly-subscription`, count: counts[`${platform}-monthly-subscription`] });
    items.push({ label: `${platformLabels[platform]} Support App`, value: `${platform}-support-app`, count: counts[`${platform}-support-app`] });
  });

  const hasAnyItems = items.some(item => item.count > 0);
  if (hasAnyItems) {
    createRefinementFilter('facet-digital', 'Digital', items, 'digital', true);
  } else {
    const container = document.getElementById('facet-digital');
    if (container) {
      container.style.display = 'none';
    }
  }
}

function getCrowdfundingSite(link) {
  const linkObj = typeof link === 'string' ? { url: link } : (link || {});
  const source = String(linkObj.site || linkObj.source || '').trim();
  const meta = getCrowdfundingSourceMeta(source, linkObj.url);
  if (meta && meta.title) return meta.title;
  if (source) return source;

  try {
    return new URL(normalizeDigitalUrl(linkObj.url || '')).hostname;
  } catch (_error) {
    return '';
  }
}

function setupCrowdfundingSiteFilter() {
  const siteCounts = new Map();
  allGames.forEach((game) => {
    const links = readDigitalEntry(game).crowdfunding_links || [];
    new Set(links.map(getCrowdfundingSite).filter(Boolean)).forEach((site) => {
      siteCounts.set(site, (siteCounts.get(site) || 0) + 1);
    });
  });

  const items = Array.from(siteCounts, ([label, count]) => ({
    label,
    value: label,
    count
  })).sort((a, b) => a.label.localeCompare(b.label));

  if (items.length > 0) {
    createRefinementFilter('facet-crowdfunding-site', 'Crowdfunding Site', items, 'crowdfunding_site', false, true);
  } else {
    const container = document.getElementById('facet-crowdfunding-site');
    if (container) container.style.display = 'none';
  }
}

function setupDigitalOnlyToggle() {
  const toggle = document.getElementById('hide-digital-only');
  if (!toggle) return;
  toggle.addEventListener('change', () => onFilterChange());
}

function createSliderRefinementFilter(facetId, title, min, max) {
  const container = document.getElementById(facetId);
  if (!container) return;

  const template = document.getElementById('slider-refinement-template');
  if (!template) {
      console.error('Slider refinement template not found!');
      return;
  }

  const sliderDropdown = template.content.cloneNode(true);

  const dropdown = sliderDropdown.querySelector('details');
  dropdown.id = facetId;

  // Store the initial min and max values in custom data attributes
  dropdown.setAttribute('data-min', min);
  dropdown.setAttribute('data-max', max);

  const dropdownTitle = sliderDropdown.querySelector('.filter-title');
  dropdownTitle.textContent = title;

  if (facetId === 'facet-age-range') {
    const dropdownContent = sliderDropdown.querySelector('.filter-dropdown-content');
    const sliderContainer = sliderDropdown.querySelector('.slider-container');

    const toggleWrapper = document.createElement('label');
    toggleWrapper.style.display = 'flex';
    toggleWrapper.style.alignItems = 'center';
    toggleWrapper.style.gap = '6px';
    toggleWrapper.style.fontSize = '12px';
    toggleWrapper.style.margin = '8px 0 4px';

    const toggleInput = document.createElement('input');
    toggleInput.type = 'checkbox';
    toggleInput.id = 'age-community-toggle';
    toggleInput.name = 'age-community-toggle';

    const toggleText = document.createElement('span');
    toggleText.textContent = 'Use community age';

    toggleWrapper.appendChild(toggleInput);
    toggleWrapper.appendChild(toggleText);

    dropdownContent.appendChild(toggleWrapper);

    toggleInput.addEventListener('change', () => {
      const currentRange = getSelectedSlider('facet-age-range');
      const sliderDropdown = document.getElementById('facet-age-range');
      const currentMin = currentRange ? currentRange.min : parseInt(sliderDropdown?.querySelector('.slider-min-label')?.textContent, 10);
      const currentMax = currentRange ? currentRange.max : parseInt(sliderDropdown?.querySelector('.slider-max-label')?.textContent, 10);

      updateAgeRangeSliderBounds(false);

      const nextBounds = getAgeRangeBounds(toggleInput.checked);
      const targetMin = Math.max(nextBounds.min, Math.min(nextBounds.max, Number.isFinite(currentMin) ? currentMin : nextBounds.min));
      const targetMax = Math.max(targetMin, Math.min(nextBounds.max, Number.isFinite(currentMax) ? currentMax : nextBounds.max));
      setSliderRange('facet-age-range', targetMin, targetMax, false);

      onFilterChange();
    });
  }

  const minLabel = sliderDropdown.querySelector('.slider-min-label');
  const maxLabel = sliderDropdown.querySelector('.slider-max-label');
  const minHandle = sliderDropdown.querySelector('.slider-min');
  const maxHandle = sliderDropdown.querySelector('.slider-max');
  const sliderTrack = sliderDropdown.querySelector('.slider-track');

  // Create a range highlight element
  const rangeHighlight = document.createElement('div');
  rangeHighlight.className = 'slider-range-highlight';
  sliderTrack.appendChild(rangeHighlight); // Add the range highlight to the track

  // **Step 1: Explicitly set initial handle positions**
  minHandle.style.left = '0%';
  maxHandle.style.left = '100%';

  // **Step 2: Directly set initial label values (independent of calculations)**
  minLabel.textContent = min; // Set the minimum value directly
  maxLabel.textContent = max; // Set the maximum value directly

  // **Step 3: Explicitly set initial label positions**
  minLabel.style.left = '0%';
  maxLabel.style.left = '100%';

  // **Step 4: Initialize the range highlight (only after handles are set)**
  function updateRangeHighlight() {
      const minPercentage = parseFloat(minHandle.style.left) || 0;
      const maxPercentage = parseFloat(maxHandle.style.left) || 100;

      // Ensure valid percentages before updating
      if (minPercentage >= 0 && maxPercentage <= 100) {
          rangeHighlight.style.left = `${minPercentage}%`;
          rangeHighlight.style.width = `${maxPercentage - minPercentage}%`;
      }
  }

  // **Step 5: Align labels with handles and update highlight**
  function initializeLabelPositions() {
      // Align labels with handle positions
      minLabel.style.left = minHandle.style.left;
      maxLabel.style.left = maxHandle.style.left;

      // Update the range highlight after initialization
      updateRangeHighlight();
  }

  initializeLabelPositions(); // Initialize positions when the slider loads

  function handleDrag(handle, event) {
      const sliderRect = sliderTrack.getBoundingClientRect();
      const sliderWidth = sliderRect.width;

      const updatePosition = (e) => {
          const mouseX = e.clientX - sliderRect.left;
          const percentage = Math.min(Math.max((mouseX / sliderWidth) * 100, 0), 100);

          if (handle === minHandle) {
              const maxPercentage = parseFloat(maxHandle.style.left);
              if (percentage < maxPercentage) {
                  minHandle.style.left = `${percentage}%`;
                  minLabel.style.left = `${percentage}%`;
                  minLabel.textContent = Math.round(min + (percentage / 100) * (max - min));
              }
          } else if (handle === maxHandle) {
              const minPercentage = parseFloat(minHandle.style.left);
              if (percentage > minPercentage) {
                  maxHandle.style.left = `${percentage}%`;
                  maxLabel.style.left = `${percentage}%`;
                  maxLabel.textContent = Math.round(min + (percentage / 100) * (max - min));
              }
          }

          updateRangeHighlight(); // Update the range highlight dynamically
          onFilterChange();
      };

      const stopDrag = () => {
          document.removeEventListener('mousemove', updatePosition);
          document.removeEventListener('mouseup', stopDrag);
      };

      document.addEventListener('mousemove', updatePosition);
      document.addEventListener('mouseup', stopDrag);
  }

  minHandle.addEventListener('mousedown', (event) => handleDrag(minHandle, event));
  maxHandle.addEventListener('mousedown', (event) => handleDrag(maxHandle, event));

  container.replaceWith(dropdown);
}

function createRefinementFilter(facetId, title, items, attributeName, isRadio = false, enableSearch = false) {
  const container = document.getElementById(facetId);
  if (!container) return;

  // Create filter dropdown structure manually
  const template = document.getElementById('filter-item-template');
  const dropdownTemplate = document.getElementById('filter-dropdown-template');

  // Function to create HTML for filter items
  const createFilterItemsHtml = (items) => {
    return items
      .filter(item => {
        // Exclude items with count === 0
        const count = (typeof item === 'object' && item.count !== undefined) ? item.count : null;
        return count !== 0 || (attributeName === 'digital' && item.value === 'support-app');
      })
      .map(item => {
        const value = (typeof item === 'object' && item.value !== undefined) ? item.value : (typeof item === 'object' && item.min !== undefined ? `${item.min}-${item.max}` : item);
        const label = (typeof item === 'object' && item.label !== undefined) ? item.label : item;
        const count = (typeof item === 'object' && item.count !== undefined) ? item.count : null;
        const checked = (isRadio && typeof item === 'object' && item.default) ? 'checked' : '';
        const inputType = isRadio ? 'radio' : 'checkbox';
        const level = (typeof item === 'object' && item.level !== undefined) ? item.level : 0;
        const parentValue = (typeof item === 'object' && item.parentValue !== undefined) ? item.parentValue : '';

        const clone = template.content.cloneNode(true);
        const labelEl = clone.querySelector('.filter-item');
        const input = clone.querySelector('input');
        const span = clone.querySelector('.filter-label');
        const countEl = clone.querySelector('.facet-count');

        input.type = inputType;
        input.name = attributeName;
        input.value = value;
        if (checked) input.checked = true;
        span.textContent = label;

        // Add level and parent attributes for hierarchical structure
        if (level > 0) {
          labelEl.setAttribute('data-level', level);
          labelEl.setAttribute('data-parent-value', parentValue);
          labelEl.style.display = 'none'; // Initially hide sub-options
          labelEl.style.paddingLeft = '20px'; // Indent sub-options
        }

        if (count !== null) {
          countEl.textContent = count;
          countEl.style.display = 'inline';
        } else {
          countEl.style.display = 'none';
        }

        return labelEl.outerHTML;
      })
      .join('');
  };

  const filterItemsHtml = createFilterItemsHtml(items);

  const clone = dropdownTemplate.content.cloneNode(true);
  const details = clone.querySelector('details');
  details.id = facetId;
  clone.querySelector('.filter-title').textContent = title;
  let clearDigitalButton = null;

  // Add search box only if `enableSearch` is true
  const searchBoxId = `${facetId}-search`; // Dynamic ID based on facetId
  const clearButtonId = `${facetId}-clear`; // Dynamic ID for the clear button
  const searchBoxHtml = enableSearch
    ? `
      <div style="position: relative; width: 100%; margin-bottom: 10px;">
        <input type="text" id="${searchBoxId}" class="filter-search" placeholder="Search..." style="width: 100%; padding: 5px; box-sizing: border-box;">
        <span id="${clearButtonId}" style="position: absolute; right: 10px; top: 50%; transform: translateY(-50%); cursor: pointer; font-size: 16px;">&times;</span>
      </div>
    `
    : '';

  clone.querySelector('.filter-dropdown-content').innerHTML = searchBoxHtml + filterItemsHtml;
  if (facetId === 'facet-digital') {
    clearDigitalButton = document.createElement('button');
    clearDigitalButton.type = 'button';
    clearDigitalButton.className = 'clear-button facet-clear-button';
    clearDigitalButton.textContent = 'Clear Digital Filter';
    clearDigitalButton.hidden = true;
    clearDigitalButton.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      newContainer.querySelectorAll('input[name="digital"]').forEach(input => {
        input.checked = false;
      });
      onFilterChange();
      clearDigitalButton.hidden = true;
    });
    clone.querySelector('.filter-dropdown-content').appendChild(clearDigitalButton);
  }
  container.replaceWith(clone);

  const newContainer = document.getElementById(facetId);
  if (newContainer) {
    if (newContainer.tagName === 'DETAILS') {
      newContainer.open = false;
    }

    // Function to refresh visible items
    const refreshVisibleItems = () => {
      const filterItems = Array.from(newContainer.querySelectorAll('.filter-item'));
      const dropdownContent = newContainer.querySelector('.filter-dropdown-content');
      const searchBox = enableSearch ? document.getElementById(searchBoxId) : null;
      const searchText = searchBox ? searchBox.value.toLowerCase() : '';

      filterItems.forEach((item, index) => {
        if (!item.dataset.orderIndex) {
          item.dataset.orderIndex = String(index);
        }

        const input = item.querySelector('input');
        const labelText = item.querySelector('.filter-label').textContent.toLowerCase();
        const count = item.querySelector('.facet-count').textContent;

        // Hide zero-count options only when they are not currently selected.
        // Selected zero-count options remain visible so they can be unselected.
        if (count === '0' && !input.checked && !(attributeName === 'digital' && input.value === 'support-app')) {
          item.style.display = 'none';
          return;
        }

        // Show items based on search text or selection
        if (input.checked || !enableSearch || labelText.includes(searchText)) {
          item.style.display = 'flex';
        } else {
          item.style.display = 'none';
        }
      });

      if (attributeName === 'digital') {
        const supportAppsItem = filterItems.find(item => item.querySelector('input[value="support-app"]'));
        if (supportAppsItem) supportAppsItem.style.display = 'flex';
        clearDigitalButton.hidden = !filterItems.some(item => item.querySelector('input[name="digital"]')?.checked);
      }

      // Keep selected options grouped at the top while preserving original order.
      const sortedFilterItems = [...filterItems].sort((a, b) => {
        const aChecked = a.querySelector('input')?.checked ? 0 : 1;
        const bChecked = b.querySelector('input')?.checked ? 0 : 1;
        if (aChecked !== bChecked) return aChecked - bChecked;

        return Number(a.dataset.orderIndex) - Number(b.dataset.orderIndex);
      });

      sortedFilterItems.forEach(item => {
        dropdownContent.appendChild(item);
      });

      // Reapply event listeners to all visible inputs
      const visibleInputs = Array.from(newContainer.querySelectorAll('.filter-item input')).filter(input => input.closest('.filter-item').style.display !== 'none');
      visibleInputs.forEach(input => {
        input.removeEventListener('change', onFilterChange); // Remove any existing listener to avoid duplicates
        input.addEventListener('change', (event) => {
          onFilterChange(); // Call the external filter change handler
          refreshVisibleItems(); // Refresh items to update visibility
        });
      });
    };

    // Add event listener for search box if enabled
    if (enableSearch) {
      const searchBox = document.getElementById(searchBoxId); // Access search box by dynamic ID
      const clearButton = document.getElementById(clearButtonId); // Access clear button by dynamic ID

      searchBox.addEventListener('click', (event) => {
        event.stopPropagation(); // Stop the click event from propagating to the <details> element
      });

      searchBox.addEventListener('input', refreshVisibleItems);

      // Clear button functionality
      clearButton.addEventListener('click', (event) => {
        event.stopPropagation(); // Prevent dropdown menu from closing
        searchBox.value = ''; // Clear the search box
        refreshVisibleItems(); // Refresh the dropdown to show all items
      });
    }

    // Reapply filters when dropdown is reopened
    newContainer.addEventListener('toggle', function () {
      if (this.open) {
        refreshVisibleItems();
      }
    });

    // Initial setup for visible items
    refreshVisibleItems();

    newContainer.addEventListener('toggle', function (event) {
      const dropdownContent = this.querySelector('.filter-dropdown-content');
      const summaryElement = this.querySelector('summary');
      if (!dropdownContent || !summaryElement) return;

      if (this.open) {
        this.style.position = 'relative';
        dropdownContent.style.position = 'absolute';
        dropdownContent.style.top = `${summaryElement.offsetHeight}px`;
        dropdownContent.style.left = '0';
        dropdownContent.style.zIndex = '1050';
        dropdownContent.style.minWidth = `${summaryElement.offsetWidth}px`;
        dropdownContent.style.display = 'flex';
        dropdownContent.style.overflowY = 'auto';

        // clientWidth, not innerWidth: mobile viewports expand to fit
        // overflowing content, which would hide the very overflow we measure
        const viewportMargin = 8;
        const viewportWidth = document.documentElement.clientWidth;
        const contentRect = dropdownContent.getBoundingClientRect();
        const overflowRight = contentRect.right - (viewportWidth - viewportMargin);
        if (overflowRight > 0) {
          const maxShift = Math.max(contentRect.left - viewportMargin, 0);
          dropdownContent.style.left = `${-Math.min(overflowRight, maxShift)}px`;
        }

        scrollHandler();
        window.addEventListener('scroll', scrollHandler, {
          passive: true
        });
        window.addEventListener('resize', scrollHandler, {
          passive: true
        });

      } else {
        this.style.position = '';
        dropdownContent.style.position = '';
        dropdownContent.style.top = '';
        dropdownContent.style.left = '';
        dropdownContent.style.zIndex = '';
        dropdownContent.style.minWidth = '';
        dropdownContent.style.display = '';
        dropdownContent.style.maxHeight = '';
        dropdownContent.style.overflowY = '';

        window.removeEventListener('scroll', scrollHandler);
        window.removeEventListener('resize', scrollHandler);
      }
    });

    const summary = newContainer.querySelector('summary');
    if (summary) {
      summary.addEventListener('click', function (e) {
        const details = this.parentElement;
        if (details.open) {
          e.preventDefault();
          details.open = false;
        }
      });
    }
  }
}

function updateClearButtonVisibility(filters) {
  const clearContainer = document.getElementById('clear-all');
  if (!clearContainer) return;

  const {
    query,
    selectedCategories,
    selectedMechanics,
    selectedPlayerFilter,
    selectedWeight,
    selectedPlayingTime,
    selectedPreviousPlayers,
    selectedMinAge,
    selectedNumPlays,
    selectedPublishers,
    selectedDesigners,
    selectedArtists,
    selectedYears,
    selectedStatus,
    selectedWishlist,
    selectedDigital,
    selectedCrowdfundingSite,
    hideDigitalOnly,
    selectedAgeRange,
    selectedUseCommunityAge
  } = filters;

  const ageSlider = getSelectedSlider('facet-age-range');

  const isAnyFilterActive =
    (query && query !== '') ||
    (selectedCategories && selectedCategories.length > 0) ||
    (selectedMechanics && selectedMechanics.length > 0) ||
    (selectedPlayerFilter && selectedPlayerFilter !== 'any') ||
    (selectedWeight && selectedWeight.length > 0) ||
    (selectedPlayingTime && selectedPlayingTime.length > 0) ||
    (selectedPreviousPlayers && selectedPreviousPlayers.length > 0) ||
    selectedMinAge !== null ||
    selectedNumPlays !== null ||
    (selectedPublishers && selectedPublishers.length > 0) ||
    (selectedDesigners && selectedDesigners.length > 0) ||
    (selectedArtists && selectedArtists.length > 0) ||
    (selectedYears && selectedYears.length > 0) ||
    (selectedStatus && selectedStatus.length > 0) ||
    (selectedWishlist && selectedWishlist.length > 0) ||
    (selectedDigital && selectedDigital.length > 0) ||
    (selectedCrowdfundingSite && selectedCrowdfundingSite.length > 0) ||
    selectedUseCommunityAge ||
    (selectedAgeRange && selectedAgeRange.min > ageSlider.min_init) ||
    (selectedAgeRange && selectedAgeRange.max < ageSlider.max_init);

  clearContainer.style.display = isAnyFilterActive ? 'flex' : 'none';
}

function updateFilterActiveStates(filters) {
  // Update categories filter
  const categoriesFilter = document.getElementById('facet-categories');
  if (categoriesFilter) {
    if (filters.selectedCategories && filters.selectedCategories.length > 0) {
      categoriesFilter.classList.add('filter-active');
    } else {
      categoriesFilter.classList.remove('filter-active');
    }
  }

  // Update mechanics filter
  const mechanicsFilter = document.getElementById('facet-mechanics');
  if (mechanicsFilter) {
    if (filters.selectedMechanics && filters.selectedMechanics.length > 0) {
      mechanicsFilter.classList.add('filter-active');
    } else {
      mechanicsFilter.classList.remove('filter-active');
    }
  }

  // Update players filter
  const playersFilter = document.getElementById('facet-players');
  if (playersFilter) {
    if (filters.selectedPlayerFilter && filters.selectedPlayerFilter !== 'any') {
      playersFilter.classList.add('filter-active');
    } else {
      playersFilter.classList.remove('filter-active');
    }
  }

  // Update weight filter
  const weightFilter = document.getElementById('facet-weight');
  if (weightFilter) {
    if (filters.selectedWeight && filters.selectedWeight.length > 0) {
      weightFilter.classList.add('filter-active');
    } else {
      weightFilter.classList.remove('filter-active');
    }
  }

  // Update playing time filter
  const playingTimeFilter = document.getElementById('facet-playing-time');
  if (playingTimeFilter) {
    if (filters.selectedPlayingTime && filters.selectedPlayingTime.length > 0) {
      playingTimeFilter.classList.add('filter-active');
    } else {
      playingTimeFilter.classList.remove('filter-active');
    }
  }

  // Update min age filter
  const minAgeFilter = document.getElementById('facet-min-age');
  if (minAgeFilter) {
    if (filters.selectedMinAge !== null) {
      minAgeFilter.classList.add('filter-active');
    } else {
      minAgeFilter.classList.remove('filter-active');
    }
  }

  // Update previous players filter
  const prevPlayersFilter = document.getElementById('facet-previous-players');
  if (prevPlayersFilter) {
    if (filters.selectedPreviousPlayers && filters.selectedPreviousPlayers.length > 0) {
      prevPlayersFilter.classList.add('filter-active');
    } else {
      prevPlayersFilter.classList.remove('filter-active');
    }
  }

  // Update number of plays filter
  const numPlaysFilter = document.getElementById('facet-numplays');
  if (numPlaysFilter) {
    if (filters.selectedNumPlays !== null) {
      numPlaysFilter.classList.add('filter-active');
    } else {
      numPlaysFilter.classList.remove('filter-active');
    }
  }

  // Update publishers filter
  const publishersFilter = document.getElementById('facet-publishers');
  if (publishersFilter) {
    if (filters.selectedPublishers && filters.selectedPublishers.length > 0) {
      publishersFilter.classList.add('filter-active');
    } else {
      publishersFilter.classList.remove('filter-active');
    }
  }

    // Update designers filter
    const designersFilters = document.getElementById('facet-designers');
    if (designersFilters) {
      if (filters.selectedDesigners && filters.selectedDesigners.length > 0) {
        designersFilters.classList.add('filter-active');
      } else {
        designersFilters.classList.remove('filter-active');
      }
    }

    // Update artists filter
    const artistsFilters = document.getElementById('facet-artists');
    if (artistsFilters) {
      if (filters.selectedArtists && filters.selectedArtists.length > 0) {
        artistsFilters.classList.add('filter-active');
      } else {
        artistsFilters.classList.remove('filter-active');
      }
    }

    // Update year filter
    const yearsFilters = document.getElementById('facet-years');
    if (yearsFilters) {
      if (filters.selectedYears && filters.selectedYears.length > 0) {
        yearsFilters.classList.add('filter-active');
      } else {
        yearsFilters.classList.remove('filter-active');
      }
    }

    // Update status filter
    const statusFilters = document.getElementById('facet-status');
    if (statusFilters) {
      if (filters.selectedStatus && filters.selectedStatus.length > 0) {
        statusFilters.classList.add('filter-active');
      } else {
        statusFilters.classList.remove('filter-active');
      }
    }

    // Update wishlist priority filter
    const wishlistFilters = document.getElementById('facet-wishlist');
    if (wishlistFilters) {
      if (filters.selectedWishlist && filters.selectedWishlist.length > 0) {
        wishlistFilters.classList.add('filter-active');
      } else {
        wishlistFilters.classList.remove('filter-active');
      }
    }

    const digitalFilters = document.getElementById('facet-digital');
    if (digitalFilters) {
      if (filters.selectedDigital && filters.selectedDigital.length > 0) {
        digitalFilters.classList.add('filter-active');
      } else {
        digitalFilters.classList.remove('filter-active');
      }
    }

    const crowdfundingSiteFilters = document.getElementById('facet-crowdfunding-site');
    if (crowdfundingSiteFilters) {
      if (filters.selectedCrowdfundingSite && filters.selectedCrowdfundingSite.length > 0) {
        crowdfundingSiteFilters.classList.add('filter-active');
      } else {
        crowdfundingSiteFilters.classList.remove('filter-active');
      }
    }

    // Update age range priority filter
    const ageRangeFilters = document.getElementById('facet-age-range');
    const ageSlider = getSelectedSlider('facet-age-range');

    if (ageRangeFilters) {
      if (filters.selectedUseCommunityAge || (filters.selectedAgeRange && (filters.selectedAgeRange.min > ageSlider.min_init || filters.selectedAgeRange.max < ageSlider.max_init))) {
        ageRangeFilters.classList.add('filter-active');
      } else {
        ageRangeFilters.classList.remove('filter-active');
      }
    }
}

function getFiltersFromURL() {
  const params = new URLSearchParams(window.location.search);
  const minAgeParam = params.get('min_age');
  const numPlaysParam = params.get('numplays');
  const ageRangeParam = params.get('age');

  return {
    query: params.get('q') || '',
    selectedCategories: params.get('categories')?.split(',').filter(Boolean) || [],
    selectedMechanics: params.get('mechanics')?.split(',').filter(Boolean) || [],
    selectedPlayerFilter: params.get('players') || 'any',
    selectedWeight: params.get('weight')?.split(',').filter(Boolean) || [],
    selectedPlayingTime: params.get('playing_time')?.split(',').filter(Boolean) || [],
    selectedPreviousPlayers: params.get('previous_players')?.split(',').filter(Boolean) || [],
    selectedMinAge: minAgeParam ? { min: Number(minAgeParam.split('-')[0]), max: Number(minAgeParam.split('-')[1]) } : null,
    selectedNumPlays: numPlaysParam ? { min: Number(numPlaysParam.split('-')[0]), max: Number(numPlaysParam.split('-')[1]) } : null,
    selectedPublishers: params.get('publishers')?.split(',').filter(Boolean) || [],
    selectedDesigners: params.get('designers')?.split(',').filter(Boolean) || [],
    selectedArtists: params.get('artists')?.split(',').filter(Boolean) || [],
    selectedYears: params.get('years')?.split(',').filter(Boolean) || [],
    selectedStatus: params.get('status')?.split(',').filter(Boolean) || [],
    selectedWishlist: params.get('wishlist')?.split(',').filter(Boolean) || [],
    selectedDigital: params.get('digital')?.split(',').filter(Boolean) || [],
    selectedCrowdfundingSite: params.get('crowdfunding_site')?.split(',').filter(Boolean) || [],
    hideDigitalOnly: true,
    selectedAgeRange: ageRangeParam ? { min: Number(ageRangeParam.split('-')[0]), max: Number(ageRangeParam.split('-')[1]) } : null,
    selectedUseCommunityAge: params.get('age_source') === 'community',
    sortBy: params.get('sort') || 'name',
    page: Number(params.get('page')) || 1
  };
}

function getFiltersFromUI() {
  const query = document.getElementById('search-input')?.value.toLowerCase().trim() || '';
  const selectedCategories = getSelectedValues('categories');
  const selectedMechanics = getSelectedValues('mechanics');
  const selectedPlayerFilter = document.querySelector('input[name="players"]:checked')?.value || 'any';
  const selectedWeight = getSelectedValues('weight');
  const selectedPlayingTime = getSelectedValues('playing_time');
  const selectedPreviousPlayers = getSelectedValues('previous_players');
  const selectedMinAge = getSelectedRange('min_age');
  const selectedNumPlays = getSelectedRange('numplays');
  const selectedPublishers = getSelectedValues('publishers');
  const selectedDesigners = getSelectedValues('designers');
  const selectedArtists = getSelectedValues('artists');
  const selectedYears = getSelectedValues('years');
  const selectedStatus = getSelectedValues('status');
  const selectedWishlist = getSelectedValues('wishlist');
  const selectedDigital = getSelectedValues('digital');
  const selectedCrowdfundingSite = getSelectedValues('crowdfunding_site');
  const hideDigitalOnly = Boolean(document.getElementById('hide-digital-only')?.checked);
  const selectedAgeRange = getSelectedSlider('facet-age-range');
  const selectedUseCommunityAge = Boolean(document.getElementById('age-community-toggle')?.checked);
  const sortBy = document.getElementById('sort-select')?.value || 'name';

  return {
    query,
    selectedCategories,
    selectedMechanics,
    selectedPlayerFilter,
    selectedWeight,
    selectedPlayingTime,
    selectedPreviousPlayers,
    selectedMinAge,
    selectedNumPlays,
    selectedPublishers,
    selectedDesigners,
    selectedArtists,
    selectedYears,
    selectedStatus,
    selectedWishlist,
    selectedDigital,
    selectedCrowdfundingSite,
    hideDigitalOnly,
    selectedAgeRange,
    selectedUseCommunityAge,
    sortBy,
    page: currentPage
  };
}

function updateURLWithFilters(filters) {
  const params = new URLSearchParams();

  if (filters.query) params.set('q', filters.query);
  if (filters.selectedCategories?.length) params.set('categories', filters.selectedCategories.join(','));
  if (filters.selectedMechanics?.length) params.set('mechanics', filters.selectedMechanics.join(','));
  if (filters.selectedPlayerFilter && filters.selectedPlayerFilter !== 'any') params.set('players', filters.selectedPlayerFilter);
  if (filters.selectedWeight?.length) params.set('weight', filters.selectedWeight.join(','));
  if (filters.selectedPlayingTime?.length) params.set('playing_time', filters.selectedPlayingTime.join(','));
  if (filters.selectedPreviousPlayers?.length) params.set('previous_players', filters.selectedPreviousPlayers.join(','));
  if (filters.selectedMinAge) params.set('min_age', `${filters.selectedMinAge.min}-${filters.selectedMinAge.max}`);
  if (filters.selectedNumPlays) params.set('numplays', `${filters.selectedNumPlays.min}-${filters.selectedNumPlays.max}`);
  if (filters.selectedPublishers?.length) params.set('publishers', filters.selectedPublishers.join(','));
  if (filters.selectedDesigners?.length) params.set('designers', filters.selectedDesigners.join(','));
  if (filters.selectedArtists?.length) params.set('artists', filters.selectedArtists.join(','));
  if (filters.selectedYears?.length) params.set('year', filters.selectedYears.join(','));
  if (filters.selectedStatus?.length) params.set('status', filters.selectedStatus.join(','));
  if (filters.selectedWishlist?.length) params.set('wishlist', filters.selectedWishlist.join(','));
  if (filters.selectedDigital?.length) params.set('digital', filters.selectedDigital.join(','));
  if (filters.selectedCrowdfundingSite?.length) params.set('crowdfunding_site', filters.selectedCrowdfundingSite.join(','));
  // Hide-digital is intentionally session-local and always defaults on after reload.
  if (filters.selectedAgeRange) params.set('age', `${filters.selectedAgeRange.min}-${filters.selectedAgeRange.max}`);
  if (filters.selectedUseCommunityAge) params.set('age_source', 'community');
  if (filters.sortBy && filters.sortBy !== 'name') params.set('sort', filters.sortBy);
  if (filters.page && filters.page > 1) params.set('page', filters.page);

  const newUrl = `${window.location.pathname}?${params.toString()}`;
  history.replaceState(filters, '', newUrl);
}

function updateUIFromState(state) {
  document.getElementById('search-input').value = state.query;
  const digitalOnlyToggle = document.getElementById('hide-digital-only');

  // Update the clear button visibility based on the input value
  const clearButton = document.getElementById("clear-button");
  clearButton.style.display = state.query ? "block" : "none";


  document.querySelectorAll('input[type="checkbox"]').forEach(cb => cb.checked = false);
  document.querySelectorAll('input[type="radio"][name="digital"]').forEach(radio => radio.checked = false);
  if (digitalOnlyToggle) digitalOnlyToggle.checked = Boolean(state.hideDigitalOnly);

  const checkboxFilters = {
    'categories': state.selectedCategories,
    'mechanics': state.selectedMechanics,
    'weight': state.selectedWeight,
    'playing_time': state.selectedPlayingTime,
    'previous_players': state.selectedPreviousPlayers,
    'publishers': state.selectedPublishers,
    'artists': state.selectedArtists,
    'designers': state.selectedDesigners,
    'years': state.selectedYears,
    'status': state.selectedStatus,
    'wishlist': state.selectedWishlist,
    'crowdfunding_site': state.selectedCrowdfundingSite,
  };

  for (const name in checkboxFilters) {
    const values = checkboxFilters[name];
    if (values?.length) {
      values.forEach(value => {
        const cb = document.querySelector(`input[type="checkbox"][name="${name}"][value="${CSS.escape(value)}"]`);
        if (cb) cb.checked = true;
      });
    }
  }

  if (state.selectedDigital?.length) {
    const digitalRadio = document.querySelector(`input[type="radio"][name="digital"][value="${CSS.escape(state.selectedDigital[0])}"]`);
    if (digitalRadio) digitalRadio.checked = true;
  }

  const playerRadio = document.querySelector(`input[name="players"][value="${state.selectedPlayerFilter}"]`);
  if (playerRadio) playerRadio.checked = true;

  // Always handle player filter sub-options visibility
  const allPlayerLabels = document.querySelectorAll('#facet-players label.filter-item[data-level]');

  if (state.selectedPlayerFilter && state.selectedPlayerFilter !== 'any') {
    if (state.selectedPlayerFilter.includes('-')) {
      // A sub-option is selected - show all sub-options for the same parent
      const parentValue = state.selectedPlayerFilter.split('-')[0];
      allPlayerLabels.forEach(label => {
        const level = parseInt(label.dataset.level, 10);
        if (level > 0) {
          label.style.display = label.dataset.parentValue === parentValue ? 'flex' : 'none';
        }
      });
    } else {
      // A main player count is selected - show its sub-options
      const mainValue = state.selectedPlayerFilter;
      allPlayerLabels.forEach(label => {
        const level = parseInt(label.dataset.level, 10);
        if (level > 0) {
          label.style.display = label.dataset.parentValue === mainValue ? 'flex' : 'none';
        }
      });
    }
  } else {
    // Hide all sub-options when "any" is selected
    allPlayerLabels.forEach(label => {
      const level = parseInt(label.dataset.level, 10);
      if (level > 0) {
        label.style.display = 'none';
      }
    });
  }

  const minAgeValue = state.selectedMinAge ? `${state.selectedMinAge.min}-${state.selectedMinAge.max}` : '0-100';
  const minAgeRadio = document.querySelector(`input[name="min_age"][value="${minAgeValue}"]`);
  if (minAgeRadio) minAgeRadio.checked = true;

  const numPlaysValue = state.selectedNumPlays ? `${state.selectedNumPlays.min}-${state.selectedNumPlays.max}` : '0-9999';
  const numPlaysRadio = document.querySelector(`input[name="numplays"][value="${numPlaysValue}"]`);
  if (numPlaysRadio) numPlaysRadio.checked = true;

  const ageToggle = document.getElementById('age-community-toggle');
  if (ageToggle) {
    ageToggle.checked = Boolean(state.selectedUseCommunityAge);
  }
  updateAgeRangeSliderBounds(false);

  if (state.selectedAgeRange) {
    const sliderDropdown = document.getElementById('facet-age-range');
    const sliderMin = parseInt(sliderDropdown.getAttribute('data-min'), 10);
    const sliderMax = parseInt(sliderDropdown.getAttribute('data-max'), 10);
    const clampedMin = Math.max(sliderMin, Math.min(sliderMax, state.selectedAgeRange.min));
    const clampedMax = Math.max(clampedMin, Math.min(sliderMax, state.selectedAgeRange.max));
    setSliderRange('facet-age-range', clampedMin, clampedMax, false);
  } else {
    resetSlider('facet-age-range', false);
  }

  document.getElementById('sort-select').value = state.sortBy;
  currentPage = state.page;
}

function onFilterChange(resetPage = true) {
  const state = getFiltersFromUI();
  if (resetPage) {
    state.page = 1;
    currentPage = 1;
  }
  updateURLWithFilters(state);
  applyFiltersAndSort(state);
  updateResults();
  updateStats();
}

function setupClearAllButton() {
  const clearContainer = document.getElementById('clear-all');
  const button = createElement('button', {
    id: 'clear-filters',
    className: 'clear-button'
  }, 'Clear filters');
  button.addEventListener('click', clearAllFilters);

  clearContainer.appendChild(button);
  clearContainer.style.display = 'none';
}

function filterGames(gamesToFilter, filters) {
  const {
    query,
    selectedCategories,
    selectedMechanics,
    selectedPlayerFilter,
    selectedWeight,
    selectedPlayingTime,
    selectedPreviousPlayers,
    selectedMinAge,
    selectedNumPlays,
    selectedPublishers,
    selectedDesigners,
    selectedArtists,
    selectedYears,
    selectedStatus,
    selectedWishlist,
    selectedDigital,
    selectedCrowdfundingSite,
    hideDigitalOnly,
    selectedAgeRange,
    selectedUseCommunityAge
  } = filters;

  var ftsQueryResults = [];
  if (query) {
    ftsQueryResults = ftsSearch(query);
  }

  const matchingGames = gamesToFilter.filter(game => {
    if (hideDigitalOnly && game.tags.includes('unowned')) {
      return false;
    }

    if (query) {
      if (!ftsQueryResults.includes(game.id)) {
        return false;
      }
    }

    // TODO Decide if this should look at names (publisher, artist, designer)
    // also this would be great to add Soundex or Tokenized searching (like FTS)
    // if (query && !game.name.toLowerCase().includes(query) &&
    //     !game.description.toLowerCase().includes(query) &&
    //     (game.alternate_names.filter(item =>
    //       item.toLowerCase().indexOf(query.toLowerCase()) !== -1).length == 0) &&
    //     (game.families.filter(item =>
    //       item.name.toLowerCase().indexOf(query.toLowerCase()) !== -1).length == 0) &&
    //     (game.contained.filter(item =>
    //       item.name.toLowerCase().indexOf(query.toLowerCase()) !== -1).length == 0) &&
    //     (game.reimplementedby.filter(item =>
    //       item.name.toLowerCase().indexOf(query.toLowerCase()) !== -1).length == 0) &&
    //     (game.reimplements.filter(item =>
    //       item.name.toLowerCase().indexOf(query.toLowerCase()) !== -1).length == 0) &&
    //     (game.integrates.filter(item =>
    //       item.name.toLowerCase().indexOf(query.toLowerCase()) !== -1).length == 0) &&
    //     (game.expansions.filter(item =>
    //       item.name.toLowerCase().indexOf(query.toLowerCase()) !== -1).length == 0) &&
    //     (game.wl_exp.filter(item =>
    //       item.name.toLowerCase().indexOf(query.toLowerCase()) !== -1).length == 0) &&
    //     (game.po_exp.filter(item =>
    //       item.name.toLowerCase().indexOf(query.toLowerCase()) !== -1).length == 0) &&
    //     (game.accessories.filter(item =>
    //       item.name.toLowerCase().indexOf(query.toLowerCase()) !== -1).length == 0) &&
    //     (game.wl_acc.filter(item =>
    //       item.name.toLowerCase().indexOf(query.toLowerCase()) !== -1).length == 0) &&
    //     (game.po_acc.filter(item =>
    //       item.name.toLowerCase().indexOf(query.toLowerCase()) !== -1).length == 0)
    //     ) {
    //   return false;
    // }

    if (selectedCategories.length > 0 &&
      !selectedCategories.some(cat => game.categories.includes(cat))) {
      return false;
    }

    if (selectedMechanics.length > 0 &&
      !selectedMechanics.some(mech => game.mechanics.includes(mech))) {
      return false;
    }

    if (selectedPlayerFilter && selectedPlayerFilter !== 'any') {
      // Handle both simple player count (e.g., "2") and detailed format (e.g., "2-best")
      const filterParts = selectedPlayerFilter.split('-');
      const targetPlayers = Number(filterParts[0]);
      const requiredType = filterParts.length > 1 ? filterParts[1] : null;

      if (!isNaN(targetPlayers)) {
        const match = game.players.some(([count, type]) => {
          if (!count || type === 'not recommended') return false;

          // If a specific recommendation type is required, check for it
          if (requiredType && type !== requiredType) return false;

          const parsed = parsePlayerCount(count);
          if (parsed.open) {
            return targetPlayers === parsed.min;
          }
          return targetPlayers >= parsed.min && targetPlayers <= parsed.max;
        });

        if (!match) {
          return false;
        }
      }
    }

    if (selectedWeight.length > 0) {
      const gameWeightName = getComplexityName(game.weight);
      if (!gameWeightName || !selectedWeight.includes(gameWeightName)) {
        return false;
      }
    }

    if (selectedPlayingTime.length > 0 && !selectedPlayingTime.includes(game.playing_time)) {
      return false;
    }

    if (selectedPreviousPlayers.length > 0 &&
      !selectedPreviousPlayers.some(player => game.previous_players.includes(player))) {
      return false;
    }

    if (selectedMinAge && (game.min_age < selectedMinAge.min || game.min_age > selectedMinAge.max)) {
      return false;
    }

    if (selectedNumPlays && (game.numplays < selectedNumPlays.min || game.numplays > selectedNumPlays.max)) {
      return false;
    }

    if (selectedPublishers.length > 0 &&
      !selectedPublishers.some(pub => game.publishers.find(obj => obj.name === pub))) {
      return false;
    }

    if (selectedDesigners.length > 0 &&
      !selectedDesigners.some(pub => game.designers.find(obj => obj.name === pub))) {
      return false;
    }

    if (selectedArtists.length > 0 &&
      !selectedArtists.some(pub => game.artists.find(obj => obj.name === pub))) {
      return false;
    }

    if (selectedYears.length > 0 &&
      !selectedYears.includes("" + game.year)) {
      return false;
    }

    if (selectedStatus.length > 0 &&
      !selectedStatus.some(stat => game.tags.includes(stat))) {
      return false;
    }

    if (selectedWishlist.length > 0 &&
      !selectedWishlist.some(wl => game.wishlist_priority === wl)) {
      return false;
    }

    if (selectedDigital.length > 0) {
      const flags = gameDigitalFlags(game);
      const digitalMatches = selectedDigital.some(sel => {
        switch (sel) {
          case 'any':
            return flags.hasAny;
          case 'online':
            return flags.hasOnline;
          case 'support-app':
            return flags.hasSupportApp;
          case 'android':
            return flags.platforms.android.any;
          case 'ios':
            return flags.platforms.ios.any;
          case 'pc':
            return flags.platforms.pc.any;
          case 'android-owned':
            return flags.platforms.android.owned;
          case 'android-wishlisted':
            return flags.platforms.android.wishlisted;
          case 'android-preordered':
            return flags.platforms.android.preordered;
          case 'android-monthly-subscription':
            return flags.platforms.android.monthlySubscription;
          case 'android-support-app':
            return flags.platforms.android.supportApp;
          case 'ios-owned':
            return flags.platforms.ios.owned;
          case 'ios-wishlisted':
            return flags.platforms.ios.wishlisted;
          case 'ios-preordered':
            return flags.platforms.ios.preordered;
          case 'ios-monthly-subscription':
            return flags.platforms.ios.monthlySubscription;
          case 'ios-support-app':
            return flags.platforms.ios.supportApp;
          case 'pc-owned':
            return flags.platforms.pc.owned;
          case 'pc-wishlisted':
            return flags.platforms.pc.wishlisted;
          case 'pc-preordered':
            return flags.platforms.pc.preordered;
          case 'pc-monthly-subscription':
            return flags.platforms.pc.monthlySubscription;
          case 'pc-support-app':
            return flags.platforms.pc.supportApp;
          default:
            return false;
        }
      });

      if (!digitalMatches) {
        return false;
      }
    }

    if (selectedCrowdfundingSite.length > 0) {
      const crowdfundingSites = new Set(
        (readDigitalEntry(game).crowdfunding_links || []).map(getCrowdfundingSite).filter(Boolean)
      );
      if (!selectedCrowdfundingSite.some(site => crowdfundingSites.has(site))) {
        return false;
      }
    }

    const selectedAgeValue = getAgeValueForFilter(game, selectedUseCommunityAge);
    if (selectedAgeRange && (selectedAgeValue === null || selectedAgeValue < selectedAgeRange.min || selectedAgeValue > selectedAgeRange.max)) {
      return false;
    }

    return true;
  });
  return query ? matchingGames : expandMatchedBoardgameGroups(matchingGames, gamesToFilter);
}

function expandMatchedBoardgameGroups(matchingGames, sourceGames = allGames) {
  const expanded = new Map(matchingGames.map(game => [String(game.collection_id || game.id), game]));
  const gamesByCollectionId = new Map(
    sourceGames.map(game => [String(game.collection_id || game.id), game])
  );
  matchingGames.forEach(game => {
    const group = getCollapsibleBoardgameGroup(game);
    if (!group) return;
    group.memberIds.forEach(collectionId => {
      const member = gamesByCollectionId.get(String(collectionId));
      if (member) expanded.set(String(collectionId), member);
    });
  });
  return Array.from(expanded.values());
}

function updateCountsInDOM(facetId, counts, showZero = false) {
  const facetContainer = document.getElementById(facetId);
  if (!facetContainer) return;

  const filterItems = facetContainer.querySelectorAll('.filter-item');
  filterItems.forEach(item => {
    const input = item.querySelector('input');
    if (!input) return;

    const value = input.value;
    const countSpan = item.querySelector('.facet-count');

    if (countSpan) {
      const newCount = counts[value] || 0;
      countSpan.textContent = newCount;

      // Special handling for player filter hierarchical structure
      if (facetId === 'facet-players') {
        const level = parseInt(item.dataset.level, 10) || 0;

        if (level > 0) {
          // This is a sub-option - show if:
          // 1. Its parent is selected, OR
          // 2. Any sub-option with the same parent is selected, OR
          // 3. This specific sub-option is selected
          const parentValue = item.dataset.parentValue;
          const parentInput = facetContainer.querySelector(`input[value="${parentValue}"]`);
          const anyInput = facetContainer.querySelector(`input[value="any"]`);

          // Check if any sub-option with the same parent is selected
          const anySubOptionSelected = Array.from(facetContainer.querySelectorAll(`input[type="radio"]`))
            .some(radio => radio.checked && radio.value.includes('-') && radio.value.startsWith(parentValue + '-'));

          // Sub-options should be visible if:
          // 1. Their specific parent is selected, OR
          // 2. Any sub-option for this parent is selected
          // AND "Any" is NOT selected
          const shouldShow = ((parentInput && parentInput.checked) || anySubOptionSelected) && !(anyInput && anyInput.checked);

          item.style.display = shouldShow ? 'flex' : 'none';
        } else {
          // This is a main option - show/hide based on count
          if (newCount === 0 && !input.checked && !showZero) {
            item.style.display = 'none';
          } else {
            item.style.display = 'flex';
          }
        }
      } else {
        // Normal handling for other filters
        const keepDigitalSupportAppVisible = facetId === 'facet-digital' && value === 'support-app';
        if (newCount === 0 && !input.checked && !showZero && !keepDigitalSupportAppVisible) {
          item.style.display = 'none';
        } else {
          item.style.display = 'flex';
        }
      }
    }
  });
}

function updateAllFilterCounts(filters) {
  const catFilters = {
    ...filters,
    selectedCategories: []
  };
  const gamesForCatCount = filterGames(allGames, catFilters);
  const categoryCounts = {};
  gamesForCatCount.forEach(game => {
    game.categories.forEach(cat => {
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    });
  });
  updateCountsInDOM('facet-categories', categoryCounts);

  const mechFilters = {
    ...filters,
    selectedMechanics: []
  };
  const gamesForMechCount = filterGames(allGames, mechFilters);
  const mechanicCounts = {};
  gamesForMechCount.forEach(game => {
    game.mechanics.forEach(mech => {
      mechanicCounts[mech] = (mechanicCounts[mech] || 0) + 1;
    });
  });
  updateCountsInDOM('facet-mechanics', mechanicCounts);

  const playerFilters = {
    ...filters,
    selectedPlayerFilter: 'any'
  };
  const gamesForPlayerCount = filterGames(allGames, playerFilters);
  const playerCounts = {};
  document.querySelectorAll('#facet-players input[type="radio"]').forEach(radio => {
    const value = radio.value;
    if (value === 'any') {
      playerCounts[value] = gamesForPlayerCount.length;
    } else {
      const targetPlayers = Number(value);
      const count = gamesForPlayerCount.filter(game =>
        game.players.some(([playerCount, type]) => {
          if (type === 'not recommended') return false;
          const {
            min,
            max
          } = parsePlayerCount(playerCount);
          return targetPlayers >= min && targetPlayers <= max;
        })
      ).length;
      playerCounts[value] = count;
    }
  });
  updateCountsInDOM('facet-players', playerCounts, true);

  const weightFilters = {
    ...filters,
    selectedWeight: []
  };
  const gamesForWeightCount = filterGames(allGames, weightFilters);
  const weightCounts = {};
  gamesForWeightCount.forEach(game => {
    if (game.weight) {
      const name = getComplexityName(game.weight);
      if (name) {
        weightCounts[name] = (weightCounts[name] || 0) + 1;
      }
    }
  });
  updateCountsInDOM('facet-weight', weightCounts);

  const playingTimeFilters = {
    ...filters,
    selectedPlayingTime: []
  };
  const gamesForPlayingTimeCount = filterGames(allGames, playingTimeFilters);
  const playingTimeCounts = {};
  gamesForPlayingTimeCount.forEach(game => {
    if (game.playing_time) {
      playingTimeCounts[game.playing_time] = (playingTimeCounts[game.playing_time] || 0) + 1;
    }
  });
  updateCountsInDOM('facet-playing-time', playingTimeCounts);

  const minAgeFilters = {
    ...filters,
    selectedMinAge: null
  };
  const gamesForMinAgeCount = filterGames(allGames, minAgeFilters);
  const minAgeCounts = {};
  document.querySelectorAll('#facet-min-age input[type="radio"]').forEach(radio => {
    const value = radio.value;
    const [min, max] = value.split('-').map(Number);
    if (value === '0-100') {
      minAgeCounts[value] = gamesForMinAgeCount.length;
    } else {
      const count = gamesForMinAgeCount.filter(game => game.min_age >= min && game.min_age <= max).length;
      minAgeCounts[value] = count;
    }
  });
  updateCountsInDOM('facet-min-age', minAgeCounts, true);

  const prevPlayersFilters = {
    ...filters,
    selectedPreviousPlayers: []
  };
  const gamesForPrevPlayersCount = filterGames(allGames, prevPlayersFilters);
  const prevPlayerCounts = {};
  gamesForPrevPlayersCount.forEach(game => {
    game.previous_players.forEach(player => {
      prevPlayerCounts[player] = (prevPlayerCounts[player] || 0) + 1;
    });
  });
  updateCountsInDOM('facet-previous-players', prevPlayerCounts);

  const numPlaysFilters = {
    ...filters,
    selectedNumPlays: null
  };
  const gamesForNumPlaysCount = filterGames(allGames, numPlaysFilters);
  const numPlaysCounts = {};
  document.querySelectorAll('#facet-numplays input[type="radio"]').forEach(radio => {
    const value = radio.value;
    const [min, max] = value.split('-').map(Number);
    if (value === '0-9999') {
      numPlaysCounts[value] = gamesForNumPlaysCount.length;
    } else {
      const count = gamesForNumPlaysCount.filter(game => game.numplays >= min && game.numplays <= max).length;
      numPlaysCounts[value] = count;
    }
  });
  updateCountsInDOM('facet-numplays', numPlaysCounts, true);

  const publisherFilters = {
    ...filters,
    selectedPublishers: []
  };
  const gamesForPubCount = filterGames(allGames, publisherFilters);
  const publisherCounts = {};
  gamesForPubCount.forEach(game => {
    game.publishers.forEach(pub => {
      publisherCounts[pub.name] = (publisherCounts[pub.name] || 0) + 1;
    });
  });
  updateCountsInDOM('facet-publishers', publisherCounts);

  const designerFilters = {
    ...filters,
    selectedDesigners: []
  };
  const gamesForDesCount = filterGames(allGames, designerFilters);
  const designerCounts = {};
  gamesForDesCount.forEach(game => {
    game.designers.forEach(des => {
      designerCounts[des.name] = (designerCounts[des.name] || 0) + 1;
    });
  });
  updateCountsInDOM('facet-designers', designerCounts);

  const artistFilters = {
    ...filters,
    selectedArtists: []
  };
  const gamesForArtCount = filterGames(allGames, artistFilters);
  const artistCounts = {};
  gamesForArtCount.forEach(game => {
    game.artists.forEach(art => {
      artistCounts[art.name] = (artistCounts[art.name] || 0) + 1;
    });
  });
  updateCountsInDOM('facet-artists', artistCounts);

  const yearFilters = {
    ...filters,
    selectedYears: []
  };
  const gamesForYearCount = filterGames(allGames, yearFilters);
  const yearCounts = {};
  gamesForYearCount.forEach(game => {
    if (game.year) {
      yearCounts[game.year] = (yearCounts[game.year] || 0) + 1;
    }
  });
  updateCountsInDOM('facet-years', yearCounts);

  const statusFilters = {
    ...filters,
    selectedStatus: []
  };
  const gamesForStatusCount = filterGames(allGames, statusFilters);
  const statusCounts = {};
  gamesForStatusCount.forEach(game => {
    game.tags.forEach(tag => {
      statusCounts[tag] = (statusCounts[tag] || 0) + 1;
    })
  });
  updateCountsInDOM('facet-status', statusCounts);

  const wishlistFilters = {
    ...filters,
    selectedWishlist: []
  };
  const gamesForWLCount = filterGames(allGames, wishlistFilters);
  const wishlistCounts = {};
  gamesForWLCount.forEach(game => {
    if (game.wishlist_priority) {
      wishlistCounts[game.wishlist_priority] = (wishlistCounts[game.wishlist_priority] || 0) + 1;
    }
  });
  updateCountsInDOM('facet-wishlist', wishlistCounts);

  const digitalFilters = {
    ...filters,
    selectedDigital: []
  };
  const gamesForDigitalCount = filterGames(allGames, digitalFilters);
  const digitalCounts = { any: 0, online: 0, 'support-app': 0 };
  DIGITAL_PLATFORMS.forEach((platform) => {
    digitalCounts[platform] = 0;
    digitalCounts[`${platform}-owned`] = 0;
    digitalCounts[`${platform}-wishlisted`] = 0;
    digitalCounts[`${platform}-preordered`] = 0;
    digitalCounts[`${platform}-monthly-subscription`] = 0;
    digitalCounts[`${platform}-support-app`] = 0;
  });
  gamesForDigitalCount.forEach(game => {
    const flags = gameDigitalFlags(game);
    if (flags.hasAny) digitalCounts.any += 1;
    if (flags.hasOnline) digitalCounts.online += 1;
    if (flags.hasSupportApp) digitalCounts['support-app'] += 1;
    DIGITAL_PLATFORMS.forEach((platform) => {
      const platformFlags = flags.platforms[platform];
      if (platformFlags.any) digitalCounts[platform] += 1;
      if (platformFlags.owned) digitalCounts[`${platform}-owned`] += 1;
      if (platformFlags.wishlisted) digitalCounts[`${platform}-wishlisted`] += 1;
      if (platformFlags.preordered) digitalCounts[`${platform}-preordered`] += 1;
      if (platformFlags.monthlySubscription) digitalCounts[`${platform}-monthly-subscription`] += 1;
      if (platformFlags.supportApp) digitalCounts[`${platform}-support-app`] += 1;
    });
  });
  updateCountsInDOM('facet-digital', digitalCounts);

  const crowdfundingSiteFilters = {
    ...filters,
    selectedCrowdfundingSite: []
  };
  const gamesForCrowdfundingSiteCount = filterGames(allGames, crowdfundingSiteFilters);
  const crowdfundingSiteCounts = {};
  gamesForCrowdfundingSiteCount.forEach(game => {
    const sites = new Set(
      (readDigitalEntry(game).crowdfunding_links || []).map(getCrowdfundingSite).filter(Boolean)
    );
    sites.forEach(site => {
      crowdfundingSiteCounts[site] = (crowdfundingSiteCounts[site] || 0) + 1;
    });
  });
  updateCountsInDOM('facet-crowdfunding-site', crowdfundingSiteCounts);

  const ageRangeFilters = {
    ...filters,
    selectedAgeRange: null
  };
  const gamesForAgeRangeCount = filterGames(allGames, ageRangeFilters);
  const ageCounts = {};
  const sliderValues = getSelectedSlider('facet-age-range');
  let count = 0;
  if (sliderValues) {
    count = gamesForAgeRangeCount.filter(game => {
      const ageValue = getAgeValueForFilter(game, filters.selectedUseCommunityAge);
      return ageValue !== null && ageValue >= sliderValues.min && ageValue <= sliderValues.max;
    }).length;
  }
  ageCounts['range'] = count;
  updateCountsInDOM('facet-age-range', ageCounts, true);

}

function applyFiltersAndSort(filters) {
  updateClearButtonVisibility(filters);
  updateFilterActiveStates(filters);
  updateAllFilterCounts(filters);

  filteredGames = filterGames(allGames, filters);

  filteredGames.sort((a, b) => {
    const left = getBoardgameGroupRepresentative(a);
    const right = getBoardgameGroupRepresentative(b);
    const groupComparison = compareGames(left, right, filters.sortBy);
    if (groupComparison !== 0) return groupComparison;
    return String(a.collection_id || a.id).localeCompare(String(b.collection_id || b.id));
  });
}

function getBoardgameGroupRepresentative(game) {
  const group = getCollapsibleBoardgameGroup(game);
  if (!group) return game;
  return allGames.find(item =>
    String(item.collection_id || item.id) === String(group.representativeCollectionId)
  ) || game;
}

function compareGames(a, b, sortBy) {
  const comparison = (() => {
    switch (sortBy) {
      case 'name':
        return a.name.localeCompare(b.name);
      case 'rank':
        return (a.rank || 999999) - (b.rank || 999999);
      case 'rating':
        return (b.rating || 0) - (a.rating || 0);
      case 'numowned':
        return (b.numowned || 0) - (a.numowned || 0);
      case 'numrated':
        return (b.usersrated || 0) - (a.usersrated || 0);
      case 'lastmod':
        return (b.last_modified || 0) - (a.last_modified || 0);
      default:
        return 0;
    }
  })();
  return comparison || a.name.localeCompare(b.name);
}

function getSelectedValues(name) {
  const checkboxes = document.querySelectorAll(`input[name="${name}"]:checked`);
  return Array.from(checkboxes).map(cb => cb.value);
}

function getSelectedRange(name) {
  const radio = document.querySelector(`input[name="${name}"]:checked`);
  if (!radio || radio.value === '0-100' || radio.value === '0-9999') return null;

  const [min, max] = radio.value.split('-').map(Number);
  return { min, max };
}

function getSelectedSlider(sliderId) {
  // Find the slider container using the sliderId
  const sliderDropdown = document.getElementById(sliderId);
  if (!sliderDropdown) {
      console.error('Slider not found! ' + sliderId);
      return null;
  }

  // Query the labels for min and max values
  const minLabel = sliderDropdown.querySelector('.slider-min-label');
  const maxLabel = sliderDropdown.querySelector('.slider-max-label');


  // Retrieve the initial min and max values from data attributes
  const minData = parseInt(sliderDropdown.getAttribute('data-min'), 10);
  const maxData = parseInt(sliderDropdown.getAttribute('data-max'), 10);

  // Parse the values from the labels
  const minValue = parseInt(minLabel.textContent, 10);
  const maxValue = parseInt(maxLabel.textContent, 10);

  if (minValue == minData && maxValue === maxData) {
    return null;
  }

  return { min: minValue, max: maxValue, min_init: minData, max_init: maxData };
}

function clearAllFilters() {
  history.pushState({}, '', window.location.pathname);
  const state = getFiltersFromURL();
  updateUIFromState(state);
  applyFiltersAndSort(state);
  updateResults();
  updateStats();
}

function setSliderRange(sliderId, minValue, maxValue, triggerFilterChange = true) {
  const sliderDropdown = document.getElementById(sliderId);
  if (!sliderDropdown) return;

  const minData = parseInt(sliderDropdown.getAttribute('data-min'), 10);
  const maxData = parseInt(sliderDropdown.getAttribute('data-max'), 10);
  const range = maxData - minData;
  const minHandle = sliderDropdown.querySelector('.slider-min');
  const maxHandle = sliderDropdown.querySelector('.slider-max');
  const minLabel = sliderDropdown.querySelector('.slider-min-label');
  const maxLabel = sliderDropdown.querySelector('.slider-max-label');
  const rangeHighlight = sliderDropdown.querySelector('.slider-range-highlight');

  const minPct = range === 0 ? 0 : ((minValue - minData) / range) * 100;
  const maxPct = range === 0 ? 100 : ((maxValue - minData) / range) * 100;

  minHandle.style.left = `${minPct}%`;
  maxHandle.style.left = `${maxPct}%`;
  minLabel.style.left = `${minPct}%`;
  maxLabel.style.left = `${maxPct}%`;
  minLabel.textContent = String(minValue);
  maxLabel.textContent = String(maxValue);

  if (rangeHighlight) {
    rangeHighlight.style.left = `${minPct}%`;
    rangeHighlight.style.width = `${maxPct - minPct}%`;
  }

  if (triggerFilterChange) {
    onFilterChange();
  }
}

function updateResults() {
  const container = document.getElementById('hits');
  const displayGames = collapseBoardgameGroupsForDisplay(filteredGames);
  const startIdx = (currentPage - 1) * GAMES_PER_PAGE;
  const endIdx = startIdx + GAMES_PER_PAGE;
  const pageGames = displayGames.slice(startIdx, endIdx);

  if (pageGames.length === 0) {
    const template = document.getElementById('no-results-template');
    const clone = template.content.cloneNode(true);
    container.innerHTML = '';
    container.appendChild(clone);
    updatePagination();
    return;
  }

  const gridTemplate = document.getElementById('game-grid-template');
  const gridClone = gridTemplate.content.cloneNode(true);
  const gameGrid = gridClone.querySelector('.game-grid');

  pageGames.forEach(game => {
    const boardgameGroup = getCollapsibleBoardgameGroup(game);
    if (
      boardgameGroup
      && expandedBoardgameGroups.has(boardgameGroup.id)
      && String(boardgameGroup.representativeCollectionId || game.collection_id) === String(game.collection_id)
    ) {
      const gamesByCollectionId = new Map(allGames.map(item => [String(item.collection_id || item.id), item]));
      const memberGames = getExpandedBoardgameGroupMembers(boardgameGroup, gamesByCollectionId);
      memberGames.forEach((member) => {
        const memberCard = renderGameCardWithGroupControls(member, gameGrid);
        if (memberCard) {
          memberCard.dataset.boardgameGroup = boardgameGroup.id;
          memberCard.classList.add('boardgame-group-member');
        }
      });
      return;
    }

    renderGameCardWithGroupControls(game, gameGrid);
  });

  container.innerHTML = '';
  container.appendChild(gridClone);

  on_render();
  requestAnimationFrame(() => renderBoardgameGroupOutlines(gameGrid));
  updatePagination();
}

function renderBoardgameGroupOutlines(gameGrid) {
  gameGrid.querySelectorAll('.boardgame-group-outline').forEach(node => node.remove());
  const groupedCards = new Map();
  gameGrid.querySelectorAll('.boardgame-group-member').forEach((card) => {
    const groupName = card.dataset.boardgameGroup;
    if (!groupName) return;
    const cards = groupedCards.get(groupName) || [];
    cards.push(card);
    groupedCards.set(groupName, cards);
  });

  const gridRect = gameGrid.getBoundingClientRect();
  groupedCards.forEach((cards) => {
    const rows = new Map();
    cards.forEach((card) => {
      const top = Math.round(card.offsetTop);
      const row = rows.get(top) || [];
      row.push(card);
      rows.set(top, row);
    });

    const sortedRows = Array.from(rows.entries()).sort(([a], [b]) => a - b);
    sortedRows.forEach(([, rowCards]) => {
      const rects = rowCards.map((card) => card.getBoundingClientRect());
      const left = Math.min(...rects.map((rect) => rect.left)) - gridRect.left - 3;
      const top = Math.min(...rects.map((rect) => rect.top)) - gridRect.top + 2;
      const right = Math.max(...rects.map((rect) => rect.right)) - gridRect.left + 3;
      const bottom = Math.max(...rects.map((rect) => rect.bottom)) - gridRect.top - 2;
      const outline = createElement('div', { className: 'boardgame-group-outline' });
      Object.assign(outline.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${right - left}px`,
        height: `${bottom - top}px`,
      });
      gameGrid.appendChild(outline);
    });
  });
}

function renderGameCardWithGroupControls(game, gameGrid) {
    const cardFragment = renderGameCard(game);
    const card = cardFragment.querySelector('.game-card');
    const boardgameGroup = getCollapsibleBoardgameGroup(game);
    if (
      card
      && boardgameGroup
      && (
        !boardgameGroup.representativeCollectionId
        || String(boardgameGroup.representativeCollectionId) === String(game.collection_id)
      )
    ) {
      const isExpanded = expandedBoardgameGroups.has(boardgameGroup.id);
      const summary = card.querySelector('.game-summary');
      if (!isExpanded) card.classList.add('boardgame-group-card');
      const count = createElement(
        'span',
        { className: 'boardgame-group-count' },
        String(boardgameGroup.memberCount)
      );
      summary.appendChild(count);
      const toggle = createElement('button', {
        className: 'boardgame-group-toggle',
        type: 'button',
        title: isExpanded
          ? `Collapse ${boardgameGroup.name}`
          : `Show all ${boardgameGroup.memberCount} ${boardgameGroup.name} games`,
        'aria-label': `${isExpanded ? 'Collapse' : 'Expand'} ${boardgameGroup.name} group`,
        'aria-expanded': String(isExpanded),
      });
      const arrow = createElement(
        'span',
        { className: 'material-symbols-rounded', 'aria-hidden': 'true' },
        isExpanded ? 'expand_less' : 'expand_more'
      );
      toggle.appendChild(arrow);
      toggle.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (isExpanded) {
          expandedBoardgameGroups.delete(boardgameGroup.id);
        } else {
          expandedBoardgameGroups.add(boardgameGroup.id);
        }
        const scrollTop = window.scrollY;
        updateResults();
        requestAnimationFrame(() => window.scrollTo({ top: scrollTop }));
      });
      summary.appendChild(toggle);
    }
    gameGrid.appendChild(cardFragment);
    return card;
}

function getCollapsibleBoardgameGroup(game) {
  return (boardgameGroupsByCollection.get(String(game.collection_id)) || [])
    .find(group => group.relationship === 'system' || group.relationship === 'family') || null;
}

function getExpandedBoardgameGroupMembers(group, gamesByCollectionId) {
  return group.memberIds
    .map(collectionId => gamesByCollectionId.get(String(collectionId)))
    .filter(Boolean)
    .sort((a, b) => {
      const aIsRepresentative = String(a.collection_id || a.id) === group.representativeCollectionId;
      const bIsRepresentative = String(b.collection_id || b.id) === group.representativeCollectionId;
      if (aIsRepresentative !== bIsRepresentative) return aIsRepresentative ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

function collapseBoardgameGroupsForDisplay(games) {
  const collapsed = [];
  const emittedGroups = new Set();
  const visibleCollectionIds = new Set(games.map(game => String(game.collection_id)));
  for (const game of games) {
    const group = getCollapsibleBoardgameGroup(game);
    if (!group || !visibleCollectionIds.has(group.representativeCollectionId)) {
      collapsed.push(game);
      continue;
    }
    if (emittedGroups.has(group.id)) continue;
    const representative = games.find(item => String(item.collection_id) === group.representativeCollectionId);
    emittedGroups.add(group.id);
    collapsed.push(representative);
  }
  return collapsed;
}

/**
 * Unified function to render chips with optional hover functionality and dynamic visibility.
 * @param {Array} items - Array of objects containing `id`, `name`, and optionally `image`
 * @param {HTMLElement} sectionHeading - The subsection heading element (e.g., h3 heading)
 * @param {HTMLElement} container - The container element where chips will be rendered
 * @param {HTMLTemplateElement | String} template - Either a `<template>` element to clone or `chip` for simple links
 * @param {Boolean} [hover=false] - Whether the chips should show images on hover
 * @param {String} [chipClass=""] - Additional class for custom styling (e.g., "wl-accessory-chip")
 * @param {Boolean} [isAccessory=false] - Whether items should link to BGG accessory pages
 */
function renderChips(items, sectionHeading, container, template, hover = false, chipClass = "", isAccessory = false) {
  if (items && items.length > 0) {
    sectionHeading.style.display = "block"; // Make subsection heading visible if items exist

    items.forEach((item) => {
      let chip;

      // Create chip directly if template is "chip", otherwise clone template
      if (typeof template === "string" && template === "chip") {
        chip = document.createElement("a");
        chip.className = `chip ${chipClass}`; // Apply additional class for styling
      } else {
        const chipClone = template.content.cloneNode(true);
        chip = chipClone.querySelector(".expansion-chip");
        if (chipClass) chip.classList.add(chipClass); // Add extra class
      }

      // Set chip properties dynamically
      chip.href = isAccessory
        ? `https://boardgamegeek.com/boardgameaccessory/${item.id}`
        : `https://boardgamegeek.com/boardgame/${item.id}`;
      chip.textContent = item.name;

      if (
        (Array.isArray(item.tags) && item.tags.includes("wishlist")) ||
        item.tags === "wishlist"
      ) {
        chip.classList.add("wl-expansion-chip");
      } else if (
        (Array.isArray(item.tags) && item.tags.includes("preordered")) ||
        item.tags === "preordered"
      ) {
        chip.classList.add("po-expansion-chip");
      } else if (
        (Array.isArray(item.tags) && item.tags.includes("unowned")) ||
        item.tags === "unowned"
      ) {
        chip.classList.add("un-expansion-chip");
      } else if (chipClass) {
        chip.classList.add(chipClass);
      };

      if (hover && item.image) {
          chip.addEventListener("mouseenter", () => {
              if (!hoverWrapper) {
                  hoverWrapper = document.createElement("div");
                  hoverWrapper.style.position = "fixed";
                  hoverWrapper.style.zIndex = "1000";
                  hoverWrapper.style.pointerEvents = "none";
                  hoverWrapper.style.maxWidth = "calc(100vw - 24px)";
                  hoverWrapper.style.maxHeight = "calc(100vh - 24px)";

                  imgPopup = document.createElement("img");
                  imgPopup.src = item.image;
                  imgPopup.alt = item.name;

                  imgPopup.style.width = "auto"; // Maintain width based on aspect ratio
                  imgPopup.style.height = "auto"; // Maintain height based on aspect ratio
                  imgPopup.style.maxWidth = "min(400px, calc(100vw - 24px))";
                  imgPopup.style.maxHeight = "calc(100vh - 24px)";
                  imgPopup.style.borderRadius = "15px"; // Round the corners
                  imgPopup.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.3)";

                  // Create text overlay
                  const textOverlay = document.createElement("div");

                  // Customize the text that shows on the hover image
                  const ratingValue = Number(item.rating);
                  let overText = `Rating: ${isNaN(ratingValue) ? 'N/A' : ratingValue.toFixed(2)}<br>${item.year}`
                  if (item.wishlist) {
                    if (item.wishlist !== 'Own') {
                      overText += `<br>`
                      if (item.wishlist !== 'Preorder') {
                        overText += `Wishlist: `;
                      }
                      overText += item.wishlist
                    }
                  }
                  textOverlay.innerHTML = overText;

                  textOverlay.style.color = "white";
                  textOverlay.style.position = "absolute";
                  textOverlay.style.top = "10px";
                  textOverlay.style.left = "10px";
                  textOverlay.style.backgroundColor = "rgba(0, 0, 0, 0.7)"; // Semi-transparent background
                  textOverlay.style.padding = "5px";
                  textOverlay.style.borderRadius = "5px";

                  hoverWrapper.appendChild(imgPopup);
                  hoverWrapper.appendChild(textOverlay);
                  document.body.appendChild(hoverWrapper);
              }

              if (imgPopup) {
                // Wait for the image to load to get its height and position
                imgPopup.onload = () => {
                  positionHoverPreview(hoverWrapper, chip);
                };

                // If the image has already loaded before, we manually call onload to set position
                if (imgPopup.complete) {
                    imgPopup.onload();
                }
              }
          });

          chip.addEventListener("mouseleave", () => {
              if (hoverWrapper) {
                  hoverWrapper.remove();
                  hoverWrapper = null;
                  imgPopup = null;
              }
          });
      }

      container.appendChild(chip); // Append chip to the container
    });
  } else {
    sectionHeading.style.display = "none"; // Hide heading if no items
  }
}

/**
 * Unified function to render tiles (with images) or chips (text-only), with overflow handling.
 * @param {Array} items - Array of objects containing `id`, `name`, and optionally `thumbnail`
 * @param {HTMLElement} sectionHeading - The subsection heading element
 * @param {HTMLElement} container - The container element where tiles/chips will be rendered
 * @param {HTMLTemplateElement} tileTemplate - Template for tiles with images
 * @param {HTMLTemplateElement} chipTemplate - Template for chips without images
 * @param {String} [tileClass=""] - Additional class for custom styling (e.g., "po-expansion-tile")
 * @param {Boolean} [hover=false] - Whether to show hover popups
 * @param {Number} [visibleCount=null] - If set, items beyond this index get 'overflow' class and are hidden initially
 * @param {HTMLElement} [toggleContainer=null] - Container to append toggle button if visibleCount is specified
 * @param {Boolean} [isAccessory=false] - Whether items should link to BGG accessory pages
 */
function renderTiles(items, sectionHeading, container, tileTemplate, chipTemplate, tileClass = "", hover = false, visibleCount = null, toggleContainer = null, isAccessory = false) {
  // Return early if sectionHeading is null or items is empty
  if (!sectionHeading || !items || items.length === 0) {
    if (sectionHeading) {
      sectionHeading.style.display = "none";
    }
    return;
  }

  sectionHeading.style.display = "block";

    const classNames = Array.from(container.classList);
    const isAccessoryContainer = classNames.some(cls => cls.includes('accessory'));
    const isContainsContainer = classNames.some(cls => cls.includes('contains'));
    const isReimplementsContainer = classNames.some(cls => cls.includes('reimplements'));
    const isReimplementedbyContainer = classNames.some(cls => cls.includes('reimplementedby'));
    const isIntegratesContainer = classNames.some(cls => cls.includes('integrates'));

    // Check if any items have thumbnails
    const hasImages = items.some(item => item.thumbnail);
    if (hasImages) {
      const gridClass = isAccessoryContainer ? 'accessory-grid' : 'expansion-grid';
      container.classList.add(gridClass);
    }

    const overflowGroup = `overflow-group-${++overflowGroupCounter}`;

    items.forEach((item, index) => {
      let element;
      const template = item.thumbnail ? tileTemplate : chipTemplate;
      const clone = template.content.cloneNode(true);
      const link = clone.querySelector('a');

      // Determine if it's a tile or chip based on whether it has an image selector
      const isTile = item.thumbnail && clone.querySelector('img') !== null;

      // Set href based on item type
      link.href = isAccessory
        ? `https://boardgamegeek.com/boardgameaccessory/${item.id}`
        : `https://boardgamegeek.com/boardgame/${item.id}`;

      // Add custom tile/chip class if provided
      if (tileClass) {
        link.classList.add(tileClass);
      }

      const itemTags = Array.isArray(item.tags)
        ? item.tags
        : (typeof item.tags === 'string' && item.tags ? [item.tags] : []);

      if (itemTags.includes("wishlist")) {
        link.classList.add("wl-expansion-chip");
      } else if (itemTags.includes("preordered")) {
        link.classList.add("po-expansion-chip");
      } else if (itemTags.includes("unowned")) {
        link.classList.add("un-expansion-chip");
      } else if ((isIntegratesContainer || isReimplementsContainer) && itemTags.length === 0) {
        // Unknown linked games in integrates/reimplements should use unowned styling.
        link.classList.add("un-expansion-chip");
      }

      // Handle tile-specific elements (image, name)
      if (isTile) {
        const thumb = clone.querySelector('img');
        const nameSpan = clone.querySelector('span[class*="-name"]');
        if (thumb) {
          thumb.src = item.thumbnail;
          thumb.alt = item.name;
        }
        if (nameSpan) {
          nameSpan.textContent = item.name;
        }
        link.title = item.name;
      } else {
        // Chip: just set text content
        link.textContent = item.name;
      }

      // Apply overflow class for items beyond visible count
      if (visibleCount !== null && index >= visibleCount) {
        // Determine overflow class based on container type
        let overflowClass = 'expansion-overflow';
        if (isAccessoryContainer) {
          overflowClass = 'accessory-overflow';
        } else if (isContainsContainer) {
          overflowClass = 'contains-overflow';
        } else if (isReimplementedbyContainer) {
          overflowClass = 'reimplementedby-overflow';
        } else if (isIntegratesContainer) {
          overflowClass = 'integrates-overflow';
        }
        link.classList.add(overflowClass);
        link.dataset.overflowDisplay = isTile ? 'flex' : 'inline-flex';
        link.dataset.overflowGroup = overflowGroup;
        link.style.display = 'none';
      }

      // Add hover functionality for image popup (same as renderChips)
      if (hover && (item.image || item.thumbnail)) {
        link.addEventListener("mouseenter", () => {
          if (!hoverWrapper) {
            hoverWrapper = document.createElement("div");
            hoverWrapper.style.position = "fixed";
            hoverWrapper.style.zIndex = "1000";
            hoverWrapper.style.pointerEvents = "none";

            imgPopup = document.createElement("img");
            imgPopup.src = item.image || item.thumbnail;
            imgPopup.alt = item.name;

            imgPopup.style.width = "auto";
            imgPopup.style.height = "auto";
            imgPopup.style.maxWidth = "min(400px, calc(100vw - 24px))";
            imgPopup.style.maxHeight = "calc(100vh - 24px)";
            imgPopup.style.borderRadius = "15px";
            imgPopup.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.3)";

            // Create text overlay
            const textOverlay = document.createElement("div");

            // Customize the text that shows on the hover image
            const ratingValue = Number(item.rating);
            let overText = `<strong>${item.name}</strong><br>Rating: ${isNaN(ratingValue) ? 'N/A' : ratingValue.toFixed(2)}<br>${item.year}`;
            if (item.wishlist) {
              if (item.wishlist !== 'Own') {
                overText += `<br>`;
                if (item.wishlist !== 'Preorder') {
                  overText += `Wishlist: `;
                }
                overText += item.wishlist;
              }
            }
            textOverlay.innerHTML = overText;

            textOverlay.style.color = "white";
            textOverlay.style.position = "absolute";
            textOverlay.style.top = "10px";
            textOverlay.style.left = "10px";
            textOverlay.style.backgroundColor = "rgba(0, 0, 0, 0.7)";
            textOverlay.style.padding = "5px";
            textOverlay.style.borderRadius = "5px";

            hoverWrapper.appendChild(imgPopup);
            hoverWrapper.appendChild(textOverlay);
            document.body.appendChild(hoverWrapper);
          }

          if (imgPopup) {
            imgPopup.onload = () => {
              if (!imgPopup || !hoverWrapper) return; // Guard against null references
              positionHoverPreview(hoverWrapper, link);
            };

            if (imgPopup.complete) {
              imgPopup.onload();
            }
          }
        });

        link.addEventListener("mouseleave", () => {
          if (hoverWrapper) {
            hoverWrapper.remove();
            hoverWrapper = null;
            imgPopup = null;
          }
        });
      } else if (hover && !item.image && !item.thumbnail) {
        // Add text-only hover for chips without images
        link.addEventListener("mouseenter", () => {
          if (!hoverWrapper) {
            hoverWrapper = document.createElement("div");
            hoverWrapper.style.position = "fixed";
            hoverWrapper.style.zIndex = "1000";
            hoverWrapper.style.pointerEvents = "none";

            // Create text-only overlay
            const textBox = document.createElement("div");
            const ratingValue = Number(item.rating);
            let overText = `<strong>${item.name}</strong><br>Rating: ${isNaN(ratingValue) ? 'N/A' : ratingValue.toFixed(2)}<br>${item.year}`;
            if (item.wishlist) {
              if (item.wishlist !== 'Own') {
                overText += `<br>`;
                if (item.wishlist !== 'Preorder') {
                  overText += `Wishlist: `;
                }
                overText += item.wishlist;
              }
            }
            textBox.innerHTML = overText;

            textBox.style.color = "white";
            textBox.style.backgroundColor = "rgba(0, 0, 0, 0.8)";
            textBox.style.padding = "8px 12px";
            textBox.style.borderRadius = "5px";
            textBox.style.minWidth = "150px";
            textBox.style.whiteSpace = "nowrap";
            textBox.style.fontSize = "0.9em";

            hoverWrapper.appendChild(textBox);
            document.body.appendChild(hoverWrapper);

            positionHoverPreview(hoverWrapper, link);
          }
        });

        link.addEventListener("mouseleave", () => {
          if (hoverWrapper) {
            hoverWrapper.remove();
            hoverWrapper = null;
            imgPopup = null;
          }
        });
      }

      container.appendChild(link);
    });

    // Add toggle button if needed
    if (visibleCount !== null && items.length > visibleCount && toggleContainer) {
      const toggleClone = document.getElementById('expansions-toggle-template').content.cloneNode(true);
      const button = toggleClone.querySelector('button');
      button.dataset.total = items.length;
      button.dataset.overflowGroup = overflowGroup;
      button.dataset.expanded = 'false';
      button.textContent = `show all ${items.length}`;
      // Append button right after the container instead of at the end of the section
      container.insertAdjacentElement('afterend', button);
    }
}

/**
 * Helper function to create hover tooltips for any element.
 * @param {HTMLElement} hoverElement - The element that triggers the tooltip on hover.
 * @param {String} htmlContent - The HTML content that will be displayed in the tooltip.
 * @param {Number} offset - The vertical offset distance between the tooltip and the element.
 */
function createHoverTooltip(hoverElement, htmlContent, offset = 8) {
  // Create the hover tooltip element
  const hoverPopup = document.createElement("div");
  hoverPopup.className = "hover-popup";
  hoverPopup.innerHTML = htmlContent; // Set HTML content dynamically
  hoverPopup.style.position = "absolute";
  hoverPopup.style.backgroundColor = "white";
  hoverPopup.style.border = "1px solid #ddd";
  hoverPopup.style.borderRadius = "5px";
  hoverPopup.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.1)";
  hoverPopup.style.padding = "0.65em 0.75em";
  hoverPopup.style.fontSize = "0.95em";
  hoverPopup.style.display = "none"; // Initially hidden
  hoverPopup.style.zIndex = "1000";
  hoverPopup.style.borderRadius = "5px";

  // Append tooltip to the document body for correct positioning
  document.body.appendChild(hoverPopup);

  // Add hover event listeners for showing and hiding the tooltip
  hoverElement.addEventListener("mouseenter", () => {
    hoverPopup.style.display = "block";

    // Calculate tooltip positioning relative to the hover element
    const rect = hoverElement.getBoundingClientRect();
    const popupWidth = hoverPopup.offsetWidth || 200; // Default width
    const popupHeight = hoverPopup.offsetHeight || 50; // Default height

    // Position tooltip above and centered relative to the hover element
    const viewportWidth = document.documentElement.clientWidth;
    const desiredLeft = rect.left + window.scrollX + rect.width / 2 - popupWidth / 2;
    const maxLeft = window.scrollX + viewportWidth - popupWidth - 8;
    hoverPopup.style.top = `${Math.max(window.scrollY + 8, rect.top + window.scrollY - popupHeight - offset)}px`;
    hoverPopup.style.left = `${Math.max(window.scrollX + 8, Math.min(desiredLeft, maxLeft))}px`;
  });

  hoverElement.addEventListener("mouseleave", () => {
    hoverPopup.style.display = "none"; // Hide tooltip when hover ends
  });
}

function positionHoverPreview(preview, trigger, offset = 6) {
  if (!preview || !trigger) return;
  const rect = trigger.getBoundingClientRect();
  const margin = 12;
  const width = Math.min(preview.offsetWidth, window.innerWidth - (margin * 2));
  const height = Math.min(preview.offsetHeight, window.innerHeight - (margin * 2));
  const maxLeft = Math.max(margin, window.innerWidth - width - margin);
  const maxTop = Math.max(margin, window.innerHeight - height - margin);
  const preferredTop = rect.top - height - offset >= margin
    ? rect.top - height - offset
    : rect.bottom + offset;
  preview.style.maxWidth = `${window.innerWidth - (margin * 2)}px`;
  preview.style.maxHeight = `${window.innerHeight - (margin * 2)}px`;
  preview.style.left = `${Math.min(Math.max(rect.left, margin), maxLeft)}px`;
  preview.style.top = `${Math.min(Math.max(preferredTop, margin), maxTop)}px`;
}

/**
 * Escapes HTML to prevent injection attacks.
 * @param {String} unsafe - Unescaped string.
 * @returns {String} - Escaped string.
 */
function escapeHtmlChars(unsafe) {
  return String(unsafe || '')
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function createCoverHover(trigger, imageUrl, altText, description = "", game = null) {
  let hoverWrapper = null;

  trigger.addEventListener("mouseenter", () => {
    hoverWrapper = document.createElement("div");
    hoverWrapper.style.position = "fixed";
    hoverWrapper.style.maxWidth = "min(280px, calc(100vw - 24px))";
    hoverWrapper.style.maxHeight = "min(420px, calc(100vh - 24px))";
    hoverWrapper.style.zIndex = "2000";
    hoverWrapper.style.borderRadius = "15px";
    hoverWrapper.style.overflow = "hidden";
    hoverWrapper.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.3)";
    hoverWrapper.style.pointerEvents = "none";
    hoverWrapper.style.visibility = "hidden";

    const hoverImg = document.createElement("img");
    hoverImg.src = imageUrl || NO_IMAGE_AVAILABLE;
    hoverImg.alt = altText || "Larger Cover Image";
    hoverImg.style.display = "block";
    hoverImg.style.maxWidth = "100%";
    hoverImg.style.maxHeight = "min(420px, calc(100vh - 24px))";
    hoverImg.style.objectFit = "contain";
    hoverWrapper.appendChild(hoverImg);

    if (game) {
      const detailsOverlay = document.createElement("div");
      detailsOverlay.className = "cover-hover-details";
      const name = document.createElement("strong");
      name.textContent = String(game.name || altText || "");
      detailsOverlay.appendChild(name);

      const rating = Number(game.rating);
      detailsOverlay.appendChild(document.createElement("br"));
      detailsOverlay.append(`Rating: ${Number.isNaN(rating) ? 'N/A' : rating.toFixed(2)}`);
      if (game.year) {
        detailsOverlay.appendChild(document.createElement("br"));
        detailsOverlay.append(String(game.year));
      }
      if (game.wishlist_priority && game.wishlist_priority !== 'Own') {
        detailsOverlay.appendChild(document.createElement("br"));
        detailsOverlay.append(game.wishlist_priority === 'Preorder'
          ? String(game.wishlist_priority)
          : `Wishlist: ${game.wishlist_priority}`);
      }
      hoverWrapper.appendChild(detailsOverlay);
    }

    if (description) {
      const descriptionOverlay = document.createElement("div");
      descriptionOverlay.textContent = description;
      descriptionOverlay.className = "cover-hover-description";
      hoverWrapper.appendChild(descriptionOverlay);
    }

    document.body.appendChild(hoverWrapper);

    const position = () => {
      if (!hoverWrapper) return;
      positionHoverPreview(hoverWrapper, trigger, 10);
      hoverWrapper.style.visibility = "visible";
    };

    hoverImg.addEventListener("load", position);
    if (hoverImg.complete) position();
  });

  trigger.addEventListener("mouseleave", () => {
    if (hoverWrapper) {
      hoverWrapper.remove();
      hoverWrapper = null;
    }
  });
}

function linkifyCommentText(text) {
  const escapedText = escapeHtmlChars(text).replace(/\r?\n/g, '<br>');
  const urlPattern = /\b((?:https?:\/\/|www\.)[^\s<]+)/gi;

  return escapedText.replace(urlPattern, (match) => {
    let url = match;
    let trailing = '';

    while (/[.,!?;:)\]]$/.test(url)) {
      trailing = url.slice(-1) + trailing;
      url = url.slice(0, -1);
    }

    const href = /^www\./i.test(url) ? `https://${url}` : url;
    return `<a href="${href}" target="_blank" rel="noopener noreferrer">${url}</a>${trailing}`;
  });
}

function getWishlistCardBackground(priority, hasWishlistTag = false) {
  const wishlistShades = {
    'Must Have': 'rgba(0, 76, 255, 0.46)',
    'Love to Have': 'rgba(0, 76, 255, 0.34)',
    'Like to Have': 'rgba(0, 76, 255, 0.24)',
    'Thinking About It': 'rgba(0, 76, 255, 0.14)',
    'Don\'t Buy': 'rgba(0, 76, 255, 0.10)',
  };

  if (priority && wishlistShades[priority]) {
    return wishlistShades[priority];
  }

  if (hasWishlistTag) {
    return 'rgba(0, 76, 255, 0.20)';
  }

  return 'rgba(255, 255, 255, 1)';
}

function renderGameCard(game) {
  const template = document.getElementById('game-card-template');
  const clone = template.content.cloneNode(true);
  const card = clone.querySelector('.game-card');
  const mergedEditions = Array.isArray(game.merged_editions) ? game.merged_editions : [];

  function mergedHoverContent(field, formatter = (value) => value) {
    if (mergedEditions.length < 2) return '';
    const lines = mergedEditions
      .filter((edition) => edition[field] !== undefined && edition[field] !== null && edition[field] !== '')
      .map((edition) => `<strong>${escapeHtmlChars(edition.name || edition.role)}:</strong> ${formatter(edition[field], edition)}`);
    return lines.join('<br>');
  }

  // Apply background color based on game status
  if (game.tags.includes("preordered")) {
    card.style.backgroundColor = "rgba(25, 217, 25, 0.15)"; // Light green background for preordered
  } else if (game.tags.includes("unowned")) {
    card.style.backgroundColor = "var(--unowned-bg)";
  } else {
    card.style.backgroundColor = getWishlistCardBackground(game.wishlist_priority, game.tags.includes("wishlist"));
  }

  // Additional logic for rendering game cards
  card.setAttribute('data-color', game.color || '255,255,255');
  const summaryImg = clone.querySelector('.game-image');
  const coverImg = clone.querySelector('.cover-image-img');
  summaryImg.src = game.thumbnail ? game.thumbnail : NO_IMAGE_AVAILABLE;
  summaryImg.alt = game.name;
  coverImg.src = game.thumbnail ? game.thumbnail : NO_IMAGE_AVAILABLE;
  coverImg.alt = game.name;

  const shortDescription = String(game.short_description || '').trim()
    || readDigitalEntry(game).short_description;
  createCoverHover(summaryImg, game.image, `${game.name} cover art`, shortDescription, game);
  createCoverHover(coverImg, game.image, `${game.name} cover art`, shortDescription, game);

  // Set title
  const title = clone.querySelector('.game-title');
  title.innerHTML = highlightText(game.name, getCurrentSearchQuery());

  if (game.version_name) {
    const titleSection = clone.querySelector('.title-section');
    createHoverTooltip(titleSection, game.version_name, 4);
  }

  if ((game.comment && game.comment.trim() !== "") ||
      (game.wishlist_comment && game.wishlist_comment.trim() != "")) {
    const commentSection = clone.querySelector('.comment-section');
    if (commentSection) {
      const commentText = commentSection.querySelector('.comment-text');
      const gameComment = linkifyCommentText(game.comment);
      const wishlistComment = linkifyCommentText(game.wishlist_comment);

      commentText.innerHTML = gameComment;
      if (gameComment && wishlistComment) {
        commentText.innerHTML += '<br>';
      }
      commentText.innerHTML += wishlistComment;
      commentSection.style.display = "block";
    }
  } else {
    const commentSection = clone.querySelector('.comment-section');
    if (commentSection) {
      commentSection.style.display = "none";
    }
  }

  // Set category chips
  const categoryContainer = clone.querySelector('.category-chips-container');
  const categoryChips = formatCategoryChips(game);
  if (categoryChips) {
    categoryContainer.innerHTML = categoryChips;
  }

  // Set stats bar items
  const playingTimeStat = clone.querySelector('.playing-time-stat');
  if (game.playing_time) {
    playingTimeStat.style.display = 'flex';
    clone.querySelector('.playing-time-value').textContent = game.playing_time;
    const hoverText = mergedHoverContent('playing_time');
    if (hoverText) createHoverTooltip(playingTimeStat, hoverText, 4);
  }

  const playersStat = clone.querySelector('.players-stat');
  if (game.players.length > 0) {
    playersStat.style.display = "flex";

    // Set concise player count text using formatPlayerCountShort
    const playersValue = clone.querySelector(".players-value");
    playersValue.textContent = formatPlayerCountShort(game.players);

    // Add hover tooltip for players stats using helper function
    const mergedPlayers = mergedHoverContent('players', (players) => (
      Array.isArray(players) ? escapeHtmlChars(players.map((player) => player[0]).join(', ')) : escapeHtmlChars(players)
    ));
    createHoverTooltip(playersStat, mergedPlayers || formatPlayerCount(game.players), 4);
  }

  const complexityStat = clone.querySelector('.complexity-stat');
  if (typeof game.weight === 'number' && !isNaN(game.weight)) {
    complexityStat.style.display = 'flex';
    clone.querySelector('.complexity-gauge-container').innerHTML = renderComplexityGauge(game.weight);
    clone.querySelector('.complexity-name').textContent = getComplexityName(game.weight);

    const mergedWeight = mergedHoverContent('weight', (value) => Number(value).toFixed(2));
    createHoverTooltip(complexityStat, mergedWeight || game.weight.toFixed(2), 4);
  }

  const minAgeStat = clone.querySelector('.min-age-stat');
  if (game.min_age) {
    minAgeStat.style.display = 'flex';
    clone.querySelector('.min-age-value').textContent = game.min_age + "+";

    let hoverText = `<strong>Community Suggested:</strong> ${Math.floor(game.suggested_age)}+`
    if (game.suggested_age === 0) {
      hoverText = "No Community Suggested Age";
    }

    const mergedAge = mergedHoverContent('min_age', (value, edition) => (
      `${value}+${edition.suggested_age ? ` (community ${Math.floor(edition.suggested_age)}+)` : ''}`
    ));
    createHoverTooltip(minAgeStat, mergedAge || hoverText, 4);
  }

  const publisherStat = clone.querySelector('.publisher-stat');
  const designerStat = clone.querySelector('.designer-stat');
  if (game.designers) {
    const designerNames = game.designers.map(designer => designer.name).filter(Boolean);
    if (designerNames.length > 0) {
      designerStat.style.display = 'flex';
      const designerLabel = designerNames.length === 1 ? designerNames[0] : `${designerNames[0]} +${designerNames.length - 1}`;
      clone.querySelector('.designer-name').textContent = designerLabel;
      createHoverTooltip(designerStat, designerNames.join('<br>'), 4);
    }
  }

  if (game.publishers) {
    let publisherWithFlagOwn = game.publishers.filter(publisher => publisher.flag === "own");
    if (publisherWithFlagOwn && publisherWithFlagOwn.length > 0) {
      publisherStat.style.display = 'flex';
      let pubText = publisherWithFlagOwn.map(p => `${p.name}<br>`).join("");
      createHoverTooltip(publisherStat, pubText, 4);
    }
  }

  const yearStat = clone.querySelector('.year-stat');
  if (game.year) {
    yearStat.style.display = 'flex';
    clone.querySelector('.year-value').textContent = game.year;

    if (game.version_year || mergedEditions.length > 1) {
      let hoverText = `<strong>Version:</strong> ${game.version_year}`
      if (mergedEditions.length > 1) {
        hoverText = mergedHoverContent('year');
      }

      createHoverTooltip(yearStat, hoverText, 4);
    }
  }

  const statusStat = clone.querySelector('.status-stat');
  statusStat.style.display = 'flex';
  const statusLabel = formatStatusLabel(game.tags[0] || '');
  clone.querySelector('.status-value').textContent = statusLabel;

  if (statusLabel === 'Digital Only') {
    createHoverTooltip(statusStat, 'This game is only available in digital format.', 4);
  } else if (game.wishlist_priority) {
    createHoverTooltip(statusStat, game.wishlist_priority, 4);
  }

  // Set description
  const shortDescriptionSection = clone.querySelector('.short-description-section');
  if (shortDescriptionSection) {
    shortDescriptionSection.textContent = shortDescription;
    shortDescriptionSection.style.display = shortDescription ? 'block' : 'none';
  }

  const teaserText = clone.querySelector('.teaser-text');
  teaserText.setAttribute('data-full-text', escapeHtml(game.description || ''));
  teaserText.innerHTML = game.description ? getTeaserText(game.description, true) : 'No description available.';

  const mergedSection = clone.querySelector('.merged-editions-section');
  const mergedList = clone.querySelector('.merged-editions-list');
  if (mergedSection && mergedList && mergedEditions.length > 1) {
    const descriptionSection = clone.querySelector('.description-section');
    if (descriptionSection) descriptionSection.style.display = 'none';
    mergedSection.style.display = 'block';
    mergedEditions.forEach((edition) => {
      const card = createElement('section', { className: 'merged-edition-card' });
      const heading = createElement('h3', {}, edition.name || edition.role || `BGG #${edition.id}`);
      const role = createElement('div', { className: 'merged-edition-role' }, edition.role || '');
      card.appendChild(heading);
      card.appendChild(role);

      if (edition.description) {
        const description = createElement('p', { className: 'merged-edition-description' }, String(edition.description));
        card.appendChild(description);
      }

      const facts = [];
      if (edition.year) facts.push(`Year: ${edition.year}`);
      if (edition.playing_time) facts.push(`Playing time: ${edition.playing_time}`);
      if (edition.min_age) facts.push(`Minimum age: ${edition.min_age}`);
      if (edition.players && edition.players.length) {
        facts.push(`Players: ${edition.players.map((player) => player[0]).join(', ')}`);
      }
      if (edition.weight) facts.push(`Complexity: ${Number(edition.weight).toFixed(2)}`);
      if (edition.rating) facts.push(`Rating: ${Number(edition.rating).toFixed(2)}${edition.usersrated ? ` (${edition.usersrated} ratings)` : ''}`);
      if (edition.average && edition.average !== edition.rating) facts.push(`Average: ${Number(edition.average).toFixed(2)}`);
      if (edition.rank) facts.push(`Rank: ${edition.rank}`);

      if (facts.length) {
        card.appendChild(createElement('div', { className: 'merged-edition-facts' }, facts.join(' • ')));
      }
      if (Array.isArray(edition.other_ranks) && edition.other_ranks.length) {
        const ranks = edition.other_ranks
          .map((rank) => `${rank.friendlyname || rank.name || 'Rank'}: ${rank.value}`)
          .join(' • ');
        card.appendChild(createElement('div', { className: 'merged-edition-ranks' }, ranks));
      }
      mergedList.appendChild(card);
    });
  }

  // Set mechanic chips
  const mechanicContainer = clone.querySelector('.mechanic-chips-container');
  const mechanicChips = formatMechanicChips(game);
  if (mechanicChips) {
    const mechanicSection = clone.querySelector(".tags-section");
    mechanicSection.style.display = "block";
    mechanicContainer.innerHTML = mechanicChips;
  }

  // Locate the templates for tiles and chips
  const expansionTileTemplate = document.getElementById("expansion-tile-template");
  const expansionChipTemplate = document.getElementById("expansion-chip-template");

  // Check for overall game data
  if (game.expansions.length > 0 || game.po_exp.length > 0 || game.wl_exp.length > 0) {

    // Locate sections and containers in your HTML
    const expansionsSection = clone.querySelector(".expansions-section");
    const originalChipsContainer = clone.querySelector(".original-expansion-chips");
    const poChipsContainer = expansionsSection.querySelector(".po-expansion-chips");
    const wlChipsContainer = expansionsSection.querySelector(".wl-expansion-chips");

    const originalHeading = expansionsSection.querySelector("h2");
    const poHeading = expansionsSection.querySelector(".po-expansion-heading");
    const wlHeading = expansionsSection.querySelector(".wl-expansion-heading");

    expansionsSection.style.display = "block"; // Show the section

    // Separate expansions into promo and regular
    const regularExpansions = game.expansions.filter(item => !item.promo);
    const promoExpansions = game.expansions.filter(item => item.promo);

    // Render regular expansions using renderTiles
    renderTiles(regularExpansions, originalHeading, originalChipsContainer, expansionTileTemplate, expansionChipTemplate, "", true, VISIBLE_EXPANSIONS, expansionsSection);

    // Render promo expansions if any
    if (promoExpansions.length > 0) {
        const promoChipsContainer = expansionsSection.querySelector(".promo-expansion-chips");
        const promoHeading = expansionsSection.querySelector(".promo-expansion-heading");
        renderTiles(promoExpansions, promoHeading, promoChipsContainer, expansionTileTemplate, expansionChipTemplate, "promo-expansion-chip", true, VISIBLE_EXPANSIONS, expansionsSection);
    }

    // Separate preordered expansions into promo and regular
    const regularPoExp = game.po_exp.filter(item => !item.promo);
    const promoPoExp = game.po_exp.filter(item => item.promo);

    // Render preordered regular expansions
    renderTiles(regularPoExp, poHeading, poChipsContainer, expansionTileTemplate, expansionChipTemplate, "po-expansion-chip", true);

    // Render preordered promo expansions if any
    if (promoPoExp.length > 0) {
        const promoPoChipsContainer = expansionsSection.querySelector(".promo-po-expansion-chips");
        const promoPoHeading = expansionsSection.querySelector(".promo-po-expansion-heading");
        renderTiles(promoPoExp, promoPoHeading, promoPoChipsContainer, expansionTileTemplate, expansionChipTemplate, "promo-po-expansion-chip", true, VISIBLE_EXPANSIONS, expansionsSection);
    }

    // Separate wishlist expansions into promo and regular
    const regularWlExp = game.wl_exp.filter(item => !item.promo);
    const promoWlExp = game.wl_exp.filter(item => item.promo);

    // Render wishlist regular expansions
    renderTiles(regularWlExp, wlHeading, wlChipsContainer, expansionTileTemplate, expansionChipTemplate, "wl-expansion-chip", true, VISIBLE_EXPANSIONS, expansionsSection);

    // Render wishlist promo expansions if any
    if (promoWlExp.length > 0) {
        const promoWlChipsContainer = expansionsSection.querySelector(".promo-wl-expansion-chips");
        const promoWlHeading = expansionsSection.querySelector(".promo-wl-expansion-heading");
        renderTiles(promoWlExp, promoWlHeading, promoWlChipsContainer, expansionTileTemplate, expansionChipTemplate, "promo-wl-expansion-chip", true, VISIBLE_EXPANSIONS, expansionsSection);
    }
  }


  // This section is now handled by the main expansion rendering above using renderTiles

  // Dynamic section rendering for Contains
  if (game.contained.length > 0) {
    const containsSection = clone.querySelector('.contains-section');
    const containsHeading = containsSection.querySelector("h2");
    const containsChipsContainer = containsSection.querySelector(".contains-chips");

    containsSection.style.display = "block";
    renderTiles(game.contained, containsHeading, containsChipsContainer, expansionTileTemplate, expansionChipTemplate, "", true, VISIBLE_EXPANSIONS, containsSection);
  }

  // Other sections rendered similarly (like Reimplements, Integrates)
  if (game.reimplements.length > 0) {
    const reimplementsSection = clone.querySelector('.reimplements-section');
    const reimplementsHeading = reimplementsSection.querySelector("h2");
    const reimplementsChipsContainer = reimplementsSection.querySelector(".reimplements-chips");

    reimplementsSection.style.display = "block";
    renderTiles(game.reimplements, reimplementsHeading, reimplementsChipsContainer, expansionTileTemplate, expansionChipTemplate, "", true);
  }

  if (game.reimplementedby.length > 0) {
    const reimplementedbySection = clone.querySelector('.reimplementedby-section');
    const reimplementedbyHeading = reimplementedbySection.querySelector("h2");
    const reimplementedbyChipsContainer = reimplementedbySection.querySelector(".reimplementedby-chips");

    reimplementedbySection.style.display = "block";
    renderTiles(game.reimplementedby, reimplementedbyHeading, reimplementedbyChipsContainer, expansionTileTemplate, expansionChipTemplate, "", true, VISIBLE_EXPANSIONS, reimplementedbySection);
  }

  if (game.integrates.length > 0) {
    const integratesSection = clone.querySelector('.integrates-section');
    const integratesHeading = integratesSection.querySelector("h2");
    const integratesChipContainer = integratesSection.querySelector(".integrates-chips");

    integratesSection.style.display = "block";
    renderTiles(game.integrates, integratesHeading, integratesChipContainer, expansionTileTemplate, expansionChipTemplate, "", true, VISIBLE_EXPANSIONS, integratesSection);
  }

  // Set rating
  const ratingSection = clone.querySelector('.rating-section');
  if (game.rating) {
    ratingSection.style.display = 'flex';
    clone.querySelector('.rating-gauge-container').innerHTML = renderRatingGauge(game.rating);

    const mergedRatings = mergedHoverContent('rating', (value, edition) => (
      `${Number(value).toFixed(2)}${edition.usersrated ? ` (${edition.usersrated} ratings)` : ''}${edition.average && edition.average !== value ? ` • average ${Number(edition.average).toFixed(2)}` : ''}`
    ));
    createHoverTooltip(
      ratingSection,
      mergedRatings || `<strong>Total Users Rated:</strong> ${game.usersrated} users`,
      4
    );
  }

  // Set rank
  const rankSection = clone.querySelector('.rank-section');
  rankSection.style.display = 'flex';
  if (game.rank) {
    clone.querySelector('.rank-value').textContent = game.rank;

    let hoverText = mergedHoverContent('rank');
    mergedEditions.forEach((edition) => {
    if (!Array.isArray(edition.other_ranks) || edition.other_ranks.length === 0) return;
    const rankList = edition.other_ranks
      .map((rank) => `<li>${escapeHtmlChars(rank.friendlyname || rank.name || 'Rank')}: ${rank.value}</li>`)
      .join('');
    hoverText += `${hoverText ? '<br>' : ''}<strong>${escapeHtmlChars(edition.name || edition.role)} Other Ranks:</strong><ul>${rankList}</ul>`;
    });
    if (!mergedEditions.length && game.other_ranks && game.other_ranks.length > 0) {
    let rankList = game.other_ranks.map(p => `<li>${p.friendlyname}: ${p.value}</li>`).join("");
    hoverText += `<strong>Other Ranks:</strong><ul>${rankList}</ul>`;
    }
    if (hoverText) {
      createHoverTooltip(rankSection, hoverText, 4);
    }
  } else {
    clone.querySelector('.rank-value').textContent = "Unranked";
  }

  // Set number of plays
  const numplaysSection = clone.querySelector('.plays-section');
  clone.querySelector('.numplays-value').textContent = game.numplays || "No";
  if (game.numplays > 0) {
    const DATE_FORMAT = 'MMMM Do, YYYY';
    let played_tooltip = '';
    if (game.first_played !== game.last_played) {
      played_tooltip = `First Played: ${moment(game.first_played).format(DATE_FORMAT)}<br>`
      played_tooltip += `Last Played: ${moment(game.last_played).format(DATE_FORMAT)}`;
    } else {
      played_tooltip = `Played: ${moment(game.last_played).format(DATE_FORMAT)}`
    }

    createHoverTooltip(numplaysSection, played_tooltip, 4);
  }

  // Set BGG link
  const bggLink = clone.querySelector('.bgg-link');
  if (bggLink && game.id) {
    bggLink.href = `https://boardgamegeek.com/boardgame/${game.id}`;
  }
  const baseEdition = mergedEditions.find((edition) =>
    edition.role === 'Details source' && edition.id && String(edition.id) !== String(game.id)
  );
  const baseBggSection = clone.querySelector('.base-game-bgg-link-section');
  const baseBggLink = clone.querySelector('.base-game-bgg-link');
  if (baseEdition && baseBggSection && baseBggLink) {
    baseBggLink.href = `https://boardgamegeek.com/boardgame/${baseEdition.id}`;
    baseBggLink.textContent = `${baseEdition.name || 'Base game'} on BGG`;
    baseBggSection.style.display = 'flex';
  }

// Check for overall game data
if (game.accessories.length > 0 || game.po_acc.length > 0 || game.wl_acc.length > 0) {

  // Locate sections and containers in your HTML
  const accessoriesSection = clone.querySelector(".accessories-section");
  const originalChipsContainer = clone.querySelector(".original-accessory-chips");
  const poChipsContainer = accessoriesSection.querySelector(".po-accessory-chips");
  const wlChipsContainer = accessoriesSection.querySelector(".wl-accessory-chips");

  const originalAccHeading = accessoriesSection.querySelector("h2");
  const poHeading = accessoriesSection.querySelector(".po-accessory-heading");
  const wlHeading = accessoriesSection.querySelector(".wl-accessory-heading");

  accessoriesSection.style.display = "block"; // Show the section

  // Get templates for accessories
  const accessoryTileTemplate = document.getElementById("accessory-tile-template");
  const accessoryChipTemplate = document.getElementById("accessory-chip-template");

  // Separate accessories into promo and regular
  const regularAccessories = game.accessories.filter(item => !item.promo);
  const promoAccessories = game.accessories.filter(item => item.promo);

  // Render regular accessories with hover functionality and tiles if they have thumbnails
  renderTiles(regularAccessories, originalAccHeading, originalChipsContainer, accessoryTileTemplate, accessoryChipTemplate, "", true, VISIBLE_EXPANSIONS, accessoriesSection, true);

  // Render promo accessories if any
  if (promoAccessories.length > 0) {
    const promoChipsContainer = accessoriesSection.querySelector(".promo-accessory-chips");
    const promoHeading = accessoriesSection.querySelector(".promo-accessory-heading");
    renderTiles(promoAccessories, promoHeading, promoChipsContainer, accessoryTileTemplate, accessoryChipTemplate, "promo-accessory-chip", true, VISIBLE_EXPANSIONS, accessoriesSection, true);
  }

  // Separate preordered accessories into promo and regular
  const regularPoAcc = game.po_acc.filter(item => !item.promo);
  const promoPoAcc = game.po_acc.filter(item => item.promo);

  // Render preordered regular accessories
  renderTiles(regularPoAcc, poHeading, poChipsContainer, accessoryTileTemplate, accessoryChipTemplate, "po-accessory-chip", true, VISIBLE_EXPANSIONS, accessoriesSection, true);

  // Render preordered promo accessories if any
  if (promoPoAcc.length > 0) {
    const promoPoChipsContainer = accessoriesSection.querySelector(".promo-po-accessory-chips");
    const promoPoHeading = accessoriesSection.querySelector(".promo-po-accessory-heading");
    renderTiles(promoPoAcc, promoPoHeading, promoPoChipsContainer, accessoryTileTemplate, accessoryChipTemplate, "promo-po-accessory-chip", true, VISIBLE_EXPANSIONS, accessoriesSection, true);
  }

  // Separate wishlist accessories into promo and regular
  const regularWlAcc = game.wl_acc.filter(item => !item.promo);
  const promoWlAcc = game.wl_acc.filter(item => item.promo);

  // Render wishlist regular accessories
  renderTiles(regularWlAcc, wlHeading, wlChipsContainer, accessoryTileTemplate, accessoryChipTemplate, "wl-accessory-chip", true, VISIBLE_EXPANSIONS, accessoriesSection, true);

  // Render wishlist promo accessories if any
  if (promoWlAcc.length > 0) {
    const promoWlChipsContainer = accessoriesSection.querySelector(".promo-wl-accessory-chips");
    const promoWlHeading = accessoriesSection.querySelector(".promo-wl-accessory-heading");
    renderTiles(promoWlAcc, promoWlHeading, promoWlChipsContainer, accessoryTileTemplate, accessoryChipTemplate, "promo-wl-accessory-chip", true, VISIBLE_EXPANSIONS, accessoriesSection, true);
  }
}

  renderDigitalVersionsSection(clone, game);
  renderCrowdsourcedLinksSection(clone, game);

  return clone;
}

function formatCategoryChips(game) {
  if (!game.categories || game.categories.length === 0) {
    return '';
  }
  const template = document.getElementById('category-chip-template');
  const categoriesHtml = game.categories.map(cat => {
    const clone = template.content.cloneNode(true);
    const chip = clone.querySelector('.tag-chip');
    chip.textContent = cat;
    return chip.outerHTML;
  }).join('');
  return createTagChipsContainer(categoriesHtml);
}

function formatMechanicChips(game) {
  if (!game.mechanics || game.mechanics.length === 0) {
    return '';
  }
  const template = document.getElementById('mechanic-chip-template');
  const mechanicsHtml = game.mechanics.map(mech => {
    const clone = template.content.cloneNode(true);
    const chip = clone.querySelector('.tag-chip');
    chip.textContent = mech;
    return chip.outerHTML;
  }).join('');
  return createTagChipsContainer(mechanicsHtml);
}

function formatPlayerCount(players) {
  return players.map(([count, type]) => {

    let str = count;

    switch(type) {
      case 'b':
        str = `<strong>${count}★</strong>`;
        break;
      case 'rec':
        str = count;
        break;
      case 'sup':
        str = `<em>${count}~</em>`;
        break;
      case 'exp':
        str = `${count}⊕`
        break;
      case 'exp_s':
        str = `<em>${count}⊕~</em>`;
        break;
    }
    return str;
  }).join(', ');
}

function formatPlayerCountShort(players) {
  if (players.length === 0) return '';
  if (players.length === 1) return players[0][0];

  const minPlayers = Math.min(...players.map(p => parseInt(p[0])));
  const maxPlayers = Math.max(...players.map(p => parseInt(p[0])));

  return `${minPlayers}${minPlayers !== maxPlayers ? `-${maxPlayers}` : ''}`;
}

function getTeaserText(description, hasMore = false) {
  if (!description) return '';

  if (description.length <= MAX_DESCRIPTION_LENGTH) {
    return description;
  }

  let truncated = description.substring(0, MAX_DESCRIPTION_LENGTH);
  const lastSpace = truncated.lastIndexOf(' ');
  if (lastSpace > 0) {
    truncated = truncated.substring(0, lastSpace);
  }
  truncated += '...';

  if (hasMore) {
    const template = document.getElementById('more-button-template');
    const clone = template.content.cloneNode(true);
    return truncated + ' ' + clone.querySelector('button').outerHTML;
  }

  return truncated;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function renderComplexityGauge(score) {
  if (isNaN(score)) return '';

  const template = document.getElementById('complexity-gauge-template');
  const clone = template.content.cloneNode(true);
  const svg = clone.querySelector('.complexity-gauge');
  const fgCircle = clone.querySelector('.gauge-fg');
  const text = clone.querySelector('.gauge-text');

  const circumference = 2 * Math.PI * GAUGE_RADIUS;
  const offset = circumference - (score / 5) * circumference;

  fgCircle.setAttribute('stroke-dasharray', circumference);
  fgCircle.setAttribute('stroke-dashoffset', offset);
  text.textContent = score.toFixed(1);

  return svg.outerHTML;
}

function getComplexityName(score) {
  if (isNaN(score) || score <= 0) return '';
  if (score < CONFIG.COMPLEXITY_THRESHOLDS[0]) return CONFIG.COMPLEXITY_NAMES[0];
  if (score < CONFIG.COMPLEXITY_THRESHOLDS[1]) return CONFIG.COMPLEXITY_NAMES[1];
  if (score < CONFIG.COMPLEXITY_THRESHOLDS[2]) return CONFIG.COMPLEXITY_NAMES[2];
  if (score < CONFIG.COMPLEXITY_THRESHOLDS[3]) return CONFIG.COMPLEXITY_NAMES[3];
  return CONFIG.COMPLEXITY_NAMES[4];
}

function renderRatingGauge(score) {
  if (isNaN(score) || score === 0) return '';

  const template = document.getElementById('rating-gauge-template');
  const clone = template.content.cloneNode(true);
  const svg = clone.querySelector('.rating-gauge');
  const fgCircle = clone.querySelector('.gauge-fg');
  const text = clone.querySelector('.gauge-text');

  const circumference = 2 * Math.PI * GAUGE_RADIUS;
  const offset = circumference - (score / 10) * circumference;

  fgCircle.setAttribute('stroke-dasharray', circumference);
  fgCircle.setAttribute('stroke-dashoffset', offset);
  text.textContent = score.toFixed(1);

  return svg.outerHTML;
}

function highlightText(text, query) {
  if (!query || query.length < 2) return text;

  const regex = new RegExp(`(${query})`, 'gi');
  return text.replace(regex, '<strong class="highlight">$1</strong>');
}

function truncateText(text, maxLength) {
  if (text.length <= maxLength) return text;

  const truncated = text.substring(0, maxLength);
  const lastSpace = truncated.lastIndexOf(' ');
  return (lastSpace > 0 ? truncated.substring(0, lastSpace) : truncated) + '...';
}

function getCurrentSearchQuery() {
  const searchInput = document.getElementById('search-input');
  return searchInput ? searchInput.value.toLowerCase().trim() : '';
}

function updateStats() {
  const statsContainer = document.getElementById('stats');
  const totalGames = filteredGames.length;
  const totalAllGames = allGames.length;

  let statsText = `${totalGames.toLocaleString()}`;
  if (totalGames !== totalAllGames) {
    statsText += ` of ${totalAllGames.toLocaleString()}`;
  }
  statsText += ` games`;

  if (lastRunDate) {
    try {
      const runDate = new Date(lastRunDate);
      const formattedDate = runDate.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
      });
      statsText += ` • Updated ${formattedDate}`;
    } catch (e) {
      console.warn('Error formatting last run date:', e);
    }
  }

  statsContainer.textContent = statsText;
}

function createPaginationButton(page, text, isCurrent = false) {
  const template = document.getElementById('pagination-button-template');
  const clone = template.content.cloneNode(true);
  const button = clone.querySelector('.pagination-btn');

  button.textContent = text || page;
  button.onclick = () => goToPage(page);

  if (isCurrent) {
    button.className += ' current';
  }

  return button;
}

function createPaginationEllipsis() {
  const template = document.getElementById('pagination-ellipsis-template');
  const clone = template.content.cloneNode(true);
  return clone.querySelector('span');
}

function updatePagination() {
  const container = document.getElementById('pagination');
  const totalPages = Math.ceil(collapseBoardgameGroupsForDisplay(filteredGames).length / GAMES_PER_PAGE);

  if (totalPages <= 1) {
    container.innerHTML = '';
    return;
  }

  const template = document.getElementById('pagination-template');
  const clone = template.content.cloneNode(true);
  const paginationDiv = clone.querySelector('.pagination');

  // Clear existing content
  paginationDiv.innerHTML = '';

  if (currentPage > 1) {
    paginationDiv.appendChild(createPaginationButton(currentPage - 1, '‹ Previous'));
  }

  const startPage = Math.max(1, currentPage - 2);
  const endPage = Math.min(totalPages, currentPage + 2);

  if (startPage > 1) {
    paginationDiv.appendChild(createPaginationButton(1));
    if (startPage > 2) paginationDiv.appendChild(createPaginationEllipsis());
  }

  for (let i = startPage; i <= endPage; i++) {
    const isCurrentPage = i === currentPage;
    paginationDiv.appendChild(createPaginationButton(i, i, isCurrentPage));
  }

  if (endPage < totalPages) {
    if (endPage < totalPages - 1) paginationDiv.appendChild(createPaginationEllipsis());
    paginationDiv.appendChild(createPaginationButton(totalPages));
  }

  if (currentPage < totalPages) {
    paginationDiv.appendChild(createPaginationButton(currentPage + 1, 'Next ›'));
  }

  container.innerHTML = '';
  container.appendChild(clone);
}

function goToPage(page) {
  const totalPages = Math.ceil(collapseBoardgameGroupsForDisplay(filteredGames).length / GAMES_PER_PAGE);
  currentPage = Math.min(Math.max(1, page), Math.max(1, totalPages));
  const state = getFiltersFromUI();
  updateURLWithFilters(state);
  updateResults();
  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  });
}

function getPageForKeyboardNavigation(page, key, totalPages) {
  if (key !== 'ArrowLeft' && key !== 'ArrowRight') return null;
  const nextPage = key === 'ArrowLeft' ? page - 1 : page + 1;
  return nextPage >= 1 && nextPage <= totalPages ? nextPage : page;
}

function handleOverflowListToggle(button) {
  const overflowGroup = button.dataset.overflowGroup;
  if (!overflowGroup) return;

  const expanded = button.dataset.expanded !== 'true';
  button.dataset.expanded = expanded ? 'true' : 'false';

  const cardRoot = button.closest('.game-details') || document;
  const overflowElements = cardRoot.querySelectorAll(`[data-overflow-group="${overflowGroup}"]`);

  overflowElements.forEach(element => {
    element.style.display = expanded ? (element.dataset.overflowDisplay || 'inline-flex') : 'none';
  });

  button.textContent = expanded ? 'show fewer' : `show all ${button.dataset.total}`;
}

function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

function getTextColorForBg(rgbColor) {
  const [r, g, b] = rgbColor.split(',').map(Number);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5 ? '#000000' : '#FFFFFF';
}

function positionOpenGameDetailsInViewport() {
  const popup = document.querySelector('details.game-card[open] .game-details');
  if (!popup) return;

  const viewport = window.visualViewport;
  const width = viewport ? viewport.width : window.innerWidth;
  const height = viewport ? viewport.height : window.innerHeight;
  const offsetLeft = viewport ? viewport.offsetLeft : 0;
  const offsetTop = viewport ? viewport.offsetTop : 0;

  popup.style.setProperty('--game-details-viewport-width', `${width}px`);
  popup.style.setProperty('--game-details-viewport-height', `${height}px`);
  popup.style.setProperty('--game-details-center-x', `${offsetLeft + width / 2}px`);
  popup.style.setProperty('--game-details-center-y', `${offsetTop + height / 2}px`);
}

function on_render() {
  const gameCards = document.querySelectorAll(".game-card");
  gameCards.forEach(function (card) {
    const color = card.getAttribute("data-color") || "255,255,255";
    const textColor = getTextColorForBg(color);

    const gameDetails = card.querySelector(".game-details");
    if (gameDetails) {
      gameDetails.style.backgroundColor = '#FFFFFF';

      const cardHeader = card.querySelector(".card-header");
      if (cardHeader) {
        cardHeader.style.backgroundColor = `rgb(${color})`;
        cardHeader.style.color = textColor;
      }

      const statsBar = card.querySelector(".stats-bar");
      if (statsBar) {
        statsBar.style.backgroundColor = `rgba(${color}, 0.1)`;

        const gaugeFg = statsBar.querySelector(".gauge-fg");
        if (gaugeFg) {
          gaugeFg.style.stroke = `rgb(${color})`;
        }
      }

      const bottomInfo = card.querySelector(".bottom-info");
      if (bottomInfo) {
        const ratingGaugeFg = bottomInfo.querySelector(".rating-gauge .gauge-fg");
        if (ratingGaugeFg) {
          ratingGaugeFg.style.stroke = `rgb(${color})`;
        }
      }

      const gameDetailsIcons = gameDetails.querySelectorAll(".icon-themed");
      gameDetailsIcons.forEach(function (icon) {
        icon.style.color = `rgb(${color})`;
      });
    }
  });

  setupGameDetails();
}

function setupGameDetails() {
  const summaries = document.querySelectorAll(".game-summary");
  summaries.forEach(function (elem) {
    function conditionalClose(event) {
      const wasOpen = elem.parentElement.hasAttribute("open");
      closeAllDetails();
      if (!wasOpen) {
        const card = elem.parentElement;
        const gameDetails = card.querySelector(".game-details");
        if (gameDetails) {
          requestAnimationFrame(() => {
            document.body.classList.add("game-details-modal-open");
            positionOpenGameDetailsInViewport();
            gameDetails.focus();
          });
        }
      }
    }
    elem.addEventListener("click", conditionalClose);
  });

  const gameDetails = document.querySelectorAll(".game-details");
  gameDetails.forEach(function (elem) {
    let closeButton = elem.querySelector('.close-button');

    function closeDetails(event) {
      elem.parentElement.removeAttribute("open");
      document.body.classList.remove("game-details-modal-open");
      event.stopPropagation();
    }

    if (closeButton) {
      closeButton.addEventListener("click", closeDetails);
      closeButton.addEventListener("keypress", closeDetails);
    }

    elem.addEventListener("click", function (event) {
      event.stopPropagation();
    });
  });

}

function closeAllDetails() {
  const openDetails = document.querySelectorAll("details.game-card[open]");
  openDetails.forEach(function (elem) {
    elem.removeAttribute("open");
  });
  document.body.classList.remove("game-details-modal-open");
}

function closeAll(event) {
  closeAllDetails();
}

document.addEventListener("click", closeAll);
document.addEventListener("keydown", (event) => {
  const target = event.target;
  const isEditing = target instanceof Element && (
    target.closest('input, textarea, select, [contenteditable="true"]')
  );
  if (!isEditing && !event.defaultPrevented && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
    const totalPages = Math.ceil(collapseBoardgameGroupsForDisplay(filteredGames).length / GAMES_PER_PAGE);
    const nextPage = getPageForKeyboardNavigation(currentPage, event.key, totalPages);
    if (nextPage !== null && nextPage !== currentPage) {
      event.preventDefault();
      goToPage(nextPage);
    }
  }
  if (event.key === "Escape") {
    closeAllDetails();
  }
});

function init(settings) {
  console.log('Initializing GameCache SQLite app...');
  const gamesPerPage = parseInt(settings.games_per_page, 10);
  if (gamesPerPage > 0) {
    GAMES_PER_PAGE = gamesPerPage;
  }
  initializeDatabase(settings);
}

loadINI('./config.ini', function (settings) {
  console.log('Settings loaded:', settings);
  init(settings);
});

function resetSlider(sliderId, triggerFilterChange = true) {
  const sliderDropdown = document.getElementById(sliderId);
  if (!sliderDropdown) {
      console.error('Slider not found!');
      return;
  }

  // Retrieve the initial min and max values from data attributes
  const min = parseInt(sliderDropdown.getAttribute('data-min'), 10);
  const max = parseInt(sliderDropdown.getAttribute('data-max'), 10);

  const minHandle = sliderDropdown.querySelector('.slider-min');
  const maxHandle = sliderDropdown.querySelector('.slider-max');
  const minLabel = sliderDropdown.querySelector('.slider-min-label');
  const maxLabel = sliderDropdown.querySelector('.slider-max-label');

  setSliderRange(sliderId, min, max, triggerFilterChange);
}
