/**
 * Chart indicator calculations for trading view
 * All functions accept OHLCV candle arrays and return series data
 */

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface LinePoint {
  time: number;
  value: number;
}

export interface HistogramPoint {
  time: number;
  value: number;
  color?: string;
}

/* ─── Moving Averages ─── */

export function calcMA(data: Candle[], period: number): LinePoint[] {
  const result: LinePoint[] = [];
  for (let i = period - 1; i < data.length; i++) {
    let sum = 0;
    for (let j = 0; j < period; j++) sum += data[i - j].close;
    result.push({ time: data[i].time, value: sum / period });
  }
  return result;
}

export function calcEMA(data: Candle[], period: number): LinePoint[] {
  if (data.length === 0) return [];
  const k = 2 / (period + 1);
  const result: LinePoint[] = [];
  // Seed with SMA
  let sum = 0;
  for (let i = 0; i < Math.min(period, data.length); i++) sum += data[i].close;
  let ema = sum / Math.min(period, data.length);
  result.push({ time: data[Math.min(period - 1, data.length - 1)].time, value: ema });
  for (let i = period; i < data.length; i++) {
    ema = data[i].close * k + ema * (1 - k);
    result.push({ time: data[i].time, value: ema });
  }
  return result;
}

/* ─── Bollinger Bands ─── */

export interface BollingerResult {
  mid: LinePoint[];
  upper: LinePoint[];
  lower: LinePoint[];
}

export function calcBOLL(data: Candle[], period = 20, mult = 2): BollingerResult {
  const mid: LinePoint[] = [];
  const upper: LinePoint[] = [];
  const lower: LinePoint[] = [];
  for (let i = period - 1; i < data.length; i++) {
    let sum = 0;
    for (let j = 0; j < period; j++) sum += data[i - j].close;
    const ma = sum / period;
    let sqSum = 0;
    for (let j = 0; j < period; j++) sqSum += (data[i - j].close - ma) ** 2;
    const std = Math.sqrt(sqSum / period);
    mid.push({ time: data[i].time, value: ma });
    upper.push({ time: data[i].time, value: ma + mult * std });
    lower.push({ time: data[i].time, value: ma - mult * std });
  }
  return { mid, upper, lower };
}

/* ─── MACD ─── */

export interface MACDResult {
  dif: LinePoint[];
  dea: LinePoint[];
  histogram: HistogramPoint[];
}

function emaArray(arr: number[], period: number): number[] {
  if (arr.length === 0) return [];
  const k = 2 / (period + 1);
  const result: number[] = new Array(arr.length).fill(NaN);

  if (arr.length < period) return result;

  // Seed: SMA of the first `period` values
  let sum = 0;
  for (let i = 0; i < period; i++) sum += arr[i];
  let ema = sum / period;
  result[period - 1] = ema;

  // EMA from period onward
  for (let i = period; i < arr.length; i++) {
    ema = arr[i] * k + ema * (1 - k);
    result[i] = ema;
  }
  return result;
}

export function calcMACD(data: Candle[], fast = 12, slow = 26, signal = 9): MACDResult {
  const closes = data.map((d) => d.close);
  const emaFast = emaArray(closes, fast);
  const emaSlow = emaArray(closes, slow);

  // DIF = EMA_fast - EMA_slow (only valid from index slow-1 onward)
  const difArr: number[] = new Array(closes.length).fill(NaN);
  for (let i = slow - 1; i < closes.length; i++) {
    if (!isNaN(emaFast[i]) && !isNaN(emaSlow[i])) {
      difArr[i] = emaFast[i] - emaSlow[i];
    }
  }

  // DEA = EMA(DIF, signal) — need to compute EMA only on the valid portion of difArr
  // Extract non-NaN DIF values and compute EMA on them, then map back
  const validStart = slow - 1;
  const validDif = difArr.slice(validStart).filter((v) => !isNaN(v));
  const deaValid = emaArray(validDif, signal);
  const deaArr: number[] = new Array(closes.length).fill(NaN);
  let vi = 0;
  for (let i = validStart; i < closes.length; i++) {
    if (!isNaN(difArr[i])) {
      deaArr[i] = deaValid[vi];
      vi++;
    }
  }

  const dif: LinePoint[] = [];
  const dea: LinePoint[] = [];
  const histogram: HistogramPoint[] = [];

  for (let i = 0; i < data.length; i++) {
    if (isNaN(difArr[i]) || isNaN(deaArr[i])) continue;
    const t = data[i].time;
    const d = difArr[i];
    const de = deaArr[i];
    const h = d - de;
    dif.push({ time: t, value: d });
    dea.push({ time: t, value: de });
    histogram.push({
      time: t,
      value: h,
      color: h >= 0 ? 'rgba(14,203,129,0.7)' : 'rgba(246,70,93,0.7)',
    });
  }

  return { dif, dea, histogram };
}

/* ─── RSI ─── */

export function calcRSI(data: Candle[], period = 14): LinePoint[] {
  if (data.length < period + 1) return [];
  const result: LinePoint[] = [];
  let avgGain = 0;
  let avgLoss = 0;

  // Initial averages
  for (let i = 1; i <= period; i++) {
    const change = data[i].close - data[i - 1].close;
    if (change > 0) avgGain += change;
    else avgLoss += Math.abs(change);
  }
  avgGain /= period;
  avgLoss /= period;

  const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  result.push({ time: data[period].time, value: 100 - 100 / (1 + rs) });

  for (let i = period + 1; i < data.length; i++) {
    const change = data[i].close - data[i - 1].close;
    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? Math.abs(change) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    const rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    result.push({ time: data[i].time, value: rsi });
  }
  return result;
}

/* ─── KDJ ─── */

export interface KDJResult {
  k: LinePoint[];
  d: LinePoint[];
  j: LinePoint[];
}

export function calcKDJ(data: Candle[], period = 9, kSmooth = 3, dSmooth = 3): KDJResult {
  if (data.length < period) return { k: [], d: [], j: [] };

  const k: LinePoint[] = [];
  const d: LinePoint[] = [];
  const j: LinePoint[] = [];

  let prevK = 50;
  let prevD = 50;

  for (let i = period - 1; i < data.length; i++) {
    let high = -Infinity;
    let low = Infinity;
    for (let p = 0; p < period; p++) {
      high = Math.max(high, data[i - p].high);
      low = Math.min(low, data[i - p].low);
    }
    const rsv = high === low ? 50 : ((data[i].close - low) / (high - low)) * 100;
    const kVal = (prevK * (kSmooth - 1) + rsv) / kSmooth;
    const dVal = (prevD * (dSmooth - 1) + kVal) / dSmooth;
    const jVal = 3 * kVal - 2 * dVal;

    k.push({ time: data[i].time, value: kVal });
    d.push({ time: data[i].time, value: dVal });
    j.push({ time: data[i].time, value: jVal });

    prevK = kVal;
    prevD = dVal;
  }

  return { k, d, j };
}

/* ─── Volume ─── */

export function calcVolume(data: Candle[]): HistogramPoint[] {
  return data.map((d) => ({
    time: d.time,
    value: d.volume,
    color: d.close >= d.open ? 'rgba(14,203,129,0.5)' : 'rgba(246,70,93,0.5)',
  }));
}

/* ─── Volume MA ─── */

export function calcVolumeMA(data: Candle[], period: number): LinePoint[] {
  const result: LinePoint[] = [];
  for (let i = period - 1; i < data.length; i++) {
    let sum = 0;
    for (let j = 0; j < period; j++) sum += data[i - j].volume;
    result.push({ time: data[i].time, value: sum / period });
  }
  return result;
}
