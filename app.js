// binfobits Complete Core Script (v35)
const BUILD_VERSION = "v35";
const SYMBOL_DEFAULT = "BTCUSDT";
const FIRST_RUN_BONUS_PAIRS = ["BTCUSDT", "ETHUSDT", "BNBUSDT"];
const TIMEFRAMES = ["1h", "2h", "4h", "6h", "8h", "12h", "24h", "48h"];
const WINDOW_HOURS_MAP = { "1h": 1, "2h": 2, "4h": 4, "6h": 6, "8h": 8, "12h": 12, "24h": 24, "48h": 48 };
const POPULAR_FALLBACK_PAIRS = [
  "BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT", "ADAUSDT",
  "DOGEUSDT", "LINKUSDT", "AVAXUSDT", "DOTUSDT", "SUIUSDT", "NEARUSDT",
  "LTCUSDT", "TRXUSDT", "UNIUSDT", "APTUSDT", "ARBUSDT", "OPUSDT"
];

let currentSymbol = SYMBOL_DEFAULT;
let currentLayersData = [];
let allUsdtSymbols = [...POPULAR_FALLBACK_PAIRS];
let usdtPairsFetchedFromApi = false;
let lockTimerInterval = null;
let activeSuggestIdx = -1;

let tier1KeysList = ["key1_free_101", "key1_starter_202", "key1_basic_303", "key1_tier1_404", "key1_member_2026"];
let tier2KeysList = ["key5_alpha_99", "key5_beta_88", "key5_gamma_77", "key5_delta_66", "key5_pro_member_2026"];
let tier3KeysList = ["key10_vip_11", "key10_master_22", "key10_trader_33", "key10_elite_44", "key10_premium_2026"];
const DEV_KEY = "AzhakaRajesh";

const README_SUMMARY = `binfobits is a high-precision multi-timeframe strategy builder for Binance USDⓈ-M Perpetual Futures. It features dynamic VIBGYOR theme customization, tiered access keys, dynamic box range calculation, real-time risk/reward visualizers, and cache management.`;

const README_FULL_MD = `
### 🏗️ System Architecture & Overview
**binfobits** is built as an ultra-fast, modular Single Page Application (SPA) designed specifically for crypto futures algorithmic traders.

#### 🌟 Key Architectural Features:
* **Multi-Timeframe Box Oscillators:** Calculates high/low boundaries across 1h, 2h, 4h, 6h, 8h, 12h, 24h, and 48h windows.
* **Tiered Create Strategy Limit Control:** Supports rolling 6-hour strategy creation limits (Free: 2, Tier 1: 4, Tier 2: 5, Tier 3: 8) and premium unlocks via access keys.
* **Dynamic VIBGYOR Theme Engine:** 8 color themes (Default Dark + 7 Rainbow spectrum variants) with instant pre-paint application and non-destructive revert on cancel.
* **Binance 24H Symbol Caching:** Fetches active perpetual pairs on first visit and caches them for 24 hours to ensure high API speed.
* **Dynamic Strategy Expiry Timers:** Calculates real-time expiration per timeframe box and offers structured one-click data updates via the strategy builder.
`;

