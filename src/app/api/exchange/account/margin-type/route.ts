// POST /api/exchange/account/margin-type  - 设置保证金模式
// Body: { exchange, symbol, marginType: 'cross'|'isolated', marketType?, apiKeyId? }
import { NextResponse } from 'next/server';
import { requireAuth, getUserExchange, apiErrorResponse, AuthError } from '@/lib/api-helpers';
import type { ExchangeId, MarketType } from '@/lib/exchanges/types';

export async function POST(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();

    const { exchange: exchangeId, symbol, marginType, marketType = 'linear', apiKeyId } = body as {
      exchange: ExchangeId;
      symbol: string;
      marginType: 'cross' | 'isolated';
      marketType?: MarketType;
      apiKeyId?: string;
    };

    if (!exchangeId || !symbol || !marginType) {
      return NextResponse.json({ error: '缺少必要参数: exchange, symbol, marginType' }, { status: 400 });
    }

    const ex = await getUserExchange(user.userId, exchangeId, { apiKeyId, marketType });
    await ex.setMarginType({ symbol, marginType });

    return NextResponse.json({ data: { symbol, marginType }, message: '保证金模式设置成功' });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return apiErrorResponse(error);
  }
}
