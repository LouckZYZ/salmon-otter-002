// AI交易配置 - 保存/读取用户配置
import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase';
import { requireAuth, apiErrorResponse } from '@/lib/api-helpers';

// GET: 读取用户的AI交易配置
export async function GET(request: Request) {
  try {
    const user = requireAuth(request);
    const supabase = getServiceClient();

    const { data, error } = await supabase
      .from('ai_trading_config')
      .select('*')
      .eq('user_id', user.userId)
      .single();

    if (error && error.code !== 'PGRST116') {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ config: data || null });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

// PUT: 保存/更新用户的AI交易配置（upsert）
export async function PUT(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();
    const supabase = getServiceClient();

    const {
      risk_level, max_position, max_contracts,
      order_amount, leverage, position_mode,
      auto_contracts, mock_total_usdt,
      selected_exchange, auto_trade,
    } = body;

    const { data, error } = await supabase
      .from('ai_trading_config')
      .upsert({
        user_id: user.userId,
        ...(risk_level !== undefined && { risk_level }),
        ...(max_position !== undefined && { max_position }),
        ...(max_contracts !== undefined && { max_contracts }),
        ...(order_amount !== undefined && { order_amount }),
        ...(leverage !== undefined && { leverage }),
        ...(position_mode !== undefined && { position_mode }),
        ...(auto_contracts !== undefined && { auto_contracts }),
        ...(mock_total_usdt !== undefined && { mock_total_usdt }),
        ...(selected_exchange !== undefined && { selected_exchange }),
        ...(auto_trade !== undefined && { auto_trade }),
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ config: data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