function showBinfobitsToast(message, title = "binfobits") {
  let container = document.getElementById("binfobitsToastContainer");
  if (!container) {
    container = document.createElement("div");
    container.id = "binfobitsToastContainer";
    container.className = "binfobits-toast-container";
    document.body.appendChild(container);
  }
  const toast = document.createElement("div");
  toast.className = "binfobits-toast";
  toast.innerHTML = `<span class="binfobits-toast-brand">${title}</span><span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(6px)";
    toast.style.transition = "all 0.25s ease";
    setTimeout(() => toast.remove(), 260);
  }, 3400);
}

function releaseNoTransition() {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      document.body.classList.remove("no-transition");
      document.documentElement.classList.remove("no-transition");
    });
  });
}

async function syncCacheWithBuildVersion() {
  try {
    const savedVersion = localStorage.getItem("binfobits_build_version");
    if (savedVersion !== BUILD_VERSION) {
      localStorage.removeItem("binfobits_usdt_pairs_24h");
      localStorage.removeItem("binfobits_strategy_cache");
      localStorage.setItem("binfobits_build_version", BUILD_VERSION);

      if ("caches" in window) {
        const cacheNames = await caches.keys();
        await Promise.all(
          cacheNames
            .filter(name => name.includes("binfobits") && !name.includes(BUILD_VERSION))
            .map(name => caches.delete(name))
        );
      }
    }
  } catch (e) {}
}

function getTfExpiryMs(tf) {
  const hrs = WINDOW_HOURS_MAP[tf] || 1;
  return hrs * 60 * 60 * 1000;
}

function getBoxStrategyStatus(createdAt, tf) {
  const elapsed = Date.now() - (createdAt || Date.now());
  const expiryMs = getTfExpiryMs(tf);
  const remainingMs = expiryMs - elapsed;
  if (remainingMs <= 0) {
    return { isExpired: true, remainingMs: 0, text: "EXPIRED", formattedTimer: "00m 00s" };
  }
  const mins = Math.floor(remainingMs / 60000);
  const secs = Math.floor((remainingMs % 60000) / 1000);
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  let timerStr = hrs > 0 ? `${hrs}h ${remMins}m remaining` : `${remMins}m ${secs}s remaining`;
  return { isExpired: false, remainingMs, text: "ACTIVE", formattedTimer: timerStr };
}

function getKeyTierInfo(key) {
  if (!key) return { tier: 0, label: "Free", maxAllowed: 2, isPremium: false };
  const clean = key.trim();
  if (clean === DEV_KEY) return { tier: 4, label: "Developer", maxAllowed: Infinity, isPremium: true };
  if (tier3KeysList.includes(clean)) return { tier: 3, label: "Tier 3", maxAllowed: 8, isPremium: true };
  if (tier2KeysList.includes(clean)) return { tier: 2, label: "Tier 2", maxAllowed: 5, isPremium: false };
  if (tier1KeysList.includes(clean)) return { tier: 1, label: "Tier 1", maxAllowed: 4, isPremium: false };
  return { tier: 0, label: "Free", maxAllowed: 2, isPremium: false };
}

function getCreateStrategyLimitState() {
  let state = {};
  try {
    state = JSON.parse(localStorage.getItem("binfobits_limit_state") || "{}");
  } catch (e) {}
  const now = Date.now();
  const SIX_HOURS = 6 * 60 * 60 * 1000;

  if (!state.windowStart || (now - state.windowStart >= SIX_HOURS)) {
    const activeKey = state.activeKey || null;
    const tierInfo = getKeyTierInfo(activeKey);
    return {
      windowStart: now,
      count: 0,
      activeKey: activeKey,
      maxAllowed: tierInfo.maxAllowed
    };
  }
  const tierInfo = getKeyTierInfo(state.activeKey);
  state.maxAllowed = tierInfo.maxAllowed;
  return state;
}

const getSearchLimitState = getCreateStrategyLimitState;

function formatBoxPairButtonLabel(symbol) {
  const clean = String(symbol || SYMBOL_DEFAULT).toUpperCase().trim();
  return clean.slice(0, 11);
}

function formatDataPairButtonLabel(symbol) {
  const clean = String(symbol || SYMBOL_DEFAULT).toUpperCase().trim();
  return clean.slice(0, 10);
}

function updateActivePairBadge(symbol) {
  const clean = String(symbol || currentSymbol || SYMBOL_DEFAULT).toUpperCase().trim();

  const boxBtn = document.getElementById("activePairBtn");
  if (boxBtn) {
    boxBtn.textContent = formatBoxPairButtonLabel(clean);
    boxBtn.title = `${clean} (Click to reload strategy)`;
  }

  const dataBtn = document.getElementById("dataActivePairBtn");
  if (dataBtn) {
    dataBtn.textContent = formatDataPairButtonLabel(clean);
    dataBtn.title = `${clean} (Active table pair)`;
  }
}

function ensureHeaderAndFooterHydrated() {
  const container = document.querySelector(".container");
  if (!container) return;

  let headerEl = document.getElementById("siteBrandHeader");
  if (!headerEl) {
    const headerPlaceholder = document.getElementById("header-placeholder");
    const headerMarkup = `
      <header class="brand-header" id="siteBrandHeader">
        <div class="brand-left">
          <div class="brand-top-row">
            <div class="brand-identity-row">
              <div class="brand-logo-slot">
                <svg width="38" height="38" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="binfobits logo">
                  <rect x="2" y="2" width="36" height="36" rx="10" fill="#101622" stroke="var(--accent-gold)" stroke-width="2.2"/>
                  <rect x="9" y="10" width="12" height="20" rx="3" stroke="var(--accent-gold)" stroke-width="2.2"/>
                  <circle cx="28" cy="15" r="3" fill="#6ee7b7"/>
                  <circle cx="28" cy="25" r="3" fill="var(--accent-gold)"/>
                </svg>
              </div>
              <div class="brand-title-stack">
                <div class="brand-title-top"><span class="brand-wordmark">binfobits</span></div>
                <div class="brand-caption-under-title">Structured Precision AI</div>
              </div>
            </div>
            <button type="button" class="settings-gear-btn" id="openSettingsBtn" onclick="openSettingsModal()" title="Settings" aria-label="Settings">⚙️</button>
          </div>
          <div class="brand-scope-text">
            BINANCE USDⓈ-M PERPETUAL FUTURES STRATEGY BUILDER
          </div>
          <nav class="header-nav-links" id="headerNavLinks" aria-label="Header Navigation Tabs"></nav>
        </div>
      </header>
    `;
    if (headerPlaceholder) {
      headerPlaceholder.innerHTML = headerMarkup;
    } else {
      container.insertAdjacentHTML("afterbegin", headerMarkup);
    }
  } else {
    if (document.querySelectorAll("#siteBrandHeader").length > 1) {
      document.querySelectorAll("#siteBrandHeader").forEach((el, idx) => {
        if (idx > 0) el.remove();
      });
    }
    const gearBtn = document.getElementById("openSettingsBtn");
    if (gearBtn) {
      gearBtn.setAttribute("type", "button");
      gearBtn.setAttribute("onclick", "openSettingsModal()");
    }
  }

  let footerEl = document.getElementById("siteProFooter");
  if (!footerEl) {
    const footerPlaceholder = document.getElementById("footer-placeholder");
    const footerMarkup = `
      <footer class="pro-footer main-page-footer" id="siteProFooter">
        <div class="pro-footer-copy">
          © <span id="jsFooterYear">2026</span> <span class="brand-accent">binfobits</span> • Structured Precision AI
        </div>
        <nav class="pro-footer-nav" id="footerNavLinks" aria-label="Footer Navigation"></nav>
      </footer>
    `;
    if (footerPlaceholder) {
      footerPlaceholder.innerHTML = footerMarkup;
    } else {
      container.insertAdjacentHTML("beforeend", footerMarkup);
    }
  } else if (document.querySelectorAll("#siteProFooter").length > 1) {
    document.querySelectorAll("#siteProFooter").forEach((el, idx) => {
      if (idx > 0) el.remove();
    });
  }
}

function renderUnifiedNavigation() {
  const currentPage = document.body.dataset.pageId || "box";
  const state = getCreateStrategyLimitState();
  const tierInfo = getKeyTierInfo(state.activeKey);

  const navItems = [
    { id: "box", label: "Box", url: `index.html?v=${BUILD_VERSION}` },
    { id: "data", label: "Data", url: `data.html?v=${BUILD_VERSION}` },
    { id: "about", label: "About", url: `about.html?v=${BUILD_VERSION}` },
    { id: "fund", label: "Fund", url: `fund.html?v=${BUILD_VERSION}` },
    { id: "key", label: "Key", url: `key.html?v=${BUILD_VERSION}` },
    { id: "guide", label: "Guide", url: `guide.html?v=${BUILD_VERSION}` }
  ];

  if (tierInfo.isPremium) {
    navItems.push({ id: "premium", label: "⭐ Premium", url: `premium.html?v=${BUILD_VERSION}`, special: "special-premium" });
  }

  const navHtml = navItems
    .filter(link => link.id !== currentPage)
    .map(link => {
      const specClass = link.special || "";
      return `<a href="${link.url}" class="nav-link-btn ${specClass}">${link.label}</a>`;
    })
    .join("");

  const renderNav = (containerId) => {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = navHtml;
  };

  renderNav("headerNavLinks");
  renderNav("footerNavLinks");
}

async function loadTierCSVs() {
  const files = [
    { file: "Tier1.CSV", setter: arr => { tier1KeysList = arr; } },
    { file: "Tier2.CSV", setter: arr => { tier2KeysList = arr; } },
    { file: "Tier3.CSV", setter: arr => { tier3KeysList = arr; } }
  ];
  await Promise.allSettled(files.map(async item => {
    try {
      const res = await fetch(`${item.file}?v=${BUILD_VERSION}`);
      if (res.ok) {
        const txt = await res.text();
        const parsed = txt.split(",").map(k => k.trim()).filter(Boolean);
        if (parsed.length) item.setter(parsed);
      }
    } catch (e) {}
  }));
}

const loadKeyCSVs = loadTierCSVs;

async function loadUsdtPairs24h() {
  const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
  try {
    const cachedRaw = localStorage.getItem("binfobits_usdt_pairs_24h");
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw);
      if (
        parsed &&
        parsed.version === BUILD_VERSION &&
        Array.isArray(parsed.symbols) &&
        parsed.symbols.length > 0 &&
        (Date.now() - parsed.fetchedAt < TWENTY_FOUR_HOURS)
      ) {
        allUsdtSymbols = parsed.symbols;
        usdtPairsFetchedFromApi = true;
        return allUsdtSymbols;
      }
    }
  } catch (e) {}

  try {
    const res = await fetch("https://fapi.binance.com/fapi/v1/exchangeInfo");
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.symbols)) {
        const list = data.symbols
          .filter(s => s.contractType === "PERPETUAL" && s.quoteAsset === "USDT" && s.status === "TRADING")
          .map(s => s.symbol)
          .sort();
        if (list.length > 0) {
          allUsdtSymbols = list;
          usdtPairsFetchedFromApi = true;
          try {
            localStorage.setItem("binfobits_usdt_pairs_24h", JSON.stringify({
              version: BUILD_VERSION,
              fetchedAt: Date.now(),
              symbols: list
            }));
          } catch (e) {}
          return allUsdtSymbols;
        }
      }
    }
  } catch (e) {}

  return allUsdtSymbols;
}

function positionSuggestMenu(menu, input) {
  if (!menu || !input) return;
  const rect = input.getBoundingClientRect();
  const spaceBelow = window.innerHeight - rect.bottom;
  const spaceAbove = rect.top;
  if (spaceBelow < 245 && spaceAbove > spaceBelow) {
    menu.classList.add("drop-up");
  } else {
    menu.classList.remove("drop-up");
  }
}

function renderTokenSuggestions(queryStr = "") {
  const menu = document.getElementById("tokenSuggestMenu");
  const input = document.getElementById("tokenInput");
  if (!menu || !input) return;

  const q = queryStr.trim().toUpperCase();
  if (q.startsWith("KEY") && q.length > 5) {
    menu.classList.remove("open");
    return;
  }

  const matches = allUsdtSymbols
    .filter(sym => !q || sym.includes(q) || sym.replace("USDT", "").includes(q))
    .slice(0, 35);

  positionSuggestMenu(menu, input);
  activeSuggestIdx = -1;

  if (!matches.length) {
    menu.innerHTML = `
      <div class="token-suggest-header">
        <span>BINANCE USDⓈ-M PERP</span>
        <span>0 MATCHES</span>
      </div>
      <div class="token-suggest-empty">No matching USDT pair. Type a valid symbol or key.</div>
    `;
    menu.classList.add("open");
    return;
  }

  menu.innerHTML = `
    <div class="token-suggest-header">
      <span>BINANCE USDⓈ-M PERP (24H CACHE)</span>
      <span>${matches.length} OF ${allUsdtSymbols.length}</span>
    </div>
    ${matches.map((sym, idx) => {
      const base = sym.replace("USDT", "");
      return `
        <button type="button" class="token-suggest-item" data-idx="${idx}" data-sym="${sym}" onmousedown="event.preventDefault(); selectTokenSuggestion('${sym}')">
          <span><span class="token-base-code">${base}</span><span style="color:var(--text-muted);font-size:0.74rem;">/USDT</span></span>
          <span class="token-type-pill">PERP</span>
        </button>
      `;
    }).join("")}
  `;
  menu.classList.add("open");
}

function selectTokenSuggestion(sym) {
  const input = document.getElementById("tokenInput");
  const menu = document.getElementById("tokenSuggestMenu");
  if (input) input.value = sym;
  if (menu) menu.classList.remove("open");
  generateFromBinance(sym, false);
}

function bindSearchAutocompleteEvents() {
  const input = document.getElementById("tokenInput");
  const menu = document.getElementById("tokenSuggestMenu");
  if (!input || !menu || input.dataset.bound === "1") return;
  input.dataset.bound = "1";

  const showSuggestions = async () => {
    if (!usdtPairsFetchedFromApi) {
      await loadUsdtPairs24h();
    }
    renderTokenSuggestions(input.value);
  };

  input.addEventListener("focus", showSuggestions);
  input.addEventListener("click", showSuggestions);
  input.addEventListener("input", () => {
    if (!usdtPairsFetchedFromApi) {
      loadUsdtPairs24h().then(() => renderTokenSuggestions(input.value));
    } else {
      renderTokenSuggestions(input.value);
    }
  });

  input.addEventListener("keydown", (e) => {
    const items = Array.from(menu.querySelectorAll(".token-suggest-item"));
    if (e.key === "ArrowDown" && menu.classList.contains("open") && items.length) {
      e.preventDefault();
      activeSuggestIdx = (activeSuggestIdx + 1) % items.length;
      items.forEach((el, i) => el.classList.toggle("active", i === activeSuggestIdx));
      items[activeSuggestIdx].scrollIntoView({ block: "nearest" });
    } else if (e.key === "ArrowUp" && menu.classList.contains("open") && items.length) {
      e.preventDefault();
      activeSuggestIdx = (activeSuggestIdx - 1 + items.length) % items.length;
      items.forEach((el, i) => el.classList.toggle("active", i === activeSuggestIdx));
      items[activeSuggestIdx].scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (menu.classList.contains("open") && activeSuggestIdx >= 0 && items[activeSuggestIdx]) {
        selectTokenSuggestion(items[activeSuggestIdx].dataset.sym);
      } else {
        menu.classList.remove("open");
        if (input.value.trim()) generateFromBinance(input.value.trim(), false);
      }
    } else if (e.key === "Escape") {
      menu.classList.remove("open");
    }
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".token-search-wrapper")) {
      menu.classList.remove("open");
    }
  });

  window.addEventListener("resize", () => {
    if (menu.classList.contains("open")) positionSuggestMenu(menu, input);
  });
}

function getSavedUserSettings() {
  let settings = {};
  try {
    settings = JSON.parse(localStorage.getItem("binfobits_user_settings") || "{}");
  } catch (e) {}
  return {
    username: settings.username || "",
    theme: settings.theme || "default-dark"
  };
}

function loadUserSettings() {
  const settings = getSavedUserSettings();
  applyThemeToBody(settings.theme);

  const nameInput = document.getElementById("settingUsernameInput");
  if (nameInput) nameInput.value = settings.username;

  const themeSelect = document.getElementById("settingThemeSelect");
  if (themeSelect) themeSelect.value = settings.theme;

  const keyInput = document.getElementById("settingKeyInput");
  const state = getCreateStrategyLimitState();
  if (keyInput) {
    keyInput.value = state.activeKey || "";
  }
  updateKeyStatusIndicator();
}

function applyThemeToBody(themeName) {
  const validTheme = themeName || "default-dark";
  const hasNoTransition = document.body.classList.contains("no-transition");
  document.body.className = hasNoTransition ? `theme-${validTheme} no-transition` : `theme-${validTheme}`;
  document.documentElement.dataset.theme = validTheme;
}

function saveUserSettings(username, theme) {
  localStorage.setItem("binfobits_user_settings", JSON.stringify({ username, theme }));
  applyThemeToBody(theme);
}

function updateKeyStatusIndicator() {
  const ind = document.getElementById("keyStatusIndicator");
  if (!ind) return;
  const state = getCreateStrategyLimitState();
  const tierInfo = getKeyTierInfo(state.activeKey);
  if (state.activeKey && tierInfo.tier > 0) {
    const limitLabel = tierInfo.maxAllowed === Infinity ? "Unlimited" : `${tierInfo.maxAllowed} strategies/6h`;
    ind.textContent = `Active Key: ${tierInfo.label} (${limitLabel})`;
    ind.style.color = "#6ee7b7";
  } else {
    ind.textContent = "Current Plan: Free (2 strategies per 6 hours)";
    ind.style.color = "var(--accent-amber-soft)";
  }
}

function openSettingsModal() {
  mountModalsStandalone();
  loadUserSettings();
  const modal = document.getElementById("settingsModal");
  if (modal) {
    modal.classList.add("active");
    modal.style.display = "flex";
  }
}

function closeSettingsModal() {
  const saved = getSavedUserSettings();
  applyThemeToBody(saved.theme);
  const modal = document.getElementById("settingsModal");
  if (modal) {
    modal.classList.remove("active");
    modal.style.display = "none";
  }
}

function handleThemeDropdownChange() {
  const themeSelect = document.getElementById("settingThemeSelect");
  if (themeSelect) {
    applyThemeToBody(themeSelect.value);
  }
}

function clearTokenInputToDefault() {
  const input = document.getElementById("tokenInput");
  if (input) {
    input.value = "";
    input.placeholder = "Enter token name or key";
  }
  const menu = document.getElementById("tokenSuggestMenu");
  if (menu) menu.classList.remove("open");
}

function isKnownSubscriptionKey(rawVal) {
  const cleanKey = String(rawVal || "").trim();
  if (!cleanKey) return false;
  return (
    cleanKey === DEV_KEY ||
    tier1KeysList.includes(cleanKey) ||
    tier2KeysList.includes(cleanKey) ||
    tier3KeysList.includes(cleanKey)
  );
}

function applyKeyValue(rawVal, fromSearchInput = false) {
  const cleanKey = String(rawVal || "").trim();
  const state = getCreateStrategyLimitState();

  if (!cleanKey) {
    if (fromSearchInput) clearTokenInputToDefault();
    return false;
  }

  const tierInfo = getKeyTierInfo(cleanKey);
  if (tierInfo.tier > 0) {
    if (state.activeKey === cleanKey) {
      if (fromSearchInput) clearTokenInputToDefault();
      showBinfobitsToast(`Already validated (${tierInfo.label}).`);
      return true;
    }
    state.activeKey = cleanKey;
    state.maxAllowed = tierInfo.maxAllowed;
    updateCreateStrategyLimitState(state);
    updateKeyStatusIndicator();
    renderUnifiedNavigation();
    if (fromSearchInput) clearTokenInputToDefault();
    const limitTxt = tierInfo.maxAllowed === Infinity ? "Unlimited" : `${tierInfo.maxAllowed} per 6 hours`;
    showBinfobitsToast(`${tierInfo.label} verified — Create strategy limit: ${limitTxt}.`);
    return true;
  }

  return false;
}

function verifyAndApplyKeyFromModal() {
  const keyInput = document.getElementById("settingKeyInput");
  if (!keyInput) return;
  const val = keyInput.value.trim();
  if (!val) {
    const state = getCreateStrategyLimitState();
    state.activeKey = null;
    state.maxAllowed = 2;
    updateCreateStrategyLimitState(state);
    updateKeyStatusIndicator();
    renderUnifiedNavigation();
    showBinfobitsToast("Reverted to Free plan (2 strategies per 6 hours).");
    return;
  }
  const applied = applyKeyValue(val, false);
  if (!applied) {
    const state = getCreateStrategyLimitState();
    keyInput.value = state.activeKey || "";
    showBinfobitsToast("Not a valid subscription key. Existing subscription preserved.");
  }
}

function updateCreateStrategyLimitState(newState) {
  localStorage.setItem("binfobits_limit_state", JSON.stringify(newState));
  checkAndUpdateSearchUI();
}

const updateSearchLimitState = updateCreateStrategyLimitState;

function checkAndUpdateSearchUI() {
  const searchInput = document.getElementById("tokenInput");
  const actionBtn = document.getElementById("actionBtn");
  if (!searchInput || !actionBtn) return;

  const state = getCreateStrategyLimitState();
  const SIX_HOURS = 6 * 60 * 60 * 1000;

  if (state.count >= state.maxAllowed && state.maxAllowed !== Infinity) {
    actionBtn.disabled = true;
    searchInput.placeholder = "Enter Key";

    if (lockTimerInterval) clearInterval(lockTimerInterval);
    const tick = () => {
      const curRem = SIX_HOURS - (Date.now() - state.windowStart);
      if (curRem <= 0) {
        clearInterval(lockTimerInterval);
        state.count = 0;
        state.windowStart = Date.now();
        updateCreateStrategyLimitState(state);
      } else {
        const hrs = Math.floor(curRem / 3600000);
        const mins = Math.floor((curRem % 3600000) / 60000);
        const secs = Math.floor((curRem % 60000) / 1000);
        actionBtn.textContent = `${hrs}h ${mins}m ${secs}s`;
      }
    };
    tick();
    lockTimerInterval = setInterval(tick, 1000);
  } else {
    if (lockTimerInterval) clearInterval(lockTimerInterval);
    actionBtn.disabled = false;
    actionBtn.textContent = "Create Strategy";
    if (!searchInput.value) {
      searchInput.placeholder = "Enter token name or key";
    }
  }
}

function verifyAndApplyKey(inputStr) {
  return applyKeyValue(inputStr, true);
}

function handlePremiumButtonClick() {
  const state = getCreateStrategyLimitState();
  const tierInfo = getKeyTierInfo(state.activeKey);
  if (tierInfo.isPremium) {
    window.location.href = `premium.html?v=${BUILD_VERSION}`;
  } else {
    openPremiumSubscriptionModal();
  }
}

function openPremiumSubscriptionModal() {
  mountModalsStandalone();
  const modal = document.getElementById("premiumModal");
  if (modal) {
    modal.classList.add("active");
    modal.style.display = "flex";
  }
}

function closePremiumSubscriptionModal() {
  const modal = document.getElementById("premiumModal");
  if (modal) {
    modal.classList.remove("active");
    modal.style.display = "none";
  }
}

function goToKeyPageFromModal() {
  closePremiumSubscriptionModal();
  window.location.href = `key.html?v=${BUILD_VERSION}`;
}

function getStrategyCacheList() {
  try {
    const list = JSON.parse(localStorage.getItem("binfobits_strategy_cache") || "[]");
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

function saveStrategyToCache(symbol, payload, existingCreatedAt = null) {
  let cacheList = getStrategyCacheList();
  const prevItem = cacheList.find(item => item.symbol === symbol);
  const createdAt = existingCreatedAt || (prevItem && prevItem.createdAt) || Date.now();

  cacheList = cacheList.filter(item => item.symbol !== symbol);
  cacheList.unshift({ symbol, createdAt, payload });
  if (cacheList.length > 5) cacheList = cacheList.slice(0, 5);
  try {
    localStorage.setItem("binfobits_strategy_cache", JSON.stringify(cacheList));
  } catch (e) {}
  renderRecentCacheChips();
  populateLast5Dropdowns();
}

function getCachedStrategy(symbol) {
  const clean = String(symbol || "").toUpperCase().trim();
  return getStrategyCacheList().find(item => item.symbol === clean);
}

function applyCachedStrategyToCurrentView(symbol) {
  const item = getCachedStrategy(symbol);
  if (!item) return false;
  currentSymbol = item.symbol;
  currentLayersData = item.payload.layers || [];
  updateActivePairBadge(item.symbol);

  if (typeof renderStrategyUI === "function") {
    renderStrategyUI(item.payload, item.createdAt);
  }
  if (typeof renderMatrixTable === "function") {
    renderMatrixTable();
  }
  populateLast5Dropdowns(item.symbol);
  return true;
}

function populateLast5Dropdowns(selectedSymbol = null) {
  const cacheList = getStrategyCacheList();
  const targetSym = selectedSymbol || currentSymbol;
  const selects = document.querySelectorAll(".last5-dropdown");
  selects.forEach(sel => {
    if (!cacheList.length) {
      sel.innerHTML = `<option value="">Last 5 Strategy</option>`;
      return;
    }
    const opts = [`<option value="">Last 5 Strategy</option>`].concat(
      cacheList.map(item => {
        const isSel = item.symbol === targetSym ? "selected" : "";
        return `<option value="${item.symbol}" ${isSel}>${item.symbol}</option>`;
      })
    );
    sel.innerHTML = opts.join("");
  });
}

function handleLast5DropdownChange(selectEl) {
  const sym = selectEl && selectEl.value ? selectEl.value.trim().toUpperCase() : "";
  if (!sym) return;
  applyCachedStrategyToCurrentView(sym);
}

function renderRecentCacheChips() {
  const mount = document.getElementById("recentCacheMount");
  if (!mount) return;
  const cacheList = getStrategyCacheList();

  if (!cacheList.length) {
    mount.style.display = "none";
    return;
  }
  mount.style.display = "flex";
  mount.innerHTML = `
    <div class="recent-cache-left">
      <span class="recent-cache-lbl">Last 5 Strategy:</span>
      <div class="recent-chips-grid">
        ${cacheList.map(item => `
          <button type="button" class="recent-chip" onclick="loadCachedStrategyDirect('${item.symbol}')">${item.symbol}</button>
        `).join("")}
      </div>
    </div>
    <div class="last5-select-wrap">
      <select class="last5-dropdown" id="boxLast5Dropdown" aria-label="Select from Last 5 Strategy" onchange="handleLast5DropdownChange(this)"></select>
    </div>
  `;
  populateLast5Dropdowns(currentSymbol);
}

function loadCachedStrategyDirect(symbol) {
  applyCachedStrategyToCurrentView(symbol);
}

function fmt(val) {
  if (val === undefined || val === null || isNaN(val)) return "--";
  const num = Number(val);
  if (num >= 1000) return num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (num >= 1) return num.toFixed(3);
  return num.toFixed(6);
}

async function fetchBinanceKlines(symbol, interval = "1h", limit = 100) {
  const url = `https://fapi.binance.com/fapi/v1/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to fetch Binance FAPI data");
  const json = await res.json();
  if (!Array.isArray(json) || json.length === 0) throw new Error("Empty klines response");
  return json;
}

