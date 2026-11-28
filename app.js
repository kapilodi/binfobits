// binfobits Complete Core Script (v22)
// Multi-Timeframe Strategy Engine, Cookie Management, 6-Hour Reset, Key Verification, 5-Strategy Cache, Themes & Localized Time

const SYMBOL_DEFAULT = "BTCUSDT";
const TIMEFRAMES = ["1h", "2h", "4h", "6h", "8h", "12h", "24h", "48h"];
const WINDOW_HOURS_MAP = { "1h": 1, "2h": 2, "4h": 4, "6h": 6, "8h": 8, "12h": 12, "24h": 24, "48h": 48 };

let currentSymbol = SYMBOL_DEFAULT;
let currentLayersData = [];
let currentBinanceKlines = {};
let lockTimerInterval = null;

// Key configuration CSV lists
let keys5List = ["key5_alpha_99", "key5_beta_88", "key5_gamma_77", "key5_delta_66", "key5_pro_member_2026"];
let keys10List = ["key10_vip_11", "key10_master_22", "key10_trader_33", "key10_elite_44", "key10_premium_2026"];
const DEV_KEY = "AzhakaRajesh";

// Fetch external key CSVs asynchronously
async function loadKeyCSVs() {
  try {
    const res5 = await fetch("key5.CSV");
    if (res5.ok) {
      const txt = await res5.text();
      keys5List = txt.split(",").map(k => k.trim()).filter(Boolean);
    }
    const res10 = await fetch("key10.CSV");
    if (res10.ok) {
      const txt = await res10.text();
      keys10List = txt.split(",").map(k => k.trim()).filter(Boolean);
    }
  } catch (e) {
    console.log("Using embedded default key lists.");
  }
}

// User Settings & Theme Management
function loadUserSettings() {
  const settings = JSON.parse(localStorage.getItem("binfobits_user_settings") || "{}");
  const username = settings.username || "";
  const theme = settings.theme || "obsidian";
  
  document.body.className = `theme-${theme}`;
  
  const nameInput = document.getElementById("settingUsernameInput");
  if (nameInput) nameInput.value = username;
  
  document.querySelectorAll(".theme-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.theme === theme);
  });
}

function saveUserSettings(username, theme) {
  const settings = { username, theme };
  localStorage.setItem("binfobits_user_settings", JSON.stringify(settings));
  loadUserSettings();
}

function openSettingsModal() {
  const modal = document.getElementById("settingsModal");
  if (modal) modal.classList.add("active");
}

function closeSettingsModal() {
  const modal = document.getElementById("settingsModal");
  if (modal) modal.classList.remove("active");
}

// 6-Hour Window Search Limit & Cookie Management
function getSearchLimitState() {
  const state = JSON.parse(localStorage.getItem("binfobits_limit_state") || "{}");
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
  const state = getSearchLimitState();
  const searchInput = document.getElementById("tokenInput");
  const actionBtn = document.getElementById("actionBtn");
  if (!searchInput || !actionBtn) return;
  
  const now = Date.now();
  const SIX_HOURS = 6 * 60 * 60 * 1000;
  const remainingMs = SIX_HOURS - (now - state.windowStart);
  
  if (state.count >= state.maxAllowed && state.maxAllowed !== Infinity) {
    actionBtn.disabled = true;
    searchInput.placeholder = "Enter Key";
    
    if (lockTimerInterval) clearInterval(lockTimerInterval);
    lockTimerInterval = setInterval(() => {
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
    }, 1000);
  } else {
    if (lockTimerInterval) clearInterval(lockTimerInterval);
    actionBtn.disabled = false;
    actionBtn.textContent = "Create Strategy";
    searchInput.placeholder = "Enter token name or key";
  }
}

// Key verification when user enters key in search bar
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
    alert(`Key Applied Successfully! Your search limit is now ${max === Infinity ? 'UNLIMITED' : max + ' searches per 6 hours'}.`);
    return true;
  } else {
    alert("Wrong Key! Please enter a valid access key or token name.");
    return false;
  }
}

