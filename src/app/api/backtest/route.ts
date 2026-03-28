// ============================================================================
// 回测 API - 创建 & 运行回测, 获取结果列表
// ============================================================================

import { NextResponse, type NextRequest } from 'next/server';
import { requireAuth, handleApiError, getSearchParam } from '@/lib/api-helpers';
import { getServiceClient } from '@/lib/supabase';
import { fetchKlines, runBacktest, compileStrategy } from '@/lib/backtest-engine';
import { decrypt } from '@/lib/crypto';
import type { KlineInterval, ExchangeId } from '@/lib/exchanges/types';

// ─── GET /api/backtest — 回测列表 / 单个详情 ────────────────────────────────

export async function GET(request: NextRequest) {
  try {
    const user = requireAuth(request);
    const supabase = getServiceClient();
    const id = getSearchParam(request, 'id');

    if (id) {
      // 单个回测详情
      const { data, error } = await supabase
        .from('backtests')
        .select('*')
        .eq('id', id)
        .eq('user_id', user.userId)
        .single();

      if (error || !data) {
        return NextResponse.json({ error: '回测不存在' }, { status: 404 });
      }
      return NextResponse.json(data);
    }

    // 回测列表
    const page = Number(getSearchParam(request, 'page') || '1');
    const limit = Math.min(Number(getSearchParam(request, 'limit') || '20'), 50);
    const strategyId = getSearchParam(request, 'strategy_id');

    let query = supabase
      .from('backtests')
      .select('id, strategy_id, symbol, timeframe, exchange, start_date, end_date, initial_capital, leverage, status, metrics, created_at', { count: 'exact' })
      .eq('user_id', user.userId)
      .order('created_at', { ascending: false })
      .range((page - 1) * limit, page * limit - 1);

    if (strategyId) query = query.eq('strategy_id', strategyId);

    const { data, error, count } = await query;
    if (error) throw error;

    return NextResponse.json({
      backtests: data || [],
      total: count || 0,
      page,
      limit,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

// ─── POST /api/backtest — 创建并执行回测 ─────────────────────────────────────

export async function POST(request: NextRequest) {
  try {
    const user = requireAuth(request);
    const body = await request.json();
    const {
      strategy_id,
      symbol,
      timeframe,
      exchange = 'binance',
      start_date,
      end_date,
      initial_capital = 10000,
      leverage = 1,
      fee_rate = 0.0004,
      code,           // 可选: 直接传入代码 (不关联策略)
    } = body as {
      strategy_id?: string;
      symbol: string;
      timeframe: KlineInterval;
      exchange?: ExchangeId;
      start_date: string;
      end_date: string;
      initial_capital?: number;
      leverage?: number;
      fee_rate?: number;
      code?: string;
    };

    if (!symbol || !timeframe || !start_date || !end_date) {
      return NextResponse.json({ error: '缺少必要参数: symbol, timeframe, start_date, end_date' }, { status: 400 });
    }

    const supabase = getServiceClient();
    let strategyCode = code || '';

    // 从策略获取代码
    if (strategy_id && !code) {
      const { data: strategy } = await supabase
        .from('strategies')
        .select('code_encrypted, author_id')
        .eq('id', strategy_id)
        .single();

      if (!strategy) {
        return NextResponse.json({ error: '策略不存在' }, { status: 404 });
      }

      // 检查权限: 必须是作者或已购买
      if (strategy.author_id !== user.userId) {
        const { count } = await supabase
          .from('strategy_purchases')
          .select('*', { count: 'exact', head: true })
          .eq('strategy_id', strategy_id)
          .eq('buyer_id', user.userId);

        if (!count || count === 0) {
          return NextResponse.json({ error: '无权使用此策略' }, { status: 403 });
        }
      }

      if (strategy.code_encrypted) {
        strategyCode = decrypt(strategy.code_encrypted);
      }
    }

    if (!strategyCode) {
      return NextResponse.json({ error: '未提供策略代码' }, { status: 400 });
    }

    // 插入回测记录 (pending)
    const startMs = new Date(start_date).getTime();
    const endMs = new Date(end_date).getTime();

    const { data: bt, error: insertErr } = await supabase
      .from('backtests')
      .insert({
        user_id: user.userId,
        strategy_id: strategy_id || null,
        symbol,
        timeframe,
        exchange,
        start_date,
        end_date,
        initial_capital,
        leverage,
        fee_rate,
        strategy_code: strategyCode,
        status: 'running',
      })
      .select('id')
      .single();

    if (insertErr || !bt) {
      throw insertErr || new Error('创建回测失败');
    }

    // 异步执行回测 (不阻塞响应)
    runBacktestAsync(bt.id, {
      symbol,
      timeframe,
      exchange,
      startMs,
      endMs,
      initialCapital: initial_capital,
      leverage,
      feeRate: fee_rate,
      strategyCode,
    }).catch(err => {
      console.error('[Backtest Error]', bt.id, err);
    });

    return NextResponse.json({
      id: bt.id,
      status: 'running',
      message: '回测已启动，请稍后查询结果',
    });
  } catch (err) {
    return handleApiError(err);
  }
}

// ─── DELETE /api/backtest?id=xxx — 删除回测 ──────────────────────────────────

export async function DELETE(request: NextRequest) {
  try {
    const user = requireAuth(request);
    const id = getSearchParam(request, 'id');
    if (!id) return NextResponse.json({ error: '缺少 id' }, { status: 400 });

    const supabase = getServiceClient();
    const { error } = await supabase
      .from('backtests')
      .delete()
      .eq('id', id)
      .eq('user_id', user.userId);

    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

// ─── 异步回测执行 ────────────────────────────────────────────────────────────

async function runBacktestAsync(backtestId: string, params: {
  symbol: string;
  timeframe: KlineInterval;
  exchange: ExchangeId;
  startMs: number;
  endMs: number;
  initialCapital: number;
  leverage: number;
  feeRate: number;
  strategyCode: string;
}) {
  const supabase = getServiceClient();

  try {
    // 1. 拉取K线
    const klines = await fetchKlines(
      params.exchange,
      params.symbol,
      params.timeframe,
      params.startMs,
      params.endMs,
    );

    if (klines.length === 0) {
      await supabase.from('backtests').update({
        status: 'failed',
        results: { error: '未获取到K线数据，请检查交易对和时间范围' },
      }).eq('id', backtestId);
      return;
    }

    // 2. 编译策略
    const signalFn = compileStrategy(params.strategyCode);

    // 3. 执行回测
    const result = runBacktest(klines, signalFn, {
      symbol: params.symbol,
      exchange: params.exchange,
      timeframe: params.timeframe,
      startTime: params.startMs,
      endTime: params.endMs,
      initialCapital: params.initialCapital,
      leverage: params.leverage,
      feeRate: params.feeRate,
      slippage: 0.0001,
    });

    // 4. 精简 equityCurve（只保留最多500个点避免数据过大）
    const maxPoints = 500;
    let equityCurve = result.equityCurve;
    if (equityCurve.length > maxPoints) {
      const step = Math.ceil(equityCurve.length / maxPoints);
      equityCurve = equityCurve.filter((_, i) => i % step === 0 || i === equityCurve.length - 1);
    }

    // 5. 保存结果
    await supabase.from('backtests').update({
      status: 'completed',
      results: {
        klineCount: result.klineCount,
        durationDays: result.durationDays,
        totalReturn: result.metrics.totalReturn,
        finalEquity: params.initialCapital * (1 + result.metrics.totalReturn / 100),
      },
      metrics: result.metrics,
      equity_curve: equityCurve,
      trades: result.trades.slice(0, 200), // 最多保留200笔交易详情
      strengths: result.strengths,
      weaknesses: result.weaknesses,
    }).eq('id', backtestId);

  } catch (err) {
    const message = err instanceof Error ? err.message : '回测执行失败';
    await supabase.from('backtests').update({
      status: 'failed',
      results: { error: message },
    }).eq('id', backtestId);
  }
}