function buildFallbackKlines(symbol) {
  const baseMap = {
    BTCUSDT: 92500, ETHUSDT: 3350, SOLUSDT: 215, BNBUSDT: 645,
    XRPUSDT: 1.45, ADAUSDT: 0.78, DOGEUSDT: 0.24, LINKUSDT: 18.5,
    AVAXUSDT: 38.2, DOTUSDT: 6.8, SUIUSDT: 3.45, NEARUSDT: 5.9
  };
  const basePrice = baseMap[symbol] || 100;
  const now = Date.now();
  const rows = [];
  for (let i = 0; i < 120; i++) {
    const wave = Math.sin(i * 0.22) * (basePrice * 0.018) + Math.cos(i * 0.09) * (basePrice * 0.012);
    const open = basePrice + wave;
    const close = basePrice + Math.sin((i + 1) * 0.22) * (basePrice * 0.018) + Math.cos((i + 1) * 0.09) * (basePrice * 0.012);
    const high = Math.max(open, close) * 1.006;
    const low = Math.min(open, close) * 0.994;
    rows.push([now - (120 - i) * 3600000, open.toFixed(6), high.toFixed(6), low.toFixed(6), close.toFixed(6), "1000"]);
  }
  return rows;
}

async function computeStrategyPayload(cleanSymbol, allowFallback = true) {
  let rawKlines;
  let usedFallback = false;
  try {
    rawKlines = await fetchBinanceKlines(cleanSymbol, "1h", 120);
  } catch (err) {
    if (!allowFallback) {
      throw err;
    }
    rawKlines = buildFallbackKlines(cleanSymbol);
    usedFallback = true;
  }
  if (typeof computeBoxLayersFromKlines === "function") {
    return computeBoxLayersFromKlines(cleanSymbol, rawKlines, usedFallback);
  }
  throw new Error("Strategy engine unavailable");
}

