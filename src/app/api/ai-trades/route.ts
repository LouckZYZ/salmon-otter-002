// AI合约跟单记录 - CRUD API
import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase';
import { requireAuth, apiErrorResponse } from '@/lib/api-helpers';

// GET: 获取用户的AI跟单记录
export async function GET(request: Request) {
  try {
    const user = requireAuth(request);
    const url = new URL(request.url);
    const status = url.searchParams.get('status'); // 'open' | 'closed' | null(全部)
    const limit = parseInt(url.searchParams.get('limit') || '100', 10);
    const supabase = getServiceClient();

    const source = url.searchParams.get('source'); // 'real' | 'mock' | null(全部)

    let query = supabase
      .from('ai_contract_trades')
      .select('*')
      .eq('user_id', user.userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (status === 'open') {
      query = query.eq('status', 'open');
    } else if (status === 'closed') {
      query = query.eq('status', 'closed');
    }
    if (source === 'real') {
      query = query.eq('source', 'real');
    } else if (source === 'mock') {
      query = query.eq('source', 'mock');
    }

    const { data, error } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ trades: data || [] });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

// POST: 新建AI跟单记录（开仓）
export async function POST(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();
    const {
      symbol, side, action, entry_price, quantity,
      strategy_name, order_id, exchange_name, leverage, position_mode,
      source, // 'real' | 'mock'
      exit_price, pnl, pnl_percent, status: bodyStatus, current_price,
    } = body;

    if (!symbol || !side || !entry_price) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const supabase = getServiceClient();
    const { data, error } = await supabase
      .from('ai_contract_trades')
      .insert({
        user_id: user.userId,
        symbol,
        side,
        action: action || (side === 'long' ? '开多' : '开空'),
        entry_price,
        exit_price: exit_price || null,
        quantity: quantity || 0,
        pnl: pnl || 0,
        pnl_percent: pnl_percent || 0,
        current_price: current_price || entry_price,
        strategy_name: strategy_name || 'AI跟随交易',
        status: bodyStatus || 'open',
        order_id: order_id || null,
        exchange_name: exchange_name || 'binance',
        leverage: leverage || 1,
        position_mode: position_mode || 'oneway',
        source: source || 'real',
        created_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ trade: data }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

// PUT: 更新AI跟单记录（平仓或更新PnL）
export async function PUT(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();
    const { id, exit_price, pnl, pnl_percent, status, current_price } = body;

    if (!id) return NextResponse.json({ error: '缺少 id' }, { status: 400 });

    const supabase = getServiceClient();

    // Verify ownership
    const { data: existing } = await supabase
      .from('ai_contract_trades')
      .select('id, user_id')
      .eq('id', id)
      .eq('user_id', user.userId)
      .maybeSingle();

    if (!existing) return NextResponse.json({ error: '记录不存在' }, { status: 404 });

    const updates: Record<string, unknown> = {};
    if (exit_price !== undefined) updates.exit_price = exit_price;
    if (pnl !== undefined) updates.pnl = pnl;
    if (pnl_percent !== undefined) updates.pnl_percent = pnl_percent;
    if (current_price !== undefined) updates.current_price = current_price;
    if (status !== undefined) {
      updates.status = status;
      if (status === 'closed') updates.closed_at = new Date().toISOString();
    }

    const { data, error } = await supabase
      .from('ai_contract_trades')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ trade: data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

// DELETE: 删除记录（仅已平仓），或重置所有模拟记录（?reset_mock=1）
export async function DELETE(request: Request) {
  try {
    const user = requireAuth(request);
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    const resetMock = url.searchParams.get('reset_mock') === '1';

    const supabase = getServiceClient();

    if (resetMock) {
      // 删除该用户所有模拟交易记录
      const { error } = await supabase
        .from('ai_contract_trades')
        .delete()
        .eq('user_id', user.userId)
        .eq('source', 'mock');
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ message: '模拟记录已重置' });
    }

    if (!id) return NextResponse.json({ error: '缺少 id' }, { status: 400 });

    const { error } = await supabase
      .from('ai_contract_trades')
      .delete()
      .eq('id', id)
      .eq('user_id', user.userId)
      .eq('status', 'closed');

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ message: '已删除' });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
