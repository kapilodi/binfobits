// binfobits Strategy Calculation Engine (v34)
const ENGINE_TIMEFRAMES = ["1h", "2h", "4h", "6h", "8h", "12h", "24h", "48h"];
const ENGINE_WINDOW_HOURS = { "1h": 1, "2h": 2, "4h": 4, "6h": 6, "8h": 8, "12h": 12, "24h": 24, "48h": 48 };

function computeBoxLayersFromKlines(cleanSymbol, rawKlines, isFallback = false) {
  const lastPrice = parseFloat(rawKlines[rawKlines.length - 1][4]);
  const layers = [];

  ENGINE_TIMEFRAMES.forEach((tf, idx) => {
    const windowHours = ENGINE_WINDOW_HOURS[tf] || 1;
    const slice = rawKlines.slice(-Math.min(windowHours, rawKlines.length));
    const highs = slice.map(k => parseFloat(k[2]));
    const lows = slice.map(k => parseFloat(k[3]));

    const high = Math.max(...highs);
    const low = Math.min(...lows);
    const mid = (high + low) / 2;
    const widthPct = ((high - low) / (low || 1)) * 100;
    const rangeSpan = (high - low) > 0 ? (high - low) : Math.max(lastPrice * 0.01, 0.000001);
    const oscPosPct = Math.max(0, Math.min(100, ((lastPrice - low) / rangeSpan) * 100));

    let direction = "long";
    if (oscPosPct > 70) direction = "short";
    else if (oscPosPct >= 35 && oscPosPct <= 70) direction = "breakout";

    const prob = Math.min(92, 65 + (idx * 3));

    let entryLow, entryHigh, t1, t2, sl;
    if (direction === "short") {
      entryLow = high - (rangeSpan * 0.15);
      entryHigh = high - (rangeSpan * 0.05);
      t1 = mid;
      t2 = low + (rangeSpan * 0.05);
      sl = high + (rangeSpan * 0.05);
    } else if (direction === "breakout") {
      entryLow = mid - (rangeSpan * 0.04);
      entryHigh = mid + (rangeSpan * 0.04);
      t1 = high - (rangeSpan * 0.05);
      t2 = high + (rangeSpan * 0.06);
      sl = low - (rangeSpan * 0.04);
    } else {
      entryLow = low + (rangeSpan * 0.05);
      entryHigh = low + (rangeSpan * 0.15);
      t1 = mid;
      t2 = high - (rangeSpan * 0.05);
      sl = low - (rangeSpan * 0.05);
    }

    layers.push({
      index: idx,
      tf,
      label: `${tf} Box`,
      high,
      low,
      mid,
      widthPct,
      oscPosPct,
      direction,
      prob,
      setupTitle: `${tf.toUpperCase()} Box Range Oscillating`,
      entryLow,
      entryHigh,
      t1,
      t2,
      sl
    });
  });

  return {
    symbol: cleanSymbol,
    lastPrice,
    layers,
    isFallback
  };
}
