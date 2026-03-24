// ============================================================================
// 实盘交易引擎 - 策略实例管理 + 信号执行 + 风控
// ============================================================================

import { getServiceClient } from '@/lib/supabase';
import { createExchange } from '@/lib/exchanges';
import { decrypt } from '@/lib/crypto';
import {
  checkRisk,
  calculateStopTakeProfit,
  DEFAULT_RISK_CONFIG,
  type RiskConfig,
  type InstanceState,
  type SignalInput,
  type RiskCheckResult,
} from '@/lib/risk-control';
import type {
  ExchangeId,
  MarketType,
  IExchange,
  Order,
  CreateOrderParams,
} from '@/lib/exchanges/types';

// --- 类型 ---

export type InstanceStatus = 'running' | 'paused' | 'stopped' | 'error';

export interface StrategyInstance {
  id: string;
  strategyId: string;
  userId: string;
  exchangeApiId: string;
  status: InstanceStatus;
  symbol: string;
  timeframe: string;
  leverage: number;
  marginMode: string;
  positionSize: number;
  riskConfig: RiskConfig;
  state: InstanceState;
  startedAt: string | null;
  stoppedAt: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface StartInstanceParams {
  strategyId: string;
  userId: string;
  exchangeApiId: string;
  symbol: string;
  timeframe?: string;
  leverage?: number;
  marginMode?: string;
  positionSize?: number;
  maxPositionSize?: number;
  stopLoss?: number;
  takeProfit?: number;
  trailingStop?: boolean;
  trailingStopPct?: number;
  maxDailyLoss?: number;
  maxDailyTrades?: number;
  maxDrawdown?: number;
}

export interface SignalParams {
  instanceId: string;
  signalType: 'open_long' | 'open_short' | 'close_long' | 'close_short' | 'add_position';
  price?: number;
  quantity?: number;
  reason?: string;
}

export interface ExecutionResult {
  success: boolean;
  signalId: string;
  riskCheck: RiskCheckResult;
  order?: Order;
  error?: string;
}

// --- 数据库操作 ---

const supabase = () => getServiceClient();

function mapDbRow(row: Record<string, unknown>): StrategyInstance {
  return {
    id: row.id as string,
    strategyId: row.strategy_id as string,
    userId: row.user_id as string,
    exchangeApiId: row.exchange_api_id as string,
    status: row.status as InstanceStatus,
    symbol: row.symbol as string,
    timeframe: row.timeframe as string,
    leverage: row.leverage as number,
    marginMode: row.margin_mode as string,
    positionSize: Number(row.position_size),
    riskConfig: {
      maxDailyLoss: Number(row.max_daily_loss ?? DEFAULT_RISK_CONFIG.maxDailyLoss),
      maxDailyTrades: Number(row.max_daily_trades ?? DEFAULT_RISK_CONFIG.maxDailyTrades),
      maxDrawdown: Number(row.max_drawdown ?? DEFAULT_RISK_CONFIG.maxDrawdown),
      maxPositionSize: Number(row.max_position_size ?? DEFAULT_RISK_CONFIG.maxPositionSize),
      stopLoss: Number(row.stop_loss ?? DEFAULT_RISK_CONFIG.stopLoss),
      takeProfit: Number(row.take_profit ?? DEFAULT_RISK_CONFIG.takeProfit),
      trailingStop: (row.trailing_stop as boolean) ?? DEFAULT_RISK_CONFIG.trailingStop,
      trailingStopPct: Number(row.trailing_stop_pct ?? DEFAULT_RISK_CONFIG.trailingStopPct),
      maxLeverage: Number(row.leverage ?? DEFAULT_RISK_CONFIG.maxLeverage),
      cooldownMs: DEFAULT_RISK_CONFIG.cooldownMs,
      maxErrorCount: DEFAULT_RISK_CONFIG.maxErrorCount,
    },
    state: {
      dailyPnl: Number(row.daily_pnl ?? 0),
      dailyTrades: Number(row.daily_trades ?? 0),
      totalPnl: Number(row.total_pnl ?? 0),
      currentPositionSide: (row.current_position_side as 'long' | 'short' | null) ?? null,
      currentPositionSize: Number(row.current_position_size ?? 0),
      currentEntryPrice: row.current_entry_price ? Number(row.current_entry_price) : null,
      lastOrderAt: row.last_order_at ? new Date(row.last_order_at as string).getTime() : null,
      errorCount: Number(row.error_count ?? 0),
      equity: 0,      // 需要实时从交易所获取
      peakEquity: 0,
      totalTrades: Number(row.total_trades ?? 0),
      winTrades: Number(row.win_trades ?? 0),
      loseTrades: Number(row.lose_trades ?? 0),
    },
    startedAt: row.started_at as string | null,
    stoppedAt: row.stopped_at as string | null,
    errorMessage: row.error_message as string | null,
    createdAt: row.created_at as string,
  };
}

// --- 核心引擎函数 ---

/**
 * 启动策略实例
 */
export async function startInstance(params: StartInstanceParams): Promise<StrategyInstance> {
  const db = supabase();

  // 检查策略是否存在且属于该用户
  const { data: strategy, error: stratErr } = await db
    .from('strategies')
    .select('id, author_id, name')
    .eq('id', params.strategyId)
    .single();

  if (stratErr || !strategy) throw new Error('策略不存在');
  if (strategy.author_id !== params.userId) {
    // 检查是否购买过
    const { data: purchased } = await db
      .from('strategy_purchases')
      .select('id')
      .eq('user_id', params.userId)
      .eq('strategy_id', params.strategyId)
      .limit(1);
    if (!purchased || purchased.length === 0) {
      throw new Error('无权使用该策略');
    }
  }

  // 检查API Key是否存在且激活
  const { data: apiKey, error: apiErr } = await db
    .from('exchange_apis')
    .select('id, exchange_name, is_active, permissions')
    .eq('id', params.exchangeApiId)
    .eq('user_id', params.userId)
    .single();

  if (apiErr || !apiKey) throw new Error('交易所API Key不存在');
  if (!apiKey.is_active) throw new Error('该API Key已禁用');

  const perms = apiKey.permissions as Record<string, boolean> | null;
  if (perms && !perms.futures && !perms.spot) {
    throw new Error('该API Key没有交易权限');
  }

  // 检查同一策略+同一交易对是否已有运行中实例
  const { data: existing } = await db
    .from('strategy_instances')
    .select('id')
    .eq('strategy_id', params.strategyId)
    .eq('user_id', params.userId)
    .eq('symbol', params.symbol)
    .in('status', ['running', 'paused'])
    .limit(1);

  if (existing && existing.length > 0) {
    throw new Error(`该策略在 ${params.symbol} 上已有运行中的实例`);
  }

  // 创建实例
  const { data, error } = await db
    .from('strategy_instances')
    .insert({
      strategy_id: params.strategyId,
      user_id: params.userId,
      exchange_api_id: params.exchangeApiId,
      status: 'running',
      symbol: params.symbol,
      timeframe: params.timeframe || '5m',
      leverage: params.leverage || 10,
      margin_mode: params.marginMode || 'isolated',
      position_size: params.positionSize || 10,
      max_position_size: params.maxPositionSize || 10000,
      stop_loss: params.stopLoss || 2,
      take_profit: params.takeProfit || 5,
      trailing_stop: params.trailingStop || false,
      trailing_stop_pct: params.trailingStopPct || 1,
      max_daily_loss: params.maxDailyLoss || 5,
      max_daily_trades: params.maxDailyTrades || 50,
      max_drawdown: params.maxDrawdown || 10,
      started_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (error || !data) throw new Error('创建策略实例失败: ' + (error?.message || '未知错误'));

  // 尝试在交易所设置杠杆
  try {
    const exchange = await getExchangeForInstance(data as Record<string, unknown>);
    await exchange.setLeverage({
      symbol: params.symbol,
      leverage: params.leverage || 10,
    });
  } catch {
    // 杠杆设置失败不阻塞启动，仅记录
    await db.from('strategy_instances').update({
      error_message: '杠杆设置失败，请手动确认交易所杠杆配置',
    }).eq('id', data.id);
  }

  // 记录日志
  await db.from('strategy_logs').insert({
    strategy_id: params.strategyId,
    action: 'start',
    symbol: params.symbol,
    side: 'none',
    details: { instance_id: data.id, leverage: params.leverage },
  });

  return mapDbRow(data as Record<string, unknown>);
}

/**
 * 停止策略实例
 */
export async function stopInstance(instanceId: string, userId: string): Promise<StrategyInstance> {
  const db = supabase();

  const { data, error } = await db
    .from('strategy_instances')
    .update({
      status: 'stopped',
      stopped_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', instanceId)
    .eq('user_id', userId)
    .select()
    .single();

  if (error || !data) throw new Error('停止实例失败');

  await db.from('strategy_logs').insert({
    strategy_id: data.strategy_id,
    action: 'stop',
    symbol: data.symbol,
    side: 'none',
    details: { instance_id: instanceId, total_pnl: data.total_pnl },
  });

  return mapDbRow(data as Record<string, unknown>);
}

/**
 * 暂停策略实例
 */
export async function pauseInstance(instanceId: string, userId: string): Promise<StrategyInstance> {
  const db = supabase();

  const { data, error } = await db
    .from('strategy_instances')
    .update({
      status: 'paused',
      updated_at: new Date().toISOString(),
    })
    .eq('id', instanceId)
    .eq('user_id', userId)
    .eq('status', 'running')
    .select()
    .single();

  if (error || !data) throw new Error('暂停实例失败（可能不在运行状态）');
  return mapDbRow(data as Record<string, unknown>);
}

/**
 * 恢复策略实例
 */
export async function resumeInstance(instanceId: string, userId: string): Promise<StrategyInstance> {
  const db = supabase();

  const { data, error } = await db
    .from('strategy_instances')
    .update({
      status: 'running',
      error_message: null,
      error_count: 0,
      updated_at: new Date().toISOString(),
    })
    .eq('id', instanceId)
    .eq('user_id', userId)
    .eq('status', 'paused')
    .select()
    .single();

  if (error || !data) throw new Error('恢复实例失败（可能不在暂停状态）');
  return mapDbRow(data as Record<string, unknown>);
}

/**
 * 获取用户所有策略实例
 */
export async function getUserInstances(
  userId: string,
  status?: InstanceStatus
): Promise<StrategyInstance[]> {
  const db = supabase();

  let query = db
    .from('strategy_instances')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (status) query = query.eq('status', status);

  const { data, error } = await query;
  if (error) throw new Error('获取实例列表失败');
  return (data || []).map((r: Record<string, unknown>) => mapDbRow(r));
}

/**
 * 获取单个实例详情
 */
export async function getInstance(instanceId: string, userId: string): Promise<StrategyInstance> {
  const db = supabase();

  const { data, error } = await db
    .from('strategy_instances')
    .select('*')
    .eq('id', instanceId)
    .eq('user_id', userId)
    .single();

  if (error || !data) throw new Error('实例不存在');
  return mapDbRow(data as Record<string, unknown>);
}

// --- 信号处理 & 下单执行 ---

/**
 * 处理交易信号：风控检查 → 下单执行 → 记录
 */
export async function processSignal(params: SignalParams, userId: string): Promise<ExecutionResult> {
  const db = supabase();

  // 获取实例
  const instance = await getInstance(params.instanceId, userId);

  if (instance.status !== 'running') {
    throw new Error(`实例状态为 ${instance.status}，无法处理信号`);
  }

  // 获取当前价格（如果未提供）
  let price = params.price;
  if (!price) {
    const exchange = await getExchangeForInstance(await getRawInstance(params.instanceId));
    const ticker = await exchange.getTicker(instance.symbol);
    price = ticker.last;
  }

  // 计算下单数量
  const quantity = params.quantity || instance.positionSize;
  const side = params.signalType.includes('long') ? 'buy' as const : 'sell' as const;

  // 构造信号
  const signal: SignalInput = {
    side,
    type: params.signalType,
    symbol: instance.symbol,
    price,
    quantity,
    leverage: instance.leverage,
    reason: params.reason,
  };

  // 获取账户权益用于风控计算
  let equity = 10000; // 默认值
  try {
    const exchange = await getExchangeForInstance(await getRawInstance(params.instanceId));
    const account = await exchange.getAccountInfo();
    equity = account.totalEquity;
  } catch {
    // 获取失败用默认值
  }

  const stateWithEquity: InstanceState = {
    ...instance.state,
    equity,
    peakEquity: Math.max(equity, instance.state.totalPnl + equity),
  };

  // 风控检查
  const riskCheck = checkRisk(signal, stateWithEquity, instance.riskConfig);

  // 记录信号到数据库
  const { data: signalRecord, error: sigErr } = await db
    .from('trade_signals')
    .insert({
      instance_id: params.instanceId,
      signal_type: params.signalType,
      side,
      symbol: instance.symbol,
      price,
      quantity,
      reason: params.reason,
      risk_check_result: riskCheck,
      status: riskCheck.passed ? 'executing' : 'rejected',
    })
    .select()
    .single();

  if (sigErr || !signalRecord) throw new Error('记录信号失败');

  // 风控未通过
  if (!riskCheck.passed) {
    // 如果是因为连续错误，自动暂停实例
    if (instance.state.errorCount >= (instance.riskConfig.maxErrorCount ?? 5)) {
      await db.from('strategy_instances').update({
        status: 'paused',
        error_message: '风控：连续错误次数过多，已自动暂停',
        updated_at: new Date().toISOString(),
      }).eq('id', params.instanceId);
    }

    return {
      success: false,
      signalId: signalRecord.id,
      riskCheck,
      error: riskCheck.rejectReason,
    };
  }

  // 执行下单
  try {
    const exchange = await getExchangeForInstance(await getRawInstance(params.instanceId));
    const adjustedQty = riskCheck.adjustedQuantity || quantity;

    // 计算合约数量（金额 / 价格）
    const contractQty = adjustedQty / price;

    const orderParams: CreateOrderParams = {
      symbol: instance.symbol,
      side,
      type: 'market',
      amount: contractQty,
      leverage: instance.leverage,
      reduceOnly: params.signalType === 'close_long' || params.signalType === 'close_short',
    };

    const order = await exchange.createOrder(orderParams);

    // 更新实例状态
    const updates = buildStateUpdates(instance, params.signalType, order, price);
    await db.from('strategy_instances').update(updates).eq('id', params.instanceId);

    // 更新信号状态
    await db.from('trade_signals').update({
      status: 'executed',
      order_id: null, // 交易所order id存在order表
      executed_at: new Date().toISOString(),
    }).eq('id', signalRecord.id);

    // 记录到 orders 表
    await db.from('orders').insert({
      user_id: userId,
      exchange_api_id: instance.exchangeApiId,
      symbol: instance.symbol,
      side,
      type: 'market',
      quantity: contractQty,
      price: order.avgPrice || price,
      status: order.status === 'filled' ? 'filled' : 'pending',
      filled_quantity: order.filled,
      avg_fill_price: order.avgPrice,
      is_contract: true,
      leverage: instance.leverage,
      strategy_id: instance.strategyId,
      exchange_order_id: order.id,
    });

    // 如果是开仓，设置止损止盈
    if (params.signalType === 'open_long' || params.signalType === 'open_short') {
      await setStopTakeProfit(
        exchange,
        instance,
        order.avgPrice || price,
        params.signalType === 'open_long' ? 'long' : 'short',
        contractQty
      );
    }

    // 记录日志
    await db.from('strategy_logs').insert({
      strategy_id: instance.strategyId,
      action: params.signalType,
      symbol: instance.symbol,
      side,
      price: order.avgPrice || price,
      quantity: contractQty,
      details: {
        instance_id: params.instanceId,
        signal_id: signalRecord.id,
        order_id: order.id,
        reason: params.reason,
      },
    });

    return {
      success: true,
      signalId: signalRecord.id,
      riskCheck,
      order,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : '下单失败';

    // 更新错误计数
    await db.from('strategy_instances').update({
      error_count: instance.state.errorCount + 1,
      error_message: errMsg,
      updated_at: new Date().toISOString(),
    }).eq('id', params.instanceId);

    // 更新信号状态
    await db.from('trade_signals').update({
      status: 'failed',
      risk_check_result: { ...riskCheck, executionError: errMsg },
    }).eq('id', signalRecord.id);

    // 日志
    await db.from('strategy_logs').insert({
      strategy_id: instance.strategyId,
      action: 'error',
      symbol: instance.symbol,
      side,
      details: { instance_id: params.instanceId, error: errMsg },
    });

    return {
      success: false,
      signalId: signalRecord.id,
      riskCheck,
      error: errMsg,
    };
  }
}

/**
 * 紧急平仓 - 不经过风控
 */
export async function emergencyClose(instanceId: string, userId: string): Promise<ExecutionResult> {
  const db = supabase();
  const instance = await getInstance(instanceId, userId);

  if (!instance.state.currentPositionSide || instance.state.currentPositionSize === 0) {
    throw new Error('当前无持仓，无需平仓');
  }

  const exchange = await getExchangeForInstance(await getRawInstance(instanceId));

  // 获取当前价格
  const ticker = await exchange.getTicker(instance.symbol);
  const side = instance.state.currentPositionSide === 'long' ? 'sell' as const : 'buy' as const;
  const contractQty = instance.state.currentPositionSize / ticker.last;

  const order = await exchange.createOrder({
    symbol: instance.symbol,
    side,
    type: 'market',
    amount: contractQty,
    reduceOnly: true,
  });

  // 计算盈亏
  const pnl = instance.state.currentEntryPrice
    ? (instance.state.currentPositionSide === 'long'
      ? (ticker.last - instance.state.currentEntryPrice) * contractQty
      : (instance.state.currentEntryPrice - ticker.last) * contractQty)
    : 0;

  // 读取DB中的原始值进行递增
    const rawRow = await getRawInstance(instanceId);
    const dbTotalTrades = Number(rawRow.total_trades ?? 0);
    const dbWinTrades = Number(rawRow.win_trades ?? 0);
    const dbLoseTrades = Number(rawRow.lose_trades ?? 0);

    await db.from('strategy_instances').update({
      current_position_side: null,
      current_position_size: 0,
      current_entry_price: null,
      total_pnl: instance.state.totalPnl + pnl,
      daily_pnl: instance.state.dailyPnl + pnl,
      total_trades: dbTotalTrades + 1,
      win_trades: pnl > 0 ? dbWinTrades + 1 : dbWinTrades,
      lose_trades: pnl <= 0 ? dbLoseTrades + 1 : dbLoseTrades,
      last_order_at: new Date().toISOString(),
      status: 'stopped',
      stopped_at: new Date().toISOString(),
      error_message: '紧急平仓',
      updated_at: new Date().toISOString(),
    }).eq('id', instanceId);

  await db.from('strategy_logs').insert({
    strategy_id: instance.strategyId,
    action: 'emergency_close',
    symbol: instance.symbol,
    side,
    price: ticker.last,
    quantity: contractQty,
    pnl,
    details: { instance_id: instanceId, order_id: order.id },
  });

  return {
    success: true,
    signalId: 'emergency',
    riskCheck: { passed: true, checks: [] },
    order,
  };
}

/**
 * 重置日统计（应每天0点调用）
 */
export async function resetDailyStats(): Promise<number> {
  const db = supabase();
  const { data } = await db
    .from('strategy_instances')
    .update({
      daily_pnl: 0,
      daily_trades: 0,
      updated_at: new Date().toISOString(),
    })
    .in('status', ['running', 'paused'])
    .select('id');

  return data?.length || 0;
}

// --- 辅助函数 ---

async function getRawInstance(instanceId: string) {
  const db = supabase();
  const { data, error } = await db
    .from('strategy_instances')
    .select('*')
    .eq('id', instanceId)
    .single();
  if (error || !data) throw new Error('实例不存在');
  return data as Record<string, unknown>;
}

async function getExchangeForInstance(row: Record<string, unknown>): Promise<IExchange> {
  const db = supabase();
  const { data: apiKey, error } = await db
    .from('exchange_apis')
    .select('*')
    .eq('id', row.exchange_api_id as string)
    .single();

  if (error || !apiKey) throw new Error('API Key不存在');

  return createExchange({
    exchangeId: apiKey.exchange_name as ExchangeId,
    credentials: {
      apiKey: apiKey.api_key,
      apiSecret: decrypt(apiKey.api_secret_encrypted),
      passphrase: apiKey.passphrase_encrypted ? decrypt(apiKey.passphrase_encrypted) : undefined,
    },
    testnet: apiKey.test_net || false,
    marketType: 'linear' as MarketType,
  });
}

function buildStateUpdates(
  instance: StrategyInstance,
  signalType: string,
  order: Order,
  price: number
): Record<string, unknown> {
  const fillPrice = order.avgPrice || price;
  const fillQty = order.filled || order.amount;
  const fillValue = fillPrice * fillQty;
  const now = new Date().toISOString();

  if (signalType === 'close_long' || signalType === 'close_short') {
    // 平仓 - 计算盈亏
    const entryPrice = instance.state.currentEntryPrice || fillPrice;
    const posQty = instance.state.currentPositionSize / entryPrice;
    const pnl = signalType === 'close_long'
      ? (fillPrice - entryPrice) * posQty
      : (entryPrice - fillPrice) * posQty;

    return {
      current_position_side: null,
      current_position_size: 0,
      current_entry_price: null,
      total_pnl: instance.state.totalPnl + pnl,
      daily_pnl: instance.state.dailyPnl + pnl,
        daily_trades: instance.state.dailyTrades + 1,
        total_trades: instance.state.totalTrades + 1,
      last_order_at: now,
      error_count: 0,
      error_message: null,
      updated_at: now,
    };
  }

  if (signalType === 'open_long' || signalType === 'open_short') {
    return {
      current_position_side: signalType === 'open_long' ? 'long' : 'short',
      current_position_size: fillValue,
      current_entry_price: fillPrice,
      daily_trades: instance.state.dailyTrades + 1,
      last_order_at: now,
      error_count: 0,
      error_message: null,
      updated_at: now,
    };
  }

  // add_position
  const prevSize = instance.state.currentPositionSize;
  const prevEntry = instance.state.currentEntryPrice || fillPrice;
  const newSize = prevSize + fillValue;
  const newEntry = (prevEntry * prevSize + fillPrice * fillValue) / newSize;

  return {
    current_position_size: newSize,
    current_entry_price: newEntry,
    daily_trades: instance.state.dailyTrades + 1,
    last_order_at: now,
    error_count: 0,
    error_message: null,
    updated_at: now,
  };
}

async function setStopTakeProfit(
  exchange: IExchange,
  instance: StrategyInstance,
  entryPrice: number,
  side: 'long' | 'short',
  qty: number
): Promise<void> {
  const { stopLossPrice, takeProfitPrice } = calculateStopTakeProfit(
    entryPrice,
    side,
    instance.riskConfig
  );

  const closeSide = side === 'long' ? 'sell' as const : 'buy' as const;

  try {
    // 止损单
    await exchange.createOrder({
      symbol: instance.symbol,
      side: closeSide,
      type: 'stop_market',
      amount: qty,
      stopPrice: stopLossPrice,
      reduceOnly: true,
    });
  } catch {
    // 止损设置失败仅记录
  }

  try {
    // 止盈单
    await exchange.createOrder({
      symbol: instance.symbol,
      side: closeSide,
      type: 'stop_market',
      amount: qty,
      stopPrice: takeProfitPrice,
      reduceOnly: true,
    });
  } catch {
    // 止盈设置失败仅记录
  }
}
