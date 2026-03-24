// ============================================================================
// Gate.io 适配器 - Gate.io Spot / USDT Perpetual (V4 API)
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

// Gate K线间隔映射
const KLINE_MAP: Record<KlineInterval, string> = {
  '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m',
  '1h': '1h', '2h': '2h', '4h': '4h', '6h': '6h', '8h': '8h', '12h': '12h',
  '1d': '1d', '3d': '3d', '1w': '7d', '1M': '30d',
};

const BASE_URL = 'https://api.gateio.ws';
const WS_SPOT = 'wss://api.gateio.ws/ws/v4/';
const WS_FUTURES = 'wss://fx-ws.gateio.ws/v4/ws/usdt';

export class GateExchange extends BaseExchange {
  readonly id: ExchangeId = 'gate';
  readonly name = 'Gate.io';

  constructor(config: ExchangeConfig) {
    super(config);
    this.baseUrl = BASE_URL;
    this.wsUrl = this._marketType === 'spot' ? WS_SPOT : WS_FUTURES;
  }

  async init(): Promise<void> {
    await this.getSymbols();
  }

  // 获取 Gate.io 服务器时间
  protected async fetchServerTime(): Promise<number> {
    try {
      const data = await this.request<{ server_time: number }>({
        method: 'GET',
        path: '/api/v4/spot/time',
      });
      return data.server_time * 1000;
    } catch {
      return Date.now();
    }
  }

  // --- 符号转换 ---

  protected toExchangeSymbol(symbol: string): string {
    // BTC/USDT -> BTC_USDT
    return symbol.replace(/[/:]/g, '_');
  }

  protected fromExchangeSymbol(exchangeSymbol: string): string {
    // BTC_USDT -> BTC/USDT
    const info = this.symbolsCache.get(exchangeSymbol);
    if (info) return info.symbol;
    return exchangeSymbol.replace('_', '/');
  }

  // --- 路径 ---

  private get spotApi(): string { return '/api/v4/spot'; }
  private get futuresApi(): string { return '/api/v4/futures/usdt'; }
  private get api(): string { return this._marketType === 'spot' ? this.spotApi : this.futuresApi; }

