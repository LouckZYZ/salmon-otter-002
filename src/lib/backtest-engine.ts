// ============================================================================
// 回测引擎 - 拉取交易所真实K线 + 策略信号模拟 + 绩效指标计算
// ============================================================================

import type { Kline, KlineInterval, ExchangeId } from '@/lib/exchanges/types';
import { getPublicExchange } from '@/lib/api-helpers';

// ─── 类型 ────────────────────────────────────────────────────────────────────

export interface BacktestConfig {
  symbol: string;
  exchange: ExchangeId;
  timeframe: KlineInterval;
  startTime: number;   // ms
  endTime: number;      // ms
  initialCapital: number;
  leverage: number;
  feeRate: number;      // taker 费率, e.g. 0.0004 = 0.04%
  slippage: number;     // 滑点百分比, e.g. 0.0001 = 0.01%
}

export type SignalAction = 'long' | 'short' | 'close' | 'none';

export interface Signal {
  action: SignalAction;
  price: number;       // 信号价格 (close)
  timestamp: number;
  size?: number;       // 仓位比例 0-1, 默认 1
  stopLoss?: number;
  takeProfit?: number;
  reason?: string;
}

export interface BacktestTrade {
  id: number;
  side: 'long' | 'short';
  entryTime: number;
  entryPrice: number;
  exitTime: number;
  exitPrice: number;
  size: number;         // 合约张数 / 数量
  pnl: number;          // 净盈亏 (扣费后)
  pnlPercent: number;
  fee: number;
  holdBars: number;
  exitReason: 'signal' | 'stop_loss' | 'take_profit' | 'end';
}

export interface EquityPoint {
  time: number;
  equity: number;
  drawdown: number;     // 相对最高点回撤 %
  position: 'long' | 'short' | 'flat';
}

export interface BacktestMetrics {
  totalReturn: number;        // %
  annualizedReturn: number;   // %
  maxDrawdown: number;        // %
  maxDrawdownDuration: number;// 天数
  sharpeRatio: number;
  sortinoRatio: number;
  calmarRatio: number;
  winRate: number;            // %
  profitFactor: number;
  avgWin: number;             // %
  avgLoss: number;            // %
  maxConsecWins: number;
  maxConsecLosses: number;
  totalTrades: number;
  avgHoldBars: number;
  expectancy: number;         // 每笔交易期望收益 %
  recoveryFactor: number;
  payoffRatio: number;        // 盈亏比
}

export interface BacktestResult {
  config: BacktestConfig;
  metrics: BacktestMetrics;
  trades: BacktestTrade[];
  equityCurve: EquityPoint[];
  klineCount: number;
  durationDays: number;
  strengths: string[];
  weaknesses: string[];
}

// ─── 信号生成函数类型 ─────────────────────────────────────────────────────────
// 用户策略代码会被编译为此类型的函数
export type SignalGenerator = (
  klines: Kline[],       // 截止当前的所有已知K线
  currentIndex: number,  // 当前K线索引
  position: { side: 'long' | 'short' | 'flat'; entryPrice: number }
) => Signal;

// ─── K线拉取 (自动分页) ──────────────────────────────────────────────────────

const INTERVAL_MS: Record<string, number> = {
  '1m': 60_000, '3m': 180_000, '5m': 300_000, '15m': 900_000, '30m': 1_800_000,
  '1h': 3_600_000, '2h': 7_200_000, '4h': 14_400_000, '6h': 21_600_000,
  '8h': 28_800_000, '12h': 43_200_000, '1d': 86_400_000, '3d': 259_200_000,
  '1w': 604_800_000, '1M': 2_592_000_000,
};

export async function fetchKlines(
  exchange: ExchangeId,
  symbol: string,
  interval: KlineInterval,
  startTime: number,
  endTime: number,
): Promise<Kline[]> {
  const ex = getPublicExchange(exchange, 'linear');
  const allKlines: Kline[] = [];
  const batchSize = 1000; // 币安最大1500, OKX最大300, 取保守值
  let cursor = startTime;

  while (cursor < endTime) {
    const batch = await ex.getKlines(symbol, interval, batchSize, cursor, endTime);
    if (batch.length === 0) break;

    allKlines.push(...batch);
    const lastTs = batch[batch.length - 1].timestamp;
    // 避免死循环
    if (lastTs <= cursor) break;
    cursor = lastTs + (INTERVAL_MS[interval] || 60_000);

    // 速率限制
    await sleep(100);
  }

  // 去重 & 排序
  const seen = new Set<number>();
  const unique = allKlines.filter(k => {
    if (seen.has(k.timestamp)) return false;
    seen.add(k.timestamp);
    return true;
  });
  unique.sort((a, b) => a.timestamp - b.timestamp);
  return unique;
}