async function runFirstRunBonusIfNeeded() {
  const bonusDone = localStorage.getItem("binfobits_first_run_bonus_v34");
  if (bonusDone === "1") return;

  const now = Date.now();
  const orderedPairs = ["BNBUSDT", "ETHUSDT", "BTCUSDT"];
  for (let i = 0; i < orderedPairs.length; i++) {
    const sym = orderedPairs[i];
    const payload = await computeStrategyPayload(sym, true);
    saveStrategyToCache(sym, payload, now - (orderedPairs.length - i) * 1000);
  }
  try {
    localStorage.setItem("binfobits_first_run_bonus_v34", "1");
  } catch (e) {}
}

function normalizeCandidateSymbol(rawTrimmed) {
  const upper = rawTrimmed.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!upper) return "";
  return upper.endsWith("USDT") ? upper : `${upper}USDT`;
}

async function isValidBinancePerpPair(candidateSymbol) {
  if (!candidateSymbol || !candidateSymbol.endsWith("USDT") || candidateSymbol.length < 6) {
    return false;
  }
  if (!usdtPairsFetchedFromApi) {
    await loadUsdtPairs24h();
  }
  if (usdtPairsFetchedFromApi) {
    return allUsdtSymbols.includes(candidateSymbol);
  }
  return POPULAR_FALLBACK_PAIRS.includes(candidateSymbol);
}

