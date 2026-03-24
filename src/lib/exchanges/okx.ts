// ============================================================================
// OKX 适配器 - OKX Spot / USDT-M Swap / COIN-M Swap
// ============================================================================

import { BaseExchange } from './base';
import { ExchangeApiError } from './types';
import type {
  ExchangeId,
  ExchangeConfig,
  MarketType,
  Ticker,
  Kline,
  KlineInterval,
  OrderBook,
  Trade,
  FundingRate,
  OpenInterest,
  SymbolInfo,
  CreateOrderParams,
  ModifyOrderParams,
  Order,
  OrderStatus,
  OrderSide,
  OrderType,
  AccountInfo,
  Balance,
  Position,
  FeeRate,
  SetLeverageParams,
  SetMarginTypeParams,
  WsCallback,
  WsSubscription,
} from './types';

// OKX K线间隔映射
const KLINE_MAP: Record<KlineInterval, string> = {
  '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m',
  '1h': '1H', '2h': '2H', '4h': '4H', '6h': '6H', '8h': '8H', '12h': '12H',
  '1d': '1D', '3d': '3D', '1w': '1W', '1M': '1M',
};

// OKX 产品类型映射
const INST_TYPE_MAP: Record<MarketType, string> = {
  spot: 'SPOT',
  linear: 'SWAP',
  inverse: 'SWAP',
};

const BASE_URL = 'https://www.okx.com';
const TESTNET_URL = 'https://www.okx.com'; // OKX 模拟盘用 header 区分
const WS_PUBLIC = 'wss://ws.okx.com:8443/ws/v5/public';
const WS_PRIVATE = 'wss://ws.okx.com:8443/ws/v5/private';

export class OkxExchange extends BaseExchange {
  readonly id: ExchangeId = 'okx';
  readonly name = 'OKX';

  constructor(config: ExchangeConfig) {
    super(config);
    this.baseUrl = config.testnet ? TESTNET_URL : BASE_URL;
    this.wsUrl = WS_PUBLIC;
  }

  async init(): Promise<void> {
    await this.getSymbols();
  }

  // 获取 OKX 服务器时间
  protected async fetchServerTime(): Promise<number> {
    try {
      const data = await this.request<{ code: string; data: [{ ts: string }] }>({
        method: 'GET',
        path: '/api/v5/public/time',
      });
      if (data.code === '0' && data.data?.[0]?.ts) {
        return Number(data.data[0].ts);
      }
      return Date.now();
    } catch {
      return Date.now();
    }
  }

  // --- 符号转换 ---

  protected toExchangeSymbol(symbol: string): string {
    // BTC/USDT -> BTC-USDT (spot), BTC/USDT:USDT -> BTC-USDT-SWAP
    const parts = symbol.replace(':', '/').split('/');
    const base = parts[0];
    const quote = parts[1] || 'USDT';
    if (this._marketType === 'spot') return `${base}-${quote}`;
    return `${base}-${quote}-SWAP`;
  }

  protected fromExchangeSymbol(exchangeSymbol: string): string {
    // BTC-USDT -> BTC/USDT, BTC-USDT-SWAP -> BTC/USDT
    const parts = exchangeSymbol.split('-');
    return `${parts[0]}/${parts[1]}`;
  }

  // --- 签名 (HMAC-SHA256 + Base64) ---

  protected sign(
    method: string,
    path: string,
    params?: Record<string, string>,
    body?: string
  ): { headers: Record<string, string>; queryString?: string } {
    if (!this.credentials) {
      throw new ExchangeApiError({
        code: 'NO_CREDENTIALS',
        message: 'API credentials required for signed requests',
        exchange: this.id,
      });
    }
    const timestamp = this._syncedNow > 0
      ? new Date(this._syncedNow).toISOString()
      : new Date().toISOString();
    const queryString = params ? new URLSearchParams(params).toString() : '';
    const preSign = `${timestamp}${method}${path}${queryString ? '?' + queryString : ''}${body || ''}`;
    const signature = this.hmacSign(preSign, this.credentials.apiSecret);
    const headers: Record<string, string> = {
      'OK-ACCESS-KEY': this.credentials.apiKey,
      'OK-ACCESS-SIGN': signature,
      'OK-ACCESS-TIMESTAMP': timestamp,
      'OK-ACCESS-PASSPHRASE': this.credentials.passphrase || '',
    };
    if (this.config.testnet) {
      headers['x-simulated-trading'] = '1';
    }
    return { headers, queryString };
  }

