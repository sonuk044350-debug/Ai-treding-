import type {
  Candle,
  MarketSnapshot,
  SMCZone,
  StructureEvent,
  Timeframe,
} from '../src/types/tradex.ts';

const YAHOO_SYMBOL_MAP: Record<string, string> = {
  XAUUSD: 'GC=F',
  USOIL: 'CL=F',
  EURUSD: 'EURUSD=X',
  GBPUSD: 'GBPUSD=X',
  USDJPY: 'USDJPY=X',
  SPX500: '^GSPC',
  NAS100: '^IXIC',
  NIFTY50: '^NSEI',
  NVDA: 'NVDA',
  'RELIANCE.NS': 'RELIANCE.NS',
};

const BINANCE_SYMBOLS = new Set(['BTCUSDT', 'ETHUSDT', 'SOLUSDT']);

const BINANCE_INTERVAL_MAP: Record<Timeframe, string> = {
  '1m': '1m',
  '5m': '5m',
  '15m': '15m',
  '1h': '1h',
  '4h': '4h',
  '1d': '1d',
  '1w': '1w',
};

const YAHOO_INTERVAL_MAP: Record<Timeframe, { interval: string; range: string }> = {
  '1m': { interval: '1m', range: '1d' },
  '5m': { interval: '5m', range: '5d' },
  '15m': { interval: '15m', range: '5d' },
  '1h': { interval: '60m', range: '1mo' },
  '4h': { interval: '60m', range: '3mo' },
  '1d': { interval: '1d', range: '6mo' },
  '1w': { interval: '1wk', range: '2y' },
};

async function fetchBinanceCandles(symbol: string, timeframe: Timeframe): Promise<Candle[]> {
  const interval = BINANCE_INTERVAL_MAP[timeframe];
  const endpoints = [
    `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=180`,
    `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=180`,
  ];

  let lastError: unknown;
  for (const url of endpoints) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(6500) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = (await res.json()) as Array<[number, string, string, string, string, string]>;
      if (!Array.isArray(rows) || rows.length === 0) throw new Error('Empty klines');
      return rows.map((r) => ({
        time: Math.floor(r[0] / 1000),
        open: Number(r[1]),
        high: Number(r[2]),
        low: Number(r[3]),
        close: Number(r[4]),
        volume: Number(r[5]),
      }));
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Failed to fetch Binance market data');
}

function aggregateFourHour(candles: Candle[]): Candle[] {
  const out: Candle[] = [];
  for (let i = 0; i < candles.length; i += 4) {
    const slice = candles.slice(i, i + 4);
    if (slice.length === 0) continue;
    out.push({
      time: slice[0].time,
      open: slice[0].open,
      high: Math.max(...slice.map((c) => c.high)),
      low: Math.min(...slice.map((c) => c.low)),
      close: slice[slice.length - 1].close,
      volume: slice.reduce((acc, c) => acc + c.volume, 0),
    });
  }
  return out;
}

async function fetchYahooCandles(symbol: string, timeframe: Timeframe): Promise<{ candles: Candle[]; source: string }> {
  const yahooTicker = YAHOO_SYMBOL_MAP[symbol] ?? (symbol === 'BTCUSDT' ? 'BTC-USD' : symbol === 'ETHUSDT' ? 'ETH-USD' : symbol === 'SOLUSDT' ? 'SOL-USD' : symbol);
  const cfg = YAHOO_INTERVAL_MAP[timeframe];
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooTicker)}?interval=${cfg.interval}&range=${cfg.range}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) {
    throw new Error(`Yahoo Finance returned HTTP ${res.status} for ${yahooTicker}`);
  }
  const data = (await res.json()) as {
    chart?: {
      result?: Array<{
        timestamp?: number[];
        indicators?: {
          quote?: Array<{
            open?: Array<number | null>;
            high?: Array<number | null>;
            low?: Array<number | null>;
            close?: Array<number | null>;
            volume?: Array<number | null>;
          }>;
        };
      }>;
      error?: { description?: string };
    };
  };

  const result = data.chart?.result?.[0];
  if (!result || !result.timestamp || !result.indicators?.quote?.[0]) {
    throw new Error(data.chart?.error?.description || `No market chart data for ${symbol}`);
  }

  const ts = result.timestamp;
  const q = result.indicators.quote[0];
  const candles: Candle[] = [];
  for (let i = 0; i < ts.length; i++) {
    const o = q.open?.[i];
    const h = q.high?.[i];
    const l = q.low?.[i];
    const c = q.close?.[i];
    const v = q.volume?.[i] ?? 0;
    if (o != null && h != null && l != null && c != null && Number.isFinite(c)) {
      candles.push({
        time: ts[i],
        open: o,
        high: h,
        low: l,
        close: c,
        volume: Number.isFinite(v) ? v : 0,
      });
    }
  }

  const normalized = timeframe === '4h' ? aggregateFourHour(candles) : candles;
  return { candles: normalized.slice(-180), source: `Yahoo Finance (${yahooTicker})` };
}

