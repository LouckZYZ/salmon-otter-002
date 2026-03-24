// POST /api/exchange/trade/order  - 下单
// Body: { exchange, symbol, side, type, amount, price?, ... }
import { NextResponse } from 'next/server';
import { requireAuth, getUserExchange, apiErrorResponse, AuthError } from '@/lib/api-helpers';
import type { ExchangeId, MarketType, CreateOrderParams } from '@/lib/exchanges/types';

export async function POST(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();

    const {
      exchange: exchangeId,
      marketType = 'linear',
      apiKeyId,
      ...orderParams
    } = body as {
      exchange: ExchangeId;
      marketType?: MarketType;
      apiKeyId?: string;
    } & CreateOrderParams;

    if (!exchangeId || !orderParams.symbol || !orderParams.side || !orderParams.type || !orderParams.amount) {
      return NextResponse.json({ error: '缺少必要参数: exchange, symbol, side, type, amount' }, { status: 400 });
    }

    const ex = await getUserExchange(user.userId, exchangeId, { apiKeyId, marketType });
    const order = await ex.createOrder(orderParams);

    return NextResponse.json({ data: order });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return apiErrorResponse(error);
  }
}
