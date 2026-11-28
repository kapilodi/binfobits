const FAPI_BASE = "https://fapi.binance.com";
const DATA_BASE = "https://fapi.binance.com/futures/data";
const BINANCE_REF_ID = "1142705591";
const COOKIE_CACHE_KEY = "binfobits_fetched_data";
const SESSION_NAV_FLAG = "binfobits_internal_nav";

const FALLBACK_README_TEXT = "Analytical study tool for discovering multi-timeframe range and probability trade setups on Binance USDⓈ-M Perpetual contracts across 1h to 48h windows.";

const FALLBACK_PERP_TOKENS = [
  "1000PEPE", "1000SHIB", "AAVE", "ADA", "APT", "ARB", "ATOM", "AVAX", "BCH", "BNB",
  "BONK", "BTC", "CAP", "DOGE", "DOT", "ENA", "ETH", "FIL", "HBAR", "LINK",
  "LTC", "MUBARAK", "NEAR", "OM", "ONDO", "PEPE", "PIEVERSE", "PROM", "SOL", "SOON",
  "SUI", "TON", "TRX", "VIRTUAL", "WIF", "XLM", "XRP", "ZEC"
];

let availablePerpTokens = [...FALLBACK_PERP_TOKENS].sort((a, b) => a.localeCompare(b));
let filteredSuggestions = [];
let activeSuggestIndex = -1;

const FUND_WALLETS = [
  { id: "usdt_bep20", label: "USDT (BEP20 — BNB Smart Chain)", address: "0x143146fd5BdAAFa787960FF608C48D4e36f28029" },
  { id: "usdt_tron",  label: "USDT (TRC20 — TRON Network)",     address: "TBoyYk2cZFDjUnzHPFdhfa1HgzoZvMt1C8" },
  { id: "usdt_base",  label: "USDT (Base Network)",             address: "0x143146fd5BdAAFa787960FF608C48D4e36f28029" },
  { id: "usdc_bep20", label: "USDC (BEP20 — BNB Smart Chain)", address: "0x143146fd5BdAAFa787960FF608C48D4e36f28029" },
  { id: "usdc_eth",   label: "USDC (ERC20 — Ethereum Network)",address: "0x143146fd5BdAAFa787960FF608C48D4e36f28029" },
  { id: "ref_id",     label: "Binance Referral Support ID",     address: BINANCE_REF_ID }
];

const TIMEFRAMES = [
  { label: "01h Layer", bars: 1, windowHours: 1 },
  { label: "03h Box", bars: 3, windowHours: 3 },
  { label: "06h Box", bars: 6, windowHours: 6 },
  { label: "08h Box", bars: 8, windowHours: 8 },
  { label: "12h Box", bars: 12, windowHours: 12 },
  { label: "24h Box", bars: 24, windowHours: 24 },
  { label: "48h Box", bars: 48, windowHours: 48 }
];

let fetchTimestamp = Date.now();
let currentLayersData = [];
let currentSymbol = "";
let progressTimer = null;
let detailCountdownInterval = null;

function setCookieCache(payload) {
  try {
    const dataStr = JSON.stringify(payload);
    document.cookie = `${COOKIE_CACHE_KEY}=${encodeURIComponent(dataStr)}; path=/; max-age=86400; SameSite=Lax`;
    localStorage.setItem(COOKIE_CACHE_KEY, dataStr);
  } catch {}
}

