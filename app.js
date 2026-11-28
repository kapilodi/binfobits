// binfobits Complete Core Script (v27) - Dynamic Theme & Strict Save Settings Engine
const SYMBOL_DEFAULT = "BTCUSDT";
const TIMEFRAMES = ["1h", "2h", "4h", "6h", "8h", "12h", "24h", "48h"];
const WINDOW_HOURS_MAP = { "1h": 1, "2h": 2, "4h": 4, "6h": 6, "8h": 8, "12h": 12, "24h": 24, "48h": 48 };
const POPULAR_FALLBACK_PAIRS = [
  "BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT", "ADAUSDT",
  "DOGEUSDT", "LINKUSDT", "AVAXUSDT", "DOTUSDT", "SUIUSDT", "NEARUSDT"
];

let currentSymbol = SYMBOL_DEFAULT;
let currentLayersData = [];
let allUsdtSymbols = [...POPULAR_FALLBACK_PAIRS];
let lockTimerInterval = null;
let activeSuggestIdx = -1;

let keys5List = ["key5_alpha_99", "key5_beta_88", "key5_gamma_77", "key5_delta_66", "key5_pro_member_2026"];
let keys10List = ["key10_vip_11", "key10_master_22", "key10_trader_33", "key10_elite_44", "key10_premium_2026"];
const DEV_KEY = "AzhakaRajesh";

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
  let timerStr = "";
  if (hrs > 0) {
    timerStr = `${hrs}h ${remMins}m remaining`;
  } else {
    timerStr = `${remMins}m ${secs}s remaining`;
  }
  return { isExpired: false, remainingMs, text: "ACTIVE", formattedTimer: timerStr };
}

function renderBrandIdentity() {
  const logoMount = document.getElementById("jsLogoMount");
  if (logoMount && !logoMount.innerHTML.trim()) {
    logoMount.innerHTML = `
      <svg width="38" height="38" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="binfobits logo">
        <rect x="2" y="2" width="36" height="36" rx="10" fill="#101622" stroke="var(--accent-gold)" stroke-width="2.2"/>
        <rect x="9" y="10" width="12" height="20" rx="3" stroke="var(--accent-gold)" stroke-width="2.2"/>
        <circle cx="28" cy="15" r="3" fill="#6ee7b7"/>
        <circle cx="28" cy="25" r="3" fill="var(--accent-gold)"/>
      </svg>
    `;
  }
  const titleMount = document.getElementById("jsTitleMount");
  if (titleMount && !titleMount.innerHTML.trim()) {
    titleMount.innerHTML = `<span class="brand-wordmark">binfobits</span>`;
  }
}

async function loadKeyCSVs() {
  try {
    const res5 = await fetch("key5.CSV");
    if (res5.ok) {
      const txt = await res5.text();
      const parsed5 = txt.split(",").map(k => k.trim()).filter(Boolean);
      if (parsed5.length) keys5List = parsed5;
    }
    const res10 = await fetch("key10.CSV");
    if (res10.ok) {
      const txt = await res10.text();
      const parsed10 = txt.split(",").map(k => k.trim()).filter(Boolean);
      if (parsed10.length) keys10List = parsed10;
    }
  } catch (e) {}
}