async function generateFromBinance(symbolInput, forceRefresh = false) {
  await loadTierCSVs();
  const rawTrimmed = String(symbolInput || "").trim();
  if (!rawTrimmed) return;

  if (isKnownSubscriptionKey(rawTrimmed)) {
    applyKeyValue(rawTrimmed, true);
    return;
  }

  const cleanSymbol = normalizeCandidateSymbol(rawTrimmed);
  const validPair = await isValidBinancePerpPair(cleanSymbol);
  if (!validPair) {
    showBinfobitsToast("Not a valid trade pair or subscription key.");
    return;
  }

  const cached = getCachedStrategy(cleanSymbol);
  if (cached && !forceRefresh) {
    currentSymbol = cached.symbol;
    currentLayersData = cached.payload.layers;
    updateActivePairBadge(cached.symbol);
    renderStrategyUI(cached.payload, cached.createdAt);
    populateLast5Dropdowns(cached.symbol);
    return;
  }

  const state = getCreateStrategyLimitState();
  if (state.count >= state.maxAllowed && state.maxAllowed !== Infinity) {
    showBinfobitsToast("6-hour create strategy limit reached. Enter a valid key to continue.");
    return;
  }

  const statusText = document.getElementById("statusText");
  if (statusText) {
    statusText.textContent = `Building strategy for ${cleanSymbol}...`;
  }

  let payload;
  try {
    payload = await computeStrategyPayload(cleanSymbol, false);
  } catch (err) {
    showBinfobitsToast("Unable to fetch live Binance perpetual data for this pair.");
    if (statusText) {
      statusText.textContent = `Ready | ${currentSymbol}`;
    }
    return;
  }

  const createdAt = Date.now();
  currentSymbol = cleanSymbol;
  currentLayersData = payload.layers;

  state.count += 1;
  updateCreateStrategyLimitState(state);

  saveStrategyToCache(cleanSymbol, payload, createdAt);
  updateActivePairBadge(cleanSymbol);
  renderStrategyUI(payload, createdAt);
  populateLast5Dropdowns(cleanSymbol);
}

