// PUT /api/exchange/trade/modify  - 改单
// Body: { exchange, marketType?, apiKeyId?, orderId, symbol, price?, amount?, stopPrice? }
import { NextResponse } from 'next/server';
import { requireAuth, getUserExchange, apiErrorResponse, AuthError } from '@/lib/api-helpers';
import type { ExchangeId, MarketType, ModifyOrderParams } from '@/lib/exchanges/types';

export async function PUT(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();

    const {
      exchange: exchangeId,
      marketType = 'linear',
      apiKeyId,
      ...modifyParams
    } = body as {
      exchange: ExchangeId;
      marketType?: MarketType;
      apiKeyId?: string;
    } & ModifyOrderParams;

    if (!exchangeId || !modifyParams.orderId || !modifyParams.symbol) {
      return NextResponse.json({ error: '缺少必要参数: exchange, orderId, symbol' }, { status: 400 });
    }

    const ex = await getUserExchange(user.userId, exchangeId, { apiKeyId, marketType });
    const order = await ex.modifyOrder(modifyParams);

    return NextResponse.json({ data: order });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return apiErrorResponse(error);
  }
}