function getCookieCache() {
  try {
    let raw = "";
    const nameEQ = COOKIE_CACHE_KEY + "=";
    const ca = document.cookie.split(';');
    for (let i = 0; i < ca.length; i++) {
      let c = ca[i].trim();
      if (c.indexOf(nameEQ) === 0) {
        raw = decodeURIComponent(c.substring(nameEQ.length));
        break;
      }
    }
    if (!raw) {
      raw = localStorage.getItem(COOKIE_CACHE_KEY) || "";
    }
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {}
  return null;
}

function markInternalNavigation() {
  try {
    sessionStorage.setItem(SESSION_NAV_FLAG, "1");
  } catch {}
}

function isInternalNavigation() {
  try {
    return sessionStorage.getItem(SESSION_NAV_FLAG) === "1";
  } catch {
    return false;
  }
}

function clearInternalNavigation() {
  try {
    sessionStorage.removeItem(SESSION_NAV_FLAG);
  } catch {}
}

function mountBrandLogo() {
  const mount = document.getElementById("jsLogoMount");
  if (!mount || mount.children.length > 0) return;

  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("width", "34");
  svg.setAttribute("height", "34");
  svg.setAttribute("viewBox", "0 0 36 36");
  svg.setAttribute("aria-hidden", "true");

  const bg = document.createElementNS(svgNS, "rect");
  bg.setAttribute("x", "1"); bg.setAttribute("y", "1");
  bg.setAttribute("width", "34"); bg.setAttribute("height", "34");
  bg.setAttribute("rx", "9"); bg.setAttribute("fill", "#151c2b");
  bg.setAttribute("stroke", "#fcd34d"); bg.setAttribute("stroke-width", "1.4");
  svg.appendChild(bg);

  const box = document.createElementNS(svgNS, "rect");
  box.setAttribute("x", "8"); box.setAttribute("y", "10");
  box.setAttribute("width", "11"); box.setAttribute("height", "16");
  box.setAttribute("rx", "2.5"); box.setAttribute("fill", "rgba(252, 211, 77, 0.16)");
  box.setAttribute("stroke", "#fcd34d"); box.setAttribute("stroke-width", "1.5");
  svg.appendChild(box);

  const bits = [
    { cx: "24.5", cy: "11.5", r: "2.4", fill: "#6ee7b7" },
    { cx: "24.5", cy: "18",   r: "2.4", fill: "#fcd34d" },
    { cx: "24.5", cy: "24.5", r: "2.4", fill: "#7dd3fc" }
  ];
  bits.forEach(b => {
    const c = document.createElementNS(svgNS, "circle");
    c.setAttribute("cx", b.cx); c.setAttribute("cy", b.cy); c.setAttribute("r", b.r);
    c.setAttribute("fill", b.fill);
    svg.appendChild(c);
  });

  const word = document.createElement("span");
  word.className = "brand-wordmark";
  word.textContent = "binfobits";

  mount.appendChild(svg);
  mount.appendChild(word);
}

function hideCurrentPageNavLinks() {
  const pageId = document.body.getAttribute("data-page-id");
  if (!pageId) return;

  if (pageId === "box-details") {
    const headerNav = document.getElementById("headerNavLinks");
    if (headerNav) headerNav.remove();
  }

  document.querySelectorAll(".header-nav-btn").forEach(btn => {
    if (btn.getAttribute("data-page") === pageId) {
      btn.style.display = "none";
    }
  });

  document.querySelectorAll("#footerNavLinks a").forEach(link => {
    if (link.getAttribute("data-page") === pageId) {
      const sepAfter = link.nextElementSibling;
      if (sepAfter && sepAfter.classList.contains("sep")) {
        sepAfter.remove();
      } else {
        const prevSep = link.previousElementSibling;
        if (prevSep && prevSep.classList.contains("sep")) prevSep.remove();
      }
      link.remove();
    }
  });

  const footerNav = document.getElementById("footerNavLinks");
  if (footerNav) {
    const children = Array.from(footerNav.children);
    if (children.length && children[children.length - 1].classList.contains("sep")) {
      children[children.length - 1].remove();
    }
    if (children.length && children[0].classList.contains("sep")) {
      children[0].remove();
    }
  }
}

async function loadReadmeDescription() {
  const mount = document.getElementById("readmeTextMount");
  if (!mount) return;
  try {
    const res = await fetch("README.md", { cache: "no-store" });
    if (!res.ok) throw new Error("README fetch failed");
    const md = await res.text();
    const lines = md.split("\n").map(l => l.trim()).filter(Boolean);
    const bodyLines = lines.filter(l => !l.startsWith("#"));
    const cleanText = (bodyLines.length ? bodyLines.join(" ") : md).replace(/\*\*/g, "");
    mount.textContent = cleanText;
  } catch {
    mount.textContent = FALLBACK_README_TEXT;
  }
}

async function loadComponent(placeholderId, filename, onComplete) {
  const elem = document.getElementById(placeholderId);
  if (!elem) return;
  try {
    const res = await fetch(filename, { cache: "no-store" });
    if (res.ok) {
      elem.innerHTML = await res.text();
      if (onComplete) onComplete();
    }
  } catch (e) {
    console.warn(`Could not load ${filename}`);
  }
}

async function syncUsdMPerpTokenList() {
  try {
    const info = await safeFetchJson(`${FAPI_BASE}/fapi/v1/exchangeInfo`);
    if (info && Array.isArray(info.symbols)) {
      const symbols = info.symbols
        .filter(s => s.contractType === "PERPETUAL" && s.status === "TRADING" && s.quoteAsset === "USDT")
        .map(s => String(s.baseAsset || s.symbol.replace(/USDT$/, "")).toUpperCase());
      if (symbols.length > 0) {
        availablePerpTokens = Array.from(new Set(symbols)).sort((a, b) => a.localeCompare(b));
      }
    }
  } catch {}
}

function positionSuggestMenuDirection() {
  const menu = document.getElementById("tokenSuggestMenu");
  const input = document.getElementById("tokenInput");
  if (!menu || !input) return;

  const rect = input.getBoundingClientRect();
  const vv = window.visualViewport;
  const visibleBottom = vv ? (vv.offsetTop + vv.height) : window.innerHeight;
  const spaceBelow = visibleBottom - rect.bottom;
  const spaceAbove = rect.top - (vv ? vv.offsetTop : 0);

  if (spaceBelow < 230 && spaceAbove > spaceBelow) {
    menu.classList.add("drop-up");
  } else {
    menu.classList.remove("drop-up");
  }
}

function renderTokenSuggestions(queryText = "") {
  const menu = document.getElementById("tokenSuggestMenu");
  if (!menu) return;

  const q = queryText.trim().toUpperCase().replace(/USDT$/, "");
  const sortedPool = [...availablePerpTokens].sort((a, b) => a.localeCompare(b));

  if (!q) {
    filteredSuggestions = sortedPool.slice(0, 15);
  } else {
    const startsWithMatches = sortedPool.filter(sym => sym.startsWith(q));
    const includesMatches = sortedPool.filter(sym => !sym.startsWith(q) && sym.includes(q));
    filteredSuggestions = [...startsWithMatches, ...includesMatches].slice(0, 20);
  }

  activeSuggestIndex = filteredSuggestions.length > 0 ? 0 : -1;

  if (filteredSuggestions.length === 0) {
    menu.innerHTML = `
      <div class="token-suggest-header">
        <span>USDⓈ-M PERPETUALS</span>
        <span>0 matches</span>
      </div>
      <div class="token-suggest-empty">No matching perpetual token. Press Enter to check "${q}USDT".</div>
    `;
    positionSuggestMenuDirection();
    menu.classList.add("open");
    return;
  }

  menu.innerHTML = `
    <div class="token-suggest-header">
      <span>USDⓈ-M PERPETUALS (SORTED)</span>
      <span>${filteredSuggestions.length} shown</span>
    </div>
    ${filteredSuggestions.map((baseSym, idx) => `
      <button
        type="button"
        class="token-suggest-item ${idx === activeSuggestIndex ? "active" : ""}"
        onmousedown="selectSuggestedToken(event, '${baseSym}')"
        ontouchstart="selectSuggestedToken(event, '${baseSym}')"
      >
        <span class="token-sym-main">
          <span class="token-base-code">${baseSym}</span>
          <span class="token-pair-sub">${baseSym}USDT</span>
        </span>
        <span class="token-type-pill">PERP</span>
      </button>
    `).join("")}
  `;

  positionSuggestMenuDirection();
  menu.classList.add("open");
}

function handleTokenInputFocus() {
  const input = document.getElementById("tokenInput");
  renderTokenSuggestions(input ? input.value : "");
}

function handleTokenInputChange() {
  const input = document.getElementById("tokenInput");
  if (!input) return;
  input.value = input.value.toUpperCase();
  renderTokenSuggestions(input.value);
}

function closeTokenSuggestMenu() {
  const menu = document.getElementById("tokenSuggestMenu");
  if (menu) menu.classList.remove("open");
}

function selectSuggestedToken(event, baseSym) {
  if (event) event.preventDefault();
  const input = document.getElementById("tokenInput");
  if (input) input.value = baseSym;
  closeTokenSuggestMenu();

  const pageId = document.body.getAttribute("data-page-id");
  if (pageId === "box") {
    runStrategyEngine(true);
  } else if (pageId === "data") {
    generateFromBinance(baseSym, true);
  }
}

function handleTokenKeyDown(event, mode = "engine") {
  const menu = document.getElementById("tokenSuggestMenu");
  const isOpen = menu && menu.classList.contains("open") && filteredSuggestions.length > 0;

  if (event.key === "ArrowDown") {
    if (!isOpen) {
      handleTokenInputFocus();
      return;
    }
    event.preventDefault();
    activeSuggestIndex = (activeSuggestIndex + 1) % filteredSuggestions.length;
    highlightActiveSuggestion();
    return;
  }

  if (event.key === "ArrowUp") {
    if (!isOpen) return;
    event.preventDefault();
    activeSuggestIndex = (activeSuggestIndex - 1 + filteredSuggestions.length) % filteredSuggestions.length;
    highlightActiveSuggestion();
    return;
  }

  if (event.key === "Escape") {
    closeTokenSuggestMenu();
    return;
  }

  if (event.key === "Enter") {
    const input = document.getElementById("tokenInput");
    if (isOpen && activeSuggestIndex >= 0 && input && !input.value.trim()) {
      input.value = filteredSuggestions[activeSuggestIndex];
    }
    closeTokenSuggestMenu();
    if (mode === "engine") {
      runStrategyEngine(true);
    } else {
      generateFromBinance(null, true);
    }
  }
}

function highlightActiveSuggestion() {
  const menu = document.getElementById("tokenSuggestMenu");
  if (!menu) return;
  const items = menu.querySelectorAll(".token-suggest-item");
  items.forEach((el, idx) => {
    const active = idx === activeSuggestIndex;
    el.classList.toggle("active", active);
    if (active) el.scrollIntoView({ block: "nearest" });
  });
}

document.addEventListener("click", (e) => {
  const wrapper = document.getElementById("tokenSearchWrapper");
  if (wrapper && !wrapper.contains(e.target)) {
    closeTokenSuggestMenu();
  }
});

if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", positionSuggestMenuDirection);
  window.visualViewport.addEventListener("scroll", positionSuggestMenuDirection);
}
window.addEventListener("resize", positionSuggestMenuDirection);

