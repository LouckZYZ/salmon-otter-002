// ============================================================================
// 币安适配器 - Binance Spot / USDT-M Futures / COIN-M Futures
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

// 币安K线间隔映射
const KLINE_MAP: Record<KlineInterval, string> = {
  '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m',
  '1h': '1h', '2h': '2h', '4h': '4h', '6h': '6h', '8h': '8h', '12h': '12h',
  '1d': '1d', '3d': '3d', '1w': '1w', '1M': '1M',
};

// 币安接口基础URL
const URLS: Record<MarketType, { rest: string; ws: string }> = {
  spot: {
    rest: 'https://api.binance.com',
    ws: 'wss://stream.binance.com:9443/ws',
  },
  linear: {
    rest: 'https://fapi.binance.com',
    ws: 'wss://fstream.binance.com/ws',
  },
  inverse: {
    rest: 'https://dapi.binance.com',
    ws: 'wss://dstream.binance.com/ws',
  },
};

const TESTNET_URLS: Record<MarketType, { rest: string; ws: string }> = {
  spot: {
    rest: 'https://testnet.binance.vision',
    ws: 'wss://testnet.binance.vision/ws',
  },
  linear: {
    rest: 'https://testnet.binancefuture.com',
    ws: 'wss://stream.binancefuture.com/ws',
  },
  inverse: {
    rest: 'https://testnet.binancefuture.com',
    ws: 'wss://dstream.binancefuture.com/ws',
  },
};

export class BinanceExchange extends BaseExchange {
  readonly id: ExchangeId = 'binance';
  readonly name = 'Binance';

  constructor(config: ExchangeConfig) {
    super(config);
    const urls = config.testnet ? TESTNET_URLS : URLS;
    const mt = this._marketType;
    this.baseUrl = urls[mt].rest;
    this.wsUrl = urls[mt].ws;
  }

  async init(): Promise<void> {
    // 预加载交易对信息
    await this.getSymbols();
  }

  // 获取币安服务器时间
  protected async fetchServerTime(): Promise<number> {
    const path = this._marketType === 'spot'
      ? '/api/v3/time'
      : this._marketType === 'inverse'
      ? '/dapi/v1/time'
      : '/fapi/v1/time';
    try {
      const data = await this.request<{ serverTime: number }>({ method: 'GET', path });
      return data.serverTime;
    } catch {
      return Date.now();
    }
  }

  // --- 符号转换 ---

  protected toExchangeSymbol(symbol: string): string {
    // BTC/USDT -> BTCUSDT, BTC/USDT:USDT -> BTCUSDT
    return symbol.replace(/\/|:/g, '').replace('USDT', '') === symbol.replace(/[^A-Z]/g, '').replace('USDT', '')
      ? symbol.replace(/[/:]/g, '')
      : symbol.replace(/[/:]/g, '');
  }

  protected fromExchangeSymbol(exchangeSymbol: string): string {
    // BTCUSDT -> BTC/USDT
    const info = this.symbolsCache.get(exchangeSymbol);
    if (info) return info.symbol;
    // 尝试简单解析
    if (exchangeSymbol.endsWith('USDT')) {
      const base = exchangeSymbol.slice(0, -4);
      return `${base}/USDT`;
    }
    if (exchangeSymbol.endsWith('BUSD')) {
      const base = exchangeSymbol.slice(0, -4);
      return `${base}/BUSD`;
    }
    return exchangeSymbol;
  }

  // --- 签名 (HMAC-SHA256) ---

  protected sign(
    _method: string,
    _path: string,
    params?: Record<string, string>,
    _body?: string
  ): { headers: Record<string, string>; queryString?: string } {
    if (!this.credentials) {
      throw new ExchangeApiError({
        code: 'NO_CREDENTIALS',
        message: 'API credentials required for signed requests',
        exchange: this.id,
      });
    }
    // 使用已校准的时间戳（_syncedNow 由 request() 在签名前通过 getSyncedTimestamp() 异步更新）
    const timestamp = this._syncedNow > 0 ? this._syncedNow : Date.now();
    // 强制 recvWindow ≥ 10000ms，兼容最大时钟偏差
    const recvWindow = Math.max(this.config.recvWindow ?? 10000, 10000);
    const allParams: Record<string, string> = {
      ...params,
      timestamp: String(timestamp),
      recvWindow: String(recvWindow),
    };
    const queryString = new URLSearchParams(allParams).toString();
    const signature = this.hmacSign(queryString, this.credentials.apiSecret);
    return {
      headers: {
        'X-MBX-APIKEY': this.credentials.apiKey,
      },
      queryString: `${queryString}&signature=${signature}`,
    };
  }

