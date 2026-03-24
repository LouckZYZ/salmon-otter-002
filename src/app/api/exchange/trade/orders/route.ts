// GET /api/exchange/trade/orders?exchange=binance&symbol=BTC/USDT  - 当前挂单
// GET /api/exchange/trade/orders?exchange=binance&symbol=BTC/USDT&orderId=xxx  - 单个订单
// GET /api/exchange/trade/orders?exchange=binance&history=true&limit=50  - 历史订单
import { NextResponse } from 'next/server';
import { requireAuth, getUserExchange, getSearchParam, getRequiredParam, apiErrorResponse, AuthError } from '@/lib/api-helpers';
import type { ExchangeId, MarketType } from '@/lib/exchanges/types';

export async function GET(request: Request) {
  try {
    const user = requireAuth(request);
    const exchangeId = getRequiredParam(request, 'exchange') as ExchangeId;
    const symbol = getSearchParam(request, 'symbol') || undefined;
    const orderId = getSearchParam(request, 'orderId');
    const history = getSearchParam(request, 'history') === 'true';
    const limit = parseInt(getSearchParam(request, 'limit') || '50', 10);
    const marketType = (getSearchParam(request, 'marketType') as MarketType) || 'linear';
    const apiKeyId = getSearchParam(request, 'apiKeyId') || undefined;
    const startTime = getSearchParam(request, 'startTime');
    const endTime = getSearchParam(request, 'endTime');

    const ex = await getUserExchange(user.userId, exchangeId, { apiKeyId, marketType });

    if (orderId && symbol) {
      const order = await ex.getOrder(symbol, orderId);
      return NextResponse.json({ data: order });
    } else if (history) {
      const orders = await ex.getOrderHistory(
        symbol,
        limit,
        startTime ? parseInt(startTime, 10) : undefined,
        endTime ? parseInt(endTime, 10) : undefined
      );
      return NextResponse.json({ data: orders });
    } else {
      const orders = await ex.getOpenOrders(symbol);
      return NextResponse.json({ data: orders });
    }
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return apiErrorResponse(error);
  }
}