function buildStrategyShareUrl(symbol, layerIdx) {
  const baseUrl = window.location.origin && window.location.origin !== "null"
    ? `${window.location.origin}${window.location.pathname.replace(/\/[^/]*$/, "/")}`
    : "https://kapilodi.github.io/binfobits/";
  return `${baseUrl}box-details.html?symbol=${encodeURIComponent(symbol)}&box=${layerIdx}&v=${BUILD_VERSION}`;
}

function formatBoxStrategyShareText(symbol, layer, status, platform = "copy") {
  const shareUrl = buildStrategyShareUrl(symbol, layer.index);
  const dirUpper = (layer.direction || "long").toUpperCase();
  const prob = layer.prob ?? 0;
  const osc = Number(layer.oscPosPct || 0).toFixed(1);
  const timeInfo = status.isExpired ? "EXPIRED (00m 00s)" : `${status.text} (${status.formattedTimer})`;

  if (platform === "x") {
    return [
      `⚡ ${symbol} [${layer.label}] — ${dirUpper} (~${prob}% prob)`,
      `⏳ Time Left: ${timeInfo}`,
      `📍 Entry: $${fmt(layer.entryLow)}–$${fmt(layer.entryHigh)} | TP1: $${fmt(layer.t1)} | SL: $${fmt(layer.sl)}`,
      `${shareUrl}`,
      `#binfobits #BinanceFutures #${symbol} #CryptoTrading`
    ].join("\n");
  }

  if (platform === "linkedin") {
    return [
      `Multi-Timeframe Box Strategy Setup — ${symbol} (${layer.label})`,
      `Direction: ${dirUpper} | Est. Probability: ~${prob}% | Oscillator: ${osc}%`,
      `Strategy Time Left & Status: ${timeInfo}`,
      `Range: $${fmt(layer.low)} – $${fmt(layer.high)} (Mid: $${fmt(layer.mid)})`,
      `Entry Zone: $${fmt(layer.entryLow)} – $${fmt(layer.entryHigh)}`,
      `Targets: TP1 $${fmt(layer.t1)} | TP2 $${fmt(layer.t2)} | Stop Loss: $${fmt(layer.sl)}`,
      `Review setup details: ${shareUrl}`
    ].join("\n");
  }

  if (platform === "whatsapp" || platform === "telegram") {
    return [
      `📊 *binfobits — ${symbol} (${layer.label})*`,
      `• *Direction:* ${dirUpper} (~${prob}%) | *Osc:* ${osc}%`,
      `• *Time Left:* ${timeInfo}`,
      `• *Entry:* $${fmt(layer.entryLow)} – $${fmt(layer.entryHigh)}`,
      `• *TP1 / TP2:* $${fmt(layer.t1)} / $${fmt(layer.t2)}`,
      `• *SL:* $${fmt(layer.sl)}`,
      `🔗 ${shareUrl}`
    ].join("\n");
  }

  return formatBoxStrategyClipboardText(symbol, layer, status);
}

