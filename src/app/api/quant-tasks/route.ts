// ============================================================================
// 量化任务 CRUD API - GET/POST/PUT/DELETE
// ============================================================================

import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase';
import { requireAuth, apiErrorResponse, getSearchParam } from '@/lib/api-helpers';

// GET: 获取当前用户的量化任务列表
export async function GET(request: Request) {
  try {
    const user = requireAuth(request);
    const supabase = getServiceClient();

    const { data, error } = await supabase
      .from('quant_tasks')
      .select('*')
      .eq('user_id', user.userId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    return NextResponse.json({ tasks: data || [] });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

// POST: 创建新量化任务
export async function POST(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();
    const supabase = getServiceClient();

    const {
      name, strategy, symbol, exchange, status,
      params, stats,
    } = body;

    if (!name) {
      return NextResponse.json({ error: '任务名称不能为空' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('quant_tasks')
      .insert({
        user_id: user.userId,
        name: name || '未命名任务',
        strategy: strategy || 'custom',
        symbol: symbol || 'BTC/USDT',
        exchange: exchange || 'binance',
        status: status || 'stopped',
        params: params || {},
        stats: stats || { profit: 0, trades: 0, winRate: 0, runtime: 0 },
      })
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ task: data }, { status: 201 });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

// PUT: 更新量化任务
export async function PUT(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();
    const supabase = getServiceClient();

    const { id, ...updates } = body;
    if (!id) {
      return NextResponse.json({ error: '缺少任务ID' }, { status: 400 });
    }

    // Only allow updating safe fields
    const allowedUpdates: Record<string, unknown> = {};
    const allowed = ['name', 'strategy', 'symbol', 'exchange', 'status', 'params', 'stats'];
    for (const key of allowed) {
      if (key in updates) allowedUpdates[key] = updates[key];
    }
    allowedUpdates.updated_at = new Date().toISOString();

    const { data, error } = await supabase
      .from('quant_tasks')
      .update(allowedUpdates)
      .eq('id', id)
      .eq('user_id', user.userId)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ task: data });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

// DELETE: 删除量化任务
export async function DELETE(request: Request) {
  try {
    const user = requireAuth(request);
    const id = getSearchParam(request, 'id');
    if (!id) {
      return NextResponse.json({ error: '缺少任务ID' }, { status: 400 });
    }

    const supabase = getServiceClient();
    const { error } = await supabase
      .from('quant_tasks')
      .delete()
      .eq('id', id)
      .eq('user_id', user.userId);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
