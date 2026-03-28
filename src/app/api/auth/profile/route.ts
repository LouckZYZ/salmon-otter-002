// 用户资料更新 API
import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase';
import { requireAuth, apiErrorResponse } from '@/lib/api-helpers';

// PUT: 更新用户资料
export async function PUT(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();
    const { payment_account, payment_account_type } = body;

    const supabase = getServiceClient();
    const updates: Record<string, unknown> = {};

    if (payment_account !== undefined) updates.payment_account = payment_account;
    if (payment_account_type !== undefined) updates.payment_account_type = payment_account_type;

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: '没有需要更新的内容' }, { status: 400 });
    }

    const { error } = await supabase
      .from('users')
      .update(updates)
      .eq('id', user.userId);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