function showJsProgressLoader(labelText = "Generating strategy boxes...") {
  const mount = document.getElementById("loaderMount");
  if (!mount) return;
  clearInterval(progressTimer);

  mount.innerHTML = `
    <div class="engine-loader-box" id="activeJsLoader">
      <div class="loader-top-row">
        <div class="loader-left-group">
          <div class="js-spinner-ring" aria-hidden="true"></div>
          <div>
            <div style="font-size:0.86rem; font-weight:800; color:var(--accent-gold);" id="loaderStepText">${labelText}</div>
            <div style="font-size:0.74rem; color:var(--text-muted);">Scanning 1h–48h oscillation ranges &amp; probability setups</div>
          </div>
        </div>
        <span id="loaderPercentText" style="font-size:0.84rem; font-weight:800; color:var(--accent-amber-soft); font-variant-numeric:tabular-nums;">15%</span>
      </div>
      <div class="js-progress-track">
        <div class="js-progress-bar" id="loaderProgressBar" style="width:15%;"></div>
      </div>
    </div>
  `;

  let pct = 15;
  progressTimer = setInterval(() => {
    pct = Math.min(92, pct + Math.floor(Math.random() * 14) + 6);
    const bar = document.getElementById("loaderProgressBar");
    const txt = document.getElementById("loaderPercentText");
    if (bar) bar.style.width = `${pct}%`;
    if (txt) txt.textContent = `${pct}%`;
  }, 140);
}

function completeJsProgressLoader() {
  clearInterval(progressTimer);
  const bar = document.getElementById("loaderProgressBar");
  const txt = document.getElementById("loaderPercentText");
  const mount = document.getElementById("loaderMount");
  if (bar) bar.style.width = "100%";
  if (txt) txt.textContent = "100%";
  setTimeout(() => {
    if (mount) mount.innerHTML = "";
  }, 220);
}

function runStrategyEngine(forceFresh = false) {
  closeTokenSuggestMenu();
  const inputEl = document.getElementById("tokenInput");
  const iframe = document.getElementById("strategyEngineFrame");
  const statusEl = document.getElementById("statusText");
  const badgeEl = document.getElementById("activePairBadge");

  const raw = inputEl ? inputEl.value.trim().toUpperCase() : "";
  if (!raw) {
    if (statusEl) statusEl.textContent = "Please enter a token name first.";
    if (inputEl) inputEl.focus();
    return;
  }

  const symbol = raw.endsWith("USDT") ? raw : `${raw}USDT`;
  currentSymbol = symbol;

  if (badgeEl) badgeEl.textContent = `${symbol} • USDⓈ-M PERP`;
  if (statusEl) statusEl.textContent = `Running strategy engine for ${symbol}...`;

  showJsProgressLoader(`Generating strategy boxes for ${symbol}...`);

  if (iframe) {
    iframe.style.height = "380px";
    iframe.src = `engine.html?symbol=${encodeURIComponent(symbol)}&force=${forceFresh ? 1 : 0}&t=${Date.now()}`;
  }
}

function syncIframeHeight() {
  const isEnginePage = document.body.getAttribute("data-page-id") === "engine";
  if (!isEnginePage || !window.parent || window.parent === window) return;
  const height = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight, 320);
  window.parent.postMessage({
    source: "binfobits-engine",
    type: "resize",
    height
  }, "*");
}

window.addEventListener("message", (event) => {
  if (!event.data || event.data.source !== "binfobits-engine") return;
  if (event.data.type === "loading") {
    showJsProgressLoader(`Generating strategy boxes for ${event.data.symbol}...`);
  } else if (event.data.type === "loaded") {
    completeJsProgressLoader();
    const priceEl = document.getElementById("hdrPrice");
    const metaEl = document.getElementById("livePriceMeta");
    const statusEl = document.getElementById("statusText");
    if (priceEl && event.data.price) priceEl.textContent = event.data.price;
    if (metaEl && event.data.meta) metaEl.textContent = event.data.meta;
    if (statusEl && event.data.status) statusEl.textContent = event.data.status;
  } else if (event.data.type === "resize" && typeof event.data.height === "number") {
    const iframe = document.getElementById("strategyEngineFrame");
    if (iframe) iframe.style.height = `${event.data.height + 10}px`;
  } else if (event.data.type === "openBoxDetails") {
    const idx = event.data.index ?? 0;
    const sym = event.data.symbol || currentSymbol;
    openBoxDetailsPage(idx, sym);
  }
});

