// DELETE /api/exchange/trade/cancel?exchange=binance&symbol=BTC/USDT&orderId=xxx
// DELETE /api/exchange/trade/cancel?exchange=binance&symbol=BTC/USDT&all=true
import { NextResponse } from 'next/server';
import { requireAuth, getUserExchange, getSearchParam, getRequiredParam, apiErrorResponse, AuthError } from '@/lib/api-helpers';
import type { ExchangeId, MarketType } from '@/lib/exchanges/types';

export async function DELETE(request: Request) {
  try {
    const user = requireAuth(request);
    const exchangeId = getRequiredParam(request, 'exchange') as ExchangeId;
    const symbol = getRequiredParam(request, 'symbol');
    const orderId = getSearchParam(request, 'orderId');
    const cancelAll = getSearchParam(request, 'all') === 'true';
    const marketType = (getSearchParam(request, 'marketType') as MarketType) || 'linear';
    const apiKeyId = getSearchParam(request, 'apiKeyId') || undefined;

    const ex = await getUserExchange(user.userId, exchangeId, { apiKeyId, marketType });

    if (cancelAll) {
      const orders = await ex.cancelAllOrders(symbol);
      return NextResponse.json({ data: orders, message: `已撤销 ${orders.length} 个订单` });
    } else if (orderId) {
      const order = await ex.cancelOrder(symbol, orderId);
      return NextResponse.json({ data: order });
    } else {
      return NextResponse.json({ error: '需要 orderId 或 all=true' }, { status: 400 });
    }
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return apiErrorResponse(error);
  }
}
