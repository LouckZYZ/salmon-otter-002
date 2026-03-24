// ============================================================================
// Bitget 适配器 - Bitget Spot / USDT-M Futures (V2 API)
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

// Bitget K线间隔映射
const KLINE_MAP: Record<KlineInterval, string> = {
  '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m',
  '1h': '1h', '2h': '2h', '4h': '4h', '6h': '6h', '8h': '8h', '12h': '12h',
  '1d': '1d', '3d': '3d', '1w': '1w', '1M': '1M',
};

// Bitget 产品类型
const PRODUCT_TYPE_MAP: Record<MarketType, string> = {
  spot: 'SPOT',
  linear: 'USDT-FUTURES',
  inverse: 'COIN-FUTURES',
};

const BASE_URL = 'https://api.bitget.com';
const WS_PUBLIC = 'wss://ws.bitget.com/v2/ws/public';
const WS_PRIVATE = 'wss://ws.bitget.com/v2/ws/private';

export class BitgetExchange extends BaseExchange {
  readonly id: ExchangeId = 'bitget';
  readonly name = 'Bitget';

  constructor(config: ExchangeConfig) {
    super(config);
    this.baseUrl = BASE_URL;
    this.wsUrl = WS_PUBLIC;
  }

  async init(): Promise<void> {
    await this.getSymbols();
  }

  // 获取 Bitget 服务器时间
  protected async fetchServerTime(): Promise<number> {
    try {
      const data = await this.request<{ code: string; data: { serverTime: string } }>({
        method: 'GET',
        path: '/api/v2/public/time',
      });
      if (data.code === '00000' && data.data?.serverTime) {
        return Number(data.data.serverTime);
      }
      return Date.now();
    } catch {
      return Date.now();
    }
  }

  // --- 符号转换 ---

