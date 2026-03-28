// GET /api/exchange/market/depth?exchange=binance&symbol=BTC/USDT&limit=20
import { NextResponse } from 'next/server';
import { getPublicExchange, getSearchParam, getRequiredParam, apiErrorResponse } from '@/lib/api-helpers';
import type { ExchangeId, MarketType } from '@/lib/exchanges/types';

export async function GET(request: Request) {
  try {
    const exchangeId = getSearchParam(request, 'exchange') as ExchangeId || 'binance';
    const symbol = getRequiredParam(request, 'symbol');
    const limit = parseInt(getSearchParam(request, 'limit') || '20', 10);
    const marketType = (getSearchParam(request, 'marketType') as MarketType) || 'linear';

    const exchange = getPublicExchange(exchangeId, marketType);
    const orderBook = await exchange.getOrderBook(symbol, limit);

    return NextResponse.json({ data: orderBook });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