function openBoxDetailsPage(index, symbol = currentSymbol) {
  markInternalNavigation();
  const cached = getCookieCache();
  const targetSym = symbol || (cached ? cached.symbol : "BTCUSDT");
  window.top.location.href = `box-details.html?symbol=${encodeURIComponent(targetSym)}&layer=${index}`;
}

function closeBoxDetailsAndReturn() {
  markInternalNavigation();
  const cached = getCookieCache();
  const sym = currentSymbol || (cached ? cached.symbol : "");
  if (sym) {
    window.location.href = `index.html?symbol=${encodeURIComponent(sym)}`;
  } else {
    window.location.href = "index.html";
  }
}

window.addEventListener("DOMContentLoaded", () => {
  const year = new Date().getFullYear();
  document.querySelectorAll(".copy-year").forEach(el => { el.textContent = year; });

  loadComponent("header-placeholder", "header.html", () => {
    mountBrandLogo();
    hideCurrentPageNavLinks();
  });

  loadComponent("footer-placeholder", "footer.html", () => {
    document.querySelectorAll(".copy-year").forEach(el => { el.textContent = year; });
    hideCurrentPageNavLinks();
  });

  loadReadmeDescription();
  syncUsdMPerpTokenList();

  const pageId = document.body.getAttribute("data-page-id");
  if (pageId === "box") {
    const internalNav = isInternalNavigation();
    const cached = getCookieCache();
    const params = new URLSearchParams(window.location.search);
    const urlSym = (params.get("symbol") || "").trim().toUpperCase();

    if (internalNav && (urlSym || (cached && cached.symbol))) {
      const activeSym = urlSym || cached.symbol;
      const normalized = activeSym.endsWith("USDT") ? activeSym : `${activeSym}USDT`;
      currentSymbol = normalized;

      const inputEl = document.getElementById("tokenInput");
      if (inputEl) inputEl.value = normalized.replace(/USDT$/, "");

      const badgeEl = document.getElementById("activePairBadge");
      if (badgeEl) badgeEl.textContent = `${normalized} • USDⓈ-M PERP (CACHED)`;

      const iframe = document.getElementById("strategyEngineFrame");
      if (iframe) {
        iframe.style.height = "760px";
        iframe.src = `engine.html?symbol=${encodeURIComponent(normalized)}&force=0&t=${Date.now()}`;
      }
    } else {
      clearInternalNavigation();
    }
  }
});

function fmt(num) {
  if (!isFinite(num)) return "--";
  if (num >= 100) return num.toFixed(2);
  if (num >= 1) return num.toFixed(4);
  return num.toFixed(5);
}

function formatCountdown(msRemaining) {
  if (msRemaining <= 0) return { text: "Expired", expired: true };
  const hrs = Math.floor(msRemaining / (1000 * 60 * 60));
  const mins = Math.floor((msRemaining % (1000 * 60 * 60)) / (1000 * 60));
  const secs = Math.floor((msRemaining % (1000 * 60)) / 1000);
  const pad = (n) => String(n).padStart(2, "0");
  return { text: `${pad(hrs)}h : ${pad(mins)}m : ${pad(secs)}s`, expired: false };
}