function calculateEMA(values: number[], period: number): number[] {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  const ema: number[] = [values[0]];
  for (let i = 1; i < values.length; i++) {
    ema.push(values[i] * k + ema[i - 1] * (1 - k));
  }
  return ema;
}

function calculateRSI(closes: number[], period = 14): number {
  if (closes.length <= period) return 50;
  let gains = 0;
  let losses = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  if (losses === 0) return 100;
  const rs = gains / losses;
  return Number((100 - 100 / (1 + rs)).toFixed(2));
}

function calculateATR(candles: Candle[], period = 14): number {
  if (candles.length < 2) return 0;
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const curr = candles[i];
    const prev = candles[i - 1];
    const tr = Math.max(
      curr.high - curr.low,
      Math.abs(curr.high - prev.close),
      Math.abs(curr.low - prev.close),
    );
    trs.push(tr);
  }
  const recent = trs.slice(-period);
  return recent.reduce((a, b) => a + b, 0) / recent.length;
}

function detectSMCAndICT(candles: Candle[]): {
  smcZones: SMCZone[];
  structureEvents: StructureEvent[];
  liquiditySummary: string;
} {
  const smcZones: SMCZone[] = [];
  const structureEvents: StructureEvent[] = [];
  if (candles.length < 15) {
    return { smcZones, structureEvents, liquiditySummary: 'Insufficient candles for structural mapping.' };
  }

  const lastTime = candles[candles.length - 1].time;
  const swingHighs: Array<{ idx: number; price: number; time: number }> = [];
  const swingLows: Array<{ idx: number; price: number; time: number }> = [];

  for (let i = 3; i < candles.length - 3; i++) {
    const c = candles[i];
    const isHigh =
      c.high > candles[i - 1].high &&
      c.high > candles[i - 2].high &&
      c.high > candles[i + 1].high &&
      c.high > candles[i + 2].high;
    const isLow =
      c.low < candles[i - 1].low &&
      c.low < candles[i - 2].low &&
      c.low < candles[i + 1].low &&
      c.low < candles[i + 2].low;
    if (isHigh) swingHighs.push({ idx: i, price: c.high, time: c.time });
    if (isLow) swingLows.push({ idx: i, price: c.low, time: c.time });
  }

  // Detect Fair Value Gaps (3-candle imbalances) in recent 60 candles
  const startFvg = Math.max(2, candles.length - 65);
  for (let i = startFvg; i < candles.length; i++) {
    const c0 = candles[i - 2];
    const c2 = candles[i];
    if (c2.low > c0.high) {
      // Bullish FVG
      smcZones.push({
        id: `fvg-b-${i}`,
        type: 'BULL_FVG',
        top: c2.low,
        bottom: c0.high,
        startTime: candles[i - 1].time,
        endTime: lastTime,
        label: 'Bullish FVG',
      });
    } else if (c2.high < c0.low) {
      // Bearish FVG
      smcZones.push({
        id: `fvg-s-${i}`,
        type: 'BEAR_FVG',
        top: c0.low,
        bottom: c2.high,
        startTime: candles[i - 1].time,
        endTime: lastTime,
        label: 'Bearish FVG',
      });
    }
  }

  // Detect last significant Bullish & Bearish Order Blocks
  for (let i = candles.length - 5; i >= Math.max(5, candles.length - 70); i--) {
    const c = candles[i];
    const next = candles[i + 1];
    const next2 = candles[i + 2];
    if (c.close < c.open && next.close > next.open && next2.close > c.high) {
      smcZones.push({
        id: `ob-b-${i}`,
        type: 'BULL_OB',
        top: c.high,
        bottom: c.low,
        startTime: c.time,
        endTime: lastTime,
        label: 'Bullish OB',
      });
      break;
    }
  }
  for (let i = candles.length - 5; i >= Math.max(5, candles.length - 70); i--) {
    const c = candles[i];
    const next = candles[i + 1];
    const next2 = candles[i + 2];
    if (c.close > c.open && next.close < next.open && next2.close < c.low) {
      smcZones.push({
        id: `ob-s-${i}`,
        type: 'BEAR_OB',
        top: c.high,
        bottom: c.low,
        startTime: c.time,
        endTime: lastTime,
        label: 'Bearish OB',
      });
      break;
    }
  }

  // Liquidity Pools (BSL & SSL)
  const topHigh = swingHighs.slice(-3).sort((a, b) => b.price - a.price)[0];
  const botLow = swingLows.slice(-3).sort((a, b) => a.price - b.price)[0];
  if (topHigh) {
    smcZones.push({
      id: 'bsl-main',
      type: 'BSL',
      top: topHigh.price,
      bottom: topHigh.price,
      startTime: topHigh.time,
      endTime: lastTime,
      label: 'BSL Liquidity',
    });
  }
  if (botLow) {
    smcZones.push({
      id: 'ssl-main',
      type: 'SSL',
      top: botLow.price,
      bottom: botLow.price,
      startTime: botLow.time,
      endTime: lastTime,
      label: 'SSL Liquidity',
    });
  }

  // Recent BOS / CHoCH markers
  if (swingHighs.length >= 2) {
    const prevH = swingHighs[swingHighs.length - 2];
    const currH = swingHighs[swingHighs.length - 1];
    const lastClose = candles[candles.length - 1].close;
    if (lastClose > currH.price) {
      structureEvents.push({ time: lastTime, price: currH.price, type: 'BOS_UP' });
    } else if (currH.price > prevH.price) {
      structureEvents.push({ time: currH.time, price: currH.price, type: 'BOS_UP' });
    }
  }
  if (swingLows.length >= 2) {
    const prevL = swingLows[swingLows.length - 2];
    const currL = swingLows[swingLows.length - 1];
    const lastClose = candles[candles.length - 1].close;
    if (lastClose < currL.price) {
      structureEvents.push({ time: lastTime, price: currL.price, type: 'CHOCH_DOWN' });
    } else if (currL.price < prevL.price) {
      structureEvents.push({ time: currL.time, price: currL.price, type: 'BOS_DOWN' });
    }
  }

  const trimmedZones = smcZones.slice(-8);
  const bslText = topHigh ? `BSL at ${topHigh.price.toFixed(4)}` : 'BSL pending';
  const sslText = botLow ? `SSL at ${botLow.price.toFixed(4)}` : 'SSL pending';
  const fvgCount = trimmedZones.filter((z) => z.type.includes('FVG')).length;
  return {
    smcZones: trimmedZones,
    structureEvents,
    liquiditySummary: `${bslText} | ${sslText} | ${fvgCount} active recent FVGs`,
  };
}