async function shareToSocialPlatform(event, symbol, layerIdx, platform) {
  if (event) event.stopPropagation();
  const cached = getCachedStrategy(symbol);
  const payload = cached ? cached.payload : (currentSymbol === symbol ? { symbol, layers: currentLayersData } : null);
  const layer = payload && payload.layers ? payload.layers[layerIdx] : null;
  if (!layer) return;

  const createdAt = cached ? cached.createdAt : Date.now();
  const status = getBoxStrategyStatus(createdAt, layer.tf);
  const shareText = formatBoxStrategyShareText(symbol, layer, status, platform);
  const shareUrl = buildStrategyShareUrl(symbol, layerIdx);

  if (platform === "whatsapp") {
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`, "_blank", "noopener,noreferrer");
    return;
  }
  if (platform === "telegram") {
    window.open(`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`, "_blank", "noopener,noreferrer");
    return;
  }
  if (platform === "x") {
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}`, "_blank", "noopener,noreferrer");
    return;
  }
  if (platform === "linkedin") {
    window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`, "_blank", "noopener,noreferrer");
    return;
  }

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(shareText);
    } else {
      const ta = document.createElement("textarea");
      ta.value = shareText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    showBinfobitsToast("Copied!");
  } catch (e) {
    showBinfobitsToast("Unable to copy automatically on this device.");
  }
}

function formatBoxStrategyClipboardText(symbol, layer, status) {
  const shareUrl = buildStrategyShareUrl(symbol, layer.index);
  return [
    `binfobits — ${symbol} (${layer.label} Strategy)`,
    `----------------------------------`,
    `Status: ${status.text} (${status.formattedTimer})`,
    `Direction: ${layer.direction.toUpperCase()} (~${layer.prob}% Win Prob)`,
    `Oscillator Pos: ${layer.oscPosPct.toFixed(1)}%`,
    `Range: $${fmt(layer.low)} – $${fmt(layer.high)} (Mid: $${fmt(layer.mid)})`,
    `Entry Zone: $${fmt(layer.entryLow)} – $${fmt(layer.entryHigh)}`,
    `Target (TP): $${fmt(layer.t1)} / $${fmt(layer.t2)}`,
    `Stop Loss (SL): $${fmt(layer.sl)}`,
    `Link: ${shareUrl}`,
    `Powered by binfobits Structured Precision AI`
  ].join("\n");
}

async function copyBoxStrategyText(event, symbol, layerIdx) {
  if (event) event.stopPropagation();
  const cached = getCachedStrategy(symbol);
  const payload = cached ? cached.payload : (currentSymbol === symbol ? { symbol, layers: currentLayersData } : null);
  const layer = payload && payload.layers ? payload.layers[layerIdx] : null;
  if (!layer) return;

  const createdAt = cached ? cached.createdAt : Date.now();
  const status = getBoxStrategyStatus(createdAt, layer.tf);
  const textToCopy = formatBoxStrategyClipboardText(symbol, layer, status);

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(textToCopy);
    } else {
      const ta = document.createElement("textarea");
      ta.value = textToCopy;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    showBinfobitsToast(`${symbol} ${layer.label} strategy copied to clipboard.`);
  } catch (e) {
    showBinfobitsToast("Unable to copy automatically on this device.");
  }
}

async function shareBoxStrategyLink(event, symbol, layerIdx) {
  if (event) event.stopPropagation();
  const shareUrl = buildStrategyShareUrl(symbol, layerIdx);
  const cached = getCachedStrategy(symbol);
  const layer = cached && cached.payload && cached.payload.layers ? cached.payload.layers[layerIdx] : null;
  const title = `binfobits — ${symbol}${layer ? " " + layer.label : ""}`;

  if (navigator.share) {
    try {
      await navigator.share({
        title,
        text: `${title} Strategy Setup`,
        url: shareUrl
      });
      return;
    } catch (e) {
      if (e && e.name === "AbortError") return;
    }
  }

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(shareUrl);
      showBinfobitsToast("Strategy link copied for sharing.");
    } else {
      showBinfobitsToast(shareUrl, "Share Link");
    }
  } catch (e) {
    showBinfobitsToast(shareUrl, "Share Link");
  }
}

function renderStrategyUI(payload, createdAt) {
  updateActivePairBadge(payload.symbol);

  const localTimeStr = new Date(createdAt || Date.now()).toLocaleString(undefined, {
    year: "numeric", month: "short", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    timeZoneName: "short"
  });

  const hdrPrice = document.getElementById("hdrPrice");
  if (hdrPrice) hdrPrice.textContent = `$${fmt(payload.lastPrice)}`;

  const statusText = document.getElementById("statusText");
  if (statusText) {
    statusText.textContent = `Fetched: ${localTimeStr} | ${payload.symbol}`;
  }

  const ribbon = document.getElementById("boxRibbonMount");
  if (ribbon) {
    ribbon.innerHTML = payload.layers.map(l => {
      const status = getBoxStrategyStatus(createdAt, l.tf);
      return `
        <div class="box-card ${l.direction} ${status.isExpired ? 'expired' : ''}" onclick="openBoxDetailsPage(${l.index}, '${payload.symbol}')">
          <div class="card-top-share-bar" onclick="event.stopPropagation()">
            <span class="card-time-left-badge ${status.isExpired ? 'is-expired' : ''}">⏱ ${status.isExpired ? 'EXPIRED' : 'Time Left: ' + status.formattedTimer}</span>
            <div class="card-share-actions">
              <button type="button" class="card-mini-btn" title="Copy Strategy Text" aria-label="Copy Strategy Text" onclick="shareToSocialPlatform(event, '${payload.symbol}', ${l.index}, 'copy')">📋</button>
              <button type="button" class="card-mini-btn" title="Share on WhatsApp" aria-label="Share on WhatsApp" onclick="shareToSocialPlatform(event, '${payload.symbol}', ${l.index}, 'whatsapp')">WA</button>
              <button type="button" class="card-mini-btn" title="Share on Telegram" aria-label="Share on Telegram" onclick="shareToSocialPlatform(event, '${payload.symbol}', ${l.index}, 'telegram')">TG</button>
              <button type="button" class="card-mini-btn" title="Share on X" aria-label="Share on X" onclick="shareToSocialPlatform(event, '${payload.symbol}', ${l.index}, 'x')">𝕏</button>
              <button type="button" class="card-mini-btn" title="Share on LinkedIn" aria-label="Share on LinkedIn" onclick="shareToSocialPlatform(event, '${payload.symbol}', ${l.index}, 'linkedin')">in</button>
            </div>
          </div>
          <div class="card-top-strip">
            <span class="brand-mini-tag">BINANCE USDⓈ-M</span>
            <span class="card-timer-pill" style="color:${status.isExpired ? 'var(--expired-text)' : 'var(--accent-amber-soft)'}">${status.isExpired ? 'EXPIRED' : 'Time Left: ' + status.formattedTimer}</span>
          </div>
          <div class="card-top">
            <span class="tf-title">${l.label}</span>
            <div style="display:inline-flex; gap:4px; align-items:center;">
              <span class="pill ${status.isExpired ? 'status-expired' : 'status-active'}">${status.text}</span>
              <span class="pill ${l.direction}">${l.direction.toUpperCase()} • ~${l.prob}%</span>
            </div>
          </div>
          <div class="grid-3">
            <div class="cell-box"><div class="cell-lbl">LOW</div><div class="cell-val">$${fmt(l.low)}</div></div>
            <div class="cell-box"><div class="cell-lbl">MID</div><div class="cell-val">$${fmt(l.mid)}</div></div>
            <div class="cell-box"><div class="cell-lbl">HIGH</div><div class="cell-val">$${fmt(l.high)}</div></div>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${l.oscPosPct.toFixed(1)}%"></div></div>
          <div class="card-foot">
            <span>Osc. Pos: ${l.oscPosPct.toFixed(1)}%</span>
            <div class="card-foot-actions">
              <button type="button" class="card-icon-btn" title="Copy Strategy Parameters" aria-label="Copy Strategy Parameters" onclick="copyBoxStrategyText(event, '${payload.symbol}', ${l.index})">📋</button>
              <button type="button" class="card-icon-btn" title="Share Strategy Link" aria-label="Share Strategy Link" onclick="shareBoxStrategyLink(event, '${payload.symbol}', ${l.index})">🔗</button>
              <span class="trade-link">Details →</span>
            </div>
          </div>
        </div>
      `;
    }).join("");
  }
}

function toggleReadmeDetail() {
  const mount = document.getElementById("readmeContentMount");
  const link = document.getElementById("readmeToggleLink");
  if (!mount || !link) return;

  if (link.dataset.state === "summary") {
    mount.innerHTML = README_FULL_MD.replace(/\n/g, "<br>");
    link.textContent = "Summary ↑";
    link.dataset.state = "full";
  } else {
    mount.textContent = README_SUMMARY;
    link.textContent = "Detail →";
    link.dataset.state = "summary";
  }
}

function openBoxDetailsPage(layerIdx, symbol) {
  window.location.href = `box-details.html?symbol=${encodeURIComponent(symbol)}&box=${layerIdx}&v=${BUILD_VERSION}`;
}

function mountModalsStandalone() {
  if (!document.getElementById("settingsModal")) {
    const modalHTML = `
      <div class="modal-backdrop" id="settingsModal" onclick="if (event.target === this) closeSettingsModal()">
        <div class="modal-card" onclick="event.stopPropagation()">
          <div class="modal-header">
            <div class="modal-title">⚙️ User Settings</div>
            <button type="button" class="close-circle-btn" onclick="closeSettingsModal()" title="Close">✕</button>
          </div>
          <div class="setting-group">
            <label class="setting-label" for="settingUsernameInput">1. Enter Your Name</label>
            <input type="text" id="settingUsernameInput" class="setting-input" placeholder="e.g. Kapilodi Trader" />
          </div>
          <div class="setting-group">
            <label class="setting-label" for="settingThemeSelect">2. Your Favorite Color</label>
            <select id="settingThemeSelect" class="setting-select" onchange="handleThemeDropdownChange()">
              <option value="default-dark">Default Dark Mode</option>
              <option value="rainbow-violet">Rainbow Violet</option>
              <option value="rainbow-indigo">Rainbow Indigo</option>
              <option value="rainbow-blue">Rainbow Blue</option>
              <option value="rainbow-green">Rainbow Green</option>
              <option value="rainbow-yellow">Rainbow Yellow</option>
              <option value="rainbow-orange">Rainbow Orange</option>
              <option value="rainbow-red">Rainbow Red</option>
            </select>
          </div>
          <div class="setting-group">
            <label class="setting-label" for="settingKeyInput">3. Access Key Verification</label>
            <div style="display:flex; gap:6px;">
              <input type="text" id="settingKeyInput" class="setting-input" placeholder="Free: 2 strategies per 6 hours" />
              <button type="button" class="btn-gold" style="min-width:76px; height:40px; padding:0 10px;" onclick="verifyAndApplyKeyFromModal()">Apply</button>
            </div>
            <div class="key-status-indicator" id="keyStatusIndicator">Checking status...</div>
          </div>
          <button type="button" class="btn-gold" style="width:100%; margin-top:8px;" onclick="saveSettingsForm()">Save Settings</button>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML("beforeend", modalHTML);
  }

  if (!document.getElementById("premiumModal")) {
    const popupHTML = `
      <div class="modal-backdrop" id="premiumModal" onclick="if (event.target === this) closePremiumSubscriptionModal()">
        <div class="modal-card" onclick="event.stopPropagation()">
          <div class="modal-header">
            <div class="modal-title">⭐ Premium Feature Notice</div>
            <button type="button" class="close-circle-btn" onclick="closePremiumSubscriptionModal()" title="Close">✕</button>
          </div>
          <div class="premium-popup-card">
            <div class="premium-popup-icon">🔒</div>
            <div class="premium-popup-title">Tier 3 Access Required</div>
            <div class="premium-popup-body">
              The <strong>binfobits Premium Engine</strong> includes real-time multi-layer institutional setups, automated risk calculators, and advanced box signals.<br><br>
              To access this page, please register a valid <strong>Tier 3 Key</strong> in Settings or the Key page.
            </div>
            <div class="premium-popup-actions">
              <button type="button" class="btn-gold" style="width:100%;" onclick="goToKeyPageFromModal()">🔑 View Keys & Info</button>
              <button type="button" class="btn-gold" style="width:100%; background:transparent; border:1px solid var(--border-subtle); color:var(--text-primary);" onclick="closePremiumSubscriptionModal()">Dismiss</button>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML("beforeend", popupHTML);
  }
}

function saveSettingsForm() {
  const nameEl = document.getElementById("settingUsernameInput");
  const username = nameEl ? nameEl.value.trim() : "";
  const themeSelect = document.getElementById("settingThemeSelect");
  const theme = themeSelect ? themeSelect.value : "default-dark";

  saveUserSettings(username, theme);
  closeSettingsModal();
  showBinfobitsToast("Settings saved.");
}

async function initBinfobitsEngine() {
  await syncCacheWithBuildVersion();
  ensureHeaderAndFooterHydrated();
  mountModalsStandalone();
  loadUserSettings();
  renderUnifiedNavigation();
  bindSearchAutocompleteEvents();
  await runFirstRunBonusIfNeeded();
  renderRecentCacheChips();
  populateLast5Dropdowns(currentSymbol);
  updateActivePairBadge(currentSymbol);
  checkAndUpdateSearchUI();
  await Promise.allSettled([loadTierCSVs(), loadUsdtPairs24h()]);
  renderUnifiedNavigation();
  releaseNoTransition();
}

window.addEventListener("DOMContentLoaded", () => {
  initBinfobitsEngine();
});
