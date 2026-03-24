// GET /api/exchange/account/position-mode
// 查询账户持仓模式（单向/双向）
import { NextResponse } from 'next/server';
import { requireAuth, getUserExchange, apiErrorResponse, AuthError } from '@/lib/api-helpers';
import type { ExchangeId } from '@/lib/exchanges/types';
import { BinanceExchange } from '@/lib/exchanges/binance';

export async function GET(request: Request) {
  try {
    const user = requireAuth(request);
    const { searchParams } = new URL(request.url);
    const exchangeId = searchParams.get('exchange') as ExchangeId;
    const apiKeyId = searchParams.get('apiKeyId') || undefined;

    if (!exchangeId) {
      return NextResponse.json({ error: '缺少 exchange 参数' }, { status: 400 });
    }

    const ex = await getUserExchange(user.userId, exchangeId, { apiKeyId, marketType: 'linear' });

    // 只有 Binance 合约支持此接口
    if (ex instanceof BinanceExchange) {
      const result = await (ex as BinanceExchange).getPositionMode();
      return NextResponse.json({ dualSidePosition: result.dualSidePosition });
    }

    // 其他交易所默认单向持仓
    return NextResponse.json({ dualSidePosition: false });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return apiErrorResponse(error);
  }
}
