// GET /api/exchange/market/trades?exchange=binance&symbol=BTC/USDT&limit=50
import { NextResponse } from 'next/server';
import { getPublicExchange, getSearchParam, getRequiredParam, apiErrorResponse } from '@/lib/api-helpers';
import type { ExchangeId, MarketType } from '@/lib/exchanges/types';

export async function GET(request: Request) {
  try {
    const exchangeId = getSearchParam(request, 'exchange') as ExchangeId || 'binance';
    const symbol = getRequiredParam(request, 'symbol');
    const limit = parseInt(getSearchParam(request, 'limit') || '50', 10);
    const marketType = (getSearchParam(request, 'marketType') as MarketType) || 'linear';

    const exchange = getPublicExchange(exchangeId, marketType);
    const trades = await exchange.getTrades(symbol, limit);

    return NextResponse.json({ data: trades });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