// 5-Strategy Cache System
function saveStrategyToCache(symbol, payload) {
  let cacheList = JSON.parse(localStorage.getItem("binfobits_strategy_cache") || "[]");
  cacheList = cacheList.filter(item => item.symbol !== symbol);
  cacheList.unshift({
    symbol,
    createdAt: Date.now(),
    payload
  });
  if (cacheList.length > 5) cacheList = cacheList.slice(0, 5);
  localStorage.setItem("binfobits_strategy_cache", JSON.stringify(cacheList));
  renderRecentCacheChips();
}

function getCachedStrategy(symbol) {
  const cacheList = JSON.parse(localStorage.getItem("binfobits_strategy_cache") || "[]");
  return cacheList.find(item => item.symbol === symbol);
}

function renderRecentCacheChips() {
  const mount = document.getElementById("recentCacheMount");
  if (!mount) return;
  const cacheList = JSON.parse(localStorage.getItem("binfobits_strategy_cache") || "[]");
  if (!cacheList.length) {
    mount.style.display = "none";
    return;
  }
  mount.style.display = "flex";
  mount.innerHTML = `
    <span class="recent-cache-lbl">Recent 5:</span>
    ${cacheList.map(item => `
      <span class="recent-chip" onclick="loadCachedStrategyDirect('${item.symbol}')">${item.symbol}</span>
    `).join("")}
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

// Helper formatting
function fmt(val) {
  if (val === undefined || val === null || isNaN(val)) return "--";
  const num = Number(val);
  if (num >= 1000) return num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (num >= 1) return num.toFixed(3);
  return num.toFixed(6);
}

// Fetch Binance Klines & Build Strategy Payload
async function fetchBinanceKlines(symbol, interval = "1h", limit = 100) {
  const url = `https://fapi.binance.com/fapi/v1/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to fetch Binance FAPI data");
  return await res.json();
}

