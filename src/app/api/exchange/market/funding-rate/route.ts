// GET /api/exchange/market/funding-rate?exchange=binance&symbol=BTC/USDT
// GET /api/exchange/market/funding-rate?exchange=binance&symbol=BTC/USDT&history=true&limit=100
import { NextResponse } from 'next/server';
import { getPublicExchange, getSearchParam, getRequiredParam, apiErrorResponse } from '@/lib/api-helpers';
import type { ExchangeId, MarketType } from '@/lib/exchanges/types';

export async function GET(request: Request) {
  try {
    const exchangeId = getSearchParam(request, 'exchange') as ExchangeId || 'binance';
    const symbol = getRequiredParam(request, 'symbol');
    const history = getSearchParam(request, 'history') === 'true';
    const marketType = (getSearchParam(request, 'marketType') as MarketType) || 'linear';

    const exchange = getPublicExchange(exchangeId, marketType);

    if (history) {
      const limit = parseInt(getSearchParam(request, 'limit') || '100', 10);
      const startTime = getSearchParam(request, 'startTime');
      const endTime = getSearchParam(request, 'endTime');
      const rates = await exchange.getFundingRateHistory(
        symbol,
        limit,
        startTime ? parseInt(startTime, 10) : undefined,
        endTime ? parseInt(endTime, 10) : undefined
      );
      return NextResponse.json({ data: rates });
    } else {
      const rate = await exchange.getFundingRate(symbol);
      return NextResponse.json({ data: rate });
    }
  } catch (error) {
    return apiErrorResponse(error);
  }
}