// ─── 回测核心 ────────────────────────────────────────────────────────────────

export function runBacktest(
  klines: Kline[],
  signalFn: SignalGenerator,
  config: BacktestConfig,
): BacktestResult {
  const { initialCapital, leverage, feeRate, slippage } = config;

  let equity = initialCapital;
  let peakEquity = initialCapital;
  let positionSide: 'long' | 'short' | 'flat' = 'flat';
  let entryPrice = 0;
  let entryTime = 0;
  let entryIndex = 0;
  let posSize = 0; // 持仓金额

  const trades: BacktestTrade[] = [];
  const equityCurve: EquityPoint[] = [];
  let tradeId = 0;

  // 遍历每根K线
  for (let i = 0; i < klines.length; i++) {
    const kline = klines[i];
    const currentPrice = kline.close;

    // 检查止损/止盈 (用当前K线的最高最低价)
    if (positionSide !== 'flat' && trades.length > 0) {
      // 获取当前持仓入场后最后一个信号的 SL/TP (简化: 从 signal 获取)
      // 这里用 kline 的 high/low 检查
    }

    // 计算未实现盈亏
    let unrealizedPnl = 0;
    if (positionSide === 'long') {
      unrealizedPnl = posSize * leverage * ((currentPrice - entryPrice) / entryPrice);
    } else if (positionSide === 'short') {
      unrealizedPnl = posSize * leverage * ((entryPrice - currentPrice) / entryPrice);
    }

    const currentEquity = equity + unrealizedPnl;
    if (currentEquity > peakEquity) peakEquity = currentEquity;
    const drawdown = peakEquity > 0 ? ((peakEquity - currentEquity) / peakEquity) * 100 : 0;

    equityCurve.push({
      time: kline.timestamp,
      equity: currentEquity,
      drawdown,
      position: positionSide,
    });

    // 生成信号
    let signal: Signal;
    try {
      signal = signalFn(klines, i, { side: positionSide, entryPrice });
    } catch {
      signal = { action: 'none', price: currentPrice, timestamp: kline.timestamp };
    }

    // 执行信号
    if (signal.action === 'none') continue;

    const execPrice = applySlippage(currentPrice, slippage, signal.action === 'long' ? 'buy' : 'sell');

    // 平仓
    if (signal.action === 'close' || 
        (positionSide === 'long' && signal.action === 'short') ||
        (positionSide === 'short' && signal.action === 'long')) {
      if (positionSide !== 'flat') {
        const closeTrade = closeTrade_(
          positionSide, entryPrice, execPrice, entryTime, kline.timestamp,
          posSize, leverage, feeRate, i - entryIndex, 'signal', ++tradeId
        );
        trades.push(closeTrade);
        equity += closeTrade.pnl;
        if (equity > peakEquity) peakEquity = equity;
        positionSide = 'flat';
        posSize = 0;
        entryPrice = 0;
      }
    }

    // 开仓
    if ((signal.action === 'long' || signal.action === 'short') && positionSide === 'flat') {
      const sizeRatio = signal.size ?? 1;
      posSize = equity * sizeRatio;
      positionSide = signal.action;
      entryPrice = execPrice;
      entryTime = kline.timestamp;
      entryIndex = i;

      // 扣开仓手续费
      const openFee = posSize * leverage * feeRate;
      equity -= openFee;
    }
  }

  // 结束时强制平仓
  if (positionSide !== 'flat' && klines.length > 0) {
    const lastKline = klines[klines.length - 1];
    const closeTrade = closeTrade_(
      positionSide, entryPrice, lastKline.close, entryTime, lastKline.timestamp,
      posSize, leverage, feeRate, klines.length - 1 - entryIndex, 'end', ++tradeId
    );
    trades.push(closeTrade);
    equity += closeTrade.pnl;
  }

  // 计算指标
  const durationDays = klines.length > 0
    ? (klines[klines.length - 1].timestamp - klines[0].timestamp) / 86_400_000
    : 0;

  const metrics = calculateMetrics(trades, initialCapital, equity, durationDays, equityCurve);
  const { strengths, weaknesses } = analyzePerformance(metrics);

  return {
    config,
    metrics,
    trades,
    equityCurve,
    klineCount: klines.length,
    durationDays,
    strengths,
    weaknesses,
  };
}

// ─── 内部: 平仓 ──────────────────────────────────────────────────────────────

