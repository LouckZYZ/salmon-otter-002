// GET /api/dashboard/summary — 仪表盘聚合数据
import { NextResponse } from 'next/server';
import { requireAuth, handleApiError } from '@/lib/api-helpers';
import { getServiceClient } from '@/lib/supabase';

export async function GET(request: Request) {
  try {
    const user = requireAuth(request);
    const sb = getServiceClient();

    // 并行查询
    const [userRes, instancesRes, signalsRes] = await Promise.all([
      sb.from('users').select('balance').eq('id', user.userId).single(),
      sb.from('strategy_instances')
        .select('id, status, symbol, leverage, total_pnl, daily_pnl, total_trades, win_trades, lose_trades, started_at, current_position_side, current_position_size, current_entry_price, stop_loss, take_profit, strategy_id, config')
        .eq('user_id', user.userId)
        .in('status', ['running', 'paused']),
      sb.from('trade_signals')
        .select('pnl, created_at')
        .eq('user_id', user.userId)
        .gte('created_at', new Date(Date.now() - 30 * 86400000).toISOString()),
    ]);

    const balance = userRes.data?.balance ?? 0;
    const instances = instancesRes.data ?? [];
    const signals = signalsRes.data ?? [];

    // 总PnL
    const totalPnl = instances.reduce((s, i) => s + Number(i.total_pnl || 0), 0);
    const dailyPnl = instances.reduce((s, i) => s + Number(i.daily_pnl || 0), 0);
    const totalTrades = instances.reduce((s, i) => s + (i.total_trades || 0), 0);
    const winTrades = instances.reduce((s, i) => s + (i.win_trades || 0), 0);
    const winRate = totalTrades > 0 ? (winTrades / totalTrades * 100) : 0;
    const runningCount = instances.filter(i => i.status === 'running').length;

    // 月收益率（基于已平仓信号）
    const monthPnl = signals.reduce((s, sig) => s + Number(sig.pnl || 0), 0);
    const monthReturn = balance > 0 ? (monthPnl / balance * 100) : 0;

    // 策略列表格式化
    const strategyList = instances.map(i => {
      const runtime = i.started_at
        ? formatRuntime(new Date(i.started_at))
        : '未启动';
      return {
        id: i.id,
        strategyId: i.strategy_id,
        symbol: i.symbol,
        status: i.status,
        leverage: i.leverage,
        totalPnl: Number(i.total_pnl || 0),
        dailyPnl: Number(i.daily_pnl || 0),
        totalTrades: i.total_trades || 0,
        winTrades: i.win_trades || 0,
        positionSide: i.current_position_side,
        positionSize: Number(i.current_position_size || 0),
        entryPrice: Number(i.current_entry_price || 0),
        stopLoss: i.stop_loss ? Number(i.stop_loss) : null,
        takeProfit: i.take_profit ? Number(i.take_profit) : null,
        runtime,
        config: i.config,
      };
    });

    return NextResponse.json({
      balance,
      totalPnl,
      dailyPnl,
      totalTrades,
      winRate: Math.round(winRate * 100) / 100,
      runningCount,
      monthReturn: Math.round(monthReturn * 100) / 100,
      strategies: strategyList,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

function formatRuntime(start: Date): string {
  const diff = Date.now() - start.getTime();
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  if (days > 0) return `${days}天 ${hours}小时`;
  if (hours > 0) return `${hours}小时`;
  return `${Math.floor(diff / 60000)}分钟`;
}
