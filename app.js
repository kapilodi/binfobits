// Modular Component Loader for Header & Footer
async function loadComponent(placeholderId, filename, onComplete) {
  const elem = document.getElementById(placeholderId);
  if (!elem) return;
  try {
    const res = await fetch(filename);
    if (res.ok) {
      elem.innerHTML = await res.text();
      if (onComplete) onComplete();
    }
  } catch (e) {
    console.warn(`Could not load ${filename} dynamically, fallback active.`);
  }
}

function mountBrandLogo() {
  const mount = document.getElementById("jsLogoMount");
  if (!mount || mount.children.length > 0) return;

  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("width", "36");
  svg.setAttribute("height", "36");
  svg.setAttribute("viewBox", "0 0 36 36");
  svg.setAttribute("aria-hidden", "true");

  const bg = document.createElementNS(svgNS, "rect");
  bg.setAttribute("x", "1");
  bg.setAttribute("y", "1");
  bg.setAttribute("width", "34");
  bg.setAttribute("height", "34");
  bg.setAttribute("rx", "9");
  bg.setAttribute("fill", "#151c2b");
  bg.setAttribute("stroke", "#fcd34d");
  bg.setAttribute("stroke-width", "1.4");
  svg.appendChild(bg);

  const box = document.createElementNS(svgNS, "rect");
  box.setAttribute("x", "8");
  box.setAttribute("y", "10");
  box.setAttribute("width", "11");
  box.setAttribute("height", "16");
  box.setAttribute("rx", "2.5");
  box.setAttribute("fill", "rgba(252, 211, 77, 0.16)");
  box.setAttribute("stroke", "#fcd34d");
  box.setAttribute("stroke-width", "1.5");
  svg.appendChild(box);

  const bits = [
    { cx: "24.5", cy: "11.5", r: "2.4", fill: "#6ee7b7" },
    { cx: "24.5", cy: "18",   r: "2.4", fill: "#fcd34d" },
    { cx: "24.5", cy: "24.5", r: "2.4", fill: "#7dd3fc" }
  ];
  bits.forEach(b => {
    const c = document.createElementNS(svgNS, "circle");
    c.setAttribute("cx", b.cx);
    c.setAttribute("cy", b.cy);
    c.setAttribute("r", b.r);
    c.setAttribute("fill", b.fill);
    svg.appendChild(c);
  });

  const word = document.createElement("span");
  word.className = "brand-wordmark";
  word.textContent = "binfobits";

  mount.appendChild(svg);
  mount.appendChild(word);
}

function updateActiveNavState() {
  const pageId = document.body.getAttribute("data-page-id");
  if (!pageId) return;
  document.querySelectorAll(".header-nav-btn").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-page") === pageId);
  });
}

// Init Components on Load
window.addEventListener("DOMContentLoaded", () => {
  loadComponent("header-placeholder", "header.html", () => {
    mountBrandLogo();
    updateActiveNavState();
  });
  loadComponent("footer-placeholder", "footer.html");
  loadComponent("modal-footer-placeholder", "footer.html");
});

const FAPI_BASE = "https://fapi.binance.com";
const DATA_BASE = "https://fapi.binance.com/futures/data";
const BINANCE_REF_ID = "1142705591";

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
let currentSymbol = "BTCUSDT";
let activeLayerIndex = 0;
let currentModalTab = "detail";

const currentYear = new Date().getFullYear();
document.querySelectorAll(".copy-year").forEach(el => { el.textContent = currentYear; });

function fmt(num) {
  if (!isFinite(num)) return "--";
  if (num >= 100) return num.toFixed(2);
  if (num >= 1) return num.toFixed(4);
  return num.toFixed(5);
}