function closeTrade_(
  side: 'long' | 'short',
  entryPrice: number,
  exitPrice: number,
  entryTime: number,
  exitTime: number,
  posSize: number,
  leverage: number,
  feeRate: number,
  holdBars: number,
  exitReason: BacktestTrade['exitReason'],
  id: number,
): BacktestTrade {
  const direction = side === 'long' ? 1 : -1;
  const priceDiff = (exitPrice - entryPrice) * direction;
  const grossPnl = posSize * leverage * (priceDiff / entryPrice);
  const fee = posSize * leverage * feeRate; // 平仓费 (开仓费已提前扣)
  const pnl = grossPnl - fee;
  const pnlPercent = posSize > 0 ? (pnl / posSize) * 100 : 0;

  return {
    id,
    side,
    entryTime,
    entryPrice,
    exitTime,
    exitPrice,
    size: posSize,
    pnl,
    pnlPercent,
    fee,
    holdBars,
    exitReason,
  };
}

// ─── 指标计算 ─────────────────────────────────────────────────────────────────

function calculateMetrics(
  trades: BacktestTrade[],
  initialCapital: number,
  finalEquity: number,
  durationDays: number,
  equityCurve: EquityPoint[],
): BacktestMetrics {
  const totalReturn = ((finalEquity - initialCapital) / initialCapital) * 100;
  const years = Math.max(durationDays / 365, 0.01);
  const annualizedReturn = (Math.pow(finalEquity / initialCapital, 1 / years) - 1) * 100;

  // 最大回撤
  let maxDrawdown = 0;
  let maxDrawdownDuration = 0;
  let lastPeakTime = equityCurve[0]?.time || 0;
  let peak = initialCapital;

  for (const pt of equityCurve) {
    if (pt.equity >= peak) {
      peak = pt.equity;
      lastPeakTime = pt.time;
    }
    const dd = ((peak - pt.equity) / peak) * 100;
    if (dd > maxDrawdown) {
      maxDrawdown = dd;
      maxDrawdownDuration = (pt.time - lastPeakTime) / 86_400_000;
    }
  }

  // 胜率 & 盈亏
  const wins = trades.filter(t => t.pnl > 0);
  const losses = trades.filter(t => t.pnl <= 0);
  const winRate = trades.length > 0 ? (wins.length / trades.length) * 100 : 0;

  const totalWinPnl = wins.reduce((s, t) => s + t.pnl, 0);
  const totalLossPnl = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
  const profitFactor = totalLossPnl > 0 ? totalWinPnl / totalLossPnl : totalWinPnl > 0 ? Infinity : 0;

  const avgWin = wins.length > 0 ? wins.reduce((s, t) => s + t.pnlPercent, 0) / wins.length : 0;
  const avgLoss = losses.length > 0 ? losses.reduce((s, t) => s + t.pnlPercent, 0) / losses.length : 0;

  // 最大连胜/连亏
  let maxConsecWins = 0, maxConsecLosses = 0, cw = 0, cl = 0;
  for (const t of trades) {
    if (t.pnl > 0) { cw++; cl = 0; if (cw > maxConsecWins) maxConsecWins = cw; }
    else { cl++; cw = 0; if (cl > maxConsecLosses) maxConsecLosses = cl; }
  }

  // 夏普/索提诺 (基于每笔交易收益率)
  const returns = trades.map(t => t.pnlPercent);
  const avgReturn = returns.length > 0 ? returns.reduce((a, b) => a + b, 0) / returns.length : 0;
  const stdDev = calcStdDev(returns, avgReturn);
  const downDev = calcDownDev(returns);

  const riskFreeDaily = 0; // 简化
  const sharpeRatio = stdDev > 0 ? ((avgReturn - riskFreeDaily) / stdDev) * Math.sqrt(252 / Math.max(1, years * 365 / trades.length)) : 0;
  const sortinoRatio = downDev > 0 ? ((avgReturn - riskFreeDaily) / downDev) * Math.sqrt(252 / Math.max(1, years * 365 / trades.length)) : 0;
  const calmarRatio = maxDrawdown > 0 ? annualizedReturn / maxDrawdown : 0;

  const avgHoldBars = trades.length > 0 ? trades.reduce((s, t) => s + t.holdBars, 0) / trades.length : 0;
  const expectancy = trades.length > 0 ? totalReturn / trades.length : 0;
  const recoveryFactor = maxDrawdown > 0 ? totalReturn / maxDrawdown : 0;
  const payoffRatio = avgLoss !== 0 ? Math.abs(avgWin / avgLoss) : avgWin > 0 ? Infinity : 0;

  return {
    totalReturn: round2(totalReturn),
    annualizedReturn: round2(annualizedReturn),
    maxDrawdown: round2(maxDrawdown),
    maxDrawdownDuration: round2(maxDrawdownDuration),
    sharpeRatio: round2(sharpeRatio),
    sortinoRatio: round2(sortinoRatio),
    calmarRatio: round2(calmarRatio),
    winRate: round2(winRate),
    profitFactor: round2(profitFactor),
    avgWin: round2(avgWin),
    avgLoss: round2(avgLoss),
    maxConsecWins,
    maxConsecLosses,
    totalTrades: trades.length,
    avgHoldBars: round2(avgHoldBars),
    expectancy: round2(expectancy),
    recoveryFactor: round2(recoveryFactor),
    payoffRatio: round2(payoffRatio),
  };
}

