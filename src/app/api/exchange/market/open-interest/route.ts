// GET /api/exchange/market/open-interest?exchange=binance&symbol=BTC/USDT
import { NextResponse } from 'next/server';
import { getPublicExchange, getSearchParam, getRequiredParam, apiErrorResponse } from '@/lib/api-helpers';
import type { ExchangeId, MarketType } from '@/lib/exchanges/types';

export async function GET(request: Request) {
  try {
    const exchangeId = getSearchParam(request, 'exchange') as ExchangeId || 'binance';
    const symbol = getRequiredParam(request, 'symbol');
    const marketType = (getSearchParam(request, 'marketType') as MarketType) || 'linear';

    const exchange = getPublicExchange(exchangeId, marketType);
    const oi = await exchange.getOpenInterest(symbol);

    return NextResponse.json({ data: oi });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
