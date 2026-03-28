// ============================================================================
// 每日统计重置 API（应由 cron job 每天调用）
// ============================================================================

import { NextResponse } from 'next/server';
import { resetDailyStats } from '@/lib/trading-engine';

// POST /api/trading/reset-daily
export async function POST(request: Request) {
  try {
    // 通过 cron secret 验证
    const authHeader = request.headers.get('Authorization');
    const cronSecret = process.env.CRON_SECRET;
    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const count = await resetDailyStats();
    return NextResponse.json({ success: true, resetCount: count });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '重置失败';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