  // --- 签名 (HMAC-SHA512) ---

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
    const timestamp = Math.floor((this._syncedNow > 0 ? this._syncedNow : Date.now()) / 1000);
    const queryString = params ? new URLSearchParams(params).toString() : '';
    const bodyHash = this.sha512Hash(body || '');
    const preSign = `${method}\n${path}\n${queryString}\n${bodyHash}\n${timestamp}`;
    const signature = this.hmacSign(preSign, this.credentials.apiSecret);
    return {
      headers: {
        KEY: this.credentials.apiKey,
        SIGN: signature,
        Timestamp: String(timestamp),
      },
      queryString: queryString || undefined,
    };
  }

  private hmacSign(data: string, secret: string): string {
    if (typeof globalThis.process !== 'undefined') {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const crypto = require('crypto');
        return crypto.createHmac('sha512', secret).update(data).digest('hex');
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

  private sha512Hash(data: string): string {
    if (typeof globalThis.process !== 'undefined') {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const crypto = require('crypto');
        return crypto.createHash('sha512').update(data).digest('hex');
      } catch {
        // fallback
      }
    }
    return '';
  }

  // --- 行情 ---

  async getTicker(symbol: string): Promise<Ticker> {
    if (this._marketType === 'spot') {
      const data = await this.request<GateSpotTicker[]>({
        method: 'GET',
        path: `${this.spotApi}/tickers`,
        params: { currency_pair: this.toExchangeSymbol(symbol) },
      });
      return this.parseSpotTicker(data[0], symbol);
    }
    const data = await this.request<GateFuturesTicker[]>({
      method: 'GET',
      path: `${this.futuresApi}/tickers`,
      params: { contract: this.toExchangeSymbol(symbol) },
    });
    return this.parseFuturesTicker(data[0], symbol);
  }

  async getTickers(symbols?: string[]): Promise<Ticker[]> {
    if (this._marketType === 'spot') {
      const data = await this.request<GateSpotTicker[]>({
        method: 'GET',
        path: `${this.spotApi}/tickers`,
      });
      const all = data.map(t => this.parseSpotTicker(t));
      if (symbols?.length) {
        const set = new Set(symbols);
        return all.filter(t => set.has(t.symbol));
      }
      return all;
    }
    const data = await this.request<GateFuturesTicker[]>({
      method: 'GET',
      path: `${this.futuresApi}/tickers`,
    });
    const all = data.map(t => this.parseFuturesTicker(t));
    if (symbols?.length) {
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
      interval: KLINE_MAP[interval],
      limit: Math.min(limit, 1000),
    };

    if (this._marketType === 'spot') {
      params.currency_pair = this.toExchangeSymbol(symbol);
      if (startTime) params.from = Math.floor(startTime / 1000);
      if (endTime) params.to = Math.floor(endTime / 1000);

      const data = await this.request<string[][]>({
        method: 'GET',
        path: `${this.spotApi}/candlesticks`,
        params,
      });
      return data.map(k => ({
        timestamp: Number(k[0]) * 1000,
        open: Number(k[5]),
        high: Number(k[3]),
        low: Number(k[4]),
        close: Number(k[2]),
        volume: Number(k[1]),
        quoteVolume: Number(k[6]) || Number(k[1]) * Number(k[2]),
        closed: true,
      }));
    }

    params.contract = this.toExchangeSymbol(symbol);
    if (startTime) params.from = Math.floor(startTime / 1000);
    if (endTime) params.to = Math.floor(endTime / 1000);

    const data = await this.request<GateFuturesKline[]>({
      method: 'GET',
      path: `${this.futuresApi}/candlesticks`,
      params,
    });
    return data.map(k => ({
      timestamp: Number(k.t) * 1000,
      open: Number(k.o),
      high: Number(k.h),
      low: Number(k.l),
      close: Number(k.c),
      volume: Number(k.v || k.sum),
      quoteVolume: Number(k.sum || 0),
      closed: true,
    }));
  }

  async getOrderBook(symbol: string, limit = 20): Promise<OrderBook> {
    if (this._marketType === 'spot') {
      const data = await this.request<{ bids: string[][]; asks: string[][] }>({
        method: 'GET',
        path: `${this.spotApi}/order_book`,
        params: { currency_pair: this.toExchangeSymbol(symbol), limit },
      });
      return {
        symbol,
        exchange: this.id,
        bids: data.bids.map(([p, a]) => ({ price: Number(p), amount: Number(a) })),
        asks: data.asks.map(([p, a]) => ({ price: Number(p), amount: Number(a) })),
        timestamp: Date.now(),
      };
    }
    const data = await this.request<{ bids: GateOrderBookEntry[]; asks: GateOrderBookEntry[] }>({
      method: 'GET',
      path: `${this.futuresApi}/order_book`,
      params: { contract: this.toExchangeSymbol(symbol), limit },
    });
    return {
      symbol,
      exchange: this.id,
      bids: data.bids.map(e => ({ price: Number(e.p), amount: Number(e.s) })),
      asks: data.asks.map(e => ({ price: Number(e.p), amount: Number(e.s) })),
      timestamp: Date.now(),
    };
  }

  async getTrades(symbol: string, limit = 50): Promise<Trade[]> {
    if (this._marketType === 'spot') {
      const data = await this.request<GateSpotTrade[]>({
        method: 'GET',
        path: `${this.spotApi}/trades`,
        params: { currency_pair: this.toExchangeSymbol(symbol), limit: Math.min(limit, 1000) },
      });
      return data.map(t => ({
        id: t.id,
        symbol,
        exchange: this.id as ExchangeId,
        price: Number(t.price),
        amount: Number(t.amount),
        side: t.side as OrderSide,
        timestamp: Number(t.create_time_ms || Number(t.create_time) * 1000),
        isMaker: false,
      }));
    }
    const data = await this.request<GateFuturesTrade[]>({
      method: 'GET',
      path: `${this.futuresApi}/trades`,
      params: { contract: this.toExchangeSymbol(symbol), limit: Math.min(limit, 1000) },
    });
    return data.map(t => ({
      id: String(t.id),
      symbol,
      exchange: this.id as ExchangeId,
      price: Number(t.price),
      amount: Number(t.size),
      side: (Number(t.size) > 0 ? 'buy' : 'sell') as OrderSide,
      timestamp: Number(t.create_time_ms || Number(t.create_time) * 1000),
      isMaker: false,
    }));
  }

  async getFundingRate(symbol: string): Promise<FundingRate> {
    if (this._marketType === 'spot') {
      throw new ExchangeApiError({ code: 'NOT_SUPPORTED', message: 'Funding rate not available for spot', exchange: this.id });
    }
    const data = await this.request<GateFuturesContract[]>({
      method: 'GET',
      path: `${this.futuresApi}/contracts/${this.toExchangeSymbol(symbol)}`,
    });
    const d = Array.isArray(data) ? data[0] : data;
    return {
      symbol,
      exchange: this.id,
      fundingRate: Number(d.funding_rate || 0),
      fundingTime: Number(d.funding_next_apply || 0) * 1000,
      nextFundingTime: Number(d.funding_next_apply || 0) * 1000,
    };
  }

  async getFundingRateHistory(
    symbol: string,
    limit = 100,
    _startTime?: number,
    _endTime?: number
  ): Promise<FundingRate[]> {
    if (this._marketType === 'spot') {
      throw new ExchangeApiError({ code: 'NOT_SUPPORTED', message: 'Funding rate not available for spot', exchange: this.id });
    }
    const data = await this.request<GateFundingRateHist[]>({
      method: 'GET',
      path: `${this.futuresApi}/funding_rate`,
      params: { contract: this.toExchangeSymbol(symbol), limit: Math.min(limit, 1000) },
    });
    return data.map(d => ({
      symbol,
      exchange: this.id as ExchangeId,
      fundingRate: Number(d.r),
      fundingTime: Number(d.t) * 1000,
    }));
  }

  async getOpenInterest(symbol: string): Promise<OpenInterest> {
    if (this._marketType === 'spot') {
      throw new ExchangeApiError({ code: 'NOT_SUPPORTED', message: 'Open interest not available for spot', exchange: this.id });
    }
    const data = await this.request<GateFuturesTicker[]>({
      method: 'GET',
      path: `${this.futuresApi}/tickers`,
      params: { contract: this.toExchangeSymbol(symbol) },
    });
    const d = data[0];
    const ticker = await this.getTicker(symbol);
    return {
      symbol,
      exchange: this.id,
      openInterest: Number(d.total_size || 0),
      openInterestValue: Number(d.total_size || 0) * ticker.last,
      timestamp: Date.now(),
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
    if (this._marketType === 'spot') {
      const data = await this.request<GateSpotCurrencyPair[]>({
        method: 'GET',
        path: `${this.spotApi}/currency_pairs`,
      });
      const symbols: SymbolInfo[] = [];
      for (const s of data) {
        if (s.trade_status !== 'tradable') continue;
        const info: SymbolInfo = {
          symbol: `${s.base}/${s.quote}`,
          baseAsset: s.base,
          quoteAsset: s.quote,
          exchangeSymbol: s.id,
          marketType: 'spot',
          pricePrecision: Number(s.precision) || 2,
          amountPrecision: Number(s.amount_precision) || 4,
          minAmount: Number(s.min_base_amount || 0),
          minNotional: Number(s.min_quote_amount || 1),
          status: 'trading',
        };
        symbols.push(info);
        this.symbolsCache.set(s.id, info);
      }
      this.symbolsCacheTime = Date.now();
      return symbols;
    }

    const data = await this.request<GateFuturesContract[]>({
      method: 'GET',
      path: `${this.futuresApi}/contracts`,
    });
    const symbols: SymbolInfo[] = [];
    for (const s of data) {
      if (s.in_delisting) continue;
      const parts = (s.name || '').split('_');
      const base = parts[0] || '';
      const quote = parts[1] || 'USDT';
      const info: SymbolInfo = {
        symbol: `${base}/${quote}`,
        baseAsset: base,
        quoteAsset: quote,
        exchangeSymbol: s.name,
        marketType: this._marketType,
        pricePrecision: this.countDecimals(s.order_price_round || '0.01'),
        amountPrecision: 0,
        minAmount: Number(s.order_size_min || 1),
        minNotional: Number(s.quanto_multiplier || 1),
        contractSize: Number(s.quanto_multiplier || 1),
        maxLeverage: Number(s.leverage_max || s.leverage_min) || undefined,
        status: 'trading',
      };
      symbols.push(info);
      this.symbolsCache.set(s.name, info);
    }
    this.symbolsCacheTime = Date.now();
    return symbols;
  }

  // --- 交易 ---

  async createOrder(params: CreateOrderParams): Promise<Order> {
    if (this._marketType === 'spot') {
      const body: Record<string, unknown> = {
        currency_pair: this.toExchangeSymbol(params.symbol),
        side: params.side,
        type: params.type === 'market' ? 'market' : 'limit',
        amount: String(params.amount),
      };
      if (params.price) body.price = String(params.price);
      if (params.timeInForce) body.time_in_force = params.timeInForce.toLowerCase();
      if (params.clientOrderId) body.text = `t-${params.clientOrderId}`;

      const data = await this.request<GateSpotOrder>({
        method: 'POST',
        path: `${this.spotApi}/orders`,
        body,
        signed: true,
      });
      return this.parseSpotOrder(data, params.symbol);
    }

    const body: Record<string, unknown> = {
      contract: this.toExchangeSymbol(params.symbol),
      size: params.side === 'buy' ? Math.abs(params.amount) : -Math.abs(params.amount),
      price: params.type === 'market' ? '0' : String(params.price || 0),
      tif: params.type === 'market' ? 'ioc' : (params.timeInForce?.toLowerCase() || 'gtc'),
    };
    if (params.reduceOnly) body.reduce_only = true;
    if (params.clientOrderId) body.text = `t-${params.clientOrderId}`;

    const data = await this.request<GateFuturesOrder>({
      method: 'POST',
      path: `${this.futuresApi}/orders`,
      body,
      signed: true,
    });
    return this.parseFuturesOrder(data, params.symbol);
  }

  async cancelOrder(symbol: string, orderId: string): Promise<Order> {
    if (this._marketType === 'spot') {
      const data = await this.request<GateSpotOrder>({
        method: 'DELETE',
        path: `${this.spotApi}/orders/${orderId}`,
        params: { currency_pair: this.toExchangeSymbol(symbol) },
        signed: true,
      });
      return this.parseSpotOrder(data, symbol);
    }
    const data = await this.request<GateFuturesOrder>({
      method: 'DELETE',
      path: `${this.futuresApi}/orders/${orderId}`,
      signed: true,
    });
    return this.parseFuturesOrder(data, symbol);
  }

  async cancelAllOrders(symbol: string): Promise<Order[]> {
    if (this._marketType === 'spot') {
      const data = await this.request<GateSpotOrder[]>({
        method: 'DELETE',
        path: `${this.spotApi}/orders`,
        params: { currency_pair: this.toExchangeSymbol(symbol) },
        signed: true,
      });
      return data.map(o => this.parseSpotOrder(o, symbol));
    }
    const data = await this.request<GateFuturesOrder[]>({
      method: 'DELETE',
      path: `${this.futuresApi}/orders`,
      params: { contract: this.toExchangeSymbol(symbol) },
      signed: true,
    });
    return data.map(o => this.parseFuturesOrder(o, symbol));
  }

  async modifyOrder(params: ModifyOrderParams): Promise<Order> {
    if (this._marketType === 'spot') {
      const body: Record<string, unknown> = {
        currency_pair: this.toExchangeSymbol(params.symbol),
      };
      if (params.price) body.price = String(params.price);
      if (params.amount) body.amount = String(params.amount);

      const data = await this.request<GateSpotOrder>({
        method: 'PATCH',
        path: `${this.spotApi}/orders/${params.orderId}`,
        body,
        signed: true,
      });
      return this.parseSpotOrder(data, params.symbol);
    }
    const body: Record<string, unknown> = {};
    if (params.price) body.price = String(params.price);
    if (params.amount) body.size = params.amount;

    const data = await this.request<GateFuturesOrder>({
      method: 'PUT',
      path: `${this.futuresApi}/orders/${params.orderId}`,
      body,
      signed: true,
    });
    return this.parseFuturesOrder(data, params.symbol);
  }

  async getOrder(symbol: string, orderId: string): Promise<Order> {
    if (this._marketType === 'spot') {
      const data = await this.request<GateSpotOrder>({
        method: 'GET',
        path: `${this.spotApi}/orders/${orderId}`,
        params: { currency_pair: this.toExchangeSymbol(symbol) },
        signed: true,
      });
      return this.parseSpotOrder(data, symbol);
    }
    const data = await this.request<GateFuturesOrder>({
      method: 'GET',
      path: `${this.futuresApi}/orders/${orderId}`,
      signed: true,
    });
    return this.parseFuturesOrder(data, symbol);
  }

  async getOpenOrders(symbol?: string): Promise<Order[]> {
    if (this._marketType === 'spot') {
      const params: Record<string, string | number | boolean | undefined> = {};
      if (symbol) params.currency_pair = this.toExchangeSymbol(symbol);
      const data = await this.request<GateSpotOrder[]>({
        method: 'GET',
        path: `${this.spotApi}/orders`,
        params: { ...params, status: 'open' },
        signed: true,
      });
      return data.map(o => this.parseSpotOrder(o, symbol || this.fromExchangeSymbol(o.currency_pair)));
    }
    const params: Record<string, string | number | boolean | undefined> = { status: 'open' };
    if (symbol) params.contract = this.toExchangeSymbol(symbol);
    const data = await this.request<GateFuturesOrder[]>({
      method: 'GET',
      path: `${this.futuresApi}/orders`,
      params,
      signed: true,
    });
    return data.map(o => this.parseFuturesOrder(o, symbol || this.fromExchangeSymbol(o.contract)));
  }

  async getOrderHistory(
    symbol?: string,
    limit = 50,
    _startTime?: number,
    _endTime?: number
  ): Promise<Order[]> {
    if (this._marketType === 'spot') {
      const params: Record<string, string | number | boolean | undefined> = {
        status: 'finished',
        limit: Math.min(limit, 100),
      };
      if (symbol) params.currency_pair = this.toExchangeSymbol(symbol);
      const data = await this.request<GateSpotOrder[]>({
        method: 'GET',
        path: `${this.spotApi}/orders`,
        params,
        signed: true,
      });
      return data.map(o => this.parseSpotOrder(o, symbol || this.fromExchangeSymbol(o.currency_pair)));
    }
    const params: Record<string, string | number | boolean | undefined> = {
      status: 'finished',
      limit: Math.min(limit, 100),
    };
    if (symbol) params.contract = this.toExchangeSymbol(symbol);
    const data = await this.request<GateFuturesOrder[]>({
      method: 'GET',
      path: `${this.futuresApi}/orders`,
      params,
      signed: true,
    });
    return data.map(o => this.parseFuturesOrder(o, symbol || this.fromExchangeSymbol(o.contract)));
  }

  // --- 账户 ---

  async getAccountInfo(): Promise<AccountInfo> {
    if (this._marketType === 'spot') {
      const data = await this.request<GateSpotBalance[]>({
        method: 'GET',
        path: `${this.spotApi}/accounts`,
        signed: true,
      });
      const balances: Balance[] = data
        .filter(b => Number(b.available) > 0 || Number(b.locked) > 0)
        .map(b => ({
          currency: b.currency,
          free: Number(b.available),
          locked: Number(b.locked),
          total: Number(b.available) + Number(b.locked),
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

    const data = await this.request<GateFuturesAccount[]>({
      method: 'GET',
      path: `${this.futuresApi}/accounts`,
      signed: true,
    });
    const account = Array.isArray(data) ? data[0] : data;
    return {
      exchange: this.id,
      balances: [{
        currency: account.currency || 'USDT',
        free: Number(account.available),
        locked: Number(account.order_margin || 0),
        total: Number(account.total),
      }],
      totalEquity: Number(account.total),
      availableBalance: Number(account.available),
      unrealizedPnl: Number(account.unrealised_pnl || 0),
      marginUsed: Number(account.position_margin || 0) + Number(account.order_margin || 0),
      timestamp: Date.now(),
    };
  }

  async getBalances(): Promise<Balance[]> {
    const account = await this.getAccountInfo();
    return account.balances;
  }

  async getPositions(symbol?: string): Promise<Position[]> {
    if (this._marketType === 'spot') return [];

    let data: GateFuturesPosition[];
    if (symbol) {
      const single = await this.request<GateFuturesPosition>({
        method: 'GET',
        path: `${this.futuresApi}/positions/${this.toExchangeSymbol(symbol)}`,
        signed: true,
      });
      data = [single];
    } else {
      data = await this.request<GateFuturesPosition[]>({
        method: 'GET',
        path: `${this.futuresApi}/positions`,
        signed: true,
      });
    }

    return data
      .filter(p => Number(p.size) !== 0)
      .map(p => ({
        symbol: this.fromExchangeSymbol(p.contract),
        exchange: this.id as ExchangeId,
        side: Number(p.size) > 0 ? 'long' as const : 'short' as const,
        size: Math.abs(Number(p.size)),
        entryPrice: Number(p.entry_price),
        markPrice: Number(p.mark_price),
        liquidationPrice: Number(p.liq_price) || undefined,
        unrealizedPnl: Number(p.unrealised_pnl),
        unrealizedPnlPercent: Number(p.entry_price) > 0
          ? (Number(p.unrealised_pnl) / (Math.abs(Number(p.size)) * Number(p.entry_price))) * 100 * Number(p.leverage)
          : 0,
        leverage: Number(p.leverage),
        marginType: p.mode === 'single' ? 'cross' as const : 'isolated' as const,
        margin: Number(p.margin || 0),
        notionalValue: Math.abs(Number(p.size)) * Number(p.mark_price),
        timestamp: Date.now(),
      }));
  }

  async getFeeRate(symbol?: string): Promise<FeeRate> {
    const data = await this.request<GateFeeRate>({
      method: 'GET',
      path: '/api/v4/wallet/fee',
      signed: true,
    });
    return {
      symbol,
      maker: Number(data.maker_fee || data.futures_maker_fee || 0.0002),
      taker: Number(data.taker_fee || data.futures_taker_fee || 0.0005),
      tier: data.user_id ? `uid:${data.user_id}` : undefined,
    };
  }

  async setLeverage(params: SetLeverageParams): Promise<void> {
    if (this._marketType === 'spot') return;
    await this.request({
      method: 'POST',
      path: `${this.futuresApi}/positions/${this.toExchangeSymbol(params.symbol)}/leverage`,
      body: { leverage: String(params.leverage) },
      signed: true,
    });
  }

  async setMarginType(params: SetMarginTypeParams): Promise<void> {
    if (this._marketType === 'spot') return;
    // Gate.io 通过 dual_mode 设置
    await this.request({
      method: 'POST',
      path: `${this.futuresApi}/dual_mode`,
      body: { dual_mode: params.marginType === 'isolated' },
      signed: true,
    });
  }

  // --- WebSocket ---

  subscribeTicker(symbol: string, callback: WsCallback<Ticker>): WsSubscription {
    const channel = this._marketType === 'spot'
      ? `spot.tickers:${this.toExchangeSymbol(symbol)}`
      : `futures.tickers:${this.toExchangeSymbol(symbol)}`;
    return this.createWsSubscription(channel, 'ticker', callback as WsCallback, symbol);
  }

  subscribeKline(
    symbol: string,
    interval: KlineInterval,
    callback: WsCallback<Kline & { symbol: string; interval: KlineInterval }>
  ): WsSubscription {
    const channel = this._marketType === 'spot'
      ? `spot.candlesticks:${KLINE_MAP[interval]}_${this.toExchangeSymbol(symbol)}`
      : `futures.candlesticks:${KLINE_MAP[interval]}_${this.toExchangeSymbol(symbol)}`;
    return this.createWsSubscription(channel, 'kline', callback as WsCallback, symbol, interval);
  }

  subscribeOrderBook(symbol: string, callback: WsCallback<OrderBook>): WsSubscription {
    const channel = this._marketType === 'spot'
      ? `spot.order_book:${this.toExchangeSymbol(symbol)}`
      : `futures.order_book:${this.toExchangeSymbol(symbol)}`;
    return this.createWsSubscription(channel, 'orderbook', callback as WsCallback, symbol);
  }

  subscribeTrades(symbol: string, callback: WsCallback<Trade>): WsSubscription {
    const channel = this._marketType === 'spot'
      ? `spot.trades:${this.toExchangeSymbol(symbol)}`
      : `futures.trades:${this.toExchangeSymbol(symbol)}`;
    return this.createWsSubscription(channel, 'trade', callback as WsCallback, symbol);
  }

  subscribeOrders(callback: WsCallback<Order>): WsSubscription {
    const channel = this._marketType === 'spot' ? 'spot.orders' : 'futures.orders';
    return this.createWsSubscription(channel, 'order_update', callback as WsCallback);
  }

  subscribePositions(callback: WsCallback<Position[]>): WsSubscription {
    return this.createWsSubscription('futures.positions', 'position_update', callback as WsCallback);
  }

  subscribeBalances(callback: WsCallback<Balance[]>): WsSubscription {
    const channel = this._marketType === 'spot' ? 'spot.balances' : 'futures.balances';
    return this.createWsSubscription(channel, 'balance_update', callback as WsCallback);
  }

  protected getWsUrl(_wsKey: string): string {
    return this.wsUrl;
  }

  protected onWsOpen(wsKey: string, ws: WebSocket): void {
    const parts = wsKey.split(':');
    const channel = parts[0];
    const payload = parts[1];
    const time = Math.floor(Date.now() / 1000);

    ws.send(JSON.stringify({
      time,
      channel,
      event: 'subscribe',
      payload: payload ? [payload] : [],
    }));
  }

  protected onWsMessage(wsKey: string, data: unknown): void {
    const d = data as Record<string, unknown>;
    if (d.event === 'subscribe') return;

    const channel = d.channel as string;
    const result = d.result as Record<string, unknown>;
    if (!channel || !result) return;

    if (channel.endsWith('.tickers')) {
      if (this._marketType === 'spot') {
        this.emitWsEvent(wsKey, 'ticker', this.parseSpotTicker(result as unknown as GateSpotTicker));
      } else {
        this.emitWsEvent(wsKey, 'ticker', this.parseFuturesTicker(result as unknown as GateFuturesTicker));
      }
    } else if (channel.endsWith('.trades')) {
      const t = result as Record<string, string>;
      this.emitWsEvent(wsKey, 'trade', {
        id: t.id,
        symbol: this.fromExchangeSymbol(t.currency_pair || t.contract || ''),
        exchange: this.id,
        price: Number(t.price),
        amount: Math.abs(Number(t.amount || t.size || 0)),
        side: (Number(t.size || 0) > 0 || t.side === 'buy') ? 'buy' : 'sell',
        timestamp: Number(t.create_time_ms || Number(t.create_time) * 1000),
        isMaker: false,
      });
    }
  }

  // --- 工具方法 ---

  private parseSpotTicker(d: GateSpotTicker, symbol?: string): Ticker {
    return {
      symbol: symbol || this.fromExchangeSymbol(d.currency_pair || ''),
      exchange: this.id,
      last: Number(d.last || 0),
      bid: Number(d.highest_bid || 0),
      ask: Number(d.lowest_ask || 0),
      bidSize: 0,
      askSize: 0,
      high24h: Number(d.high_24h || 0),
      low24h: Number(d.low_24h || 0),
      volume24h: Number(d.base_volume || 0),
      quoteVolume24h: Number(d.quote_volume || 0),
      change24h: Number(d.last || 0) - (Number(d.last || 0) / (1 + Number(d.change_percentage || 0) / 100)),
      changePercent24h: Number(d.change_percentage || 0),
      timestamp: Date.now(),
    };
  }

  private parseFuturesTicker(d: GateFuturesTicker, symbol?: string): Ticker {
    return {
      symbol: symbol || this.fromExchangeSymbol(d.contract || ''),
      exchange: this.id,
      last: Number(d.last || 0),
      bid: Number(d.highest_bid || 0),
      ask: Number(d.lowest_ask || 0),
      bidSize: 0,
      askSize: 0,
      high24h: Number(d.high_24h || 0),
      low24h: Number(d.low_24h || 0),
      volume24h: Number(d.volume_24h || 0),
      quoteVolume24h: Number(d.volume_24h_usd || d.volume_24h_quote || 0),
      change24h: Number(d.last || 0) - (Number(d.last || 0) / (1 + Number(d.change_percentage || 0) / 100)),
      changePercent24h: Number(d.change_percentage || 0),
      openInterest: d.total_size ? Number(d.total_size) : undefined,
      fundingRate: d.funding_rate ? Number(d.funding_rate) : undefined,
      nextFundingTime: d.funding_rate_indicative ? undefined : undefined,
      timestamp: Date.now(),
    };
  }

  private parseSpotOrder(d: GateSpotOrder, symbol: string): Order {
    return {
      id: d.id,
      clientOrderId: d.text?.startsWith('t-') ? d.text.slice(2) : d.text || undefined,
      symbol,
      exchange: this.id,
      side: d.side as OrderSide,
      type: d.type === 'market' ? 'market' as OrderType : 'limit' as OrderType,
      status: this.parseSpotOrderStatus(d.status),
      price: Number(d.price || 0),
      amount: Number(d.amount || 0),
      filled: Number(d.filled_amount || d.filled_total || 0),
      remaining: Number(d.left || d.amount || 0) - Number(d.filled_amount || 0),
      avgPrice: Number(d.avg_deal_price || d.fill_price || 0),
      fee: Number(d.fee || 0),
      feeCurrency: d.fee_currency || '',
      reduceOnly: false,
      createdAt: Number(d.create_time_ms || Number(d.create_time) * 1000),
      updatedAt: Number(d.update_time_ms || Number(d.update_time) * 1000),
    };
  }

  private parseFuturesOrder(d: GateFuturesOrder, symbol: string): Order {
    return {
      id: String(d.id),
      clientOrderId: d.text?.startsWith('t-') ? d.text.slice(2) : d.text || undefined,
      symbol,
      exchange: this.id,
      side: Number(d.size) > 0 ? 'buy' as OrderSide : 'sell' as OrderSide,
      type: d.tif === 'ioc' && Number(d.price) === 0 ? 'market' as OrderType : 'limit' as OrderType,
      status: this.parseFuturesOrderStatus(d.status),
      price: Number(d.price || 0),
      amount: Math.abs(Number(d.size || 0)),
      filled: Math.abs(Number(d.size || 0)) - Math.abs(Number(d.left || 0)),
      remaining: Math.abs(Number(d.left || 0)),
      avgPrice: Number(d.fill_price || 0),
      fee: Number(d.fee || 0),
      feeCurrency: 'USDT',
      reduceOnly: d.is_reduce_only || false,
      createdAt: Number(d.create_time || 0) * 1000,
      updatedAt: Number(d.finish_time || d.create_time || 0) * 1000,
    };
  }

  private parseSpotOrderStatus(status: string): OrderStatus {
    const map: Record<string, OrderStatus> = {
      open: 'open',
      closed: 'filled',
      cancelled: 'canceled',
    };
    return map[status] || 'pending';
  }

  private parseFuturesOrderStatus(status: string): OrderStatus {
    const map: Record<string, OrderStatus> = {
      open: 'open',
      finished: 'filled',
      cancelled: 'canceled',
      liquidated: 'filled',
    };
    return map[status] || 'pending';
  }

  private countDecimals(val: string): number {
    if (!val) return 8;
    const parts = val.split('.');
    if (parts.length < 2) return 0;
    return parts[1].length;
  }

  protected handleHttpError(status: number, data: unknown): void {
    const d = data as Record<string, unknown>;
    if (d.label || d.message) {
      throw new ExchangeApiError({
        code: String(d.label || status),
        message: String(d.message || d.detail || 'Gate.io API Error'),
        exchange: this.id,
        httpStatus: status,
        raw: data,
      });
    }
    super.handleHttpError(status, data);
  }
}

// --- Gate.io 原始数据类型 ---

interface GateSpotTicker {
  currency_pair?: string;
  last?: string;
  highest_bid?: string;
  lowest_ask?: string;
  high_24h?: string;
  low_24h?: string;
  base_volume?: string;
  quote_volume?: string;
  change_percentage?: string;
}

interface GateFuturesTicker {
  contract?: string;
  last?: string;
  highest_bid?: string;
  lowest_ask?: string;
  high_24h?: string;
  low_24h?: string;
  volume_24h?: string;
  volume_24h_usd?: string;
  volume_24h_quote?: string;
  change_percentage?: string;
  total_size?: string;
  funding_rate?: string;
  funding_rate_indicative?: string;
}

interface GateFuturesKline {
  t: number;
  o: string;
  h: string;
  l: string;
  c: string;
  v?: number;
  sum?: string;
}

interface GateOrderBookEntry {
  p: string;
  s: number;
}

interface GateSpotTrade {
  id: string;
  price: string;
  amount: string;
  side: string;
  create_time: string;
  create_time_ms?: string;
}

interface GateFuturesTrade {
  id: number;
  price: string;
  size: number;
  create_time: number;
  create_time_ms?: number;
}

interface GateFuturesContract {
  name: string;
  funding_rate?: string;
  funding_next_apply?: number;
  in_delisting?: boolean;
  order_price_round?: string;
  order_size_min?: number;
  quanto_multiplier?: string;
  leverage_max?: string;
  leverage_min?: string;
}

interface GateFundingRateHist {
  r: string;
  t: number;
}

interface GateSpotCurrencyPair {
  id: string;
  base: string;
  quote: string;
  trade_status: string;
  precision: number;
  amount_precision: number;
  min_base_amount?: string;
  min_quote_amount?: string;
}

interface GateSpotOrder {
  id: string;
  currency_pair: string;
  side: string;
  type: string;
  status: string;
  price?: string;
  amount?: string;
  filled_amount?: string;
  filled_total?: string;
  left?: string;
  avg_deal_price?: string;
  fill_price?: string;
  fee?: string;
  fee_currency?: string;
  text?: string;
  create_time?: string;
  create_time_ms?: string;
  update_time?: string;
  update_time_ms?: string;
}

interface GateFuturesOrder {
  id: number;
  contract: string;
  size: number;
  price: string;
  left: number;
  fill_price: string;
  fee: string;
  status: string;
  tif: string;
  is_reduce_only: boolean;
  text?: string;
  create_time?: number;
  finish_time?: number;
}

interface GateSpotBalance {
  currency: string;
  available: string;
  locked: string;
}

interface GateFuturesAccount {
  currency?: string;
  total: string;
  available: string;
  order_margin?: string;
  position_margin?: string;
  unrealised_pnl?: string;
}

interface GateFuturesPosition {
  contract: string;
  size: number;
  entry_price: string;
  mark_price: string;
  liq_price: string;
  unrealised_pnl: string;
  leverage: string;
  mode: string;
  margin?: string;
}

interface GateFeeRate {
  user_id?: number;
  maker_fee?: string;
  taker_fee?: string;
  futures_maker_fee?: string;
  futures_taker_fee?: string;
}