  private hmacSign(data: string, secret: string): string {
    if (typeof globalThis.process !== 'undefined') {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const crypto = require('crypto');
        return crypto.createHmac('sha256', secret).update(data).digest('base64');
      } catch {
        // fallback
      }
    }
    throw new ExchangeApiError({
      code: 'SIGN_ERROR',
      message: 'Signing must be done server-side',
      exchange: this.id,
    });
  }

  // --- OKX 统一响应解包 ---

  private unwrap<T>(resp: OkxResponse<T>): T[] {
    if (resp.code !== '0') {
      throw new ExchangeApiError({
        code: resp.code,
        message: resp.msg || 'OKX API Error',
        exchange: this.id,
        raw: resp,
      });
    }
    return resp.data;
  }

  // --- 行情 ---

  async getTicker(symbol: string): Promise<Ticker> {
    const resp = await this.request<OkxResponse<OkxTicker>>({
      method: 'GET',
      path: '/api/v5/market/ticker',
      params: { instId: this.toExchangeSymbol(symbol) },
    });
    const data = this.unwrap(resp);
    return this.parseTicker(data[0], symbol);
  }

  async getTickers(symbols?: string[]): Promise<Ticker[]> {
    const instType = INST_TYPE_MAP[this._marketType];
    const resp = await this.request<OkxResponse<OkxTicker>>({
      method: 'GET',
      path: '/api/v5/market/tickers',
      params: { instType },
    });
    const data = this.unwrap(resp);
    const result = data.map(t => this.parseTicker(t));
    if (symbols && symbols.length > 0) {
      const set = new Set(symbols);
      return result.filter(t => set.has(t.symbol));
    }
    return result;
  }

  async getKlines(
    symbol: string,
    interval: KlineInterval,
    limit = 300,
    startTime?: number,
    endTime?: number
  ): Promise<Kline[]> {
    const params: Record<string, string | number | boolean | undefined> = {
      instId: this.toExchangeSymbol(symbol),
      bar: KLINE_MAP[interval],
      limit: Math.min(limit, 300),
    };
    if (endTime) params.before = endTime;
    if (startTime) params.after = startTime;

    const resp = await this.request<OkxResponse<string[]>>({
      method: 'GET',
      path: '/api/v5/market/candles',
      params,
    });
    const data = this.unwrap(resp);
    return data.map(k => ({
      timestamp: Number(k[0]),
      open: Number(k[1]),
      high: Number(k[2]),
      low: Number(k[3]),
      close: Number(k[4]),
      volume: Number(k[5]),
      quoteVolume: Number(k[7]) || Number(k[5]) * Number(k[4]),
      closed: true,
    })).reverse(); // OKX returns newest first
  }

  async getOrderBook(symbol: string, limit = 20): Promise<OrderBook> {
    const resp = await this.request<OkxResponse<OkxOrderBook>>({
      method: 'GET',
      path: '/api/v5/market/books',
      params: { instId: this.toExchangeSymbol(symbol), sz: Math.min(limit, 400) },
    });
    const data = this.unwrap(resp);
    const book = data[0];
    return {
      symbol,
      exchange: this.id,
      bids: book.bids.map(([p, a]: string[]) => ({ price: Number(p), amount: Number(a) })),
      asks: book.asks.map(([p, a]: string[]) => ({ price: Number(p), amount: Number(a) })),
      timestamp: Number(book.ts),
    };
  }

  async getTrades(symbol: string, limit = 50): Promise<Trade[]> {
    const resp = await this.request<OkxResponse<OkxTrade>>({
      method: 'GET',
      path: '/api/v5/market/trades',
      params: { instId: this.toExchangeSymbol(symbol), limit: Math.min(limit, 500) },
    });
    const data = this.unwrap(resp);
    return data.map(t => ({
      id: t.tradeId,
      symbol,
      exchange: this.id as ExchangeId,
      price: Number(t.px),
      amount: Number(t.sz),
      side: t.side as OrderSide,
      timestamp: Number(t.ts),
      isMaker: false,
    }));
  }

  async getFundingRate(symbol: string): Promise<FundingRate> {
    if (this._marketType === 'spot') {
      throw new ExchangeApiError({ code: 'NOT_SUPPORTED', message: 'Funding rate not available for spot', exchange: this.id });
    }
    const resp = await this.request<OkxResponse<OkxFundingRate>>({
      method: 'GET',
      path: '/api/v5/public/funding-rate',
      params: { instId: this.toExchangeSymbol(symbol) },
    });
    const data = this.unwrap(resp);
    const d = data[0];
    return {
      symbol,
      exchange: this.id,
      fundingRate: Number(d.fundingRate),
      fundingTime: Number(d.fundingTime),
      nextFundingRate: Number(d.nextFundingRate) || undefined,
      nextFundingTime: Number(d.nextFundingTime) || undefined,
    };
  }

  async getFundingRateHistory(
    symbol: string,
    limit = 100,
    startTime?: number,
    endTime?: number
  ): Promise<FundingRate[]> {
    if (this._marketType === 'spot') {
      throw new ExchangeApiError({ code: 'NOT_SUPPORTED', message: 'Funding rate not available for spot', exchange: this.id });
    }
    const params: Record<string, string | number | boolean | undefined> = {
      instId: this.toExchangeSymbol(symbol),
      limit: Math.min(limit, 100),
    };
    if (startTime) params.after = startTime;
    if (endTime) params.before = endTime;

    const resp = await this.request<OkxResponse<OkxFundingRateHist>>({
      method: 'GET',
      path: '/api/v5/public/funding-rate-history',
      params,
    });
    const data = this.unwrap(resp);
    return data.map(d => ({
      symbol,
      exchange: this.id as ExchangeId,
      fundingRate: Number(d.fundingRate),
      fundingTime: Number(d.fundingTime),
    }));
  }

  async getOpenInterest(symbol: string): Promise<OpenInterest> {
    if (this._marketType === 'spot') {
      throw new ExchangeApiError({ code: 'NOT_SUPPORTED', message: 'Open interest not available for spot', exchange: this.id });
    }
    const resp = await this.request<OkxResponse<OkxOpenInterest>>({
      method: 'GET',
      path: '/api/v5/public/open-interest',
      params: { instType: 'SWAP', instId: this.toExchangeSymbol(symbol) },
    });
    const data = this.unwrap(resp);
    const d = data[0];
    return {
      symbol,
      exchange: this.id,
      openInterest: Number(d.oi),
      openInterestValue: Number(d.oiCcy) || Number(d.oi),
      timestamp: Number(d.ts),
    };
  }

  // --- 交易对信息 ---

  async getSymbolInfo(symbol: string): Promise<SymbolInfo> {
    if (this.symbolsCache.size === 0 || Date.now() - this.symbolsCacheTime > this.symbolsCacheTTL) {
      await this.getSymbols();
    }
    const exSym = this.toExchangeSymbol(symbol);
    const info = this.symbolsCache.get(exSym);
    if (!info) {
      throw new ExchangeApiError({ code: 'SYMBOL_NOT_FOUND', message: `Symbol ${symbol} not found`, exchange: this.id });
    }
    return info;
  }

  async getSymbols(): Promise<SymbolInfo[]> {
    const instType = INST_TYPE_MAP[this._marketType];
    const resp = await this.request<OkxResponse<OkxInstrument>>({
      method: 'GET',
      path: '/api/v5/public/instruments',
      params: { instType },
    });
    const data = this.unwrap(resp);
    const symbols: SymbolInfo[] = [];

    for (const s of data) {
      if (s.state !== 'live') continue;
      const base = s.baseCcy || s.ctValCcy || s.instId.split('-')[0];
      const quote = s.quoteCcy || s.settleCcy || 'USDT';
      const info: SymbolInfo = {
        symbol: `${base}/${quote}`,
        baseAsset: base,
        quoteAsset: quote,
        exchangeSymbol: s.instId,
        marketType: this._marketType,
        pricePrecision: this.countDecimals(s.tickSz),
        amountPrecision: this.countDecimals(s.lotSz),
        minAmount: Number(s.minSz),
        minNotional: 1,
        contractSize: s.ctVal ? Number(s.ctVal) : undefined,
        maxLeverage: s.lever ? Number(s.lever) : undefined,
        status: 'trading',
      };
      symbols.push(info);
      this.symbolsCache.set(s.instId, info);
    }
    this.symbolsCacheTime = Date.now();
    return symbols;
  }

  // --- 交易 ---

  async createOrder(params: CreateOrderParams): Promise<Order> {
    const tdMode = this._marketType === 'spot' ? 'cash' : (params.reduceOnly ? 'cross' : 'cross');
    const body: Record<string, unknown> = {
      instId: this.toExchangeSymbol(params.symbol),
      tdMode,
      side: params.side,
      ordType: this.toOkxOrderType(params.type),
      sz: String(params.amount),
    };

    if (params.price) body.px = String(params.price);
    if (params.clientOrderId) body.clOrdId = params.clientOrderId;
    if (params.reduceOnly) body.reduceOnly = true;
    if (params.positionSide && this._marketType !== 'spot') {
      body.posSide = params.positionSide === 'long' ? 'long' : 'short';
    }

    const resp = await this.request<OkxResponse<OkxOrderResult>>({
      method: 'POST',
      path: '/api/v5/trade/order',
      body,
      signed: true,
    });
    const data = this.unwrap(resp);
    const d = data[0];

    if (d.sCode !== '0') {
      throw new ExchangeApiError({ code: d.sCode, message: d.sMsg, exchange: this.id });
    }

    return this.getOrder(params.symbol, d.ordId);
  }

  async cancelOrder(symbol: string, orderId: string): Promise<Order> {
    const resp = await this.request<OkxResponse<OkxOrderResult>>({
      method: 'POST',
      path: '/api/v5/trade/cancel-order',
      body: { instId: this.toExchangeSymbol(symbol), ordId: orderId },
      signed: true,
    });
    this.unwrap(resp);
    return this.getOrder(symbol, orderId);
  }

  async cancelAllOrders(symbol: string): Promise<Order[]> {
    const openOrders = await this.getOpenOrders(symbol);
    for (const order of openOrders) {
      await this.cancelOrder(symbol, order.id);
    }
    return openOrders;
  }

  async modifyOrder(params: ModifyOrderParams): Promise<Order> {
    const body: Record<string, unknown> = {
      instId: this.toExchangeSymbol(params.symbol),
      ordId: params.orderId,
    };
    if (params.price) body.newPx = String(params.price);
    if (params.amount) body.newSz = String(params.amount);

    const resp = await this.request<OkxResponse<OkxOrderResult>>({
      method: 'POST',
      path: '/api/v5/trade/amend-order',
      body,
      signed: true,
    });
    this.unwrap(resp);
    return this.getOrder(params.symbol, params.orderId);
  }

  async getOrder(symbol: string, orderId: string): Promise<Order> {
    const resp = await this.request<OkxResponse<OkxOrderDetail>>({
      method: 'GET',
      path: '/api/v5/trade/order',
      params: { instId: this.toExchangeSymbol(symbol), ordId: orderId },
      signed: true,
    });
    const data = this.unwrap(resp);
    return this.parseOrder(data[0], symbol);
  }

  async getOpenOrders(symbol?: string): Promise<Order[]> {
    const params: Record<string, string | number | boolean | undefined> = {};
    if (symbol) params.instId = this.toExchangeSymbol(symbol);
    params.instType = INST_TYPE_MAP[this._marketType];

    const resp = await this.request<OkxResponse<OkxOrderDetail>>({
      method: 'GET',
      path: '/api/v5/trade/orders-pending',
      params,
      signed: true,
    });
    const data = this.unwrap(resp);
    return data.map(o => this.parseOrder(o, symbol || this.fromExchangeSymbol(o.instId)));
  }

  async getOrderHistory(
    symbol?: string,
    limit = 50,
    startTime?: number,
    endTime?: number
  ): Promise<Order[]> {
    const params: Record<string, string | number | boolean | undefined> = {
      instType: INST_TYPE_MAP[this._marketType],
      limit: Math.min(limit, 100),
    };
    if (symbol) params.instId = this.toExchangeSymbol(symbol);
    if (startTime) params.after = startTime;
    if (endTime) params.before = endTime;

    const resp = await this.request<OkxResponse<OkxOrderDetail>>({
      method: 'GET',
      path: '/api/v5/trade/orders-history',
      params,
      signed: true,
    });
    const data = this.unwrap(resp);
    return data.map(o => this.parseOrder(o, symbol || this.fromExchangeSymbol(o.instId)));
  }

  // --- 账户 ---

  async getAccountInfo(): Promise<AccountInfo> {
    const resp = await this.request<OkxResponse<OkxAccount>>({
      method: 'GET',
      path: '/api/v5/account/balance',
      signed: true,
    });
    const data = this.unwrap(resp);
    const account = data[0];
    const balances: Balance[] = account.details.map(d => ({
      currency: d.ccy,
      free: Number(d.availBal),
      locked: Number(d.frozenBal),
      total: Number(d.cashBal) || Number(d.availBal) + Number(d.frozenBal),
      usdValue: Number(d.eqUsd) || undefined,
    }));

    return {
      exchange: this.id,
      balances,
      totalEquity: Number(account.totalEq),
      availableBalance: Number(account.details.find(d => d.ccy === 'USDT')?.availBal || 0),
      unrealizedPnl: Number(account.details.reduce((sum, d) => sum + Number(d.upl || 0), 0)),
      marginUsed: Number(account.imr) || 0,
      marginRatio: Number(account.mgnRatio) || undefined,
      timestamp: Number(account.uTime),
    };
  }

  async getBalances(): Promise<Balance[]> {
    const account = await this.getAccountInfo();
    return account.balances;
  }

  async getPositions(symbol?: string): Promise<Position[]> {
    if (this._marketType === 'spot') return [];

    const params: Record<string, string | number | boolean | undefined> = {};
    if (symbol) params.instId = this.toExchangeSymbol(symbol);
    params.instType = 'SWAP';

    const resp = await this.request<OkxResponse<OkxPosition>>({
      method: 'GET',
      path: '/api/v5/account/positions',
      params,
      signed: true,
    });
    const data = this.unwrap(resp);

    return data
      .filter(p => Number(p.pos) !== 0)
      .map(p => ({
        symbol: this.fromExchangeSymbol(p.instId),
        exchange: this.id as ExchangeId,
        side: (p.posSide === 'long' || Number(p.pos) > 0 ? 'long' : 'short') as 'long' | 'short',
        size: Math.abs(Number(p.pos)),
        entryPrice: Number(p.avgPx),
        markPrice: Number(p.markPx) || 0,
        liquidationPrice: Number(p.liqPx) || undefined,
        unrealizedPnl: Number(p.upl),
        unrealizedPnlPercent: Number(p.uplRatio) * 100,
        leverage: Number(p.lever),
        marginType: p.mgnMode as 'cross' | 'isolated',
        margin: Number(p.imr) || Number(p.margin) || 0,
        notionalValue: Number(p.notionalUsd) || 0,
        timestamp: Number(p.uTime),
      }));
  }

  async getFeeRate(symbol?: string): Promise<FeeRate> {
    const instType = INST_TYPE_MAP[this._marketType];
    const params: Record<string, string | number | boolean | undefined> = { instType };
    if (symbol) params.instId = this.toExchangeSymbol(symbol);

    const resp = await this.request<OkxResponse<OkxFeeRateData>>({
      method: 'GET',
      path: '/api/v5/account/trade-fee',
      params,
      signed: true,
    });
    const data = this.unwrap(resp);
    const d = data[0];
    return {
      symbol,
      maker: Math.abs(Number(d.maker)),
      taker: Math.abs(Number(d.taker)),
      tier: d.level,
    };
  }

  async setLeverage(params: SetLeverageParams): Promise<void> {
    if (this._marketType === 'spot') return;
    await this.request({
      method: 'POST',
      path: '/api/v5/account/set-leverage',
      body: {
        instId: this.toExchangeSymbol(params.symbol),
        lever: String(params.leverage),
        mgnMode: 'cross',
        posSide: params.positionSide || 'long',
      },
      signed: true,
    });
  }

  async setMarginType(params: SetMarginTypeParams): Promise<void> {
    if (this._marketType === 'spot') return;
    // OKX 通过 account config 设置
    await this.request({
      method: 'POST',
      path: '/api/v5/account/set-position-mode',
      body: { posMode: 'long_short_mode' },
      signed: true,
    });
  }

  // --- WebSocket ---

  subscribeTicker(symbol: string, callback: WsCallback<Ticker>): WsSubscription {
    const channel = `tickers:${this.toExchangeSymbol(symbol)}`;
    return this.createWsSubscription(channel, 'ticker', callback as WsCallback, symbol);
  }

  subscribeKline(
    symbol: string,
    interval: KlineInterval,
    callback: WsCallback<Kline & { symbol: string; interval: KlineInterval }>
  ): WsSubscription {
    const channel = `candle${KLINE_MAP[interval]}:${this.toExchangeSymbol(symbol)}`;
    return this.createWsSubscription(channel, 'kline', callback as WsCallback, symbol, interval);
  }

  subscribeOrderBook(symbol: string, callback: WsCallback<OrderBook>): WsSubscription {
    const channel = `books5:${this.toExchangeSymbol(symbol)}`;
    return this.createWsSubscription(channel, 'orderbook', callback as WsCallback, symbol);
  }

  subscribeTrades(symbol: string, callback: WsCallback<Trade>): WsSubscription {
    const channel = `trades:${this.toExchangeSymbol(symbol)}`;
    return this.createWsSubscription(channel, 'trade', callback as WsCallback, symbol);
  }

  subscribeOrders(callback: WsCallback<Order>): WsSubscription {
    return this.createWsSubscription('orders', 'order_update', callback as WsCallback);
  }

  subscribePositions(callback: WsCallback<Position[]>): WsSubscription {
    return this.createWsSubscription('positions', 'position_update', callback as WsCallback);
  }

  subscribeBalances(callback: WsCallback<Balance[]>): WsSubscription {
    return this.createWsSubscription('account', 'balance_update', callback as WsCallback);
  }

  protected getWsUrl(wsKey: string): string {
    // 私有频道走 private endpoint
    if (['orders', 'positions', 'account'].includes(wsKey)) {
      return WS_PRIVATE;
    }
    return WS_PUBLIC;
  }

  protected onWsOpen(wsKey: string, ws: WebSocket): void {
    // OKX 需要发送订阅消息
    const parts = wsKey.split(':');
    const channel = parts[0];
    const instId = parts[1];

    const args: Record<string, string>[] = [{ channel }];
    if (instId) args[0].instId = instId;

    ws.send(JSON.stringify({ op: 'subscribe', args }));
  }

  protected onWsMessage(wsKey: string, data: unknown): void {
    const d = data as Record<string, unknown>;
    if (d.event === 'subscribe' || d.event === 'error') return;

    const arg = d.arg as Record<string, string> | undefined;
    if (!arg) return;

    const channel = arg.channel;
    const msgData = d.data as Record<string, unknown>[];
    if (!msgData || !Array.isArray(msgData)) return;

    if (channel === 'tickers' && msgData[0]) {
      this.emitWsEvent(wsKey, 'ticker', this.parseTicker(msgData[0] as unknown as OkxTicker));
    } else if (channel?.startsWith('candle') && msgData[0]) {
      const k = msgData[0] as unknown as string[];
      this.emitWsEvent(wsKey, 'kline', {
        symbol: this.fromExchangeSymbol(arg.instId),
        interval: arg.channel.replace('candle', ''),
        timestamp: Number(k[0]),
        open: Number(k[1]),
        high: Number(k[2]),
        low: Number(k[3]),
        close: Number(k[4]),
        volume: Number(k[5]),
        quoteVolume: Number(k[7]) || 0,
        closed: Number(k[8]) === 1,
      });
    } else if (channel === 'books5' && msgData[0]) {
      const book = msgData[0] as { bids: string[][]; asks: string[][]; ts: string };
      this.emitWsEvent(wsKey, 'orderbook', {
        symbol: this.fromExchangeSymbol(arg.instId),
        exchange: this.id,
        bids: book.bids.map(([p, a]: string[]) => ({ price: Number(p), amount: Number(a) })),
        asks: book.asks.map(([p, a]: string[]) => ({ price: Number(p), amount: Number(a) })),
        timestamp: Number(book.ts),
      });
    } else if (channel === 'trades' && msgData[0]) {
      const t = msgData[0] as unknown as OkxTrade;
      this.emitWsEvent(wsKey, 'trade', {
        id: t.tradeId,
        symbol: this.fromExchangeSymbol(arg.instId),
        exchange: this.id,
        price: Number(t.px),
        amount: Number(t.sz),
        side: t.side,
        timestamp: Number(t.ts),
        isMaker: false,
      });
    }
  }

  // --- 工具方法 ---

  private parseTicker(d: OkxTicker, symbol?: string): Ticker {
    return {
      symbol: symbol || this.fromExchangeSymbol(d.instId),
      exchange: this.id,
      last: Number(d.last),
      bid: Number(d.bidPx || 0),
      ask: Number(d.askPx || 0),
      bidSize: Number(d.bidSz || 0),
      askSize: Number(d.askSz || 0),
      high24h: Number(d.high24h || 0),
      low24h: Number(d.low24h || 0),
      volume24h: Number(d.vol24h || 0),
      quoteVolume24h: Number(d.volCcy24h || 0),
      change24h: Number(d.last) - Number(d.open24h || d.last),
      changePercent24h: Number(d.open24h) > 0
        ? ((Number(d.last) - Number(d.open24h)) / Number(d.open24h)) * 100
        : 0,
      timestamp: Number(d.ts),
    };
  }

  private parseOrder(d: OkxOrderDetail, symbol: string): Order {
    return {
      id: d.ordId,
      clientOrderId: d.clOrdId || undefined,
      symbol,
      exchange: this.id,
      side: d.side as OrderSide,
      type: this.fromOkxOrderType(d.ordType),
      status: this.parseOrderStatus(d.state),
      price: Number(d.px || 0),
      amount: Number(d.sz),
      filled: Number(d.accFillSz || 0),
      remaining: Number(d.sz) - Number(d.accFillSz || 0),
      avgPrice: Number(d.avgPx || 0),
      fee: Math.abs(Number(d.fee || 0)),
      feeCurrency: d.feeCcy || '',
      reduceOnly: d.reduceOnly === 'true',
      positionSide: d.posSide as 'long' | 'short' | 'both' | undefined,
      createdAt: Number(d.cTime),
      updatedAt: Number(d.uTime),
    };
  }

  private parseOrderStatus(state: string): OrderStatus {
    const map: Record<string, OrderStatus> = {
      live: 'open',
      partially_filled: 'partially_filled',
      filled: 'filled',
      canceled: 'canceled',
      mmp_canceled: 'canceled',
    };
    return map[state] || 'pending';
  }

  private toOkxOrderType(type: OrderType): string {
    const map: Record<OrderType, string> = {
      limit: 'limit',
      market: 'market',
      stop_limit: 'trigger',
      stop_market: 'trigger',
      trailing_stop: 'move_order_stop',
    };
    return map[type];
  }

  private fromOkxOrderType(type: string): OrderType {
    const map: Record<string, OrderType> = {
      limit: 'limit',
      market: 'market',
      trigger: 'stop_limit',
      move_order_stop: 'trailing_stop',
      post_only: 'limit',
    };
    return map[type] || 'limit';
  }

  private countDecimals(val: string): number {
    if (!val) return 8;
    const parts = val.split('.');
    if (parts.length < 2) return 0;
    return parts[1].length;
  }

  protected handleHttpError(status: number, data: unknown): void {
    const d = data as OkxResponse<unknown>;
    if (d.code && d.code !== '0') {
      throw new ExchangeApiError({
        code: d.code,
        message: d.msg || 'OKX API Error',
        exchange: this.id,
        httpStatus: status,
        raw: data,
      });
    }
    super.handleHttpError(status, data);
  }
}

