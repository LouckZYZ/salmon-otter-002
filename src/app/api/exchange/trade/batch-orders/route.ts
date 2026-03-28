// POST /api/exchange/trade/batch-orders  - 批量下单
// Body: { exchange, marketType?, apiKeyId?, orders: CreateOrderParams[] }
import { NextResponse } from 'next/server';
import { requireAuth, getUserExchange, apiErrorResponse, AuthError } from '@/lib/api-helpers';
import type { ExchangeId, MarketType, CreateOrderParams } from '@/lib/exchanges/types';

export async function POST(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();

    const { exchange: exchangeId, marketType = 'linear', apiKeyId, orders } = body as {
      exchange: ExchangeId;
      marketType?: MarketType;
      apiKeyId?: string;
      orders: CreateOrderParams[];
    };

    if (!exchangeId || !orders || !Array.isArray(orders) || orders.length === 0) {
      return NextResponse.json({ error: '缺少必要参数: exchange, orders[]' }, { status: 400 });
    }

    const ex = await getUserExchange(user.userId, exchangeId, { apiKeyId, marketType });
    const result = await ex.batchCreateOrders(orders);

    return NextResponse.json({ data: result });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return apiErrorResponse(error);
  }
}
