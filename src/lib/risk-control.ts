// ============================================================================
// 风控模块 - 交易信号拦截 & 风险检查
// ============================================================================

export interface RiskConfig {
  maxDailyLoss: number;       // 最大日亏损 (%)
  maxDailyTrades: number;     // 最大日交易次数
  maxDrawdown: number;        // 最大回撤 (%)
  maxPositionSize: number;    // 最大持仓金额 (USDT)
  stopLoss: number;           // 止损比例 (%)
  takeProfit: number;         // 止盈比例 (%)
  trailingStop: boolean;      // 是否启用追踪止损
  trailingStopPct: number;    // 追踪止损回调 (%)
  maxLeverage: number;        // 最大杠杆
  cooldownMs: number;         // 下单冷却时间 (ms)
  maxErrorCount: number;      // 最大连续错误次数（超过自动暂停）
}

export interface InstanceState {
  dailyPnl: number;           // 当日盈亏 (USDT)
  dailyTrades: number;        // 当日交易次数
  totalPnl: number;           // 总盈亏
  currentPositionSide: 'long' | 'short' | null;
  currentPositionSize: number; // 当前持仓金额
  currentEntryPrice: number | null;
  lastOrderAt: number | null;  // 最近下单时间 (ms)
  errorCount: number;
  equity: number;             // 账户权益
  peakEquity: number;         // 峰值权益（用于回撤计算）
  totalTrades: number;
  winTrades: number;
  loseTrades: number;
}

export interface SignalInput {
  side: 'buy' | 'sell';
  type: 'open_long' | 'open_short' | 'close_long' | 'close_short' | 'add_position';
  symbol: string;
  price: number;
  quantity: number;           // USDT金额
  leverage: number;
  reason?: string;
}

export interface RiskCheckResult {
  passed: boolean;
  checks: RiskCheckItem[];
  adjustedQuantity?: number;  // 风控调整后的数量
  rejectReason?: string;
}

export interface RiskCheckItem {
  name: string;
  passed: boolean;
  message: string;
  value?: number;
  limit?: number;
}

export const DEFAULT_RISK_CONFIG: RiskConfig = {
  maxDailyLoss: 5,
  maxDailyTrades: 50,
  maxDrawdown: 10,
  maxPositionSize: 10000,
  stopLoss: 2,
  takeProfit: 5,
  trailingStop: false,
  trailingStopPct: 1,
  maxLeverage: 20,
  cooldownMs: 3000,
  maxErrorCount: 5,
};

/**
 * 执行全部风控检查
 */
export function checkRisk(
  signal: SignalInput,
  state: InstanceState,
  config: RiskConfig
): RiskCheckResult {
  const checks: RiskCheckItem[] = [];
  let adjustedQuantity = signal.quantity;

  // 1. 日亏损限制
  const dailyLossCheck = checkDailyLoss(state, config);
  checks.push(dailyLossCheck);

  // 2. 日交易次数限制
  const dailyTradesCheck = checkDailyTrades(state, config);
  checks.push(dailyTradesCheck);

  // 3. 最大回撤
  const drawdownCheck = checkMaxDrawdown(state, config);
  checks.push(drawdownCheck);

  // 4. 持仓大小限制
  const positionCheck = checkPositionSize(signal, state, config);
  checks.push(positionCheck);
  if (positionCheck.passed && positionCheck.value !== undefined) {
    // 如果需要缩减仓位
    const maxAllowed = config.maxPositionSize - state.currentPositionSize;
    if (signal.type === 'open_long' || signal.type === 'open_short' || signal.type === 'add_position') {
      if (adjustedQuantity > maxAllowed && maxAllowed > 0) {
        adjustedQuantity = maxAllowed;
      }
    }
  }

  // 5. 杠杆限制
  const leverageCheck = checkLeverage(signal, config);
  checks.push(leverageCheck);

  // 6. 下单冷却
  const cooldownCheck = checkCooldown(state, config);
  checks.push(cooldownCheck);

  // 7. 连续错误检查
  const errorCheck = checkErrorCount(state, config);
  checks.push(errorCheck);

  // 8. 方向一致性检查（不能同时持有多空）
  const directionCheck = checkDirection(signal, state);
  checks.push(directionCheck);

  const failedChecks = checks.filter(c => !c.passed);
  const passed = failedChecks.length === 0;

  return {
    passed,
    checks,
    adjustedQuantity: passed ? adjustedQuantity : undefined,
    rejectReason: passed ? undefined : failedChecks.map(c => c.message).join('; '),
  };
}

// --- 单项检查 ---

function checkDailyLoss(state: InstanceState, config: RiskConfig): RiskCheckItem {
  const lossPct = state.equity > 0
    ? (Math.abs(Math.min(0, state.dailyPnl)) / state.equity) * 100
    : 0;

  return {
    name: 'daily_loss',
    passed: lossPct < config.maxDailyLoss,
    message: lossPct >= config.maxDailyLoss
      ? `日亏损已达 ${lossPct.toFixed(2)}%，超过限制 ${config.maxDailyLoss}%`
      : `日亏损 ${lossPct.toFixed(2)}% / ${config.maxDailyLoss}%`,
    value: lossPct,
    limit: config.maxDailyLoss,
  };
}