async function safeFetchJson(url) {
  const candidates = [
    url,
    `https://corsproxy.io/?${encodeURIComponent(url)}`,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`
  ];

  let lastErr = "Network error";
  for (const target of candidates) {
    try {
      const res = await fetch(target, { cache: "no-store" });
      if (!res.ok) {
        lastErr = `HTTP ${res.status}`;
        continue;
      }
      return await res.json();
    } catch (e) {
      lastErr = e.message || "Fetch blocked";
    }
  }
  return { error: lastErr };
}

function computeLayer(klines, bars, currentPrice, biasScore) {
  const slice = klines.slice(-bars);
  const highs = slice.map(k => parseFloat(k[2]));
  const lows = slice.map(k => parseFloat(k[3]));
  const closes = slice.map(k => parseFloat(k[4]));
  const high = Math.max(...highs);
  const low = Math.min(...lows);
  const mid = (high + low) / 2;
  const widthPct = low > 0 ? ((high - low) / low) * 100 : 0;
  const span = Math.max(high - low, 1e-12);
  const oscPosPct = Math.max(0, Math.min(100, ((currentPrice - low) / span) * 100));

  let direction = "long";
  let setupTitle = "Oscillator Support Bounce";
  let prob = 30;
  let entryLow = low, entryHigh = mid;
  let t1 = high, t2 = high * (1 + Math.max(widthPct, 2) / 200);
  let sl = low * 0.985;

  if (oscPosPct >= 75 && biasScore <= 0.15) {
    direction = "short";
    setupTitle = "Upper Layer Fade / Rejection";
    prob = Math.min(48, Math.round(24 + (oscPosPct - 70) * 0.5 + Math.max(0, -biasScore) * 15));
    entryLow = mid; entryHigh = high; t1 = mid; t2 = low; sl = high * 1.015;
  } else if (oscPosPct >= 92 && biasScore > 0) {
    direction = "breakout";
    setupTitle = "Range Ceiling Breakout";
    prob = Math.min(42, Math.round(18 + Math.max(0, biasScore) * 20));
    entryLow = high * 0.998; entryHigh = high * 1.005;
    t1 = high * (1 + Math.max(widthPct, 2.5) / 100);
    t2 = high * (1 + Math.max(widthPct, 4) / 100);
    sl = mid;
  } else {
    direction = "long";
    setupTitle = oscPosPct <= 35 ? "Lower Support Bounce" : "Mid-Box Continuation";
    prob = Math.min(50, Math.round(25 + (100 - oscPosPct) * 0.18 + Math.max(0, biasScore) * 15));
    entryLow = Math.min(low, currentPrice * 0.995);
    entryHigh = Math.max(mid, currentPrice);
    t1 = mid; t2 = high; sl = low * 0.985;
  }

  const rationale = `The ${bars}h window range is $${fmt(low)}–$${fmt(high)} (${widthPct.toFixed(2)}% width). Current oscillator position is at ${oscPosPct.toFixed(1)}%.`;
  const invalidation = direction === "short"
    ? `Close above $${fmt(sl)} invalidates short setup.`
    : `Close below $${fmt(sl)} invalidates long/breakout setup.`;

  return {
    bars, high, low, mid, widthPct, oscPosPct, closes,
    direction, setupTitle, prob, entryLow, entryHigh, t1, t2, sl, rationale, invalidation
  };
}

/**
 * Builds Binance Futures URL (with deep link intent for installed Binance app)
 * including referral ID and strategy parameters as query params.
 */
function buildBinanceTradeLink(symbol, layer) {
  const baseParams = new URLSearchParams({
    ref: BINANCE_REF_ID
  });

  if (layer) {
    baseParams.set("tf", `${layer.windowHours}h`);
    baseParams.set("side", String(layer.direction || "long").toUpperCase());
    baseParams.set("entryLow", fmt(layer.entryLow));
    baseParams.set("entryHigh", fmt(layer.entryHigh));
    baseParams.set("tp1", fmt(layer.t1));
    baseParams.set("tp2", fmt(layer.t2));
    baseParams.set("sl", fmt(layer.sl));
    baseParams.set("prob", String(layer.prob));
  }

  return `https://www.binance.com/en/futures/${encodeURIComponent(symbol)}?${baseParams.toString()}`;
}

function handleBinanceTradeClick(event, symbol, layer) {
  if (!event) return;
  const ua = navigator.userAgent || "";
  const isMobile = /Android|iPhone|iPad|iPod/i.test(ua);
  if (!isMobile) return;

  const queryStr = new URLSearchParams({
    symbol: symbol,
    ref: BINANCE_REF_ID,
    tf: layer ? `${layer.windowHours}h` : "",
    side: layer ? String(layer.direction || "long").toUpperCase() : "",
    entryLow: layer ? fmt(layer.entryLow) : "",
    entryHigh: layer ? fmt(layer.entryHigh) : "",
    tp1: layer ? fmt(layer.t1) : "",
    tp2: layer ? fmt(layer.t2) : "",
    sl: layer ? fmt(layer.sl) : ""
  }).toString();

  const appDeepLink = `bnc://app.binance.com/futures/trade/${encodeURIComponent(symbol)}?${queryStr}`;
  const webFallback = buildBinanceTradeLink(symbol, layer);

  event.preventDefault();
  const start = Date.now();
  window.location.href = appDeepLink;

  setTimeout(() => {
    if (Date.now() - start < 1600) {
      window.open(webFallback, "_blank", "noopener,noreferrer");
    }
  }, 900);
}

function renderSparklineSvg(l, strokeColor) {
  const prices = l.closes && l.closes.length > 0 ? l.closes : [l.low, l.mid, l.high];
  const span = Math.max(l.high - l.low, 1e-12);
  const points = prices.map((p, idx) => {
    const x = (idx / Math.max(prices.length - 1, 1)) * 180;
    const y = 44 - ((p - l.low) / span) * 38;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");

  const lastY = (44 - ((prices[prices.length - 1] - l.low) / span) * 38).toFixed(1);

  return `
    <svg class="sparkline-svg" viewBox="0 0 180 50" preserveAspectRatio="none">
      <line x1="0" y1="6" x2="180" y2="6" stroke="#fda4af" stroke-width="0.7" stroke-dasharray="2,3" opacity="0.6"/>
      <line x1="0" y1="25" x2="180" y2="25" stroke="#64748b" stroke-width="1" stroke-dasharray="3,3"/>
      <line x1="0" y1="44" x2="180" y2="44" stroke="#6ee7b7" stroke-width="0.7" stroke-dasharray="2,3" opacity="0.6"/>
      <polyline points="${points}" fill="none" stroke="${strokeColor}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="176" cy="${lastY}" r="3.5" fill="#fcd34d" stroke="#090c12" stroke-width="1.2"/>
    </svg>
  `;
}

function renderStrategySetupChartSvg(l, currentPrice) {
  const vals = [l.low, l.high, l.mid, l.entryLow, l.entryHigh, l.t1, l.t2, l.sl, currentPrice].filter(v => isFinite(v));
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const padV = Math.max((maxV - minV) * 0.14, 1e-8);
  const yMin = minV - padV;
  const yMax = maxV + padV;
  const ySpan = Math.max(yMax - yMin, 1e-8);

  const toY = (price) => {
    const clamped = Math.max(yMin, Math.min(yMax, price));
    return (24 + ((yMax - clamped) / ySpan) * 172).toFixed(1);
  };

  const yHigh = toY(l.high);
  const yLow = toY(l.low);
  const yMid = toY(l.mid);
  const yEntryTop = toY(Math.max(l.entryLow, l.entryHigh));
  const yEntryBot = toY(Math.min(l.entryLow, l.entryHigh));
  const yT1 = toY(l.t1);
  const yT2 = toY(l.t2);
  const ySl = toY(l.sl);
  const yCur = toY(currentPrice);

  const entryHeight = Math.max(6, Math.abs(Number(yEntryBot) - Number(yEntryTop)));
  const entryY = Math.min(Number(yEntryTop), Number(yEntryBot)).toFixed(1);

  const closes = l.closes && l.closes.length > 0 ? l.closes : [l.low, l.mid, l.high];
  const linePts = closes.map((p, i) => {
    const x = (95 + (i / Math.max(closes.length - 1, 1)) * 430).toFixed(1);
    return `${x},${toY(p)}`;
  }).join(" ");

  return `
    <svg class="strategy-svg-chart" viewBox="0 0 640 220" preserveAspectRatio="none">
      <rect x="95" y="${yHigh}" width="430" height="${Math.max(8, Number(yLow) - Number(yHigh)).toFixed(1)}" fill="rgba(125, 211, 252, 0.08)" stroke="rgba(186, 230, 253, 0.35)" stroke-dasharray="4,3"/>
      <rect x="95" y="${entryY}" width="430" height="${entryHeight.toFixed(1)}" fill="rgba(252, 211, 77, 0.18)" stroke="rgba(252, 211, 77, 0.55)"/>
      <line x1="95" y1="${yT1}" x2="525" y2="${yT1}" stroke="#6ee7b7" stroke-width="1.4" stroke-dasharray="5,3"/>
      <line x1="95" y1="${yT2}" x2="525" y2="${yT2}" stroke="#34d399" stroke-width="1.2" stroke-dasharray="2,3"/>
      <line x1="95" y1="${yMid}" x2="525" y2="${yMid}" stroke="#94a3b8" stroke-width="1" stroke-dasharray="3,4"/>
      <line x1="95" y1="${ySl}" x2="525" y2="${ySl}" stroke="#ff4d4d" stroke-width="1.6"/>
      <polyline points="${linePts}" fill="none" stroke="#e2e8f0" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/>
      <circle cx="525" cy="${yCur}" r="4.5" fill="#fcd34d" stroke="#090c12" stroke-width="1.5"/>
      <text x="8" y="${Number(yHigh) + 4}" fill="#bae6fd" font-size="10" font-weight="700">High $${fmt(l.high)}</text>
      <text x="8" y="${Number(yMid) + 4}" fill="#cbd5e1" font-size="10" font-weight="700">Mid $${fmt(l.mid)}</text>
      <text x="8" y="${Number(yLow) + 4}" fill="#bae6fd" font-size="10" font-weight="700">Low $${fmt(l.low)}</text>
      <text x="534" y="${Number(yT1) + 4}" fill="#6ee7b7" font-size="10" font-weight="800">T1 $${fmt(l.t1)}</text>
      <text x="534" y="${Number(yT2) + 4}" fill="#34d399" font-size="10" font-weight="700">T2 $${fmt(l.t2)}</text>
      <text x="534" y="${Number(entryY) + 11}" fill="#fcd34d" font-size="10" font-weight="800">Entry</text>
      <text x="534" y="${Number(ySl) + 4}" fill="#ff4d4d" font-size="10" font-weight="800">SL $${fmt(l.sl)}</text>
    </svg>
  `;
}

function renderLayersDataToContainer(symbol, layers, fetchTs, lastPrice, statusText) {
  currentSymbol = symbol;
  currentLayersData = layers;
  fetchTimestamp = fetchTs;

  const formattedPrice = `$${fmt(lastPrice)}`;

  const badgeEl = document.getElementById("activePairBadge");
  if (badgeEl) badgeEl.textContent = `${symbol} • USDⓈ-M PERP`;

  const priceEl = document.getElementById("hdrPrice");
  if (priceEl) priceEl.textContent = formattedPrice;

  const cardsContainer = document.getElementById("cardsContainer");
  if (cardsContainer) {
    cardsContainer.innerHTML = layers.map(l => {
      const stroke = l.direction === "short" ? "#fda4af" : (l.direction === "breakout" ? "#7dd3fc" : "#6ee7b7");
      const tradeUrl = buildBinanceTradeLink(symbol, l);
      const serializedLayer = encodeURIComponent(JSON.stringify(l));
      return `
        <div class="box-card ${l.direction}" onclick="handleCardClick(${l.index})">
          <div class="card-top-strip">
            <span class="brand-mini-tag">binfobits</span>
            <span class="card-timer-pill" id="cardTimer-${l.index}">Calculating...</span>
          </div>
          <div class="card-top">
            <span class="tf-title">${l.label}</span>
            <span class="pill ${l.direction}">${l.direction.toUpperCase()} • ~${l.prob}%</span>
          </div>
          <div style="font-size:0.78rem; color:var(--accent-amber-soft); font-weight:700;">${l.setupTitle}</div>
          <div class="grid-3">
            <div class="cell-box"><div class="cell-lbl">Low</div><div class="cell-val">$${fmt(l.low)}</div></div>
            <div class="cell-box"><div class="cell-lbl">Mid</div><div class="cell-val">$${fmt(l.mid)}</div></div>
            <div class="cell-box"><div class="cell-lbl">High</div><div class="cell-val">$${fmt(l.high)}</div></div>
          </div>
          <div class="sparkline-wrap">
            ${renderSparklineSvg(l, stroke)}
            <div class="spark-meta">
              <span>Osc: <strong style="color:var(--text-primary);">${l.oscPosPct.toFixed(1)}%</strong></span>
              <span>Width: <strong style="color:var(--text-primary);">${l.widthPct.toFixed(2)}%</strong></span>
            </div>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${l.oscPosPct.toFixed(1)}%;"></div></div>
          <div class="card-foot">
            <span>SL: <strong class="sl">$${fmt(l.sl)}</strong></span>
            <a class="trade-link" href="${tradeUrl}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation(); handleBinanceTradeClick(event, '${symbol}', JSON.parse(decodeURIComponent('${serializedLayer}')));">⚡ Trade</a>
          </div>
        </div>
      `;
    }).join("");
  }

  updateCountdowns();

  const statusEl = document.getElementById("statusText");
  if (statusEl) statusEl.textContent = statusText;

  completeJsProgressLoader();

  const isEnginePage = document.body.getAttribute("data-page-id") === "engine";
  if (isEnginePage && window.parent && window.parent !== window) {
    window.parent.postMessage({
      source: "binfobits-engine",
      type: "loaded",
      symbol: symbol,
      price: formattedPrice,
      meta: `${symbol} • Precision Range Strategy`,
      status: statusText
    }, "*");
    setTimeout(syncIframeHeight, 60);
    setTimeout(syncIframeHeight, 300);
  }
}

async function generateFromBinance(overrideSymbol = null, forceFresh = false) {
  closeTokenSuggestMenu();
  const isEnginePage = document.body.getAttribute("data-page-id") === "engine";
  const inputEl = document.getElementById("tokenInput");
  let raw = overrideSymbol;

  if (!raw) {
    const params = new URLSearchParams(window.location.search);
    raw = (params.get("symbol") || (inputEl ? inputEl.value.trim().toUpperCase() : "")).trim();
  }
  if (!raw) return;

  const symbol = raw.endsWith("USDT") ? raw : `${raw}USDT`;
  currentSymbol = symbol;

  const cached = getCookieCache();
  const internalNav = isInternalNavigation();

  if (!forceFresh && internalNav && cached && cached.symbol === symbol && Array.isArray(cached.layers) && cached.layers.length > 0) {
    renderLayersDataToContainer(symbol, cached.layers, cached.fetchTimestamp, cached.lastPrice, `Loaded cached setup for ${symbol} (Fast Return)`);
    return;
  }

  const statusEl = document.getElementById("statusText");
  if (statusEl) statusEl.textContent = `Fetching fresh ${symbol} data...`;

  if (isEnginePage) {
    showJsProgressLoader(`Generating strategy boxes for ${symbol}...`);
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ source: "binfobits-engine", type: "loading", symbol: symbol }, "*");
    }
  } else {
    showJsProgressLoader(`Fetching fresh ${symbol} data...`);
  }

  const [klines, ticker, premium, oi, taker] = await Promise.all([
    safeFetchJson(`${FAPI_BASE}/fapi/v1/klines?symbol=${symbol}&interval=1h&limit=50`),
    safeFetchJson(`${FAPI_BASE}/fapi/v1/ticker/24hr?symbol=${symbol}`),
    safeFetchJson(`${FAPI_BASE}/fapi/v1/premiumIndex?symbol=${symbol}`),
    safeFetchJson(`${DATA_BASE}/openInterest?symbol=${symbol}`),
    safeFetchJson(`${DATA_BASE}/takerlongshortRatio?symbol=${symbol}&period=1h&limit=1`)
  ]);

  if (!Array.isArray(klines) || klines.length === 0) {
    const errMsg = klines && klines.error ? klines.error : "Empty response";
    if (statusEl) statusEl.textContent = `Failed to load ${symbol} (${errMsg}).`;
    completeJsProgressLoader();
    return;
  }

  const fetchTs = Date.now();
  const lastPrice = ticker && ticker.lastPrice
    ? parseFloat(ticker.lastPrice)
    : parseFloat(klines[klines.length - 1][4]);

  const fundingRate = premium && premium.lastFundingRate ? parseFloat(premium.lastFundingRate) : 0;
  const buySellRatio = Array.isArray(taker) && taker[0] && taker[0].buySellRatio
    ? parseFloat(taker[0].buySellRatio)
    : 1.0;

  const biasScore = Math.max(-1, Math.min(1, (buySellRatio - 1) * 0.8 - fundingRate * 20));

  const layers = TIMEFRAMES.map((tf, index) => ({
    index,
    label: tf.label,
    windowHours: tf.windowHours,
    ...computeLayer(klines, tf.bars, lastPrice, biasScore)
  }));

  const oiVal = oi && oi.openInterest ? Number(parseFloat(oi.openInterest)).toLocaleString() : "N/A";
  const summaryLine = `Updated ${symbol} | Funding: ${(fundingRate * 100).toFixed(4)}% | Buy/Sell: ${buySellRatio.toFixed(3)} | OI: ${oiVal}`;

  setCookieCache({
    symbol,
    fetchTimestamp: fetchTs,
    lastPrice,
    fundingRate,
    buySellRatio,
    layers
  });

  renderLayersDataToContainer(symbol, layers, fetchTs, lastPrice, summaryLine);
}