function getTradeUrl(symbol) {
  return `https://www.binance.com/en/futures/${symbol}?ref=${BINANCE_REF_ID}`;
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
    entryLow = mid;
    entryHigh = high;
    t1 = mid;
    t2 = low;
    sl = high * 1.015;
  } else if (oscPosPct >= 92 && biasScore > 0) {
    direction = "breakout";
    setupTitle = "Range Ceiling Breakout";
    prob = Math.min(42, Math.round(18 + Math.max(0, biasScore) * 20));
    entryLow = high * 0.998;
    entryHigh = high * 1.005;
    t1 = high * (1 + Math.max(widthPct, 2.5) / 100);
    t2 = high * (1 + Math.max(widthPct, 4) / 100);
    sl = mid;
  } else {
    direction = "long";
    setupTitle = oscPosPct <= 35 ? "Lower Support Bounce" : "Mid-Box Continuation";
    prob = Math.min(50, Math.round(25 + (100 - oscPosPct) * 0.18 + Math.max(0, biasScore) * 15));
    entryLow = Math.min(low, currentPrice * 0.995);
    entryHigh = Math.max(mid, currentPrice);
    t1 = mid;
    t2 = high;
    sl = low * 0.985;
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

async function generateFromBinance() {
  const inputEl = document.getElementById("tokenInput");
  if (!inputEl) return;
  const raw = inputEl.value.trim().toUpperCase();
  if (!raw) return;
  currentSymbol = raw.endsWith("USDT") ? raw : `${raw}USDT`;
  const statusEl = document.getElementById("statusText");
  if (statusEl) statusEl.textContent = `Fetching ${currentSymbol} data...`;

  const [klines, ticker, premium, oi, taker] = await Promise.all([
    safeFetchJson(`${FAPI_BASE}/fapi/v1/klines?symbol=${currentSymbol}&interval=1h&limit=50`),
    safeFetchJson(`${FAPI_BASE}/fapi/v1/ticker/24hr?symbol=${currentSymbol}`),
    safeFetchJson(`${FAPI_BASE}/fapi/v1/premiumIndex?symbol=${currentSymbol}`),
    safeFetchJson(`${DATA_BASE}/openInterest?symbol=${currentSymbol}`),
    safeFetchJson(`${DATA_BASE}/takerlongshortRatio?symbol=${currentSymbol}&period=1h&limit=1`)
  ]);

  if (!Array.isArray(klines) || klines.length === 0) {
    const errMsg = klines && klines.error ? klines.error : "Empty response";
    if (statusEl) statusEl.textContent = `Failed to load ${currentSymbol} (${errMsg}). Check symbol or network.`;
    return;
  }

  fetchTimestamp = Date.now();
  const lastPrice = ticker && ticker.lastPrice
    ? parseFloat(ticker.lastPrice)
    : parseFloat(klines[klines.length - 1][4]);

  const fundingRate = premium && premium.lastFundingRate ? parseFloat(premium.lastFundingRate) : 0;
  const buySellRatio = Array.isArray(taker) && taker[0] && taker[0].buySellRatio
    ? parseFloat(taker[0].buySellRatio)
    : 1.0;

  const biasScore = Math.max(-1, Math.min(1, (buySellRatio - 1) * 0.8 - fundingRate * 20));

  const badgeEl = document.getElementById("activePairBadge");
  if (badgeEl) badgeEl.textContent = `${currentSymbol} • USDⓈ-M PERP`;
  const priceEl = document.getElementById("hdrPrice");
  if (priceEl) priceEl.textContent = `$${fmt(lastPrice)}`;

  currentLayersData = TIMEFRAMES.map((tf, index) => ({
    index,
    label: tf.label,
    windowHours: tf.windowHours,
    ...computeLayer(klines, tf.bars, lastPrice, biasScore)
  }));

  const cardsContainer = document.getElementById("cardsContainer");
  if (cardsContainer) {
    const tradeUrl = getTradeUrl(currentSymbol);
    cardsContainer.innerHTML = currentLayersData.map(l => {
      const stroke = l.direction === "short" ? "#fda4af" : (l.direction === "breakout" ? "#7dd3fc" : "#6ee7b7");
      return `
        <div class="box-card ${l.direction}" onclick="openDetailTab(${l.index}, 'detail')">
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
            <a class="trade-link" href="${tradeUrl}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation();">⚡ Trade</a>
          </div>
        </div>
      `;
    }).join("");
  }

  updateCountdowns();
  const oiVal = oi && oi.openInterest ? Number(parseFloat(oi.openInterest)).toLocaleString() : "N/A";
  if (statusEl) statusEl.textContent = `Updated ${currentSymbol} | Funding: ${(fundingRate * 100).toFixed(4)}% | Buy/Sell: ${buySellRatio.toFixed(3)} | OI: ${oiVal}`;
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

function renderDataTableHtml() {
  if (!currentLayersData.length) {
    return `<div class="detail-rationale">No layer data loaded yet. Fetch a token first.</div>`;
  }
  const rows = currentLayersData.map(l => `
    <tr onclick="openDetailTab(${l.index}, 'detail')">
      <td><strong>${l.label}</strong></td>
      <td>${l.oscPosPct.toFixed(1)}%</td>
      <td>$${fmt(l.low)} – $${fmt(l.high)}</td>
      <td>Mid: $${fmt(l.mid)}<br><span style="color:var(--text-muted);">Width: ${l.widthPct.toFixed(2)}%</span></td>
      <td><span class="pill ${l.direction}">${l.direction.toUpperCase()} • ~${l.prob}%</span><br><small>${l.setupTitle}</small></td>
      <td>
        Entry: <strong>$${fmt(l.entryLow)}–$${fmt(l.entryHigh)}</strong><br>
        Target: <span class="${l.direction === 'short' ? 'dn' : 'up'}">$${fmt(l.t1)}–$${fmt(l.t2)}</span><br>
        Stop: <span class="sl">$${fmt(l.sl)}</span>
      </td>
    </tr>
  `).join("");

  return `
    <div class="table-wrapper">
      <table>
        <thead>
          <tr>
            <th>Layer / TF</th>
            <th>Osc. Pos</th>
            <th>Range (Low – High)</th>
            <th>Mid &amp; Width</th>
            <th>Prob. Setup</th>
            <th>Entry / Target / SL</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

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

function renderModalContent() {
  const l = currentLayersData[activeLayerIndex] || currentLayersData[0];
  const titleEl = document.getElementById("modalTitle");
  const bodyEl = document.getElementById("modalBody");
  const tradeBtn = document.getElementById("modalTradeBtn");
  if (tradeBtn) tradeBtn.href = getTradeUrl(currentSymbol);

  const tBtnDetail = document.getElementById("tabBtnDetail");
  const tBtnTable = document.getElementById("tabBtnTable");
  const tBtnInfo = document.getElementById("tabBtnInfo");
  const tBtnFund = document.getElementById("tabBtnFund");

  if (tBtnDetail) tBtnDetail.classList.toggle("active", currentModalTab === "detail");
  if (tBtnTable) tBtnTable.classList.toggle("active", currentModalTab === "table");
  if (tBtnInfo) tBtnInfo.classList.toggle("active", currentModalTab === "info");
  if (tBtnFund) tBtnFund.classList.toggle("active", currentModalTab === "fund");

  if (currentModalTab === "table") {
    if (titleEl) titleEl.textContent = `${currentSymbol} — Multi-Layer Data`;
    if (bodyEl) bodyEl.innerHTML = renderDataTableHtml();
    return;
  }

  if (currentModalTab === "info") {
    if (titleEl) titleEl.textContent = "About binfobits & Study Guide";
    if (bodyEl) bodyEl.innerHTML = `
      <div class="detail-rationale">
        <strong>Purpose of This Tool:</strong> <strong>binfobits</strong> is designed solely as a quick discovery tool to identify potential market ranges, multi-layer oscillator zones, and arithmetic probability setups on Binance USDⓈ-M Perpetual contracts.<br/><br/>
        <strong>Study Aid Notice:</strong> Please use these generated trade signals strictly as a <strong>trade signal study aid</strong> and analytical reference—not as financial or investment advice. Always verify chart structure, liquidity, funding, and personal risk tolerance before executing any trade.<br/><br/>
        <strong>AI Integration Support:</strong> Interested in supporting future AI integration and smarter signal analytics for this project? Visit the <button type="button" class="inline-link-btn" onclick="switchModalTab('fund')">Fund</button> tab or inspect all layers in the <button type="button" class="inline-link-btn" onclick="switchModalTab('table')">Data</button> tab.
      </div>
    `;
    return;
  }

  if (currentModalTab === "fund") {
    if (titleEl) titleEl.textContent = "Support & AI Integration Fund";
    if (bodyEl) bodyEl.innerHTML = `
      <div class="detail-rationale" style="background:#0e131d; border-left-color:#6ee7b7;">
        <strong>100% Free &amp; Open Access:</strong> <strong>binfobits</strong> is committed to remaining a completely free, ad-free analytics platform for traders and data enthusiasts worldwide.
      </div>
      <div class="detail-rationale" style="background:#0e131d;">
        <strong>Project Vision &amp; AI Roadmap:</strong> Your contributions directly empower our ongoing research, server infrastructure, real-time WebSocket data feeds, and the development of intelligent <strong>AI Pattern Recognition &amp; Volatility Forecasting Engines</strong>. By supporting binfobits, you help us deliver faster, smarter, and more refined quantitative insights for everyone.
      </div>
      ${renderFundWalletsHtml()}
    `;
    return;
  }

  if (!l) return;
  if (titleEl) titleEl.textContent = `${currentSymbol} — ${l.label} (${l.direction.toUpperCase()})`;
  if (bodyEl) bodyEl.innerHTML = `
    <div class="detail-grid">
      <div class="detail-box"><div class="detail-box-lbl">Entry Zone</div><div class="detail-box-val" style="color:var(--accent-gold);">$${fmt(l.entryLow)} – $${fmt(l.entryHigh)}</div></div>
      <div class="detail-box"><div class="detail-box-lbl">Target Zone</div><div class="detail-box-val" style="color:${l.direction === 'short' ? 'var(--short-text)' : 'var(--long-text)'};">$${fmt(l.t1)} – $${fmt(l.t2)}</div></div>
      <div class="detail-box"><div class="detail-box-lbl">Stop Loss</div><div class="detail-box-val" style="color:var(--sl-text);">$${fmt(l.sl)}</div></div>
      <div class="detail-box"><div class="detail-box-lbl">Win Probability</div><div class="detail-box-val" style="color:var(--prob-text);">~${l.prob}% (${l.setupTitle})</div></div>
      <div class="detail-box"><div class="detail-box-lbl">Oscillator Position</div><div class="detail-box-val">${l.oscPosPct.toFixed(1)}% (Low to High)</div></div>
      <div class="detail-box"><div class="detail-box-lbl">Layer Range</div><div class="detail-box-val">$${fmt(l.low)} – $${fmt(l.high)}</div></div>
    </div>
    <div class="detail-rationale">
      <strong>Setup Rationale:</strong> ${l.rationale}<br/>
      <strong>Invalidation Rule:</strong> ${l.invalidation}
    </div>
  `;
}

function switchModalTab(tabName) {
  currentModalTab = tabName;
  renderModalContent();
  const overlay = document.getElementById("detailModal");
  if (overlay) overlay.scrollTop = 0;
}

function openDetailTab(index, tabName = "detail") {
  activeLayerIndex = index;
  currentModalTab = tabName;
  renderModalContent();
  const overlay = document.getElementById("detailModal");
  if (overlay) {
    overlay.classList.add("active");
    overlay.scrollTop = 0;
  }
}

function openStandaloneTab(tabName) {
  if (tabName === 'table') location.href = 'data.html';
  else if (tabName === 'info') location.href = 'info.html';
  else if (tabName === 'fund') location.href = 'fund.html';
}

function closeDetailTab() {
  const overlay = document.getElementById("detailModal");
  if (overlay) overlay.classList.remove("active");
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

document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDetailTab(); });

if (document.getElementById("cardsContainer")) {
  generateFromBinance();
}
