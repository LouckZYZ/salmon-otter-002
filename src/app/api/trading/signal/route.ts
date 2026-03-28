// ============================================================================
// 交易信号 API - 接收信号 + 紧急平仓
// ============================================================================

import { NextResponse } from 'next/server';
import { requireAuth, handleApiError } from '@/lib/api-helpers';
import { processSignal, emergencyClose, type SignalParams } from '@/lib/trading-engine';
import { getServiceClient } from '@/lib/supabase';

// POST /api/trading/signal - 发送交易信号
export async function POST(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();

    const { instanceId, signalType, price, quantity, reason } = body as {
      instanceId: string;
      signalType: string;
      price?: number;
      quantity?: number;
      reason?: string;
    };

    if (!instanceId || !signalType) {
      return NextResponse.json(
        { error: '缺少参数: instanceId, signalType' },
        { status: 400 }
      );
    }

    const validTypes = ['open_long', 'open_short', 'close_long', 'close_short', 'add_position'];
    if (!validTypes.includes(signalType)) {
      return NextResponse.json(
        { error: `无效的信号类型: ${signalType}，支持: ${validTypes.join(', ')}` },
        { status: 400 }
      );
    }

    const params: SignalParams = {
      instanceId,
      signalType: signalType as SignalParams['signalType'],
      price,
      quantity,
      reason,
    };

    const result = await processSignal(params, user.userId);
    return NextResponse.json(result, { status: result.success ? 200 : 422 });
  } catch (error) {
    return handleApiError(error);
  }
}

// GET /api/trading/signal?instanceId=xxx&limit=50 - 获取信号历史
export async function GET(request: Request) {
  try {
    const user = requireAuth(request);
    const url = new URL(request.url);
    const instanceId = url.searchParams.get('instanceId');
    const limit = parseInt(url.searchParams.get('limit') || '50', 10);

    if (!instanceId) {
      return NextResponse.json({ error: '缺少参数: instanceId' }, { status: 400 });
    }

    // 验证实例属于该用户
    const db = getServiceClient();
    const { data: instance } = await db
      .from('strategy_instances')
      .select('id')
      .eq('id', instanceId)
      .eq('user_id', user.userId)
      .single();

    if (!instance) {
      return NextResponse.json({ error: '实例不存在' }, { status: 404 });
    }

    const { data: signals, error } = await db
      .from('trade_signals')
      .select('*')
      .eq('instance_id', instanceId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return NextResponse.json(signals || []);
  } catch (error) {
    return handleApiError(error);
  }
}
