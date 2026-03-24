// POST /api/exchange/account/leverage  - 设置杠杆
// Body: { exchange, symbol, leverage, positionSide?, marketType?, apiKeyId? }
import { NextResponse } from 'next/server';
import { requireAuth, getUserExchange, apiErrorResponse, AuthError } from '@/lib/api-helpers';
import type { ExchangeId, MarketType, PositionSide } from '@/lib/exchanges/types';

export async function POST(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();

    const { exchange: exchangeId, symbol, leverage, positionSide, marketType = 'linear', apiKeyId } = body as {
      exchange: ExchangeId;
      symbol: string;
      leverage: number;
      positionSide?: PositionSide;
      marketType?: MarketType;
      apiKeyId?: string;
    };

    if (!exchangeId || !symbol || !leverage) {
      return NextResponse.json({ error: '缺少必要参数: exchange, symbol, leverage' }, { status: 400 });
    }

    const ex = await getUserExchange(user.userId, exchangeId, { apiKeyId, marketType });
    await ex.setLeverage({ symbol, leverage, positionSide });

    return NextResponse.json({ data: { symbol, leverage, positionSide }, message: '杠杆设置成功' });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return apiErrorResponse(error);
  }
}
