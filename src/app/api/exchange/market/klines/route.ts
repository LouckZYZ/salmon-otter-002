// GET /api/exchange/market/klines?exchange=binance&symbol=BTC/USDT&interval=1h&limit=100
import { NextResponse } from 'next/server';
import { getPublicExchange, getSearchParam, getRequiredParam, apiErrorResponse } from '@/lib/api-helpers';
import { getServiceClient } from '@/lib/supabase';
import type { ExchangeId, KlineInterval, MarketType } from '@/lib/exchanges/types';

// Cache freshness thresholds (ms) by interval
const CACHE_TTL: Record<string, number> = {
  '1m': 60_000,       // 1 min
  '5m': 120_000,      // 2 min
  '15m': 300_000,     // 5 min
  '30m': 600_000,     // 10 min
  '1h': 1_200_000,    // 20 min
  '4h': 3_600_000,    // 1 hour
  '1d': 14_400_000,   // 4 hours
};

export async function GET(request: Request) {
  try {
    const exchangeId = getSearchParam(request, 'exchange') as ExchangeId || 'binance';
    const symbol = getRequiredParam(request, 'symbol');
    const interval = (getSearchParam(request, 'interval') || '1h') as KlineInterval;
    const limit = parseInt(getSearchParam(request, 'limit') || '100', 10);
    const startTime = getSearchParam(request, 'startTime');
    const endTime = getSearchParam(request, 'endTime');
    const marketType = (getSearchParam(request, 'marketType') as MarketType) || 'linear';
    const noCache = getSearchParam(request, 'noCache') === '1';

    // Try DB cache first (only for standard requests without startTime/endTime)
    if (!noCache && !startTime && !endTime && limit <= 500) {
      try {
        const supabase = getServiceClient();
        const { data: cached } = await supabase
          .from('kline_cache')
          .select('kline_data, data_count, updated_at')
          .eq('exchange', exchangeId)
          .eq('symbol', symbol)
          .eq('interval', interval)
          .maybeSingle();

        if (cached && cached.kline_data) {
          const ttl = CACHE_TTL[interval] || 300_000;
          const age = Date.now() - new Date(cached.updated_at).getTime();

          if (age < ttl && cached.data_count >= limit) {
            // Return cached data (trim to requested limit)
            const klines = Array.isArray(cached.kline_data) ? cached.kline_data.slice(-limit) : [];
            const res = NextResponse.json({ data: klines, cached: true });
            res.headers.set('Cache-Control', 'public, s-maxage=2, stale-while-revalidate=5');
            return res;
          }
        }
      } catch {
        // Cache miss - continue to fetch from exchange
      }
    }

    const exchange = getPublicExchange(exchangeId, marketType);
    const klines = await exchange.getKlines(
      symbol,
      interval,
      limit,
      startTime ? parseInt(startTime, 10) : undefined,
      endTime ? parseInt(endTime, 10) : undefined
    );

    // Save to DB cache (async, don't block response)
    if (!startTime && !endTime && klines && klines.length > 0) {
      const supabase = getServiceClient();
      const klineArray = klines as { timestamp: number }[];
      supabase
        .from('kline_cache')
        .upsert({
          exchange: exchangeId,
          symbol,
          interval,
          kline_data: klines,
          data_count: klines.length,
          first_timestamp: klineArray[0]?.timestamp || 0,
          last_timestamp: klineArray[klineArray.length - 1]?.timestamp || 0,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'exchange,symbol,interval' })
        .then(() => {})
        .catch(() => {});
    }

    const res = NextResponse.json({ data: klines });
    res.headers.set('Cache-Control', 'public, s-maxage=2, stale-while-revalidate=5');
    return res;
  } catch (error) {
    return apiErrorResponse(error);
  }
}
