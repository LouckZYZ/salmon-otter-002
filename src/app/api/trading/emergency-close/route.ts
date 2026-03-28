// ============================================================================
// 紧急平仓 API
// ============================================================================

import { NextResponse } from 'next/server';
import { requireAuth, handleApiError } from '@/lib/api-helpers';
import { emergencyClose } from '@/lib/trading-engine';

// POST /api/trading/emergency-close
export async function POST(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();
    const { instanceId } = body as { instanceId: string };

    if (!instanceId) {
      return NextResponse.json({ error: '缺少参数: instanceId' }, { status: 400 });
    }

    const result = await emergencyClose(instanceId, user.userId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
