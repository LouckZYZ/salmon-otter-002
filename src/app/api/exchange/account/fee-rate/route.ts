// GET /api/exchange/account/fee-rate?exchange=binance
// GET /api/exchange/account/fee-rate?exchange=binance&symbol=BTC/USDT
import { NextResponse } from 'next/server';
import { requireAuth, getUserExchange, getSearchParam, getRequiredParam, apiErrorResponse, AuthError } from '@/lib/api-helpers';
import type { ExchangeId, MarketType } from '@/lib/exchanges/types';

export async function GET(request: Request) {
  try {
    const user = requireAuth(request);
    const exchangeId = getRequiredParam(request, 'exchange') as ExchangeId;
    const symbol = getSearchParam(request, 'symbol') || undefined;
    const marketType = (getSearchParam(request, 'marketType') as MarketType) || 'linear';
    const apiKeyId = getSearchParam(request, 'apiKeyId') || undefined;

    const ex = await getUserExchange(user.userId, exchangeId, { apiKeyId, marketType });
    const feeRate = await ex.getFeeRate(symbol);

    return NextResponse.json({ data: feeRate });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return apiErrorResponse(error);
  }
}