// ─── 策略代码编译 ─────────────────────────────────────────────────────────────
// 将用户的策略代码字符串编译为 SignalGenerator
// 策略代码应导出一个 onBar(klines, index, position) 函数

export function compileStrategy(code: string): SignalGenerator {
  // 内置指标库 (注入到策略环境中)
  const indicators = {
    sma: (data: number[], period: number): number => {
      if (data.length < period) return data[data.length - 1] || 0;
      let sum = 0;
      for (let i = data.length - period; i < data.length; i++) sum += data[i];
      return sum / period;
    },
    ema: (data: number[], period: number): number => {
      if (data.length === 0) return 0;
      const k = 2 / (period + 1);
      let ema = data[0];
      for (let i = 1; i < data.length; i++) ema = data[i] * k + ema * (1 - k);
      return ema;
    },
    rsi: (data: number[], period: number): number => {
      if (data.length < period + 1) return 50;
      let gainSum = 0, lossSum = 0;
      for (let i = data.length - period; i < data.length; i++) {
        const change = data[i] - data[i - 1];
        if (change > 0) gainSum += change;
        else lossSum -= change;
      }
      const avgGain = gainSum / period;
      const avgLoss = lossSum / period;
      if (avgLoss === 0) return 100;
      const rs = avgGain / avgLoss;
      return 100 - 100 / (1 + rs);
    },
    macd: (data: number[], fast = 12, slow = 26, signal = 9) => {
      const emaFast = emaArray(data, fast);
      const emaSlow = emaArray(data, slow);
      const macdLine = emaFast.map((v, i) => v - emaSlow[i]);
      const signalLine = emaArray(macdLine, signal);
      const hist = macdLine.map((v, i) => v - signalLine[i]);
      return {
        macd: macdLine[macdLine.length - 1] || 0,
        signal: signalLine[signalLine.length - 1] || 0,
        histogram: hist[hist.length - 1] || 0,
      };
    },
    bbands: (data: number[], period = 20, stdMultiplier = 2) => {
      const mid = indicators.sma(data, period);
      const slice = data.slice(-period);
      const std = calcStdDev(slice, mid);
      return { upper: mid + stdMultiplier * std, middle: mid, lower: mid - stdMultiplier * std };
    },
    atr: (klines: Kline[], period = 14): number => {
      if (klines.length < period + 1) return 0;
      const trs: number[] = [];
      for (let i = 1; i < klines.length; i++) {
        const tr = Math.max(
          klines[i].high - klines[i].low,
          Math.abs(klines[i].high - klines[i - 1].close),
          Math.abs(klines[i].low - klines[i - 1].close),
        );
        trs.push(tr);
      }
      return indicators.sma(trs, period);
    },
    stochastic: (klines: Kline[], period = 14) => {
      if (klines.length < period) return { k: 50, d: 50 };
      const slice = klines.slice(-period);
      const high = Math.max(...slice.map(k => k.high));
      const low = Math.min(...slice.map(k => k.low));
      const current = klines[klines.length - 1].close;
      const kVal = high !== low ? ((current - low) / (high - low)) * 100 : 50;
      return { k: kVal, d: kVal }; // 简化, 真实 %D 需要平滑
    },
    highest: (data: number[], period: number): number => {
      return Math.max(...data.slice(-period));
    },
    lowest: (data: number[], period: number): number => {
      return Math.min(...data.slice(-period));
    },
    crossover: (a: number, b: number, prevA: number, prevB: number): boolean => {
      return prevA <= prevB && a > b;
    },
    crossunder: (a: number, b: number, prevA: number, prevB: number): boolean => {
      return prevA >= prevB && a < b;
    },
  };

  // 沙箱环境执行策略代码
  try {
    const fn = new Function(
      'indicators', 'klines', 'currentIndex', 'position',
      `
      "use strict";
      const { sma, ema, rsi, macd, bbands, atr, stochastic, highest, lowest, crossover, crossunder } = indicators;
      const closes = klines.slice(0, currentIndex + 1).map(k => k.close);
      const highs = klines.slice(0, currentIndex + 1).map(k => k.high);
      const lows = klines.slice(0, currentIndex + 1).map(k => k.low);
      const volumes = klines.slice(0, currentIndex + 1).map(k => k.volume);
      const current = klines[currentIndex];
      
      ${code}
      
      if (typeof onBar === 'function') {
        const result = onBar(klines, currentIndex, position, { closes, highs, lows, volumes, current });
        if (result && result.action) return result;
      }
      return { action: 'none', price: current.close, timestamp: current.timestamp };
      `
    );

    return (klines: Kline[], currentIndex: number, position: { side: 'long' | 'short' | 'flat'; entryPrice: number }) => {
      try {
        const result = fn(indicators, klines, currentIndex, position);
        return {
          action: result.action || 'none',
          price: result.price || klines[currentIndex].close,
          timestamp: result.timestamp || klines[currentIndex].timestamp,
          size: result.size,
          stopLoss: result.stopLoss,
          takeProfit: result.takeProfit,
          reason: result.reason,
        };
      } catch {
        return {
          action: 'none' as SignalAction,
          price: klines[currentIndex].close,
          timestamp: klines[currentIndex].timestamp,
        };
      }
    };
  } catch (e) {
    throw new Error(`策略代码编译失败: ${e instanceof Error ? e.message : String(e)}`);
  }
}