  private hmacSign(data: string, secret: string): string {
    // 在 Node.js 环境中使用 crypto
    if (typeof globalThis.process !== 'undefined') {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const crypto = require('crypto');
        return crypto.createHmac('sha256', secret).update(data).digest('hex');
      } catch {
        // fallback
      }
    }
    // 浏览器端不应直接签名，应通过API代理
    throw new ExchangeApiError({
      code: 'SIGN_ERROR',
      message: 'Signing must be done server-side',
      exchange: this.id,
    });
  }

  // --- 行情路径 ---

  private get tickerPath(): string {
    return this._marketType === 'spot' ? '/api/v3/ticker/24hr' : '/fapi/v1/ticker/24hr';
  }

  private get klinePath(): string {
    return this._marketType === 'spot' ? '/api/v3/klines' : '/fapi/v1/klines';
  }

  private get depthPath(): string {
    return this._marketType === 'spot' ? '/api/v3/depth' : '/fapi/v1/depth';
  }

  private get tradesPath(): string {
    return this._marketType === 'spot' ? '/api/v3/trades' : '/fapi/v1/trades';
  }

  private get exchangeInfoPath(): string {
    return this._marketType === 'spot' ? '/api/v3/exchangeInfo' : '/fapi/v1/exchangeInfo';
  }

  // --- 行情实现 ---

  async getTicker(symbol: string): Promise<Ticker> {
    const data = await this.request<BinanceTicker>({
      method: 'GET',
      path: this.tickerPath,
      params: { symbol: this.toExchangeSymbol(symbol) },
    });
    return this.parseTicker(data);
  }

  async getTickers(symbols?: string[]): Promise<Ticker[]> {
    const params: Record<string, string> = {};
    // Binance spot supports `symbols` query param; futures does NOT
    if (symbols && symbols.length > 0 && this._marketType === 'spot') {
      params.symbols = JSON.stringify(symbols.map(s => this.toExchangeSymbol(s)));
    }
    const data = await this.request<BinanceTicker[]>({
      method: 'GET',
      path: this.tickerPath,
      params,
    });
    let tickers = data.map(t => this.parseTicker(t));
    // For futures (or whenever symbols filter wasn't sent), filter client-side
    if (symbols && symbols.length > 0) {
      const symbolSet = new Set(symbols);
      tickers = tickers.filter(t => symbolSet.has(t.symbol));
    }
    return tickers;
  }

  async getKlines(
    symbol: string,
    interval: KlineInterval,
    limit = 500,
    startTime?: number,
    endTime?: number
  ): Promise<Kline[]> {
    const data = await this.request<BinanceKline[]>({
      method: 'GET',
      path: this.klinePath,
      params: {
        symbol: this.toExchangeSymbol(symbol),
        interval: KLINE_MAP[interval],
        limit,
        startTime,
        endTime,
      },
    });
    return data.map(k => this.parseKline(k));
  }

  async getOrderBook(symbol: string, limit = 20): Promise<OrderBook> {
    const data = await this.request<BinanceDepth>({
      method: 'GET',
      path: this.depthPath,
      params: { symbol: this.toExchangeSymbol(symbol), limit },
    });
    return {
      symbol,
      exchange: this.id,
      bids: data.bids.map(([p, a]: [string, string]) => ({ price: Number(p), amount: Number(a) })),
      asks: data.asks.map(([p, a]: [string, string]) => ({ price: Number(p), amount: Number(a) })),
      timestamp: Date.now(),
      lastUpdateId: data.lastUpdateId,
    };
  }

  async getTrades(symbol: string, limit = 50): Promise<Trade[]> {
    const data = await this.request<BinanceTrade[]>({
      method: 'GET',
      path: this.tradesPath,
      params: { symbol: this.toExchangeSymbol(symbol), limit },
    });
    return data.map(t => ({
      id: String(t.id),
      symbol,
      exchange: this.id as ExchangeId,
      price: Number(t.price),
      amount: Number(t.qty),
      side: (t.isBuyerMaker ? 'sell' : 'buy') as OrderSide,
      timestamp: t.time,
      isMaker: t.isBuyerMaker,
    }));
  }

  async getFundingRate(symbol: string): Promise<FundingRate> {
    if (this._marketType === 'spot') {
      throw new ExchangeApiError({ code: 'NOT_SUPPORTED', message: 'Funding rate not available for spot', exchange: this.id });
    }
    const data = await this.request<BinanceFundingRate>({
      method: 'GET',
      path: '/fapi/v1/premiumIndex',
      params: { symbol: this.toExchangeSymbol(symbol) },
    });
    return {
      symbol,
      exchange: this.id,
      fundingRate: Number(data.lastFundingRate),
      fundingTime: data.nextFundingTime,
      nextFundingRate: Number(data.markPrice) > 0 ? undefined : undefined,
      nextFundingTime: data.nextFundingTime,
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
    const data = await this.request<BinanceFundingRateHist[]>({
      method: 'GET',
      path: '/fapi/v1/fundingRate',
      params: { symbol: this.toExchangeSymbol(symbol), limit, startTime, endTime },
    });
    return data.map(d => ({
      symbol,
      exchange: this.id as ExchangeId,
      fundingRate: Number(d.fundingRate),
      fundingTime: d.fundingTime,
    }));
  }

  async getOpenInterest(symbol: string): Promise<OpenInterest> {
    if (this._marketType === 'spot') {
      throw new ExchangeApiError({ code: 'NOT_SUPPORTED', message: 'Open interest not available for spot', exchange: this.id });
    }
    const data = await this.request<{ openInterest: string; symbol: string; time: number }>({
      method: 'GET',
      path: '/fapi/v1/openInterest',
      params: { symbol: this.toExchangeSymbol(symbol) },
    });
    const ticker = await this.getTicker(symbol);
    const oi = Number(data.openInterest);
    return {
      symbol,
      exchange: this.id,
      openInterest: oi,
      openInterestValue: oi * ticker.last,
      timestamp: data.time || Date.now(),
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
    const data = await this.request<BinanceExchangeInfo>({
      method: 'GET',
      path: this.exchangeInfoPath,
    });

    const symbols: SymbolInfo[] = [];
    for (const s of data.symbols) {
      if (s.status !== 'TRADING') continue;

      const info: SymbolInfo = {
        symbol: `${s.baseAsset}/${s.quoteAsset}`,
        baseAsset: s.baseAsset,
        quoteAsset: s.quoteAsset,
        exchangeSymbol: s.symbol,
        marketType: this._marketType,
        pricePrecision: s.pricePrecision ?? this.extractPrecision(s.filters, 'PRICE_FILTER', 'tickSize'),
        amountPrecision: s.quantityPrecision ?? this.extractPrecision(s.filters, 'LOT_SIZE', 'stepSize'),
        minAmount: this.extractFilterValue(s.filters, 'LOT_SIZE', 'minQty'),
        minNotional: this.extractFilterValue(s.filters, 'MIN_NOTIONAL', 'notional') ||
                     this.extractFilterValue(s.filters, 'NOTIONAL', 'minNotional') || 5,
        contractSize: s.contractSize ? Number(s.contractSize) : undefined,
        maxLeverage: s.leverageBracket?.[0]?.initialLeverage,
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
    const path = this._marketType === 'spot' ? '/api/v3/order' : '/fapi/v1/order';
    const body: Record<string, string | number | boolean | undefined> = {
      symbol: this.toExchangeSymbol(params.symbol),
      side: params.side.toUpperCase(),
      type: this.toExchangeOrderType(params.type),
      quantity: params.amount,
    };

    if (params.price) body.price = params.price;
    if (params.stopPrice) body.stopPrice = params.stopPrice;
    if (params.timeInForce) body.timeInForce = params.timeInForce;
    else if (params.type === 'limit') body.timeInForce = 'GTC';
    if (params.reduceOnly && this._marketType !== 'spot') body.reduceOnly = 'true';
    if (params.postOnly) body.timeInForce = 'GTX';
    if (params.positionSide && this._marketType !== 'spot') {
      body.positionSide = params.positionSide.toUpperCase();
    }
    if (params.clientOrderId) body.newClientOrderId = params.clientOrderId;

    const data = await this.request<BinanceOrder>({
      method: 'POST',
      path,
      params: body as Record<string, string | number | boolean | undefined>,
      signed: true,
    });
    return this.parseOrder(data, params.symbol);
  }

  async cancelOrder(symbol: string, orderId: string): Promise<Order> {
    const path = this._marketType === 'spot' ? '/api/v3/order' : '/fapi/v1/order';
    const data = await this.request<BinanceOrder>({
      method: 'DELETE',
      path,
      params: { symbol: this.toExchangeSymbol(symbol), orderId },
      signed: true,
    });
    return this.parseOrder(data, symbol);
  }

  async cancelAllOrders(symbol: string): Promise<Order[]> {
    const path = this._marketType === 'spot' ? '/api/v3/openOrders' : '/fapi/v1/allOpenOrders';
    await this.request({
      method: 'DELETE',
      path,
      params: { symbol: this.toExchangeSymbol(symbol) },
      signed: true,
    });
    return []; // 币安批量撤单不返回订单详情
  }

  async modifyOrder(params: ModifyOrderParams): Promise<Order> {
    if (this._marketType === 'spot') {
      throw new ExchangeApiError({ code: 'NOT_SUPPORTED', message: 'Spot does not support order modification', exchange: this.id });
    }
    const body: Record<string, string | number | boolean | undefined> = {
      symbol: this.toExchangeSymbol(params.symbol),
      orderId: params.orderId,
    };
    if (params.price) body.price = params.price;
    if (params.amount) body.quantity = params.amount;

    const data = await this.request<BinanceOrder>({
      method: 'PUT',
      path: '/fapi/v1/order',
      params: body,
      signed: true,
    });
    return this.parseOrder(data, params.symbol);
  }

  async getOrder(symbol: string, orderId: string): Promise<Order> {
    const path = this._marketType === 'spot' ? '/api/v3/order' : '/fapi/v1/order';
    const data = await this.request<BinanceOrder>({
      method: 'GET',
      path,
      params: { symbol: this.toExchangeSymbol(symbol), orderId },
      signed: true,
    });
    return this.parseOrder(data, symbol);
  }

  async getOpenOrders(symbol?: string): Promise<Order[]> {
    const path = this._marketType === 'spot' ? '/api/v3/openOrders' : '/fapi/v1/openOrders';
    const params: Record<string, string | number | boolean | undefined> = {};
    if (symbol) params.symbol = this.toExchangeSymbol(symbol);
    const data = await this.request<BinanceOrder[]>({
      method: 'GET',
      path,
      params,
      signed: true,
    });
    return data.map(o => this.parseOrder(o, symbol || this.fromExchangeSymbol(o.symbol)));
  }

  async getOrderHistory(
    symbol?: string,
    limit = 50,
    startTime?: number,
    endTime?: number
  ): Promise<Order[]> {
    const path = this._marketType === 'spot' ? '/api/v3/allOrders' : '/fapi/v1/allOrders';
    const params: Record<string, string | number | boolean | undefined> = { limit };
    if (symbol) params.symbol = this.toExchangeSymbol(symbol);
    if (startTime) params.startTime = startTime;
    if (endTime) params.endTime = endTime;

    const data = await this.request<BinanceOrder[]>({
      method: 'GET',
      path,
      params,
      signed: true,
    });
    return data.map(o => this.parseOrder(o, symbol || this.fromExchangeSymbol(o.symbol)));
  }

  // --- 账户 ---

  async getAccountInfo(): Promise<AccountInfo> {
    if (this._marketType === 'spot') {
      const data = await this.request<BinanceSpotAccount>({
        method: 'GET',
        path: '/api/v3/account',
        signed: true,
      });
      const balances = data.balances
        .filter((b: { free: string; locked: string }) => Number(b.free) > 0 || Number(b.locked) > 0)
        .map((b: { asset: string; free: string; locked: string }) => ({
          currency: b.asset,
          free: Number(b.free),
          locked: Number(b.locked),
          total: Number(b.free) + Number(b.locked),
        }));
      const usdtBal = balances.find((b: Balance) => b.currency === 'USDT');
      return {
        exchange: this.id,
        balances,
        totalEquity: usdtBal?.total || 0,
        availableBalance: usdtBal?.free || 0,
        unrealizedPnl: 0,
        marginUsed: 0,
        timestamp: Date.now(),
      };
    }

    const data = await this.request<BinanceFuturesAccount>({
      method: 'GET',
      path: '/fapi/v2/account',
      signed: true,
    });
    return {
      exchange: this.id,
      balances: data.assets
        .filter((a: { walletBalance: string }) => Number(a.walletBalance) > 0)
        .map((a: { asset: string; availableBalance: string; walletBalance: string }) => ({
          currency: a.asset,
          free: Number(a.availableBalance),
          locked: Number(a.walletBalance) - Number(a.availableBalance),
          total: Number(a.walletBalance),
        })),
      totalEquity: Number(data.totalWalletBalance),
      availableBalance: Number(data.availableBalance),
      unrealizedPnl: Number(data.totalUnrealizedProfit),
      marginUsed: Number(data.totalInitialMargin),
      marginRatio: Number(data.totalMaintMargin) > 0
        ? (Number(data.totalMaintMargin) / Number(data.totalMarginBalance)) * 100
        : 0,
      timestamp: Date.now(),
    };
  }

  async getBalances(): Promise<Balance[]> {
    const account = await this.getAccountInfo();
    return account.balances;
  }

  async getPositions(symbol?: string): Promise<Position[]> {
    if (this._marketType === 'spot') return [];

    const data = await this.request<BinancePosition[]>({
      method: 'GET',
      path: '/fapi/v2/positionRisk',
      params: symbol ? { symbol: this.toExchangeSymbol(symbol) } : {},
      signed: true,
    });

    return data
      .filter(p => Number(p.positionAmt) !== 0)
      .map(p => ({
        symbol: this.fromExchangeSymbol(p.symbol),
        exchange: this.id as ExchangeId,
        side: Number(p.positionAmt) > 0 ? 'long' as const : 'short' as const,
        size: Math.abs(Number(p.positionAmt)),
        entryPrice: Number(p.entryPrice),
        markPrice: Number(p.markPrice),
        liquidationPrice: Number(p.liquidationPrice) || undefined,
        unrealizedPnl: Number(p.unRealizedProfit),
        unrealizedPnlPercent: Number(p.entryPrice) > 0
          ? (Number(p.unRealizedProfit) / (Math.abs(Number(p.positionAmt)) * Number(p.entryPrice))) * 100 * Number(p.leverage)
          : 0,
        leverage: Number(p.leverage),
        marginType: p.marginType?.toLowerCase() as 'cross' | 'isolated',
        margin: Number(p.isolatedMargin) || Number(p.initialMargin) || 0,
        notionalValue: Number(p.notional) || Math.abs(Number(p.positionAmt)) * Number(p.markPrice),
        timestamp: Date.now(),
      }));
  }

  async getFeeRate(symbol?: string): Promise<FeeRate> {
    if (this._marketType === 'spot') {
      // 现货默认费率
      return { symbol, maker: 0.001, taker: 0.001 };
    }
    const data = await this.request<BinanceCommissionRate>({
      method: 'GET',
      path: '/fapi/v1/commissionRate',
      params: { symbol: this.toExchangeSymbol(symbol || 'BTC/USDT') },
      signed: true,
    });
    return {
      symbol,
      maker: Number(data.makerCommissionRate),
      taker: Number(data.takerCommissionRate),
    };
  }

  async setLeverage(params: SetLeverageParams): Promise<void> {
    if (this._marketType === 'spot') return;
    await this.request({
      method: 'POST',
      path: '/fapi/v1/leverage',
      params: {
        symbol: this.toExchangeSymbol(params.symbol),
        leverage: params.leverage,
      },
      signed: true,
    });
  }

  async setMarginType(params: SetMarginTypeParams): Promise<void> {
    if (this._marketType === 'spot') return;
    try {
      await this.request({
        method: 'POST',
        path: '/fapi/v1/marginType',
        params: {
          symbol: this.toExchangeSymbol(params.symbol),
          marginType: params.marginType.toUpperCase(),
        },
        signed: true,
      });
    } catch (err) {
      // -4046: No need to change margin type
      if (err instanceof ExchangeApiError && err.code === '-4046') return;
      throw err;
    }
  }

  /** 查询账户当前持仓模式：true=双向持仓(hedge), false=单向持仓(oneway) */
  async getPositionMode(): Promise<{ dualSidePosition: boolean }> {
    if (this._marketType === 'spot') return { dualSidePosition: false };
    const data = await this.request<{ dualSidePosition: boolean }>({
      method: 'GET',
      path: '/fapi/v1/positionSide/dual',
      params: {},
      signed: true,
    });
    return { dualSidePosition: data.dualSidePosition };
  }

  // --- WebSocket ---

  subscribeTicker(symbol: string, callback: WsCallback<Ticker>): WsSubscription {
    const stream = `${this.toExchangeSymbol(symbol).toLowerCase()}@ticker`;
    return this.createWsSubscription(stream, 'ticker', callback as WsCallback, symbol);
  }

  subscribeKline(
    symbol: string,
    interval: KlineInterval,
    callback: WsCallback<Kline & { symbol: string; interval: KlineInterval }>
  ): WsSubscription {
    const stream = `${this.toExchangeSymbol(symbol).toLowerCase()}@kline_${KLINE_MAP[interval]}`;
    return this.createWsSubscription(stream, 'kline', callback as WsCallback, symbol, interval);
  }

  subscribeOrderBook(symbol: string, callback: WsCallback<OrderBook>): WsSubscription {
    const stream = `${this.toExchangeSymbol(symbol).toLowerCase()}@depth20@100ms`;
    return this.createWsSubscription(stream, 'orderbook', callback as WsCallback, symbol);
  }

  subscribeTrades(symbol: string, callback: WsCallback<Trade>): WsSubscription {
    const stream = `${this.toExchangeSymbol(symbol).toLowerCase()}@aggTrade`;
    return this.createWsSubscription(stream, 'trade', callback as WsCallback, symbol);
  }

  subscribeOrders(callback: WsCallback<Order>): WsSubscription {
    return this.createWsSubscription('user_orders', 'order_update', callback as WsCallback);
  }

  subscribePositions(callback: WsCallback<Position[]>): WsSubscription {
    return this.createWsSubscription('user_positions', 'position_update', callback as WsCallback);
  }

  subscribeBalances(callback: WsCallback<Balance[]>): WsSubscription {
    return this.createWsSubscription('user_balances', 'balance_update', callback as WsCallback);
  }

  protected getWsUrl(wsKey: string): string {
    return `${this.wsUrl}/${wsKey}`;
  }

  protected onWsOpen(_wsKey: string, _ws: WebSocket): void {
    // 币安使用 stream URL 自动订阅，不需要发送订阅消息
  }

  protected onWsMessage(wsKey: string, data: unknown): void {
    const d = data as Record<string, unknown>;
    const eventType = d.e as string;

    if (eventType === '24hrTicker') {
      this.emitWsEvent(wsKey, 'ticker', this.parseTicker(d as unknown as BinanceTicker));
    } else if (eventType === 'kline') {
      const k = d.k as Record<string, unknown>;
      this.emitWsEvent(wsKey, 'kline', {
        symbol: this.fromExchangeSymbol(d.s as string),
        interval: k.i as KlineInterval,
        timestamp: k.t as number,
        open: Number(k.o),
        high: Number(k.h),
        low: Number(k.l),
        close: Number(k.c),
        volume: Number(k.v),
        quoteVolume: Number(k.q),
        trades: k.n as number,
        closed: k.x as boolean,
      });
    } else if (eventType === 'depthUpdate') {
      this.emitWsEvent(wsKey, 'orderbook', {
        symbol: this.fromExchangeSymbol(d.s as string),
        exchange: this.id,
        bids: (d.b as string[][]).map(([p, a]) => ({ price: Number(p), amount: Number(a) })),
        asks: (d.a as string[][]).map(([p, a]) => ({ price: Number(p), amount: Number(a) })),
        timestamp: d.E as number,
      });
    } else if (eventType === 'aggTrade') {
      this.emitWsEvent(wsKey, 'trade', {
        id: String(d.a),
        symbol: this.fromExchangeSymbol(d.s as string),
        exchange: this.id,
        price: Number(d.p),
        amount: Number(d.q),
        side: d.m ? 'sell' : 'buy',
        timestamp: d.T as number,
        isMaker: d.m as boolean,
      });
    }
  }

  // --- 工具方法 ---

  private parseTicker(d: BinanceTicker): Ticker {
    return {
      symbol: this.fromExchangeSymbol(d.symbol || (d.s as string) || ''),
      exchange: this.id,
      last: Number(d.lastPrice || d.c || 0),
      bid: Number(d.bidPrice || d.b || 0),
      ask: Number(d.askPrice || d.a || 0),
      bidSize: Number(d.bidQty || d.B || 0),
      askSize: Number(d.askQty || d.A || 0),
      high24h: Number(d.highPrice || d.h || 0),
      low24h: Number(d.lowPrice || d.l || 0),
      volume24h: Number(d.volume || d.v || 0),
      quoteVolume24h: Number(d.quoteVolume || d.q || 0),
      change24h: Number(d.priceChange || d.p || 0),
      changePercent24h: Number(d.priceChangePercent || d.P || 0),
      timestamp: Number(d.closeTime || d.E || Date.now()),
    };
  }

  private parseKline(k: BinanceKline): Kline {
    return {
      timestamp: k[0] as number,
      open: Number(k[1]),
      high: Number(k[2]),
      low: Number(k[3]),
      close: Number(k[4]),
      volume: Number(k[5]),
      quoteVolume: Number(k[7]),
      trades: k[8] as number,
      takerBuyVolume: Number(k[9]),
      takerBuyQuoteVolume: Number(k[10]),
      closed: true,
    };
  }

  private parseOrder(d: BinanceOrder, symbol: string): Order {
    return {
      id: String(d.orderId),
      clientOrderId: d.clientOrderId,
      symbol,
      exchange: this.id,
      side: d.side.toLowerCase() as OrderSide,
      type: this.fromExchangeOrderType(d.type),
      status: this.parseOrderStatus(d.status),
      price: Number(d.price),
      amount: Number(d.origQty),
      filled: Number(d.executedQty),
      remaining: Number(d.origQty) - Number(d.executedQty),
      avgPrice: Number(d.avgPrice || d.cummulativeQuoteQty / Number(d.executedQty) || 0),
      stopPrice: d.stopPrice ? Number(d.stopPrice) : undefined,
      fee: 0, // 需要从成交记录中获取
      feeCurrency: '',
      reduceOnly: d.reduceOnly || false,
      positionSide: d.positionSide?.toLowerCase() as 'long' | 'short' | 'both' | undefined,
      timeInForce: d.timeInForce as 'GTC' | 'IOC' | 'FOK' | 'GTX' | undefined,
      createdAt: d.time || d.transactTime || Date.now(),
      updatedAt: d.updateTime || Date.now(),
    };
  }

  private parseOrderStatus(status: string): OrderStatus {
    const map: Record<string, OrderStatus> = {
      NEW: 'open',
      PARTIALLY_FILLED: 'partially_filled',
      FILLED: 'filled',
      CANCELED: 'canceled',
      REJECTED: 'rejected',
      EXPIRED: 'expired',
    };
    return map[status] || 'pending';
  }

  private toExchangeOrderType(type: OrderType): string {
    const map: Record<OrderType, string> = {
      limit: 'LIMIT',
      market: 'MARKET',
      stop_limit: 'STOP',
      stop_market: 'STOP_MARKET',
      trailing_stop: 'TRAILING_STOP_MARKET',
    };
    return map[type];
  }

  private fromExchangeOrderType(type: string): OrderType {
    const map: Record<string, OrderType> = {
      LIMIT: 'limit',
      MARKET: 'market',
      STOP: 'stop_limit',
      STOP_MARKET: 'stop_market',
      TRAILING_STOP_MARKET: 'trailing_stop',
      TAKE_PROFIT: 'stop_limit',
      TAKE_PROFIT_MARKET: 'stop_market',
    };
    return map[type] || 'limit';
  }

  private extractPrecision(filters: BinanceFilter[], type: string, field: string): number {
    const filter = filters?.find(f => f.filterType === type);
    if (!filter) return 8;
    const val = String(filter[field] || '0.00000001');
    const parts = val.split('.');
    if (parts.length < 2) return 0;
    return parts[1].replace(/0+$/, '').length;
  }

  private extractFilterValue(filters: BinanceFilter[], type: string, field: string): number {
    const filter = filters?.find(f => f.filterType === type);
    return filter ? Number(filter[field] || 0) : 0;
  }

  protected handleHttpError(status: number, data: unknown): void {
    const d = data as Record<string, unknown>;
    // 币安格式: { code: -1121, msg: "Invalid symbol." }
    if (d.code && Number(d.code) < 0) {
      throw new ExchangeApiError({
        code: String(d.code),
        message: String(d.msg || 'Binance API Error'),
        exchange: this.id,
        httpStatus: status,
        raw: data,
      });
    }
    super.handleHttpError(status, data);
  }
}

// --- 币安原始数据类型 ---

interface BinanceTicker {
  symbol?: string;
  s?: string;
  lastPrice?: string;
  c?: string;
  bidPrice?: string;
  b?: string;
  askPrice?: string;
  a?: string;
  bidQty?: string;
  B?: string;
  askQty?: string;
  A?: string;
  highPrice?: string;
  h?: string;
  lowPrice?: string;
  l?: string;
  volume?: string;
  v?: string;
  quoteVolume?: string;
  q?: string;
  priceChange?: string;
  p?: string;
  priceChangePercent?: string;
  P?: string;
  closeTime?: number;
  E?: number;
}

type BinanceKline = (number | string)[];

interface BinanceDepth {
  lastUpdateId: number;
  bids: [string, string][];
  asks: [string, string][];
}

interface BinanceTrade {
  id: number;
  price: string;
  qty: string;
  isBuyerMaker: boolean;
  time: number;
}

interface BinanceFundingRate {
  lastFundingRate: string;
  nextFundingTime: number;
  markPrice: string;
}

interface BinanceFundingRateHist {
  fundingRate: string;
  fundingTime: number;
}

interface BinanceFilter {
  filterType: string;
  [key: string]: string | number;
}

interface BinanceSymbolInfo {
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  status: string;
  pricePrecision?: number;
  quantityPrecision?: number;
  contractSize?: string;
  leverageBracket?: Array<{ initialLeverage: number }>;
  filters: BinanceFilter[];
}

interface BinanceExchangeInfo {
  symbols: BinanceSymbolInfo[];
}

interface BinanceOrder {
  orderId: number;
  clientOrderId: string;
  symbol: string;
  side: string;
  type: string;
  status: string;
  price: string;
  origQty: string;
  executedQty: string;
  cummulativeQuoteQty: number;
  avgPrice?: string;
  stopPrice?: string;
  reduceOnly?: boolean;
  positionSide?: string;
  timeInForce?: string;
  time?: number;
  transactTime?: number;
  updateTime?: number;
}

interface BinanceSpotAccount {
  balances: Array<{ asset: string; free: string; locked: string }>;
}

interface BinanceFuturesAccount {
  totalWalletBalance: string;
  availableBalance: string;
  totalUnrealizedProfit: string;
  totalInitialMargin: string;
  totalMaintMargin: string;
  totalMarginBalance: string;
  assets: Array<{ asset: string; walletBalance: string; availableBalance: string }>;
}

interface BinancePosition {
  symbol: string;
  positionAmt: string;
  entryPrice: string;
  markPrice: string;
  liquidationPrice: string;
  unRealizedProfit: string;
  leverage: string;
  marginType: string;
  isolatedMargin: string;
  initialMargin?: string;
  notional?: string;
}

interface BinanceCommissionRate {
  makerCommissionRate: string;
  takerCommissionRate: string;
}