function handleCardClick(index) {
  const isEnginePage = document.body.getAttribute("data-page-id") === "engine";
  if (isEnginePage && window.parent && window.parent !== window) {
    window.parent.postMessage({
      source: "binfobits-engine",
      type: "openBoxDetails",
      index,
      symbol: currentSymbol
    }, "*");
    return;
  }
  openBoxDetailsPage(index, currentSymbol);
}

async function renderStandaloneBoxDetailsPage() {
  const bodyEl = document.getElementById("standaloneBoxDetailBody");
  const titleEl = document.getElementById("detailPageTitle");
  const dirBadgeEl = document.getElementById("detailDirectionBadge");
  const tradeBtn = document.getElementById("standaloneTradeBtn");
  const tradeParamsNote = document.getElementById("tradeParamsNote");
  const chartMount = document.getElementById("strategyChartMount");
  const otherBoxesGrid = document.getElementById("otherBoxesGrid");
  const otherBoxesSub = document.getElementById("otherBoxesSub");
  if (!bodyEl) return;

  const cached = getCookieCache();
  const params = new URLSearchParams(window.location.search);
  const symRaw = (params.get("symbol") || (cached ? cached.symbol : "BTCUSDT")).toUpperCase();
  const symbol = symRaw.endsWith("USDT") ? symRaw : `${symRaw}USDT`;
  currentSymbol = symbol;

  const layerIdx = Math.max(0, Math.min(TIMEFRAMES.length - 1, parseInt(params.get("layer") || "0", 10) || 0));

  let layers = null;
  let l = null;
  let lastPrice = 0;
  let tf = TIMEFRAMES[layerIdx];
  let fetchTs = cached && cached.fetchTimestamp ? cached.fetchTimestamp : Date.now();

  if (cached && cached.symbol === symbol && Array.isArray(cached.layers) && cached.layers.length > 0) {
    layers = cached.layers;
    l = cached.layers[layerIdx] || cached.layers[0];
    lastPrice = cached.lastPrice;
  } else {
    const [klines, ticker, premium, taker] = await Promise.all([
      safeFetchJson(`${FAPI_BASE}/fapi/v1/klines?symbol=${symbol}&interval=1h&limit=50`),
      safeFetchJson(`${FAPI_BASE}/fapi/v1/ticker/24hr?symbol=${symbol}`),
      safeFetchJson(`${FAPI_BASE}/fapi/v1/premiumIndex?symbol=${symbol}`),
      safeFetchJson(`${DATA_BASE}/takerlongshortRatio?symbol=${symbol}&period=1h&limit=1`)
    ]);

    if (!Array.isArray(klines) || klines.length === 0) {
      bodyEl.innerHTML = `<div class="detail-rationale">Unable to fetch live box details for ${symbol}.</div>`;
      return;
    }

    fetchTs = Date.now();
    lastPrice = ticker && ticker.lastPrice ? parseFloat(ticker.lastPrice) : parseFloat(klines[klines.length - 1][4]);
    const fundingRate = premium && premium.lastFundingRate ? parseFloat(premium.lastFundingRate) : 0;
    const buySellRatio = Array.isArray(taker) && taker[0] && taker[0].buySellRatio ? parseFloat(taker[0].buySellRatio) : 1.0;
    const biasScore = Math.max(-1, Math.min(1, (buySellRatio - 1) * 0.8 - fundingRate * 20));

    layers = TIMEFRAMES.map((tItem, idx) => ({
      index: idx,
      label: tItem.label,
      windowHours: tItem.windowHours,
      ...computeLayer(klines, tItem.bars, lastPrice, biasScore)
    }));
    l = layers[layerIdx];

    setCookieCache({
      symbol,
      fetchTimestamp: fetchTs,
      lastPrice,
      fundingRate,
      buySellRatio,
      layers
    });
  }

  if (tradeBtn) {
    tradeBtn.href = buildBinanceTradeLink(symbol, l);
    tradeBtn.onclick = (ev) => handleBinanceTradeClick(ev, symbol, l);
  }
  if (tradeParamsNote) {
    tradeParamsNote.textContent = `Ref: ${BINANCE_REF_ID} • Params: ${l.windowHours}h ${l.direction.toUpperCase()} | Entry $${fmt(l.entryLow)}–$${fmt(l.entryHigh)} | TP1 $${fmt(l.t1)} | SL $${fmt(l.sl)}`;
  }

  if (titleEl) {
    titleEl.textContent = `${symbol} — ${tf.label}`;
  }
  if (dirBadgeEl) {
    dirBadgeEl.className = `pill ${l.direction}`;
    dirBadgeEl.textContent = `${l.direction.toUpperCase()} • ~${l.prob}%`;
  }

  bodyEl.innerHTML = `
    <div class="detail-grid">
      <div class="detail-box"><div class="detail-box-lbl">Entry Zone</div><div class="detail-box-val" style="color:var(--accent-gold);">$${fmt(l.entryLow)} – $${fmt(l.entryHigh)}</div></div>
      <div class="detail-box"><div class="detail-box-lbl">Target Zone</div><div class="detail-box-val" style="color:${l.direction === 'short' ? 'var(--short-text)' : 'var(--long-text)'};">$${fmt(l.t1)} – $${fmt(l.t2)}</div></div>
      <div class="detail-box"><div class="detail-box-lbl">Stop Loss</div><div class="detail-box-val" style="color:var(--sl-text);">$${fmt(l.sl)}</div></div>
      <div class="detail-box"><div class="detail-box-lbl">Win Probability Rate</div><div class="detail-box-val" style="color:var(--prob-text);">~${l.prob}% <span style="font-size:0.75rem; color:var(--accent-amber-soft); font-weight:700;">(${l.setupTitle})</span></div></div>
      <div class="detail-box"><div class="detail-box-lbl">Oscillator Position</div><div class="detail-box-val">${l.oscPosPct.toFixed(1)}% (Low to High)</div></div>
      <div class="detail-box"><div class="detail-box-lbl">Layer Range</div><div class="detail-box-val">$${fmt(l.low)} – $${fmt(l.high)}</div></div>
    </div>
    <div class="detail-rationale">
      <strong>Setup Rationale:</strong> ${l.rationale}<br/>
      <strong>Invalidation Rule:</strong> ${l.invalidation}
    </div>
  `;

  if (chartMount) {
    chartMount.innerHTML = renderStrategySetupChartSvg(l, lastPrice);
  }

  if (otherBoxesGrid && Array.isArray(layers)) {
    if (otherBoxesSub) otherBoxesSub.textContent = `${symbol} • 4×4 Strategy Matrix`;
    otherBoxesGrid.innerHTML = layers.map((box, idx) => {
      const isCurrent = idx === layerIdx;
      return `
        <div class="mini-box-card ${box.direction} ${isCurrent ? 'active-layer' : ''}" onclick="openBoxDetailsPage(${idx}, '${symbol}')">
          <div class="mini-box-top">
            <span class="mini-box-tf">${box.label}</span>
            <span class="pill ${box.direction}">${box.direction.toUpperCase()}</span>
          </div>
          <div class="mini-box-val">~${box.prob}% Prob</div>
          <div class="mini-box-setup" title="${box.setupTitle}">${box.setupTitle}</div>
        </div>
      `;
    }).join("");
  }

  const refreshDetailTimer = () => {
    const rem = (fetchTs + tf.windowHours * 3600000) - Date.now();
    const st = formatCountdown(rem);
    const badgeEl = document.getElementById("detailSignalStatus");
    const timerEl = document.getElementById("detailCountdownTimer");
    if (badgeEl) {
      badgeEl.textContent = st.expired ? "Signal Expired" : "Active Window";
      badgeEl.classList.toggle("expired", st.expired);
    }
    if (timerEl) {
      timerEl.textContent = st.expired ? "Expired" : st.text;
      timerEl.classList.toggle("expired", st.expired);
    }
  };

  refreshDetailTimer();
  clearInterval(detailCountdownInterval);
  detailCountdownInterval = setInterval(refreshDetailTimer, 1000);
}