function checkDailyTrades(state: InstanceState, config: RiskConfig): RiskCheckItem {
  return {
    name: 'daily_trades',
    passed: state.dailyTrades < config.maxDailyTrades,
    message: state.dailyTrades >= config.maxDailyTrades
      ? `日交易次数已达 ${state.dailyTrades}，超过限制 ${config.maxDailyTrades}`
      : `日交易 ${state.dailyTrades} / ${config.maxDailyTrades}`,
    value: state.dailyTrades,
    limit: config.maxDailyTrades,
  };
}

function checkMaxDrawdown(state: InstanceState, config: RiskConfig): RiskCheckItem {
  const drawdown = state.peakEquity > 0
    ? ((state.peakEquity - state.equity) / state.peakEquity) * 100
    : 0;

  return {
    name: 'max_drawdown',
    passed: drawdown < config.maxDrawdown,
    message: drawdown >= config.maxDrawdown
      ? `回撤已达 ${drawdown.toFixed(2)}%，超过限制 ${config.maxDrawdown}%`
      : `回撤 ${drawdown.toFixed(2)}% / ${config.maxDrawdown}%`,
    value: drawdown,
    limit: config.maxDrawdown,
  };
}

function checkPositionSize(
  signal: SignalInput,
  state: InstanceState,
  config: RiskConfig
): RiskCheckItem {
  const isOpening = signal.type === 'open_long' || signal.type === 'open_short' || signal.type === 'add_position';
  const projectedSize = isOpening
    ? state.currentPositionSize + signal.quantity
    : state.currentPositionSize;

  return {
    name: 'position_size',
    passed: projectedSize <= config.maxPositionSize,
    message: projectedSize > config.maxPositionSize
      ? `持仓金额将达 ${projectedSize.toFixed(2)} USDT，超过限制 ${config.maxPositionSize}`
      : `持仓 ${projectedSize.toFixed(2)} / ${config.maxPositionSize} USDT`,
    value: projectedSize,
    limit: config.maxPositionSize,
  };
}

function checkLeverage(signal: SignalInput, config: RiskConfig): RiskCheckItem {
  return {
    name: 'leverage',
    passed: signal.leverage <= config.maxLeverage,
    message: signal.leverage > config.maxLeverage
      ? `杠杆 ${signal.leverage}x 超过限制 ${config.maxLeverage}x`
      : `杠杆 ${signal.leverage}x / ${config.maxLeverage}x`,
    value: signal.leverage,
    limit: config.maxLeverage,
  };
}

function checkCooldown(state: InstanceState, config: RiskConfig): RiskCheckItem {
  const now = Date.now();
  const elapsed = state.lastOrderAt ? now - state.lastOrderAt : Infinity;

  return {
    name: 'cooldown',
    passed: elapsed >= config.cooldownMs,
    message: elapsed < config.cooldownMs
      ? `下单冷却中，还需等待 ${((config.cooldownMs - elapsed) / 1000).toFixed(1)}s`
      : '冷却检查通过',
    value: elapsed,
    limit: config.cooldownMs,
  };
}

function checkErrorCount(state: InstanceState, config: RiskConfig): RiskCheckItem {
  return {
    name: 'error_count',
    passed: state.errorCount < config.maxErrorCount,
    message: state.errorCount >= config.maxErrorCount
      ? `连续错误 ${state.errorCount} 次，已达上限 ${config.maxErrorCount}，自动暂停`
      : `连续错误 ${state.errorCount} / ${config.maxErrorCount}`,
    value: state.errorCount,
    limit: config.maxErrorCount,
  };
}

function checkDirection(signal: SignalInput, state: InstanceState): RiskCheckItem {
  // 平仓信号总是允许的
  if (signal.type === 'close_long' || signal.type === 'close_short') {
    return { name: 'direction', passed: true, message: '平仓信号，方向检查通过' };
  }

  // 没有持仓时总是允许的
  if (!state.currentPositionSide || state.currentPositionSize === 0) {
    return { name: 'direction', passed: true, message: '无持仓，方向检查通过' };
  }

  // 检查方向冲突
  const isConflict =
    (state.currentPositionSide === 'long' && (signal.type === 'open_short')) ||
    (state.currentPositionSide === 'short' && (signal.type === 'open_long'));

  return {
    name: 'direction',
    passed: !isConflict,
    message: isConflict
      ? `已有${state.currentPositionSide === 'long' ? '多' : '空'}仓，不能同时开${signal.type === 'open_long' ? '多' : '空'}仓，请先平仓`
      : '方向检查通过',
  };
}

/**
 * 计算止损/止盈价格
 */
export function calculateStopTakeProfit(
  entryPrice: number,
  side: 'long' | 'short',
  config: Pick<RiskConfig, 'stopLoss' | 'takeProfit'>
): { stopLossPrice: number; takeProfitPrice: number } {
  if (side === 'long') {
    return {
      stopLossPrice: entryPrice * (1 - config.stopLoss / 100),
      takeProfitPrice: entryPrice * (1 + config.takeProfit / 100),
    };
  }
  return {
    stopLossPrice: entryPrice * (1 + config.stopLoss / 100),
    takeProfitPrice: entryPrice * (1 - config.takeProfit / 100),
  };
}

/**
 * 计算追踪止损价格
 */
export function calculateTrailingStop(
  highestPrice: number,
  lowestPrice: number,
  side: 'long' | 'short',
  trailingPct: number
): number {
  if (side === 'long') {
    return highestPrice * (1 - trailingPct / 100);
  }
  return lowestPrice * (1 + trailingPct / 100);
}