async function loadUsdtPairs24h() {
  const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
  try {
    const cachedRaw = localStorage.getItem("binfobits_usdt_pairs_24h");
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw);
      if (parsed && Array.isArray(parsed.symbols) && parsed.symbols.length > 0 && (Date.now() - parsed.fetchedAt < TWENTY_FOUR_HOURS)) {
        allUsdtSymbols = parsed.symbols;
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
          localStorage.setItem("binfobits_usdt_pairs_24h", JSON.stringify({
            fetchedAt: Date.now(),
            symbols: list
          }));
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
    .slice(0, 30);

  positionSuggestMenu(menu, input);
  activeSuggestIdx = -1;

  if (!matches.length) {
    menu.innerHTML = `
      <div class="token-suggest-header">
        <span>USDT PERP PAIRS</span>
        <span>0 MATCHES</span>
      </div>
      <div class="token-suggest-empty">No matching USDT pair. Type token or access key.</div>
    `;
    menu.classList.add("open");
    return;
  }

  menu.innerHTML = `
    <div class="token-suggest-header">
      <span>USDT PERP PAIRS (24H CACHE)</span>
      <span>${matches.length} SHOWN</span>
    </div>
    ${matches.map((sym, idx) => {
      const base = sym.replace("USDT", "");
      return `
        <button type="button" class="token-suggest-item" data-idx="${idx}" data-sym="${sym}" onmousedown="selectTokenSuggestion('${sym}')">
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
  if (!input || !menu) return;

  input.addEventListener("focus", () => {
    renderTokenSuggestions(input.value);
  });

  input.addEventListener("input", () => {
    renderTokenSuggestions(input.value);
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
}

function applyThemeToBody(themeName) {
  document.body.className = `theme-${themeName}`;
}

function saveUserSettings(username, theme) {
  localStorage.setItem("binfobits_user_settings", JSON.stringify({ username, theme }));
  applyThemeToBody(theme);
}

function openSettingsModal() {
  loadUserSettings();
  const modal = document.getElementById("settingsModal");
  if (modal) modal.classList.add("active");
}

function closeSettingsModal() {
  // Reset body theme back to saved settings if not saved
  const saved = getSavedUserSettings();
  applyThemeToBody(saved.theme);
  const modal = document.getElementById("settingsModal");
  if (modal) modal.classList.remove("active");
}

function handleThemeDropdownChange() {
  const themeSelect = document.getElementById("settingThemeSelect");
  if (themeSelect) {
    applyThemeToBody(themeSelect.value);
  }
}

function getSearchLimitState() {
  let state = {};
  try {
    state = JSON.parse(localStorage.getItem("binfobits_limit_state") || "{}");
  } catch (e) {}
  const now = Date.now();
  const SIX_HOURS = 6 * 60 * 60 * 1000;

  if (!state.windowStart || (now - state.windowStart >= SIX_HOURS)) {
    return {
      windowStart: now,
      count: 0,
      activeKey: state.activeKey || null,
      maxAllowed: state.activeKey ? getMaxAllowedForKey(state.activeKey) : 2
    };
  }
  state.maxAllowed = state.activeKey ? getMaxAllowedForKey(state.activeKey) : 2;
  return state;
}

function getMaxAllowedForKey(key) {
  if (key === DEV_KEY) return Infinity;
  if (keys10List.includes(key)) return 10;
  if (keys5List.includes(key)) return 5;
  return 2;
}

function updateSearchLimitState(newState) {
  localStorage.setItem("binfobits_limit_state", JSON.stringify(newState));
  checkAndUpdateSearchUI();
}

function checkAndUpdateSearchUI() {
  const searchInput = document.getElementById("tokenInput");
  const actionBtn = document.getElementById("actionBtn");
  if (!searchInput || !actionBtn) return;

  const state = getSearchLimitState();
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
        updateSearchLimitState(state);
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
    searchInput.placeholder = "Enter token name or key";
  }
}

function verifyAndApplyKey(inputStr) {
  const cleanKey = inputStr.trim();
  let max = 0;

  if (cleanKey === DEV_KEY) {
    max = Infinity;
  } else if (keys10List.includes(cleanKey)) {
    max = 10;
  } else if (keys5List.includes(cleanKey)) {
    max = 5;
  }

  if (max > 0) {
    const state = getSearchLimitState();
    state.activeKey = cleanKey;
    state.maxAllowed = max;
    updateSearchLimitState(state);
    alert(`Key Applied! Search limit: ${max === Infinity ? "UNLIMITED" : max + " per 6 hours"}.`);
    return true;
  } else {
    alert("Wrong Key! Please enter a valid key.");
    return false;
  }
}

function saveStrategyToCache(symbol, payload, existingCreatedAt = null) {
  let cacheList = [];
  try {
    cacheList = JSON.parse(localStorage.getItem("binfobits_strategy_cache") || "[]");
  } catch (e) {}
  const prevItem = cacheList.find(item => item.symbol === symbol);
  const createdAt = existingCreatedAt || (prevItem && prevItem.createdAt) || Date.now();

  cacheList = cacheList.filter(item => item.symbol !== symbol);
  cacheList.unshift({
    symbol,
    createdAt,
    payload
  });
  if (cacheList.length > 5) cacheList = cacheList.slice(0, 5);
  localStorage.setItem("binfobits_strategy_cache", JSON.stringify(cacheList));
  renderRecentCacheChips();
}

function getCachedStrategy(symbol) {
  let cacheList = [];
  try {
    cacheList = JSON.parse(localStorage.getItem("binfobits_strategy_cache") || "[]");
  } catch (e) {}
  return cacheList.find(item => item.symbol === symbol);
}

function renderRecentCacheChips() {
  const mount = document.getElementById("recentCacheMount");
  if (!mount) return;
  let cacheList = [];
  try {
    cacheList = JSON.parse(localStorage.getItem("binfobits_strategy_cache") || "[]");
  } catch (e) {}

  if (!cacheList.length) {
    mount.style.display = "none";
    return;
  }
  mount.style.display = "flex";
  mount.innerHTML = `
    <span class="recent-cache-lbl">Recent 5:</span>
    <div class="recent-chips-grid">
      ${cacheList.map(item => `
        <button type="button" class="recent-chip" onclick="loadCachedStrategyDirect('${item.symbol}')">${item.symbol}</button>
      `).join("")}
    </div>
  `;
}

function loadCachedStrategyDirect(symbol) {
  const item = getCachedStrategy(symbol);
  if (item) {
    currentSymbol = item.symbol;
    currentLayersData = item.payload.layers;
    renderStrategyUI(item.payload, item.createdAt);
  }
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
  return await res.json();
}

async function generateFromBinance(symbolInput, forceRefresh = false) {
  await loadKeyCSVs();
  const rawTrimmed = String(symbolInput || "").trim();
  if (!rawTrimmed) return;

  if (rawTrimmed.startsWith("key") || rawTrimmed === DEV_KEY) {
    verifyAndApplyKey(rawTrimmed);
    return;
  }

  const cleanSymbol = rawTrimmed.toUpperCase().endsWith("USDT")
    ? rawTrimmed.toUpperCase()
    : `${rawTrimmed.toUpperCase()}USDT`;

  const cached = getCachedStrategy(cleanSymbol);
  if (cached && !forceRefresh) {
    currentSymbol = cached.symbol;
    currentLayersData = cached.payload.layers;
    renderStrategyUI(cached.payload, cached.createdAt);
    return;
  }

  const state = getSearchLimitState();
  if (state.count >= state.maxAllowed && state.maxAllowed !== Infinity) {
    alert("6-Hour Search Limit reached. Enter a valid Key to unlock more searches.");
    return;
  }

  try {
    const rawKlines = await fetchBinanceKlines(cleanSymbol, "1h", 120);
    const lastPrice = parseFloat(rawKlines[rawKlines.length - 1][4]);

    const layers = [];
    TIMEFRAMES.forEach((tf, idx) => {
      const windowHours = WINDOW_HOURS_MAP[tf];
      const slice = rawKlines.slice(-windowHours);
      const highs = slice.map(k => parseFloat(k[2]));
      const lows = slice.map(k => parseFloat(k[1]));
      const high = Math.max(...highs);
      const low = Math.min(...lows);
      const mid = (high + low) / 2;
      const widthPct = ((high - low) / (low || 1)) * 100;
      const oscPosPct = Math.max(0, Math.min(100, ((lastPrice - low) / ((high - low) || 1)) * 100));

      let direction = "long";
      const prob = Math.min(92, 65 + (idx * 3));
      if (oscPosPct > 70) direction = "short";
      else if (oscPosPct >= 35 && oscPosPct <= 70) direction = "breakout";

      const entryLow = low + ((high - low) * 0.05);
      const entryHigh = low + ((high - low) * 0.15);
      const t1 = mid;
      const t2 = high - ((high - low) * 0.05);
      const sl = low - ((high - low) * 0.05);

      layers.push({
        index: idx,
        tf,
        label: `${tf} Box`,
        high, low, mid, widthPct, oscPosPct,
        direction, prob, setupTitle: `${tf.toUpperCase()} Box Range Oscillating`,
        entryLow, entryHigh, t1, t2, sl
      });
    });

    const createdAt = Date.now();
    const payload = { symbol: cleanSymbol, lastPrice, layers };
    currentSymbol = cleanSymbol;
    currentLayersData = layers;

    state.count += 1;
    updateSearchLimitState(state);

    saveStrategyToCache(cleanSymbol, payload, createdAt);
    renderStrategyUI(payload, createdAt);
  } catch (err) {
    alert("Error fetching data for symbol: " + cleanSymbol);
  }
}

function renderStrategyUI(payload, createdAt) {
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
          <div class="card-top-strip">
            <span class="brand-mini-tag">BINANCE USDⓈ-M</span>
            <span class="card-timer-pill" style="color:${status.isExpired ? 'var(--expired-text)' : 'var(--accent-amber-soft)'}">${status.formattedTimer}</span>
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
            <span class="trade-link">Details →</span>
          </div>
        </div>
      `;
    }).join("");
  }
}

function openBoxDetailsPage(layerIdx, symbol) {
  window.location.href = `box-details.html?symbol=${encodeURIComponent(symbol)}&box=${layerIdx}`;
}

async function mountLayoutComponents() {
  renderBrandIdentity();

  const headerMount = document.getElementById("header-placeholder");
  if (headerMount) {
    try {
      const res = await fetch("header.html");
      if (res.ok) {
        headerMount.innerHTML = await res.text();
        renderBrandIdentity();
      }
    } catch (e) {}
  }

  const footerMount = document.getElementById("footer-placeholder");
  if (footerMount) {
    try {
      const res = await fetch("footer.html");
      if (res.ok) footerMount.innerHTML = await res.text();
    } catch (e) {}
  }

  if (!document.getElementById("settingsModal")) {
    const modalHTML = `
      <div class="modal-backdrop" id="settingsModal">
        <div class="modal-card">
          <div class="modal-header">
            <div class="modal-title">⚙️ User Settings</div>
            <button type="button" class="close-circle-btn" onclick="closeSettingsModal()" title="Close">✕</button>
          </div>
          <div class="setting-group">
            <label class="setting-label" for="settingUsernameInput">1. Enter Your User Name</label>
            <input type="text" id="settingUsernameInput" class="setting-input" placeholder="e.g. Kapilodi Trader" />
          </div>
          <div class="setting-group">
            <label class="setting-label" for="settingThemeSelect">2. Select Color Theme</label>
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
          <button type="button" class="btn-gold" style="width:100%; margin-top:8px;" onclick="saveSettingsForm()">Save Settings</button>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML("beforeend", modalHTML);
  }

  loadUserSettings();
  await loadUsdtPairs24h();
  bindSearchAutocompleteEvents();
  renderRecentCacheChips();
  checkAndUpdateSearchUI();
}

function saveSettingsForm() {
  const nameEl = document.getElementById("settingUsernameInput");
  const username = nameEl ? nameEl.value.trim() : "";
  const themeSelect = document.getElementById("settingThemeSelect");
  const theme = themeSelect ? themeSelect.value : "default-dark";
  
  saveUserSettings(username, theme);
  const modal = document.getElementById("settingsModal");
  if (modal) modal.classList.remove("active");
}

window.addEventListener("DOMContentLoaded", () => {
  mountLayoutComponents();
});