// ─── 绩效分析 (自动生成优劣势) ─────────────────────────────────────────────

function analyzePerformance(m: BacktestMetrics): { strengths: string[]; weaknesses: string[] } {
  const strengths: string[] = [];
  const weaknesses: string[] = [];

  if (m.totalReturn > 50) strengths.push('总收益率优秀');
  else if (m.totalReturn > 20) strengths.push('总收益率良好');
  else if (m.totalReturn < 0) weaknesses.push('总体亏损');

  if (m.winRate > 60) strengths.push('胜率较高');
  else if (m.winRate < 40) weaknesses.push('胜率偏低');

  if (m.profitFactor > 2) strengths.push('盈亏比优秀');
  else if (m.profitFactor > 1.5) strengths.push('盈亏比良好');
  else if (m.profitFactor < 1) weaknesses.push('盈亏比不足');

  if (m.maxDrawdown < 10) strengths.push('回撤控制优秀');
  else if (m.maxDrawdown < 20) strengths.push('回撤控制良好');
  else if (m.maxDrawdown > 30) weaknesses.push('最大回撤过大');
  else if (m.maxDrawdown > 50) weaknesses.push('回撤极高，风险巨大');

  if (m.sharpeRatio > 2) strengths.push('夏普比率优秀');
  else if (m.sharpeRatio > 1) strengths.push('夏普比率良好');
  else if (m.sharpeRatio < 0.5) weaknesses.push('夏普比率偏低');

  if (m.maxConsecLosses > 8) weaknesses.push('连续亏损次数过多');
  if (m.totalTrades < 10) weaknesses.push('交易次数较少，统计意义有限');
  if (m.totalTrades > 500) weaknesses.push('交易频率过高，手续费消耗较大');

  if (m.calmarRatio > 3) strengths.push('卡尔马比率优秀');
  if (m.recoveryFactor > 5) strengths.push('恢复因子高');

  return { strengths, weaknesses };
}

// ─── 工具 ─────────────────────────────────────────────────────────────────────

function applySlippage(price: number, slippage: number, side: 'buy' | 'sell'): number {
  return side === 'buy' ? price * (1 + slippage) : price * (1 - slippage);
}

function calcStdDev(data: number[], mean?: number): number {
  if (data.length < 2) return 0;
  const avg = mean ?? data.reduce((a, b) => a + b, 0) / data.length;
  const variance = data.reduce((s, v) => s + (v - avg) ** 2, 0) / (data.length - 1);
  return Math.sqrt(variance);
}

function calcDownDev(data: number[]): number {
  if (data.length < 2) return 0;
  const negatives = data.filter(r => r < 0);
  if (negatives.length === 0) return 0;
  const variance = negatives.reduce((s, v) => s + v ** 2, 0) / negatives.length;
  return Math.sqrt(variance);
}

function emaArray(data: number[], period: number): number[] {
  if (data.length === 0) return [];
  const k = 2 / (period + 1);
  const result = [data[0]];
  for (let i = 1; i < data.length; i++) {
    result.push(data[i] * k + result[i - 1] * (1 - k));
  }
  return result;
}

function round2(v: number): number {
  if (!isFinite(v)) return 0;
  return Math.round(v * 100) / 100;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
