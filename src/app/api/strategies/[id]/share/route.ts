// ============================================================================
// 策略分享 API - PUT(设置公开/上架) 
// ============================================================================

import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase';
import { requireAuth, apiErrorResponse } from '@/lib/api-helpers';

interface RouteContext {
  params: Promise<{ id: string }>;
}

// --- PUT: 设置分享/上架 ---
export async function PUT(request: Request, context: RouteContext) {
  try {
    const user = requireAuth(request);
    const { id: strategyId } = await context.params;
    const body = await request.json();
    const { is_public, is_for_sale, price, category_id } = body;

    const supabase = getServiceClient();

    // 验证所有权
    const { data: strategy } = await supabase
      .from('strategies')
      .select('author_id, code_encrypted')
      .eq('id', strategyId)
      .single();

    if (!strategy || strategy.author_id !== user.userId) {
      return NextResponse.json({ error: '无权操作此策略' }, { status: 403 });
    }

    const updateData: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (is_public !== undefined) {
      updateData.is_public = is_public;
    }

    if (is_for_sale !== undefined) {
      updateData.is_for_sale = is_for_sale;
      if (is_for_sale && (price === undefined || price <= 0)) {
        return NextResponse.json({ error: '上架需设置价格(>0)' }, { status: 400 });
      }
    }

    if (price !== undefined) {
      updateData.price = price;
    }

    if (category_id !== undefined) {
      updateData.category_id = category_id;
    }

    // 上架时设置状态为published
    if (is_public || is_for_sale) {
      updateData.status = 'published';
    }

    const { data, error } = await supabase
      .from('strategies')
      .update(updateData)
      .eq('id', strategyId)
      .select('id, name, is_public, is_for_sale, price, status')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(data);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
