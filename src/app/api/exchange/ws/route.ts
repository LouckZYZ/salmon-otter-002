// GET /api/exchange/ws - WebSocket 代理路由（通过 SSE 推送实时数据）
// Next.js App Router 不直接支持 WebSocket，使用 Server-Sent Events (SSE) 代替
//
// 用法:
// GET /api/exchange/ws?exchange=binance&channel=ticker&symbol=BTC/USDT
// GET /api/exchange/ws?exchange=binance&channel=kline&symbol=BTC/USDT&interval=1m
// GET /api/exchange/ws?exchange=binance&channel=orderbook&symbol=BTC/USDT
// GET /api/exchange/ws?exchange=binance&channel=trades&symbol=BTC/USDT

import { getPublicExchange, getSearchParam, getRequiredParam } from '@/lib/api-helpers';
import type { ExchangeId, KlineInterval, MarketType } from '@/lib/exchanges/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const exchangeId = getSearchParam(request, 'exchange') as ExchangeId || 'binance';
    const channel = getRequiredParam(request, 'channel') as 'ticker' | 'kline' | 'orderbook' | 'trades';
    const symbol = getRequiredParam(request, 'symbol');
    const interval = (getSearchParam(request, 'interval') || '1m') as KlineInterval;
    const marketType = (getSearchParam(request, 'marketType') as MarketType) || 'linear';

    const exchange = getPublicExchange(exchangeId, marketType);

    const encoder = new TextEncoder();
    let closed = false;

    const stream = new ReadableStream({
      start(controller) {
        const send = (eventName: string, data: unknown) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`));
          } catch {
            closed = true;
          }
        };

        // 发送连接成功事件
        send('connected', { exchange: exchangeId, channel, symbol, timestamp: Date.now() });

        // 根据 channel 订阅不同的 WebSocket 流
        let subscription: { unsubscribe: () => void } | null = null;

        try {
          switch (channel) {
            case 'ticker':
              subscription = exchange.subscribeTicker(symbol, (event) => {
                send('ticker', event.data);
              });
              break;

            case 'kline':
              subscription = exchange.subscribeKline(symbol, interval, (event) => {
                send('kline', event.data);
              });
              break;

            case 'orderbook':
              subscription = exchange.subscribeOrderBook(symbol, (event) => {
                send('orderbook', event.data);
              });
              break;

            case 'trades':
              subscription = exchange.subscribeTrades(symbol, (event) => {
                send('trade', event.data);
              });
              break;

            default:
              send('error', { message: `不支持的频道: ${channel}` });
              controller.close();
              return;
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : '订阅失败';
          send('error', { message });
          controller.close();
          return;
        }

        // 心跳保活
        const heartbeat = setInterval(() => {
          if (closed) {
            clearInterval(heartbeat);
            return;
          }
          send('ping', { timestamp: Date.now() });
        }, 30000);

        // 客户端断开时清理
        request.signal.addEventListener('abort', () => {
          closed = true;
          clearInterval(heartbeat);
          if (subscription) {
            subscription.unsubscribe();
          }
          exchange.dispose().catch(() => {});
          try { controller.close(); } catch { /* already closed */ }
        });
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : '连接失败';
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