// --- OKX 原始数据类型 ---

interface OkxResponse<T> {
  code: string;
  msg: string;
  data: T[];
}

interface OkxTicker {
  instId: string;
  last: string;
  bidPx?: string;
  askPx?: string;
  bidSz?: string;
  askSz?: string;
  high24h?: string;
  low24h?: string;
  vol24h?: string;
  volCcy24h?: string;
  open24h?: string;
  ts: string;
}

interface OkxOrderBook {
  bids: string[][];
  asks: string[][];
  ts: string;
}

interface OkxTrade {
  tradeId: string;
  px: string;
  sz: string;
  side: string;
  ts: string;
}

interface OkxFundingRate {
  fundingRate: string;
  fundingTime: string;
  nextFundingRate: string;
  nextFundingTime: string;
}

interface OkxFundingRateHist {
  fundingRate: string;
  fundingTime: string;
}

interface OkxOpenInterest {
  oi: string;
  oiCcy: string;
  ts: string;
}

interface OkxInstrument {
  instId: string;
  baseCcy?: string;
  quoteCcy?: string;
  ctValCcy?: string;
  settleCcy?: string;
  tickSz: string;
  lotSz: string;
  minSz: string;
  ctVal?: string;
  lever?: string;
  state: string;
}

interface OkxOrderResult {
  ordId: string;
  clOrdId: string;
  sCode: string;
  sMsg: string;
}

interface OkxOrderDetail {
  ordId: string;
  clOrdId: string;
  instId: string;
  side: string;
  ordType: string;
  state: string;
  px: string;
  sz: string;
  accFillSz: string;
  avgPx: string;
  fee: string;
  feeCcy: string;
  reduceOnly: string;
  posSide: string;
  cTime: string;
  uTime: string;
}

interface OkxAccount {
  totalEq: string;
  imr: string;
  mgnRatio: string;
  uTime: string;
  details: Array<{
    ccy: string;
    availBal: string;
    frozenBal: string;
    cashBal: string;
    eqUsd: string;
    upl?: string;
  }>;
}

interface OkxPosition {
  instId: string;
  posSide: string;
  pos: string;
  avgPx: string;
  markPx: string;
  liqPx: string;
  upl: string;
  uplRatio: string;
  lever: string;
  mgnMode: string;
  imr: string;
  margin?: string;
  notionalUsd: string;
  uTime: string;
}

interface OkxFeeRateData {
  maker: string;
  taker: string;
  level: string;
}
