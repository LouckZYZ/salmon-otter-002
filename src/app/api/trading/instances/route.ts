// ============================================================================
// 策略实例管理 API - 启动/停止/暂停/恢复/查询
// ============================================================================

import { NextResponse } from 'next/server';
import { requireAuth, handleApiError } from '@/lib/api-helpers';
import {
  startInstance,
  stopInstance,
  pauseInstance,
  resumeInstance,
  getUserInstances,
  getInstance,
  type StartInstanceParams,
} from '@/lib/trading-engine';

// GET /api/trading/instances?status=running&id=xxx
export async function GET(request: Request) {
  try {
    const user = requireAuth(request);
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    const status = url.searchParams.get('status') as 'running' | 'paused' | 'stopped' | 'error' | null;

    if (id) {
      const instance = await getInstance(id, user.userId);
      return NextResponse.json(instance);
    }

    const instances = await getUserInstances(user.userId, status || undefined);
    return NextResponse.json(instances);
  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/trading/instances - 启动新实例
export async function POST(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();

    const params: StartInstanceParams = {
      strategyId: body.strategyId,
      userId: user.userId,
      exchangeApiId: body.exchangeApiId,
      symbol: body.symbol,
      timeframe: body.timeframe,
      leverage: body.leverage,
      marginMode: body.marginMode,
      positionSize: body.positionSize,
      maxPositionSize: body.maxPositionSize,
      stopLoss: body.stopLoss,
      takeProfit: body.takeProfit,
      trailingStop: body.trailingStop,
      trailingStopPct: body.trailingStopPct,
      maxDailyLoss: body.maxDailyLoss,
      maxDailyTrades: body.maxDailyTrades,
      maxDrawdown: body.maxDrawdown,
    };

    if (!params.strategyId || !params.exchangeApiId || !params.symbol) {
      return NextResponse.json(
        { error: '缺少必填参数: strategyId, exchangeApiId, symbol' },
        { status: 400 }
      );
    }

    const instance = await startInstance(params);
    return NextResponse.json(instance, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

// PUT /api/trading/instances - 停止/暂停/恢复
export async function PUT(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();
    const { instanceId, action } = body as { instanceId: string; action: string };

    if (!instanceId || !action) {
      return NextResponse.json(
        { error: '缺少参数: instanceId, action' },
        { status: 400 }
      );
    }

    let result;
    switch (action) {
      case 'stop':
        result = await stopInstance(instanceId, user.userId);
        break;
      case 'pause':
        result = await pauseInstance(instanceId, user.userId);
        break;
      case 'resume':
        result = await resumeInstance(instanceId, user.userId);
        break;
      default:
        return NextResponse.json({ error: `未知操作: ${action}` }, { status: 400 });
    }

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
