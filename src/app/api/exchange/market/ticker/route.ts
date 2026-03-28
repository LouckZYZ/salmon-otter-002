// GET /api/exchange/market/ticker?exchange=binance&symbol=BTC/USDT
// GET /api/exchange/market/ticker?exchange=binance  (所有Ticker)
import { NextResponse } from 'next/server';
import { getPublicExchange, getSearchParam, apiErrorResponse } from '@/lib/api-helpers';
import type { ExchangeId, MarketType } from '@/lib/exchanges/types';

export async function GET(request: Request) {
  try {
    const exchangeId = getSearchParam(request, 'exchange') as ExchangeId || 'binance';
    const symbol = getSearchParam(request, 'symbol');
    const marketType = (getSearchParam(request, 'marketType') as MarketType) || 'linear';

    const exchange = getPublicExchange(exchangeId, marketType);

    if (symbol) {
      const ticker = await exchange.getTicker(symbol);
      return NextResponse.json({ data: ticker });
    } else {
      const symbols = getSearchParam(request, 'symbols');
      const symbolList = symbols ? symbols.split(',') : undefined;
      const tickers = await exchange.getTickers(symbolList);
      return NextResponse.json({ data: tickers });
    }
  } catch (error) {
    return apiErrorResponse(error);
  }
}
