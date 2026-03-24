import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase';
import { requireAuth } from '@/lib/api-helpers';

export async function GET(request: Request) {
  try {
    const { userId } = requireAuth(request);
    const supabase = getServiceClient();
    const { data, error } = await supabase
      .from('users')
      .select('id, email, username, avatar_url, membership_level, membership_expires_at, balance, is_admin')
      .eq('id', userId)
      .single();
    if (error || !data) {
      return NextResponse.json({ error: '用户不存在' }, { status: 401 });
    }
    return NextResponse.json({ user: data });
  } catch {
    return NextResponse.json({ error: '未登录' }, { status: 401 });
  }
}