  protected toExchangeSymbol(symbol: string): string {
    // BTC/USDT -> BTCUSDT (spot), BTC/USDT -> BTCUSDT (futures)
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

  private get productType(): string {
    return PRODUCT_TYPE_MAP[this._marketType];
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
    const timestamp = this._syncedNow > 0 ? this._syncedNow : Date.now();
    const queryString = params ? new URLSearchParams(params).toString() : '';
    const preSign = `${timestamp}${method}${path}${queryString ? '?' + queryString : ''}${body || ''}`;
    const signature = this.hmacSign(preSign, this.credentials.apiSecret);
    return {
      headers: {
        'ACCESS-KEY': this.credentials.apiKey,
        'ACCESS-SIGN': signature,
        'ACCESS-TIMESTAMP': String(timestamp),
        'ACCESS-PASSPHRASE': this.credentials.passphrase || '',
      },
      queryString: queryString || undefined,
    };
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

  // --- Bitget 统一响应解包 ---

  private unwrap<T>(resp: BitgetResponse<T>): T {
    if (resp.code !== '00000') {
      throw new ExchangeApiError({
        code: resp.code,
        message: resp.msg || 'Bitget API Error',
        exchange: this.id,
        raw: resp,
      });
    }
    return resp.data;
  }

  // --- 路径 ---

  private get spotPrefix(): string { return '/api/v2/spot'; }
  private get mixPrefix(): string { return '/api/v2/mix'; }
  private get prefix(): string { return this._marketType === 'spot' ? this.spotPrefix : this.mixPrefix; }

  // --- 行情 ---

  async getTicker(symbol: string): Promise<Ticker> {
    const path = this._marketType === 'spot'
      ? `${this.spotPrefix}/market/tickers`
      : `${this.mixPrefix}/market/ticker`;
    const params: Record<string, string | number | boolean | undefined> = {
      symbol: this.toExchangeSymbol(symbol),
    };
    if (this._marketType !== 'spot') params.productType = this.productType;

    const resp = await this.request<BitgetResponse<BitgetTicker[]>>({
      method: 'GET',
      path,
      params,
    });
    const data = this.unwrap(resp);
    const ticker = Array.isArray(data) ? data[0] : data;
    return this.parseTicker(ticker as BitgetTicker, symbol);
  }

  async getTickers(symbols?: string[]): Promise<Ticker[]> {
    const path = this._marketType === 'spot'
      ? `${this.spotPrefix}/market/tickers`
      : `${this.mixPrefix}/market/tickers`;
    const params: Record<string, string | number | boolean | undefined> = {};
    if (this._marketType !== 'spot') params.productType = this.productType;

    const resp = await this.request<BitgetResponse<BitgetTicker[]>>({
      method: 'GET',
      path,
      params,
    });
    const data = this.unwrap(resp);
    const all = data.map(t => this.parseTicker(t));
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
    const path = this._marketType === 'spot'
      ? `${this.spotPrefix}/market/candles`
      : `${this.mixPrefix}/market/candles`;
    const params: Record<string, string | number | boolean | undefined> = {
      symbol: this.toExchangeSymbol(symbol),
      granularity: KLINE_MAP[interval],
      limit: Math.min(limit, 1000),
    };
    if (this._marketType !== 'spot') params.productType = this.productType;
    if (startTime) params.startTime = startTime;
    if (endTime) params.endTime = endTime;

    const resp = await this.request<BitgetResponse<string[][]>>({
      method: 'GET',
      path,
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
      quoteVolume: Number(k[6]) || Number(k[5]) * Number(k[4]),
      closed: true,
    })).reverse();
  }

  async getOrderBook(symbol: string, limit = 20): Promise<OrderBook> {
    const path = this._marketType === 'spot'
      ? `${this.spotPrefix}/market/orderbook`
      : `${this.mixPrefix}/market/merge-depth`;
    const params: Record<string, string | number | boolean | undefined> = {
      symbol: this.toExchangeSymbol(symbol),
      limit,
    };
    if (this._marketType !== 'spot') params.productType = this.productType;

    const resp = await this.request<BitgetResponse<BitgetOrderBook>>({
      method: 'GET',
      path,
      params,
    });
    const data = this.unwrap(resp);
    return {
      symbol,
      exchange: this.id,
      bids: data.bids.map(([p, a]: string[]) => ({ price: Number(p), amount: Number(a) })),
      asks: data.asks.map(([p, a]: string[]) => ({ price: Number(p), amount: Number(a) })),
      timestamp: Number(data.ts || Date.now()),
    };
  }

  async getTrades(symbol: string, limit = 50): Promise<Trade[]> {
    const path = this._marketType === 'spot'
      ? `${this.spotPrefix}/market/fills`
      : `${this.mixPrefix}/market/fills`;
    const params: Record<string, string | number | boolean | undefined> = {
      symbol: this.toExchangeSymbol(symbol),
      limit: Math.min(limit, 500),
    };
    if (this._marketType !== 'spot') params.productType = this.productType;

    const resp = await this.request<BitgetResponse<BitgetTrade[]>>({
      method: 'GET',
      path,
      params,
    });
    const data = this.unwrap(resp);
    return data.map(t => ({
      id: t.tradeId,
      symbol,
      exchange: this.id as ExchangeId,
      price: Number(t.price),
      amount: Number(t.size),
      side: t.side.toLowerCase() as OrderSide,
      timestamp: Number(t.ts),
      isMaker: false,
    }));
  }

  async getFundingRate(symbol: string): Promise<FundingRate> {
    if (this._marketType === 'spot') {
      throw new ExchangeApiError({ code: 'NOT_SUPPORTED', message: 'Funding rate not available for spot', exchange: this.id });
    }
    const resp = await this.request<BitgetResponse<BitgetFundingRate[]>>({
      method: 'GET',
      path: `${this.mixPrefix}/market/current-fund-rate`,
      params: { symbol: this.toExchangeSymbol(symbol), productType: this.productType },
    });
    const data = this.unwrap(resp);
    const d = data[0];
    return {
      symbol,
      exchange: this.id,
      fundingRate: Number(d.fundingRate),
      fundingTime: Number(d.fundingTime || Date.now()),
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
      symbol: this.toExchangeSymbol(symbol),
      productType: this.productType,
      pageSize: Math.min(limit, 100),
    };
    if (startTime) params.startTime = startTime;
    if (endTime) params.endTime = endTime;

    const resp = await this.request<BitgetResponse<BitgetFundingRateHist[]>>({
      method: 'GET',
      path: `${this.mixPrefix}/market/history-fund-rate`,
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
    const resp = await this.request<BitgetResponse<BitgetOpenInterest>>({
      method: 'GET',
      path: `${this.mixPrefix}/market/open-interest`,
      params: { symbol: this.toExchangeSymbol(symbol), productType: this.productType },
    });
    const data = this.unwrap(resp);
    return {
      symbol,
      exchange: this.id,
      openInterest: Number(data.openInterest || data.amount),
      openInterestValue: Number(data.openInterestUsd || data.value || 0),
      timestamp: Number(data.ts || Date.now()),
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
    const path = this._marketType === 'spot'
      ? `${this.spotPrefix}/public/symbols`
      : `${this.mixPrefix}/market/contracts`;
    const params: Record<string, string | number | boolean | undefined> = {};
    if (this._marketType !== 'spot') params.productType = this.productType;

    const resp = await this.request<BitgetResponse<BitgetInstrument[]>>({
      method: 'GET',
      path,
      params,
    });
    const data = this.unwrap(resp);
    const symbols: SymbolInfo[] = [];

    for (const s of data) {
      if (s.status !== 'online' && s.status !== 'normal') continue;
      const base = s.baseCoin || s.baseCurrency || '';
      const quote = s.quoteCoin || s.quoteCurrency || 'USDT';
      const sym = s.symbol || `${base}${quote}`;
      const info: SymbolInfo = {
        symbol: `${base}/${quote}`,
        baseAsset: base,
        quoteAsset: quote,
        exchangeSymbol: sym,
        marketType: this._marketType,
        pricePrecision: Number(s.pricePrecision || s.pricePlace || 2),
        amountPrecision: Number(s.quantityPrecision || s.volumePlace || 4),
        minAmount: Number(s.minTradeNum || s.minTradeAmount || 0),
        minNotional: Number(s.minTradeUSDT || 1),
        contractSize: s.sizeMultiplier ? Number(s.sizeMultiplier) : undefined,
        maxLeverage: s.maxLeverage ? Number(s.maxLeverage) : undefined,
        status: 'trading',
      };
      symbols.push(info);
      this.symbolsCache.set(sym, info);
    }
    this.symbolsCacheTime = Date.now();
    return symbols;
  }

  // --- 交易 ---

  async createOrder(params: CreateOrderParams): Promise<Order> {
    const path = this._marketType === 'spot'
      ? `${this.spotPrefix}/trade/place-order`
      : `${this.mixPrefix}/order/place-order`;

    const body: Record<string, unknown> = {
      symbol: this.toExchangeSymbol(params.symbol),
      side: params.side === 'buy' ? 'buy' : 'sell',
      orderType: params.type === 'market' ? 'market' : 'limit',
      size: String(params.amount),
    };

    if (this._marketType !== 'spot') {
      body.productType = this.productType;
      body.marginMode = 'crossed';
      body.marginCoin = 'USDT';
    }
    if (params.price) body.price = String(params.price);
    if (params.clientOrderId) body.clientOid = params.clientOrderId;
    if (params.reduceOnly) body.reduceOnly = 'YES';
    if (params.positionSide && this._marketType !== 'spot') {
      body.tradeSide = params.positionSide === 'long' ? 'open' : 'close';
    }

    const resp = await this.request<BitgetResponse<{ orderId: string; clientOid?: string }>>({
      method: 'POST',
      path,
      body,
      signed: true,
    });
    const data = this.unwrap(resp);
    return this.getOrder(params.symbol, data.orderId);
  }

  async cancelOrder(symbol: string, orderId: string): Promise<Order> {
    const path = this._marketType === 'spot'
      ? `${this.spotPrefix}/trade/cancel-order`
      : `${this.mixPrefix}/order/cancel-order`;
    const body: Record<string, unknown> = {
      symbol: this.toExchangeSymbol(symbol),
      orderId,
    };
    if (this._marketType !== 'spot') body.productType = this.productType;

    await this.request<BitgetResponse<unknown>>({
      method: 'POST',
      path,
      body,
      signed: true,
    });
    return this.getOrder(symbol, orderId);
  }

  async cancelAllOrders(symbol: string): Promise<Order[]> {
    const path = this._marketType === 'spot'
      ? `${this.spotPrefix}/trade/cancel-symbol-order`
      : `${this.mixPrefix}/order/cancel-all-orders`;
    const body: Record<string, unknown> = {
      symbol: this.toExchangeSymbol(symbol),
    };
    if (this._marketType !== 'spot') body.productType = this.productType;

    await this.request<BitgetResponse<unknown>>({
      method: 'POST',
      path,
      body,
      signed: true,
    });
    return [];
  }

  async modifyOrder(params: ModifyOrderParams): Promise<Order> {
    const path = this._marketType === 'spot'
      ? `${this.spotPrefix}/trade/modify-order`
      : `${this.mixPrefix}/order/modify-order`;
    const body: Record<string, unknown> = {
      symbol: this.toExchangeSymbol(params.symbol),
      orderId: params.orderId,
    };
    if (this._marketType !== 'spot') body.productType = this.productType;
    if (params.price) body.newPrice = String(params.price);
    if (params.amount) body.newSize = String(params.amount);

    await this.request<BitgetResponse<unknown>>({
      method: 'POST',
      path,
      body,
      signed: true,
    });
    return this.getOrder(params.symbol, params.orderId);
  }

  async getOrder(symbol: string, orderId: string): Promise<Order> {
    const path = this._marketType === 'spot'
      ? `${this.spotPrefix}/trade/orderInfo`
      : `${this.mixPrefix}/order/detail`;
    const params: Record<string, string | number | boolean | undefined> = {
      symbol: this.toExchangeSymbol(symbol),
      orderId,
    };
    if (this._marketType !== 'spot') params.productType = this.productType;

    const resp = await this.request<BitgetResponse<BitgetOrder[]>>({
      method: 'GET',
      path,
      params,
      signed: true,
    });
    const data = this.unwrap(resp);
    const order = Array.isArray(data) ? data[0] : data;
    return this.parseOrder(order as BitgetOrder, symbol);
  }

  async getOpenOrders(symbol?: string): Promise<Order[]> {
    const path = this._marketType === 'spot'
      ? `${this.spotPrefix}/trade/unfilled-orders`
      : `${this.mixPrefix}/order/orders-pending`;
    const params: Record<string, string | number | boolean | undefined> = {};
    if (symbol) params.symbol = this.toExchangeSymbol(symbol);
    if (this._marketType !== 'spot') params.productType = this.productType;

    const resp = await this.request<BitgetResponse<{ entrustedList?: BitgetOrder[]; orderList?: BitgetOrder[] }>>({
      method: 'GET',
      path,
      params,
      signed: true,
    });
    const data = this.unwrap(resp);
    const list = data.entrustedList || data.orderList || [];
    return list.map(o => this.parseOrder(o, symbol || this.fromExchangeSymbol(o.symbol)));
  }

  async getOrderHistory(
    symbol?: string,
    limit = 50,
    startTime?: number,
    endTime?: number
  ): Promise<Order[]> {
    const path = this._marketType === 'spot'
      ? `${this.spotPrefix}/trade/history-orders`
      : `${this.mixPrefix}/order/orders-history`;
    const params: Record<string, string | number | boolean | undefined> = {
      limit: Math.min(limit, 100),
    };
    if (symbol) params.symbol = this.toExchangeSymbol(symbol);
    if (this._marketType !== 'spot') params.productType = this.productType;
    if (startTime) params.startTime = startTime;
    if (endTime) params.endTime = endTime;

    const resp = await this.request<BitgetResponse<{ entrustedList?: BitgetOrder[]; orderList?: BitgetOrder[] }>>({
      method: 'GET',
      path,
      params,
      signed: true,
    });
    const data = this.unwrap(resp);
    const list = data.entrustedList || data.orderList || [];
    return list.map(o => this.parseOrder(o, symbol || this.fromExchangeSymbol(o.symbol)));
  }

  // --- 账户 ---

  async getAccountInfo(): Promise<AccountInfo> {
    if (this._marketType === 'spot') {
      const resp = await this.request<BitgetResponse<BitgetSpotAccount[]>>({
        method: 'GET',
        path: `${this.spotPrefix}/account/assets`,
        signed: true,
      });
      const data = this.unwrap(resp);
      const balances: Balance[] = data
        .filter(b => Number(b.available) > 0 || Number(b.frozen) > 0)
        .map(b => ({
          currency: b.coin,
          free: Number(b.available),
          locked: Number(b.frozen || b.lock || 0),
          total: Number(b.available) + Number(b.frozen || b.lock || 0),
        }));
      const usdtBal = balances.find(b => b.currency === 'USDT');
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

    const resp = await this.request<BitgetResponse<BitgetFuturesAccount[]>>({
      method: 'GET',
      path: `${this.mixPrefix}/account/accounts`,
      params: { productType: this.productType },
      signed: true,
    });
    const data = this.unwrap(resp);
    const account = data[0];
    return {
      exchange: this.id,
      balances: [{
        currency: account.marginCoin || 'USDT',
        free: Number(account.available),
        locked: Number(account.frozen || 0),
        total: Number(account.accountEquity || account.equity || 0),
      }],
      totalEquity: Number(account.accountEquity || account.equity || 0),
      availableBalance: Number(account.available),
      unrealizedPnl: Number(account.unrealizedPL || 0),
      marginUsed: Number(account.locked || 0),
      marginRatio: Number(account.marginRatio || 0),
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
      productType: this.productType,
    };
    if (symbol) params.symbol = this.toExchangeSymbol(symbol);

    const resp = await this.request<BitgetResponse<BitgetPosition[]>>({
      method: 'GET',
      path: `${this.mixPrefix}/position/all-position`,
      params,
      signed: true,
    });
    const data = this.unwrap(resp);

    return data
      .filter(p => Number(p.total) !== 0 || Number(p.available) !== 0)
      .map(p => ({
        symbol: this.fromExchangeSymbol(p.symbol),
        exchange: this.id as ExchangeId,
        side: (p.holdSide === 'long' ? 'long' : 'short') as 'long' | 'short',
        size: Number(p.total),
        entryPrice: Number(p.openPriceAvg || p.averageOpenPrice || 0),
        markPrice: Number(p.markPrice || 0),
        liquidationPrice: Number(p.liquidationPrice || 0) || undefined,
        unrealizedPnl: Number(p.unrealizedPL || 0),
        unrealizedPnlPercent: Number(p.achievedProfits || 0),
        leverage: Number(p.leverage),
        marginType: p.marginMode === 'crossed' ? 'cross' as const : 'isolated' as const,
        margin: Number(p.margin || 0),
        notionalValue: Number(p.total) * Number(p.markPrice || 0),
        timestamp: Number(p.uTime || Date.now()),
      }));
  }

  async getFeeRate(symbol?: string): Promise<FeeRate> {
    // Bitget 默认费率
    return {
      symbol,
      maker: 0.0002,
      taker: 0.0006,
    };
  }

  async setLeverage(params: SetLeverageParams): Promise<void> {
    if (this._marketType === 'spot') return;
    await this.request({
      method: 'POST',
      path: `${this.mixPrefix}/account/set-leverage`,
      body: {
        symbol: this.toExchangeSymbol(params.symbol),
        productType: this.productType,
        marginCoin: 'USDT',
        leverage: String(params.leverage),
        holdSide: params.positionSide || 'long',
      },
      signed: true,
    });
  }

  async setMarginType(params: SetMarginTypeParams): Promise<void> {
    if (this._marketType === 'spot') return;
    await this.request({
      method: 'POST',
      path: `${this.mixPrefix}/account/set-margin-mode`,
      body: {
        symbol: this.toExchangeSymbol(params.symbol),
        productType: this.productType,
        marginCoin: 'USDT',
        marginMode: params.marginType === 'cross' ? 'crossed' : 'isolated',
      },
      signed: true,
    });
  }

  // --- WebSocket ---

  subscribeTicker(symbol: string, callback: WsCallback<Ticker>): WsSubscription {
    const channel = `ticker:${this.toExchangeSymbol(symbol)}`;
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
    const channel = `books15:${this.toExchangeSymbol(symbol)}`;
    return this.createWsSubscription(channel, 'orderbook', callback as WsCallback, symbol);
  }

  subscribeTrades(symbol: string, callback: WsCallback<Trade>): WsSubscription {
    const channel = `trade:${this.toExchangeSymbol(symbol)}`;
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
    if (['orders', 'positions', 'account'].includes(wsKey)) {
      return WS_PRIVATE;
    }
    return WS_PUBLIC;
  }

  protected onWsOpen(wsKey: string, ws: WebSocket): void {
    const parts = wsKey.split(':');
    const channel = parts[0];
    const instId = parts[1];
    const instType = this._marketType === 'spot' ? 'SPOT' : 'USDT-FUTURES';

    const args: Record<string, string>[] = [{
      instType,
      channel,
      instId: instId || '',
    }];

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

    if (channel === 'ticker' && msgData[0]) {
      this.emitWsEvent(wsKey, 'ticker', this.parseTicker(msgData[0] as unknown as BitgetTicker));
    } else if (channel?.startsWith('candle') && msgData[0]) {
      const k = msgData[0] as unknown as string[];
      this.emitWsEvent(wsKey, 'kline', {
        symbol: this.fromExchangeSymbol(arg.instId),
        interval: channel.replace('candle', ''),
        timestamp: Number(k[0]),
        open: Number(k[1]),
        high: Number(k[2]),
        low: Number(k[3]),
        close: Number(k[4]),
        volume: Number(k[5]),
        quoteVolume: Number(k[6]) || 0,
        closed: true,
      });
    } else if (channel === 'trade' && msgData[0]) {
      const t = msgData[0] as Record<string, string>;
      this.emitWsEvent(wsKey, 'trade', {
        id: t.tradeId,
        symbol: this.fromExchangeSymbol(arg.instId),
        exchange: this.id,
        price: Number(t.price || t.px),
        amount: Number(t.size || t.sz),
        side: (t.side || 'buy').toLowerCase(),
        timestamp: Number(t.ts),
        isMaker: false,
      });
    }
  }

  // --- 工具方法 ---

  private parseTicker(d: BitgetTicker, symbol?: string): Ticker {
    return {
      symbol: symbol || this.fromExchangeSymbol(d.symbol || d.instId || ''),
      exchange: this.id,
      last: Number(d.lastPr || d.last || d.close || 0),
      bid: Number(d.bidPr || d.bestBid || 0),
      ask: Number(d.askPr || d.bestAsk || 0),
      bidSize: Number(d.bidSz || d.bestBidSize || 0),
      askSize: Number(d.askSz || d.bestAskSize || 0),
      high24h: Number(d.high24h || 0),
      low24h: Number(d.low24h || 0),
      volume24h: Number(d.baseVolume || d.volume24h || 0),
      quoteVolume24h: Number(d.quoteVolume || d.usdtVolume || 0),
      change24h: Number(d.change || d.priceChange || 0),
      changePercent24h: Number(d.changeUtc24h || d.priceChangePercent || 0) * 100,
      openInterest: d.openInterest ? Number(d.openInterest) : undefined,
      fundingRate: d.fundingRate ? Number(d.fundingRate) : undefined,
      timestamp: Number(d.ts || Date.now()),
    };
  }

  private parseOrder(d: BitgetOrder, symbol: string): Order {
    return {
      id: d.orderId,
      clientOrderId: d.clientOid || undefined,
      symbol,
      exchange: this.id,
      side: (d.side || 'buy').toLowerCase() as OrderSide,
      type: this.fromBitgetOrderType(d.orderType),
      status: this.parseOrderStatus(d.status || d.state || ''),
      price: Number(d.price || d.priceAvg || 0),
      amount: Number(d.size || d.qty || 0),
      filled: Number(d.fillSize || d.baseVolume || 0),
      remaining: Number(d.size || d.qty || 0) - Number(d.fillSize || d.baseVolume || 0),
      avgPrice: Number(d.priceAvg || d.fillPrice || 0),
      fee: Number(d.fee || d.totalFee || 0),
      feeCurrency: d.feeCoin || d.feeDetail?.[0]?.feeCoin || '',
      reduceOnly: d.reduceOnly === 'YES' || d.reduceOnly === true,
      positionSide: d.holdSide as 'long' | 'short' | 'both' | undefined,
      createdAt: Number(d.cTime || d.createTime || Date.now()),
      updatedAt: Number(d.uTime || d.updateTime || Date.now()),
    };
  }

  private parseOrderStatus(status: string): OrderStatus {
    const map: Record<string, OrderStatus> = {
      init: 'pending',
      new: 'open',
      live: 'open',
      partially_filled: 'partially_filled',
      partial_fill: 'partially_filled',
      filled: 'filled',
      full_fill: 'filled',
      cancelled: 'canceled',
      canceled: 'canceled',
    };
    return map[status.toLowerCase()] || 'pending';
  }

  private fromBitgetOrderType(type: string): OrderType {
    const map: Record<string, OrderType> = {
      limit: 'limit',
      market: 'market',
    };
    return map[type?.toLowerCase()] || 'limit';
  }

  protected handleHttpError(status: number, data: unknown): void {
    const d = data as BitgetResponse<unknown>;
    if (d.code && d.code !== '00000') {
      throw new ExchangeApiError({
        code: d.code,
        message: d.msg || 'Bitget API Error',
        exchange: this.id,
        httpStatus: status,
        raw: data,
      });
    }
    super.handleHttpError(status, data);
  }
}

// --- Bitget 原始数据类型 ---

interface BitgetResponse<T> {
  code: string;
  msg: string;
  data: T;
}

interface BitgetTicker {
  symbol?: string;
  instId?: string;
  lastPr?: string;
  last?: string;
  close?: string;
  bidPr?: string;
  bestBid?: string;
  askPr?: string;
  bestAsk?: string;
  bidSz?: string;
  bestBidSize?: string;
  askSz?: string;
  bestAskSize?: string;
  high24h?: string;
  low24h?: string;
  baseVolume?: string;
  volume24h?: string;
  quoteVolume?: string;
  usdtVolume?: string;
  change?: string;
  priceChange?: string;
  changeUtc24h?: string;
  priceChangePercent?: string;
  openInterest?: string;
  fundingRate?: string;
  ts?: string;
}

interface BitgetOrderBook {
  bids: string[][];
  asks: string[][];
  ts?: string;
}

interface BitgetTrade {
  tradeId: string;
  price: string;
  size: string;
  side: string;
  ts: string;
}

interface BitgetFundingRate {
  fundingRate: string;
  fundingTime?: string;
}

interface BitgetFundingRateHist {
  fundingRate: string;
  fundingTime: string;
}

interface BitgetOpenInterest {
  openInterest?: string;
  amount?: string;
  openInterestUsd?: string;
  value?: string;
  ts?: string;
}

interface BitgetInstrument {
  symbol?: string;
  baseCoin?: string;
  quoteCoin?: string;
  baseCurrency?: string;
  quoteCurrency?: string;
  status: string;
  pricePrecision?: string;
  pricePlace?: string;
  quantityPrecision?: string;
  volumePlace?: string;
  minTradeNum?: string;
  minTradeAmount?: string;
  minTradeUSDT?: string;
  sizeMultiplier?: string;
  maxLeverage?: string;
}

interface BitgetOrder {
  orderId: string;
  clientOid?: string;
  symbol: string;
  side: string;
  orderType: string;
  status?: string;
  state?: string;
  price?: string;
  size?: string;
  qty?: string;
  fillSize?: string;
  baseVolume?: string;
  priceAvg?: string;
  fillPrice?: string;
  fee?: string;
  totalFee?: string;
  feeCoin?: string;
  feeDetail?: Array<{ feeCoin: string }>;
  reduceOnly?: string | boolean;
  holdSide?: string;
  cTime?: string;
  createTime?: string;
  uTime?: string;
  updateTime?: string;
}

interface BitgetSpotAccount {
  coin: string;
  available: string;
  frozen?: string;
  lock?: string;
}

interface BitgetFuturesAccount {
  marginCoin?: string;
  available: string;
  frozen?: string;
  locked?: string;
  accountEquity?: string;
  equity?: string;
  unrealizedPL?: string;
  marginRatio?: string;
}

interface BitgetPosition {
  symbol: string;
  holdSide: string;
  total: string;
  available: string;
  openPriceAvg?: string;
  averageOpenPrice?: string;
  markPrice?: string;
  liquidationPrice?: string;
  unrealizedPL?: string;
  achievedProfits?: string;
  leverage: string;
  marginMode: string;
  margin?: string;
  uTime?: string;
}