export async function getMarketSnapshot(symbol: string, timeframe: Timeframe): Promise<MarketSnapshot> {
  let candles: Candle[] = [];
  let source = '';

  if (BINANCE_SYMBOLS.has(symbol)) {
    try {
      candles = await fetchBinanceCandles(symbol, timeframe);
      source = 'Binance Spot Live';
    } catch {
      const yahoo = await fetchYahooCandles(symbol, timeframe);
      candles = yahoo.candles;
      source = yahoo.source;
    }
  } else {
    const yahoo = await fetchYahooCandles(symbol, timeframe);
    candles = yahoo.candles;
    source = yahoo.source;
  }

  if (candles.length < 5) {
    throw new Error(`Insufficient market candles returned for ${symbol} (${timeframe})`);
  }

  const closes = candles.map((c) => c.close);
  const last = candles[candles.length - 1];
  const prev = candles[Math.max(0, candles.length - 25)];
  const ema20Arr = calculateEMA(closes, 20);
  const ema50Arr = calculateEMA(closes, 50);
  const ema200Arr = calculateEMA(closes, Math.min(200, closes.length));

  const ema20 = ema20Arr[ema20Arr.length - 1];
  const ema50 = ema50Arr[ema50Arr.length - 1];
  const ema200 = ema200Arr[ema200Arr.length - 1];
  const rsi14 = calculateRSI(closes, 14);
  const atr14 = calculateATR(candles, 14);
  const volatilityPct = last.close > 0 ? Number(((atr14 / last.close) * 100).toFixed(3)) : 0;

  const recent24 = candles.slice(-24);
  const high24 = Math.max(...recent24.map((c) => c.high));
  const low24 = Math.min(...recent24.map((c) => c.low));
  const changePct = prev.close > 0 ? Number((((last.close - prev.close) / prev.close) * 100).toFixed(2)) : 0;

  const trendBias: 'BULLISH' | 'BEARISH' | 'RANGING' =
    last.close > ema20 && ema20 > ema50
      ? 'BULLISH'
      : last.close < ema20 && ema20 < ema50
        ? 'BEARISH'
        : 'RANGING';

  const { smcZones, structureEvents, liquiditySummary } = detectSMCAndICT(candles);

  return {
    symbol,
    timeframe,
    source,
    lastUpdated: new Date().toISOString(),
    price: last.close,
    changePct,
    high24,
    low24,
    rsi14,
    ema20,
    ema50,
    ema200,
    atr14,
    volatilityPct,
    trendBias,
    liquiditySummary,
    candles,
    smcZones,
    structureEvents,
  };
}
