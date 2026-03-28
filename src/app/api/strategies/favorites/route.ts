// 策略收藏 API
import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase';
import { requireAuth, verifyAuth, apiErrorResponse } from '@/lib/api-helpers';

// GET: 获取用户收藏列表
export async function GET(request: Request) {
  try {
    const user = verifyAuth(request);
    if (!user) return NextResponse.json({ favorites: [] });

    const supabase = getServiceClient();
    const { data, error } = await supabase
      .from('strategy_favorites')
      .select('strategy_id')
      .eq('user_id', user.userId);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({
      favorites: (data || []).map(f => f.strategy_id),
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

// POST: 添加/切换收藏
export async function POST(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();
    const { strategy_id } = body;

    if (!strategy_id) {
      return NextResponse.json({ error: '缺少strategy_id' }, { status: 400 });
    }

    const supabase = getServiceClient();

    // Check if already favorited
    const { data: existing } = await supabase
      .from('strategy_favorites')
      .select('id')
      .eq('user_id', user.userId)
      .eq('strategy_id', strategy_id)
      .maybeSingle();

    if (existing) {
      // Remove favorite
      await supabase
        .from('strategy_favorites')
        .delete()
        .eq('id', existing.id);

      return NextResponse.json({ favorited: false });
    } else {
      // Add favorite
      const { error } = await supabase
        .from('strategy_favorites')
        .insert({ user_id: user.userId, strategy_id });

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      return NextResponse.json({ favorited: true });
    }
  } catch (error) {
    return apiErrorResponse(error);
  }
}