function updateCountdowns() {
  const now = Date.now();
  currentLayersData.forEach(l => {
    const rem = (fetchTimestamp + l.windowHours * 3600000) - now;
    const st = formatCountdown(rem);
    const timerEl = document.getElementById(`cardTimer-${l.index}`);
    if (timerEl) {
      timerEl.textContent = st.expired ? "Expired" : st.text;
      timerEl.classList.toggle("expired", st.expired);
    }
  });
}
setInterval(updateCountdowns, 1000);

function renderFundWalletsHtml() {
  return `
    <div class="wallet-list">
      ${FUND_WALLETS.map(w => `
        <div class="address-box">
          <div style="min-width:240px; flex:1;">
            <div class="detail-box-lbl" style="margin-bottom:2px; font-weight:700;">${w.label}</div>
            <div class="address-code" id="addr-${w.id}">${w.address}</div>
          </div>
          <button type="button" class="copy-mini-btn" id="copyBtn-${w.id}" onclick="copyWalletAddress('${w.id}')">Copy</button>
        </div>
      `).join("")}
    </div>
  `;
}

async function copyWalletAddress(walletId) {
  const wallet = FUND_WALLETS.find(w => w.id === walletId);
  if (!wallet) return;
  const textToCopy = wallet.address;

  try {
    await navigator.clipboard.writeText(textToCopy);
  } catch {
    const temp = document.createElement("textarea");
    temp.value = textToCopy;
    document.body.appendChild(temp);
    temp.select();
    document.execCommand("copy");
    document.body.removeChild(temp);
  }

  const btn = document.getElementById(`copyBtn-${walletId}`);
  if (btn) {
    const prev = btn.textContent;
    btn.textContent = "Copied!";
    btn.classList.add("copied");
    setTimeout(() => {
      btn.textContent = prev;
      btn.classList.remove("copied");
    }, 1600);
  }
}

if (document.getElementById("cardsContainer")) {
  const params = new URLSearchParams(window.location.search);
  const sym = (params.get("symbol") || "").trim();
  const forceParam = params.get("force") === "1";
  if (sym) {
    generateFromBinance(sym, forceParam);
  }
}
