// ============================================================================
// Bybit 适配器 - Bybit Spot / USDT Perpetual / Inverse Perpetual (V5 API)
// ============================================================================

import { BaseExchange } from './base';
import { ExchangeApiError } from './types';
import type {
  ExchangeId,
  ExchangeConfig,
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

// Bybit K线间隔映射
const KLINE_MAP: Record<KlineInterval, string> = {
  '1m': '1', '3m': '3', '5m': '5', '15m': '15', '30m': '30',
  '1h': '60', '2h': '120', '4h': '240', '6h': '360', '8h': '480', '12h': '720',
  '1d': 'D', '3d': 'D', '1w': 'W', '1M': 'M',
};

// Bybit category 映射
const CATEGORY_MAP = {
  spot: 'spot',
  linear: 'linear',
  inverse: 'inverse',
} as const;

const BASE_URL = 'https://api.bybit.com';
const TESTNET_URL = 'https://api-testnet.bybit.com';
const WS_PUBLIC = 'wss://stream.bybit.com/v5/public/linear';
const WS_PRIVATE = 'wss://stream.bybit.com/v5/private';

export class BybitExchange extends BaseExchange {
  readonly id: ExchangeId = 'bybit';
  readonly name = 'Bybit';

  constructor(config: ExchangeConfig) {
    super(config);
    this.baseUrl = config.testnet ? TESTNET_URL : BASE_URL;
    this.wsUrl = WS_PUBLIC;
  }

  async init(): Promise<void> {
    await this.getSymbols();
  }

  // 获取 Bybit 服务器时间
  protected async fetchServerTime(): Promise<number> {
    try {
      const data = await this.request<BybitResponse<{ timeSecond: string; timeNano: string }>>({
        method: 'GET',
        path: '/v5/market/time',
      });
      return Number(data.result?.timeSecond) * 1000;
    } catch {
      return Date.now();
    }
  }

  // --- 符号转换 ---

  protected toExchangeSymbol(symbol: string): string {
    // BTC/USDT -> BTCUSDT
    return symbol.replace(/[/:]/g, '');
  }

  protected fromExchangeSymbol(exchangeSymbol: string): string {
    const info = this.symbolsCache.get(exchangeSymbol);
    if (info) return info.symbol;
    if (exchangeSymbol.endsWith('USDT')) {
      return `${exchangeSymbol.slice(0, -4)}/USDT`;
    }
    return exchangeSymbol;
  }

  private get category(): string {
    return CATEGORY_MAP[this._marketType];
  }

  // --- 签名 (HMAC-SHA256) ---

  protected sign(
    _method: string,
    _path: string,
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
    const timestamp = this._syncedNow > 0 ? this._syncedNow : Date.now();
    const recvWindow = Math.max(this.config.recvWindow ?? 10000, 10000);
    const queryString = params ? new URLSearchParams(params).toString() : '';
    const preSign = `${timestamp}${this.credentials.apiKey}${recvWindow}${queryString}${body || ''}`;
    const signature = this.hmacSign(preSign, this.credentials.apiSecret);
    return {
      headers: {
        'X-BAPI-API-KEY': this.credentials.apiKey,
        'X-BAPI-SIGN': signature,
        'X-BAPI-TIMESTAMP': String(timestamp),
        'X-BAPI-RECV-WINDOW': String(recvWindow),
      },
      queryString: queryString || undefined,
    };
  }

  private hmacSign(data: string, secret: string): string {
    if (typeof globalThis.process !== 'undefined') {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const crypto = require('crypto');
        return crypto.createHmac('sha256', secret).update(data).digest('hex');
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

  // --- Bybit V5 统一响应解包 ---

  private unwrap<T>(resp: BybitResponse<T>): T {
    if (resp.retCode !== 0) {
      throw new ExchangeApiError({
        code: String(resp.retCode),
        message: resp.retMsg || 'Bybit API Error',
        exchange: this.id,
        raw: resp,
      });
    }
    return resp.result;
  }

  // --- 行情 ---

  async getTicker(symbol: string): Promise<Ticker> {
    const resp = await this.request<BybitResponse<{ list: BybitTicker[] }>>({
      method: 'GET',
      path: '/v5/market/tickers',
      params: { category: this.category, symbol: this.toExchangeSymbol(symbol) },
    });
    const result = this.unwrap(resp);
    return this.parseTicker(result.list[0], symbol);
  }

  async getTickers(symbols?: string[]): Promise<Ticker[]> {
    const resp = await this.request<BybitResponse<{ list: BybitTicker[] }>>({
      method: 'GET',
      path: '/v5/market/tickers',
      params: { category: this.category },
    });
    const result = this.unwrap(resp);
    const all = result.list.map(t => this.parseTicker(t));
    if (symbols && symbols.length > 0) {
      const set = new Set(symbols);
      return all.filter(t => set.has(t.symbol));
    }
    return all;
  }

  async getKlines(
    symbol: string,
    interval: KlineInterval,
    limit = 200,
    startTime?: number,
    endTime?: number
  ): Promise<Kline[]> {
    const params: Record<string, string | number | boolean | undefined> = {
      category: this.category,
      symbol: this.toExchangeSymbol(symbol),
      interval: KLINE_MAP[interval],
      limit: Math.min(limit, 1000),
    };
    if (startTime) params.start = startTime;
    if (endTime) params.end = endTime;

    const resp = await this.request<BybitResponse<{ list: string[][] }>>({
      method: 'GET',
      path: '/v5/market/kline',
      params,
    });
    const result = this.unwrap(resp);
    return result.list.map(k => ({
      timestamp: Number(k[0]),
      open: Number(k[1]),
      high: Number(k[2]),
      low: Number(k[3]),
      close: Number(k[4]),
      volume: Number(k[5]),
      quoteVolume: Number(k[6]) || Number(k[5]) * Number(k[4]),
      closed: true,
    })).reverse(); // Bybit returns newest first
  }

  async getOrderBook(symbol: string, limit = 25): Promise<OrderBook> {
    const resp = await this.request<BybitResponse<BybitOrderBook>>({
      method: 'GET',
      path: '/v5/market/orderbook',
      params: { category: this.category, symbol: this.toExchangeSymbol(symbol), limit },
    });
    const result = this.unwrap(resp);
    return {
      symbol,
      exchange: this.id,
      bids: result.b.map(([p, a]: string[]) => ({ price: Number(p), amount: Number(a) })),
      asks: result.a.map(([p, a]: string[]) => ({ price: Number(p), amount: Number(a) })),
      timestamp: Number(result.ts),
    };
  }

  async getTrades(symbol: string, limit = 50): Promise<Trade[]> {
    const resp = await this.request<BybitResponse<{ list: BybitTrade[] }>>({
      method: 'GET',
      path: '/v5/market/recent-trade',
      params: { category: this.category, symbol: this.toExchangeSymbol(symbol), limit: Math.min(limit, 1000) },
    });
    const result = this.unwrap(resp);
    return result.list.map(t => ({
      id: t.execId,
      symbol,
      exchange: this.id as ExchangeId,
      price: Number(t.price),
      amount: Number(t.size),
      side: t.side.toLowerCase() as OrderSide,
      timestamp: Number(t.time),
      isMaker: t.isBlockTrade,
    }));
  }

  async getFundingRate(symbol: string): Promise<FundingRate> {
    if (this._marketType === 'spot') {
      throw new ExchangeApiError({ code: 'NOT_SUPPORTED', message: 'Funding rate not available for spot', exchange: this.id });
    }
    const resp = await this.request<BybitResponse<{ list: BybitFundingRate[] }>>({
      method: 'GET',
      path: '/v5/market/tickers',
      params: { category: this.category, symbol: this.toExchangeSymbol(symbol) },
    });
    const result = this.unwrap(resp);
    const d = result.list[0];
    return {
      symbol,
      exchange: this.id,
      fundingRate: Number(d.fundingRate || 0),
      fundingTime: Number(d.nextFundingTime || 0),
      nextFundingTime: Number(d.nextFundingTime || 0),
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
      category: this.category,
      symbol: this.toExchangeSymbol(symbol),
      limit: Math.min(limit, 200),
    };
    if (startTime) params.startTime = startTime;
    if (endTime) params.endTime = endTime;

    const resp = await this.request<BybitResponse<{ list: BybitFundingRateHist[] }>>({
      method: 'GET',
      path: '/v5/market/funding/history',
      params,
    });
    const result = this.unwrap(resp);
    return result.list.map(d => ({
      symbol,
      exchange: this.id as ExchangeId,
      fundingRate: Number(d.fundingRate),
      fundingTime: Number(d.fundingRateTimestamp),
    }));
  }

  async getOpenInterest(symbol: string): Promise<OpenInterest> {
    if (this._marketType === 'spot') {
      throw new ExchangeApiError({ code: 'NOT_SUPPORTED', message: 'Open interest not available for spot', exchange: this.id });
    }
    const resp = await this.request<BybitResponse<{ list: BybitOpenInterest[] }>>({
      method: 'GET',
      path: '/v5/market/open-interest',
      params: {
        category: this.category,
        symbol: this.toExchangeSymbol(symbol),
        intervalTime: '5min',
        limit: 1,
      },
    });
    const result = this.unwrap(resp);
    const d = result.list[0];
    return {
      symbol,
      exchange: this.id,
      openInterest: Number(d.openInterest),
      openInterestValue: Number(d.openInterest), // Bybit returns in coin
      timestamp: Number(d.timestamp),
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
    const resp = await this.request<BybitResponse<{ list: BybitInstrument[] }>>({
      method: 'GET',
      path: '/v5/market/instruments-info',
      params: { category: this.category },
    });
    const result = this.unwrap(resp);
    const symbols: SymbolInfo[] = [];

    for (const s of result.list) {
      if (s.status !== 'Trading') continue;
      const info: SymbolInfo = {
        symbol: `${s.baseCoin}/${s.quoteCoin || s.settleCoin || 'USDT'}`,
        baseAsset: s.baseCoin,
        quoteAsset: s.quoteCoin || s.settleCoin || 'USDT',
        exchangeSymbol: s.symbol,
        marketType: this._marketType,
        pricePrecision: this.countDecimals(s.priceFilter?.tickSize),
        amountPrecision: this.countDecimals(s.lotSizeFilter?.qtyStep || s.lotSizeFilter?.basePrecision),
        minAmount: Number(s.lotSizeFilter?.minOrderQty || s.lotSizeFilter?.minOrderAmt || 0),
        minNotional: Number(s.lotSizeFilter?.minOrderAmt || 1),
        contractSize: s.contractSize ? Number(s.contractSize) : undefined,
        maxLeverage: s.leverageFilter?.maxLeverage ? Number(s.leverageFilter.maxLeverage) : undefined,
        status: 'trading',
      };
      symbols.push(info);
      this.symbolsCache.set(s.symbol, info);
    }
    this.symbolsCacheTime = Date.now();
    return symbols;
  }

  // --- 交易 ---

  async createOrder(params: CreateOrderParams): Promise<Order> {
    const body: Record<string, unknown> = {
      category: this.category,
      symbol: this.toExchangeSymbol(params.symbol),
      side: params.side === 'buy' ? 'Buy' : 'Sell',
      orderType: params.type === 'market' ? 'Market' : 'Limit',
      qty: String(params.amount),
    };

    if (params.price) body.price = String(params.price);
    if (params.timeInForce) body.timeInForce = params.timeInForce;
    else if (params.type === 'limit') body.timeInForce = 'GTC';
    if (params.reduceOnly) body.reduceOnly = true;
    if (params.positionSide && this._marketType !== 'spot') {
      body.positionIdx = params.positionSide === 'long' ? 1 : 2;
    }
    if (params.clientOrderId) body.orderLinkId = params.clientOrderId;
    if (params.stopPrice) body.triggerPrice = String(params.stopPrice);

    const resp = await this.request<BybitResponse<{ orderId: string; orderLinkId: string }>>({
      method: 'POST',
      path: '/v5/order/create',
      body,
      signed: true,
    });
    const result = this.unwrap(resp);
    return this.getOrder(params.symbol, result.orderId);
  }

  async cancelOrder(symbol: string, orderId: string): Promise<Order> {
    await this.request<BybitResponse<{ orderId: string }>>({
      method: 'POST',
      path: '/v5/order/cancel',
      body: { category: this.category, symbol: this.toExchangeSymbol(symbol), orderId },
      signed: true,
    });
    return this.getOrder(symbol, orderId);
  }

  async cancelAllOrders(symbol: string): Promise<Order[]> {
    await this.request<BybitResponse<{ list: { orderId: string }[] }>>({
      method: 'POST',
      path: '/v5/order/cancel-all',
      body: { category: this.category, symbol: this.toExchangeSymbol(symbol) },
      signed: true,
    });
    return [];
  }

  async modifyOrder(params: ModifyOrderParams): Promise<Order> {
    const body: Record<string, unknown> = {
      category: this.category,
      symbol: this.toExchangeSymbol(params.symbol),
      orderId: params.orderId,
    };
    if (params.price) body.price = String(params.price);
    if (params.amount) body.qty = String(params.amount);

    await this.request<BybitResponse<{ orderId: string }>>({
      method: 'POST',
      path: '/v5/order/amend',
      body,
      signed: true,
    });
    return this.getOrder(params.symbol, params.orderId);
  }

  async getOrder(symbol: string, orderId: string): Promise<Order> {
    const resp = await this.request<BybitResponse<{ list: BybitOrder[] }>>({
      method: 'GET',
      path: '/v5/order/realtime',
      params: { category: this.category, symbol: this.toExchangeSymbol(symbol), orderId },
      signed: true,
    });
    const result = this.unwrap(resp);
    return this.parseOrder(result.list[0], symbol);
  }

  async getOpenOrders(symbol?: string): Promise<Order[]> {
    const params: Record<string, string | number | boolean | undefined> = {
      category: this.category,
    };
    if (symbol) params.symbol = this.toExchangeSymbol(symbol);

    const resp = await this.request<BybitResponse<{ list: BybitOrder[] }>>({
      method: 'GET',
      path: '/v5/order/realtime',
      params,
      signed: true,
    });
    const result = this.unwrap(resp);
    return result.list.map(o => this.parseOrder(o, symbol || this.fromExchangeSymbol(o.symbol)));
  }

  async getOrderHistory(
    symbol?: string,
    limit = 50,
    startTime?: number,
    endTime?: number
  ): Promise<Order[]> {
    const params: Record<string, string | number | boolean | undefined> = {
      category: this.category,
      limit: Math.min(limit, 50),
    };
    if (symbol) params.symbol = this.toExchangeSymbol(symbol);
    if (startTime) params.startTime = startTime;
    if (endTime) params.endTime = endTime;

    const resp = await this.request<BybitResponse<{ list: BybitOrder[] }>>({
      method: 'GET',
      path: '/v5/order/history',
      params,
      signed: true,
    });
    const result = this.unwrap(resp);
    return result.list.map(o => this.parseOrder(o, symbol || this.fromExchangeSymbol(o.symbol)));
  }

  // --- 账户 ---

  async getAccountInfo(): Promise<AccountInfo> {
    const resp = await this.request<BybitResponse<{ list: BybitWalletBalance[] }>>({
      method: 'GET',
      path: '/v5/account/wallet-balance',
      params: { accountType: 'UNIFIED' },
      signed: true,
    });
    const result = this.unwrap(resp);
    const wallet = result.list[0];

    const balances: Balance[] = wallet.coin.map(c => ({
      currency: c.coin,
      free: Number(c.availableToWithdraw),
      locked: Number(c.locked),
      total: Number(c.walletBalance),
      usdValue: Number(c.usdValue) || undefined,
    }));

    return {
      exchange: this.id,
      balances,
      totalEquity: Number(wallet.totalEquity),
      availableBalance: Number(wallet.totalAvailableBalance),
      unrealizedPnl: Number(wallet.totalPerpUPL || 0),
      marginUsed: Number(wallet.totalInitialMargin || 0),
      marginRatio: Number(wallet.accountIMRate || 0) * 100,
      timestamp: Date.now(),
    };
  }

  async getBalances(): Promise<Balance[]> {
    const account = await this.getAccountInfo();
    return account.balances;
  }

  async getPositions(symbol?: string): Promise<Position[]> {
    if (this._marketType === 'spot') return [];

    const params: Record<string, string | number | boolean | undefined> = {
      category: this.category,
    };
    if (symbol) params.symbol = this.toExchangeSymbol(symbol);

    const resp = await this.request<BybitResponse<{ list: BybitPosition[] }>>({
      method: 'GET',
      path: '/v5/position/list',
      params,
      signed: true,
    });
    const result = this.unwrap(resp);

    return result.list
      .filter(p => Number(p.size) !== 0)
      .map(p => ({
        symbol: this.fromExchangeSymbol(p.symbol),
        exchange: this.id as ExchangeId,
        side: p.side === 'Buy' ? 'long' as const : 'short' as const,
        size: Number(p.size),
        entryPrice: Number(p.avgPrice),
        markPrice: Number(p.markPrice),
        liquidationPrice: Number(p.liqPrice) || undefined,
        unrealizedPnl: Number(p.unrealisedPnl),
        unrealizedPnlPercent: Number(p.avgPrice) > 0
          ? (Number(p.unrealisedPnl) / (Number(p.size) * Number(p.avgPrice))) * 100 * Number(p.leverage)
          : 0,
        leverage: Number(p.leverage),
        marginType: p.tradeMode === '0' ? 'cross' as const : 'isolated' as const,
        margin: Number(p.positionIM || 0),
        notionalValue: Number(p.positionValue || 0),
        timestamp: Number(p.updatedTime),
      }));
  }

  async getFeeRate(symbol?: string): Promise<FeeRate> {
    const resp = await this.request<BybitResponse<{ list: BybitFeeRateData[] }>>({
      method: 'GET',
      path: '/v5/account/fee-rate',
      params: {
        category: this.category,
        symbol: symbol ? this.toExchangeSymbol(symbol) : undefined,
      },
      signed: true,
    });
    const result = this.unwrap(resp);
    const d = result.list[0];
    return {
      symbol,
      maker: Number(d.makerFeeRate),
      taker: Number(d.takerFeeRate),
    };
  }

  async setLeverage(params: SetLeverageParams): Promise<void> {
    if (this._marketType === 'spot') return;
    await this.request({
      method: 'POST',
      path: '/v5/position/set-leverage',
      body: {
        category: this.category,
        symbol: this.toExchangeSymbol(params.symbol),
        buyLeverage: String(params.leverage),
        sellLeverage: String(params.leverage),
      },
      signed: true,
    });
  }

  async setMarginType(params: SetMarginTypeParams): Promise<void> {
    if (this._marketType === 'spot') return;
    await this.request({
      method: 'POST',
      path: '/v5/position/switch-isolated',
      body: {
        category: this.category,
        symbol: this.toExchangeSymbol(params.symbol),
        tradeMode: params.marginType === 'cross' ? 0 : 1,
        buyLeverage: '10',
        sellLeverage: '10',
      },
      signed: true,
    });
  }

  // --- WebSocket ---

  subscribeTicker(symbol: string, callback: WsCallback<Ticker>): WsSubscription {
    const topic = `tickers.${this.toExchangeSymbol(symbol)}`;
    return this.createWsSubscription(topic, 'ticker', callback as WsCallback, symbol);
  }

  subscribeKline(
    symbol: string,
    interval: KlineInterval,
    callback: WsCallback<Kline & { symbol: string; interval: KlineInterval }>
  ): WsSubscription {
    const topic = `kline.${KLINE_MAP[interval]}.${this.toExchangeSymbol(symbol)}`;
    return this.createWsSubscription(topic, 'kline', callback as WsCallback, symbol, interval);
  }

  subscribeOrderBook(symbol: string, callback: WsCallback<OrderBook>): WsSubscription {
    const topic = `orderbook.25.${this.toExchangeSymbol(symbol)}`;
    return this.createWsSubscription(topic, 'orderbook', callback as WsCallback, symbol);
  }

  subscribeTrades(symbol: string, callback: WsCallback<Trade>): WsSubscription {
    const topic = `publicTrade.${this.toExchangeSymbol(symbol)}`;
    return this.createWsSubscription(topic, 'trade', callback as WsCallback, symbol);
  }

  subscribeOrders(callback: WsCallback<Order>): WsSubscription {
    return this.createWsSubscription('order', 'order_update', callback as WsCallback);
  }

  subscribePositions(callback: WsCallback<Position[]>): WsSubscription {
    return this.createWsSubscription('position', 'position_update', callback as WsCallback);
  }

  subscribeBalances(callback: WsCallback<Balance[]>): WsSubscription {
    return this.createWsSubscription('wallet', 'balance_update', callback as WsCallback);
  }

  protected getWsUrl(wsKey: string): string {
    if (['order', 'position', 'wallet'].includes(wsKey)) {
      return WS_PRIVATE;
    }
    const mt = this._marketType;
    return `wss://stream.bybit.com/v5/public/${mt}`;
  }

  protected onWsOpen(wsKey: string, ws: WebSocket): void {
    ws.send(JSON.stringify({ op: 'subscribe', args: [wsKey] }));
  }

  protected onWsMessage(wsKey: string, data: unknown): void {
    const d = data as Record<string, unknown>;
    if (d.op === 'subscribe') return;

    const topic = d.topic as string;
    const msgData = d.data as Record<string, unknown> | Record<string, unknown>[];
    if (!topic || !msgData) return;

    if (topic.startsWith('tickers.')) {
      this.emitWsEvent(wsKey, 'ticker', this.parseTicker(msgData as unknown as BybitTicker));
    } else if (topic.startsWith('kline.') && Array.isArray(msgData) && msgData[0]) {
      const k = msgData[0] as Record<string, string>;
      this.emitWsEvent(wsKey, 'kline', {
        symbol: this.fromExchangeSymbol(topic.split('.')[2]),
        interval: topic.split('.')[1],
        timestamp: Number(k.start),
        open: Number(k.open),
        high: Number(k.high),
        low: Number(k.low),
        close: Number(k.close),
        volume: Number(k.volume),
        quoteVolume: Number(k.turnover || 0),
        closed: k.confirm === 'true',
      });
    } else if (topic.startsWith('orderbook.') && msgData) {
      const book = msgData as { b: string[][]; a: string[][]; ts?: number };
      this.emitWsEvent(wsKey, 'orderbook', {
        symbol: this.fromExchangeSymbol(topic.split('.')[2]),
        exchange: this.id,
        bids: (book.b || []).map(([p, a]: string[]) => ({ price: Number(p), amount: Number(a) })),
        asks: (book.a || []).map(([p, a]: string[]) => ({ price: Number(p), amount: Number(a) })),
        timestamp: Number(book.ts || Date.now()),
      });
    } else if (topic.startsWith('publicTrade.') && Array.isArray(msgData) && msgData[0]) {
      const t = msgData[0] as Record<string, string>;
      this.emitWsEvent(wsKey, 'trade', {
        id: t.i,
        symbol: this.fromExchangeSymbol(topic.split('.')[1]),
        exchange: this.id,
        price: Number(t.p),
        amount: Number(t.v),
        side: t.S === 'Buy' ? 'buy' : 'sell',
        timestamp: Number(t.T),
        isMaker: false,
      });
    }
  }

  // --- 工具方法 ---

  private parseTicker(d: BybitTicker, symbol?: string): Ticker {
    return {
      symbol: symbol || this.fromExchangeSymbol(d.symbol),
      exchange: this.id,
      last: Number(d.lastPrice),
      bid: Number(d.bid1Price || 0),
      ask: Number(d.ask1Price || 0),
      bidSize: Number(d.bid1Size || 0),
      askSize: Number(d.ask1Size || 0),
      high24h: Number(d.highPrice24h || 0),
      low24h: Number(d.lowPrice24h || 0),
      volume24h: Number(d.volume24h || 0),
      quoteVolume24h: Number(d.turnover24h || 0),
      change24h: Number(d.lastPrice) - Number(d.prevPrice24h || d.lastPrice),
      changePercent24h: Number(d.price24hPcnt || 0) * 100,
      openInterest: d.openInterest ? Number(d.openInterest) : undefined,
      fundingRate: d.fundingRate ? Number(d.fundingRate) : undefined,
      nextFundingTime: d.nextFundingTime ? Number(d.nextFundingTime) : undefined,
      timestamp: Date.now(),
    };
  }

  private parseOrder(d: BybitOrder, symbol: string): Order {
    return {
      id: d.orderId,
      clientOrderId: d.orderLinkId || undefined,
      symbol,
      exchange: this.id,
      side: d.side === 'Buy' ? 'buy' as OrderSide : 'sell' as OrderSide,
      type: this.fromBybitOrderType(d.orderType),
      status: this.parseOrderStatus(d.orderStatus),
      price: Number(d.price || 0),
      amount: Number(d.qty),
      filled: Number(d.cumExecQty || 0),
      remaining: Number(d.leavesQty || 0),
      avgPrice: Number(d.avgPrice || 0),
      stopPrice: d.triggerPrice ? Number(d.triggerPrice) : undefined,
      fee: Number(d.cumExecFee || 0),
      feeCurrency: '',
      reduceOnly: d.reduceOnly === true || d.reduceOnly === 'true',
      positionSide: d.positionIdx === 1 ? 'long' : d.positionIdx === 2 ? 'short' : 'both',
      timeInForce: d.timeInForce as 'GTC' | 'IOC' | 'FOK' | 'GTX' | undefined,
      createdAt: Number(d.createdTime),
      updatedAt: Number(d.updatedTime),
    };
  }

  private parseOrderStatus(status: string): OrderStatus {
    const map: Record<string, OrderStatus> = {
      New: 'open',
      PartiallyFilled: 'partially_filled',
      Filled: 'filled',
      Cancelled: 'canceled',
      Rejected: 'rejected',
      Deactivated: 'expired',
      Untriggered: 'pending',
      Triggered: 'open',
    };
    return map[status] || 'pending';
  }

  private fromBybitOrderType(type: string): OrderType {
    const map: Record<string, OrderType> = {
      Limit: 'limit',
      Market: 'market',
    };
    return map[type] || 'limit';
  }

  private countDecimals(val?: string): number {
    if (!val) return 8;
    const parts = val.split('.');
    if (parts.length < 2) return 0;
    return parts[1].length;
  }

  protected handleHttpError(status: number, data: unknown): void {
    const d = data as BybitResponse<unknown>;
    if (d.retCode !== undefined && d.retCode !== 0) {
      throw new ExchangeApiError({
        code: String(d.retCode),
        message: d.retMsg || 'Bybit API Error',
        exchange: this.id,
        httpStatus: status,
        raw: data,
      });
    }
    super.handleHttpError(status, data);
  }
}

// --- Bybit 原始数据类型 ---

interface BybitResponse<T> {
  retCode: number;
  retMsg: string;
  result: T;
}

interface BybitTicker {
  symbol: string;
  lastPrice: string;
  bid1Price?: string;
  ask1Price?: string;
  bid1Size?: string;
  ask1Size?: string;
  highPrice24h?: string;
  lowPrice24h?: string;
  volume24h?: string;
  turnover24h?: string;
  prevPrice24h?: string;
  price24hPcnt?: string;
  openInterest?: string;
  fundingRate?: string;
  nextFundingTime?: string;
}

interface BybitOrderBook {
  b: string[][];
  a: string[][];
  ts: number;
}

interface BybitTrade {
  execId: string;
  price: string;
  size: string;
  side: string;
  time: string;
  isBlockTrade: boolean;
}

interface BybitFundingRate {
  fundingRate?: string;
  nextFundingTime?: string;
}

interface BybitFundingRateHist {
  fundingRate: string;
  fundingRateTimestamp: string;
}

interface BybitOpenInterest {
  openInterest: string;
  timestamp: string;
}

interface BybitInstrument {
  symbol: string;
  baseCoin: string;
  quoteCoin?: string;
  settleCoin?: string;
  status: string;
  contractSize?: string;
  priceFilter?: { tickSize: string };
  lotSizeFilter?: {
    qtyStep?: string;
    basePrecision?: string;
    minOrderQty?: string;
    minOrderAmt?: string;
  };
  leverageFilter?: { maxLeverage: string };
}

interface BybitOrder {
  orderId: string;
  orderLinkId: string;
  symbol: string;
  side: string;
  orderType: string;
  orderStatus: string;
  price: string;
  qty: string;
  cumExecQty: string;
  leavesQty: string;
  avgPrice: string;
  cumExecFee: string;
  triggerPrice?: string;
  reduceOnly: boolean | string;
  positionIdx: number;
  timeInForce: string;
  createdTime: string;
  updatedTime: string;
}

interface BybitWalletBalance {
  totalEquity: string;
  totalAvailableBalance: string;
  totalPerpUPL?: string;
  totalInitialMargin?: string;
  accountIMRate?: string;
  coin: Array<{
    coin: string;
    availableToWithdraw: string;
    locked: string;
    walletBalance: string;
    usdValue?: string;
  }>;
}

interface BybitPosition {
  symbol: string;
  side: string;
  size: string;
  avgPrice: string;
  markPrice: string;
  liqPrice: string;
  unrealisedPnl: string;
  leverage: string;
  tradeMode: string;
  positionIM?: string;
  positionValue?: string;
  updatedTime: string;
}

interface BybitFeeRateData {
  makerFeeRate: string;
  takerFeeRate: string;
}
