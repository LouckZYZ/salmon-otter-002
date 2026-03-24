// GET /api/exchange/market/symbols?exchange=binance
// GET /api/exchange/market/symbols?exchange=binance&symbol=BTC/USDT
// GET /api/exchange/market/symbols?exchange=binance&query=BTC  (搜索)
import { NextResponse } from 'next/server';
import { getPublicExchange, getSearchParam, apiErrorResponse } from '@/lib/api-helpers';
import type { ExchangeId, MarketType, SymbolInfo } from '@/lib/exchanges/types';

// Cache symbols in memory (refreshed every 10 min)
let cache: { key: string; data: SymbolInfo[]; time: number } | null = null;
const CACHE_TTL = 10 * 60 * 1000;

export async function GET(request: Request) {
  try {
    const exchangeId = getSearchParam(request, 'exchange') as ExchangeId || 'binance';
    const symbol = getSearchParam(request, 'symbol');
    const query = getSearchParam(request, 'query');
    const marketType = (getSearchParam(request, 'marketType') as MarketType) || 'linear';

    const exchange = getPublicExchange(exchangeId, marketType);

    if (symbol) {
      const info = await exchange.getSymbolInfo(symbol);
      return NextResponse.json({ data: info });
    }

    // Get all symbols (cached)
    const cacheKey = `${exchangeId}:${marketType}`;
    if (!cache || cache.key !== cacheKey || Date.now() - cache.time > CACHE_TTL) {
      const symbols = await exchange.getSymbols();
      cache = { key: cacheKey, data: symbols, time: Date.now() };
    }

    let results = cache.data;

    // Filter by search query
    if (query) {
      const q = query.toUpperCase().trim();
      results = results.filter(s =>
        s.symbol.toUpperCase().includes(q) ||
        s.baseAsset.toUpperCase().includes(q)
      );
    }

      // Only return USDT pairs by default; limit to 500 for full list, no limit when searching
      const limit = query ? 500 : 500;
      results = results
        .filter(s => s.quoteAsset === 'USDT')
        .slice(0, limit)
        .map(s => ({
        symbol: s.symbol,
        baseAsset: s.baseAsset,
        quoteAsset: s.quoteAsset,
        exchangeSymbol: s.exchangeSymbol,
        pricePrecision: s.pricePrecision,
        amountPrecision: s.amountPrecision,
        marketType: s.marketType,
        status: s.status,
      })) as SymbolInfo[];

    return NextResponse.json({ data: results });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