async function generateFromBinance(symbolInput, forceRefresh = false) {
  await loadKeyCSVs();
  const cleanInput = symbolInput.trim();
  
  if (cleanInput.toLowerCase().startsWith("key") || cleanInput === DEV_KEY) {
    verifyAndApplyKey(cleanInput);
    return;
  }
  
  const state = getSearchLimitState();
  if (!forceRefresh && state.count >= state.maxAllowed && state.maxAllowed !== Infinity) {
    alert("6-Hour Search Limit reached. Enter a valid Key to unlock more searches.");
    return;
  }

  const cached = getCachedStrategy(cleanInput);
  if (cached && !forceRefresh) {
    currentSymbol = cached.symbol;
    currentLayersData = cached.payload.layers;
    renderStrategyUI(cached.payload, cached.createdAt);
    return;
  }

  try {
    const rawKlines = await fetchBinanceKlines(cleanInput, "1h", 120);
    const lastPrice = parseFloat(rawKlines[rawKlines.length - 1][4]);
    
    let layers = [];
    TIMEFRAMES.forEach((tf, idx) => {
      const windowHours = WINDOW_HOURS_MAP[tf];
      const slice = rawKlines.slice(-windowHours);
      const highs = slice.map(k => parseFloat(k[2]));
      const lows = slice.map(k => parseFloat(k[1]));
      const high = Math.max(...highs);
      const low = Math.min(...lows);
      const mid = (high + low) / 2;
      const widthPct = ((high - low) / low) * 100;
      const oscPosPct = ((lastPrice - low) / (high - low || 1)) * 100;
      
      let direction = "long";
      let prob = 65 + (idx * 3);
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

    const payload = { symbol: cleanInput, lastPrice, layers };
    currentSymbol = cleanInput;
    currentLayersData = layers;
    
    state.count += 1;
    updateSearchLimitState(state);
    
    saveStrategyToCache(cleanInput, payload);
    renderStrategyUI(payload, Date.now());

  } catch (err) {
    alert("Error fetching data for symbol: " + cleanInput);
  }
}

function renderStrategyUI(payload, createdAt) {
  const localTimeStr = new Date(createdAt).toLocaleString(undefined, {
    year: "numeric", month: "short", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    timeZoneName: "short"
  });

  const hdrPrice = document.getElementById("hdrPrice");
  if (hdrPrice) hdrPrice.textContent = `$${fmt(payload.lastPrice)}`;

  const statusText = document.getElementById("statusText");
  if (statusText) {
    statusText.textContent = `Fetched: ${localTimeStr} | ${payload.symbol} | Strategy Active`;
  }

  const ribbon = document.getElementById("boxRibbonMount");
  if (ribbon) {
    ribbon.innerHTML = payload.layers.map(l => `
      <div class="box-card ${l.direction}" onclick="openBoxDetailsPage(${l.index}, '${payload.symbol}')">
        <div class="card-top-strip">
          <span class="brand-mini-tag">BINANCE USDⓈ-M</span>
          <span class="card-timer-pill">${l.label}</span>
        </div>
        <div class="card-top">
          <span class="tf-title">${l.label}</span>
          <span class="pill ${l.direction}">${l.direction.toUpperCase()} • ~${l.prob}%</span>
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
    `).join("");
  }
}

function openBoxDetailsPage(layerIdx, symbol) {
  window.location.href = `box-details.html?symbol=${encodeURIComponent(symbol)}&box=${layerIdx}`;
}

// Global Layout Mount & Initialization
async function mountLayoutComponents() {
  const headerMount = document.getElementById("header-placeholder");
  if (headerMount) {
    try {
      const res = await fetch("header.html");
      if (res.ok) headerMount.innerHTML = await res.text();
    } catch (e) {}
  }

  const footerMount = document.getElementById("footer-placeholder");
  if (footerMount) {
    try {
      const res = await fetch("footer.html");
      if (res.ok) footerMount.innerHTML = await res.text();
    } catch (e) {}
  }

  // Inject Settings Modal HTML if missing
  if (!document.getElementById("settingsModal")) {
    const modalHTML = `
      <div class="modal-backdrop" id="settingsModal">
        <div class="modal-card">
          <div class="modal-header">
            <div class="modal-title">⚙️ User Settings</div>
            <button class="close-modal-btn" onclick="closeSettingsModal()">✕</button>
          </div>
          <div class="setting-group">
            <label class="setting-label">1. Enter Your User Name</label>
            <input type="text" id="settingUsernameInput" class="setting-input" placeholder="e.g. Kapilodi Trader" />
          </div>
          <div class="setting-group">
            <label class="setting-label">2. Select Color Theme</label>
            <div class="theme-options-grid">
              <button class="theme-btn" data-theme="obsidian" onclick="applyTheme('obsidian')">Obsidian Gold (Default)</button>
              <button class="theme-btn" data-theme="emerald" onclick="applyTheme('emerald')">Midnight Emerald</button>
              <button class="theme-btn" data-theme="sapphire" onclick="applyTheme('sapphire')">Royal Sapphire</button>
              <button class="theme-btn" data-theme="crimson" onclick="applyTheme('crimson')">Crimson Carbon</button>
            </div>
          </div>
          <button class="btn-gold" style="width:100%; margin-top:10px;" onclick="saveSettingsForm()">Save Settings</button>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML("beforeend", modalHTML);
  }

  loadUserSettings();
  renderRecentCacheChips();
  checkAndUpdateSearchUI();
}

function applyTheme(themeName) {
  document.querySelectorAll(".theme-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.theme === themeName);
  });
  document.body.className = `theme-${themeName}`;
}

function saveSettingsForm() {
  const username = document.getElementById("settingUsernameInput").value;
  const activeBtn = document.querySelector(".theme-btn.active");
  const theme = activeBtn ? activeBtn.dataset.theme : "obsidian";
  saveUserSettings(username, theme);
  closeSettingsModal();
}

window.addEventListener("DOMContentLoaded", () => {
  mountLayoutComponents();
});
