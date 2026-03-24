// ============================================================================
// 交易所基类 - 提供通用HTTP/WS能力、签名、错误处理
// ============================================================================

import type {
  IExchange,
  ExchangeId,
  ExchangeConfig,
  ExchangeCredentials,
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
  BatchOrderResult,
  AccountInfo,
  Balance,
  Position,
  FeeRate,
  SetLeverageParams,
  SetMarginTypeParams,
  WsCallback,
  WsSubscription,
  WsEventType,
} from './types';
import { ExchangeApiError } from './types';

// --- HTTP 辅助 ---

interface HttpRequestOptions {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  path: string;
  params?: Record<string, string | number | boolean | undefined>;
  body?: Record<string, unknown>;
  signed?: boolean;
  headers?: Record<string, string>;
}

// ─── 全局时间偏差缓存（交易所 -> 偏差ms）────────────────────────────────────
// 偏差 = 服务器时间 - 本机 Date.now()，正数表示服务器比本机快
const timeOffsetCache = new Map<string, { offset: number; fetchedAt: number }>();
const TIME_OFFSET_TTL = 10 * 60 * 1000; // 10 分钟重新校准一次

export abstract class BaseExchange implements IExchange {
  abstract readonly id: ExchangeId;
  abstract readonly name: string;

  protected config: ExchangeConfig;
  protected credentials?: ExchangeCredentials;
  protected baseUrl = '';
  protected wsUrl = '';
  protected _marketType: MarketType;

  // 交易对缓存
  protected symbolsCache: Map<string, SymbolInfo> = new Map();
  protected symbolsCacheTime = 0;
  protected readonly symbolsCacheTTL = 5 * 60 * 1000; // 5分钟

  // WebSocket 管理
  protected wsConnections: Map<string, WebSocket> = new Map();
  protected wsCallbacks: Map<string, Set<WsCallback>> = new Map();
  protected wsReconnectTimers: Map<string, ReturnType<typeof setTimeout>> = new Map();
  protected wsSubIdCounter = 0;

    constructor(config: ExchangeConfig) {
      this.config = config;
      this.credentials = config.credentials;
      this._marketType = config.marketType || 'linear';
    }

    // ─── 服务器时间同步 ───────────────────────────────────────────────────────
    // 子类覆盖：返回交易所服务器当前时间戳(ms)
    protected async fetchServerTime(): Promise<number> {
      return Date.now(); // default: no sync
    }

    // 获取与服务器时间同步后的时间戳，自动校正本机与服务器的时钟偏差
    protected async getSyncedTimestamp(): Promise<number> {
      const cacheKey = `${this.id}:${this.baseUrl}`;
      const cached = timeOffsetCache.get(cacheKey);
      const now = Date.now();

      if (cached && now - cached.fetchedAt < TIME_OFFSET_TTL) {
        return now + cached.offset;
      }

      // 校准服务器时间
      try {
        const before = Date.now();
        const serverTime = await this.fetchServerTime();
        const after = Date.now();
        // 本机时间取请求前后均值，减少网络延迟影响
        const localMid = Math.floor((before + after) / 2);
        const offset = serverTime - localMid;
        timeOffsetCache.set(cacheKey, { offset, fetchedAt: after });
        return after + offset;
      } catch {
        // 校准失败，直接用本机时间
        return now;
      }
    }

    // 签名前预设的同步时间戳（由 request() 在调用 sign() 前写入）
    protected _syncedNow = 0;

  get marketType(): MarketType {
    return this._marketType;
  }

  abstract init(): Promise<void>;

  // 将统一符号转换为交易所原生符号 BTC/USDT -> BTCUSDT
  protected abstract toExchangeSymbol(symbol: string): string;
  // 将交易所原生符号转换为统一符号
  protected abstract fromExchangeSymbol(exchangeSymbol: string): string;

  // 签名
  protected abstract sign(
    method: string,
    path: string,
    params?: Record<string, string>,
    body?: string
  ): { headers: Record<string, string>; queryString?: string };

  // --- HTTP 通用方法 ---

  protected async request<T>(options: HttpRequestOptions): Promise<T> {
    const { method, path, params, body, signed, headers: extraHeaders } = options;
      // 签名请求（需要连接交易所账户）给更多时间，公共行情请求快速超时
      const timeout = signed ? (this.config.timeout || 15000) : (this.config.timeout || 5000);

    // 构建查询参数
    const queryParams: Record<string, string> = {};
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null) {
          queryParams[k] = String(v);
        }
      }
    }

    let headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...extraHeaders,
    };
    let queryString = new URLSearchParams(queryParams).toString();
    let bodyStr = body ? JSON.stringify(body) : undefined;

    // 签名
      if (signed && this.credentials) {
        // 在签名前先获取服务器同步时间戳，写入 _syncedNow 供 sign() 使用
        this._syncedNow = await this.getSyncedTimestamp();
        const signResult = this.sign(method, path, queryParams, bodyStr);
        headers = { ...headers, ...signResult.headers };
        if (signResult.queryString) {
          queryString = signResult.queryString;
        }
      }

    const url = `${this.baseUrl}${path}${queryString ? '?' + queryString : ''}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);

    try {
      const res = await fetch(url, {
        method,
        headers,
        body: method !== 'GET' ? bodyStr : undefined,
        signal: controller.signal,
      });

      const text = await res.text();
      let data: T;
      try {
        data = JSON.parse(text) as T;
      } catch {
        throw new ExchangeApiError({
          code: 'PARSE_ERROR',
          message: `Failed to parse response: ${text.slice(0, 200)}`,
          exchange: this.id,
          httpStatus: res.status,
        });
      }

      if (!res.ok) {
        this.handleHttpError(res.status, data);
      }

      return data;
      } catch (err) {
        if (err instanceof ExchangeApiError) throw err;
        const isAbort = err instanceof Error && (err.name === 'AbortError' || err.message === 'This operation was aborted');
        const message = isAbort ? `Request timeout after ${timeout}ms` : (err instanceof Error ? err.message : 'Unknown error');
        throw new ExchangeApiError({
          code: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
          message,
          exchange: this.id,
          raw: err,
        });
    } finally {
      clearTimeout(timer);
    }
  }

  // 子类可覆盖，根据交易所响应格式判断错误
  protected handleHttpError(status: number, data: unknown): void {
    const d = data as Record<string, unknown>;
    throw new ExchangeApiError({
      code: String(d.code || d.err_code || status),
      message: String(d.msg || d.message || d.err_msg || 'HTTP Error'),
      exchange: this.id,
      httpStatus: status,
      raw: data,
    });
  }

  // --- WebSocket 通用方法 ---

  protected createWsSubscription(
    wsKey: string,
    channel: string,
    callback: WsCallback,
    symbol?: string,
    interval?: KlineInterval
  ): WsSubscription {
    const subId = `${this.id}_${++this.wsSubIdCounter}`;

    // 注册回调
    if (!this.wsCallbacks.has(wsKey)) {
      this.wsCallbacks.set(wsKey, new Set());
    }
    this.wsCallbacks.get(wsKey)!.add(callback);

    // 确保 WS 连接存在
    if (!this.wsConnections.has(wsKey)) {
      this.connectWs(wsKey);
    }

    return {
      id: subId,
      channel,
      symbol,
      interval,
      unsubscribe: () => {
        const cbs = this.wsCallbacks.get(wsKey);
        if (cbs) {
          cbs.delete(callback);
          if (cbs.size === 0) {
            this.wsCallbacks.delete(wsKey);
            this.disconnectWs(wsKey);
          }
        }
      },
    };
  }

  protected connectWs(wsKey: string): void {
    // 浏览器端不支持直接连WS，在服务端路由里做代理
    // 这里提供基础框架，子类可以覆盖
    try {
      const wsUrl = this.getWsUrl(wsKey);
      const ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        this.onWsOpen(wsKey, ws);
        this.emitWsEvent(wsKey, 'connected', null);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data as string);
          this.onWsMessage(wsKey, data);
        } catch {
          // ignore parse errors
        }
      };

      ws.onerror = () => {
        this.emitWsEvent(wsKey, 'error', { message: 'WebSocket error' });
      };

      ws.onclose = () => {
        this.wsConnections.delete(wsKey);
        this.emitWsEvent(wsKey, 'disconnected', null);
        this.scheduleReconnect(wsKey);
      };

      this.wsConnections.set(wsKey, ws);
    } catch {
      // WebSocket not available (SSR), skip
    }
  }

  protected disconnectWs(wsKey: string): void {
    const ws = this.wsConnections.get(wsKey);
    if (ws) {
      ws.close();
      this.wsConnections.delete(wsKey);
    }
    const timer = this.wsReconnectTimers.get(wsKey);
    if (timer) {
      clearTimeout(timer);
      this.wsReconnectTimers.delete(wsKey);
    }
  }

  protected scheduleReconnect(wsKey: string): void {
    if (this.wsCallbacks.has(wsKey) && this.wsCallbacks.get(wsKey)!.size > 0) {
      const timer = setTimeout(() => {
        this.wsReconnectTimers.delete(wsKey);
        this.connectWs(wsKey);
      }, 5000);
      this.wsReconnectTimers.set(wsKey, timer);
    }
  }

  protected emitWsEvent(wsKey: string, type: WsEventType, data: unknown): void {
    const cbs = this.wsCallbacks.get(wsKey);
    if (cbs) {
      const event = { type, exchange: this.id, data, timestamp: Date.now() };
      for (const cb of cbs) {
        try {
          cb(event);
        } catch {
          // callback error, ignore
        }
      }
    }
  }

  // 子类覆盖: 获取特定频道的WS URL
  protected abstract getWsUrl(wsKey: string): string;
  // 子类覆盖: WS连接后发送订阅消息
  protected abstract onWsOpen(wsKey: string, ws: WebSocket): void;
  // 子类覆盖: 处理WS消息并 emit
  protected abstract onWsMessage(wsKey: string, data: unknown): void;

  // --- 清理 ---

  async dispose(): Promise<void> {
    for (const [key] of this.wsConnections) {
      this.disconnectWs(key);
    }
    this.wsCallbacks.clear();
    this.symbolsCache.clear();
  }

  // --- 默认批量下单实现 (逐个调用) ---

  async batchCreateOrders(paramsList: CreateOrderParams[]): Promise<BatchOrderResult> {
    const result: BatchOrderResult = { success: [], failed: [] };
    for (const params of paramsList) {
      try {
        const order = await this.createOrder(params);
        result.success.push(order);
      } catch (err) {
        result.failed.push({
          params,
          error: err instanceof Error ? err.message : 'Unknown error',
        });
      }
    }
    return result;
  }

  // --- 以下为子类必须实现的具体业务方法 ---

  abstract getTicker(symbol: string): Promise<Ticker>;
  abstract getTickers(symbols?: string[]): Promise<Ticker[]>;
  abstract getKlines(symbol: string, interval: KlineInterval, limit?: number, startTime?: number, endTime?: number): Promise<Kline[]>;
  abstract getOrderBook(symbol: string, limit?: number): Promise<OrderBook>;
  abstract getTrades(symbol: string, limit?: number): Promise<Trade[]>;
  abstract getFundingRate(symbol: string): Promise<FundingRate>;
  abstract getFundingRateHistory(symbol: string, limit?: number, startTime?: number, endTime?: number): Promise<FundingRate[]>;
  abstract getOpenInterest(symbol: string): Promise<OpenInterest>;
  abstract getSymbolInfo(symbol: string): Promise<SymbolInfo>;
  abstract getSymbols(): Promise<SymbolInfo[]>;
  abstract createOrder(params: CreateOrderParams): Promise<Order>;
  abstract cancelOrder(symbol: string, orderId: string): Promise<Order>;
  abstract cancelAllOrders(symbol: string): Promise<Order[]>;
  abstract modifyOrder(params: ModifyOrderParams): Promise<Order>;
  abstract getOrder(symbol: string, orderId: string): Promise<Order>;
  abstract getOpenOrders(symbol?: string): Promise<Order[]>;
  abstract getOrderHistory(symbol?: string, limit?: number, startTime?: number, endTime?: number): Promise<Order[]>;
  abstract getAccountInfo(): Promise<AccountInfo>;
  abstract getBalances(): Promise<Balance[]>;
  abstract getPositions(symbol?: string): Promise<Position[]>;
  abstract getFeeRate(symbol?: string): Promise<FeeRate>;
  abstract setLeverage(params: SetLeverageParams): Promise<void>;
  abstract setMarginType(params: SetMarginTypeParams): Promise<void>;
  abstract subscribeTicker(symbol: string, callback: WsCallback<Ticker>): WsSubscription;
  abstract subscribeKline(symbol: string, interval: KlineInterval, callback: WsCallback<Kline & { symbol: string; interval: KlineInterval }>): WsSubscription;
  abstract subscribeOrderBook(symbol: string, callback: WsCallback<OrderBook>): WsSubscription;
  abstract subscribeTrades(symbol: string, callback: WsCallback<Trade>): WsSubscription;
  abstract subscribeOrders(callback: WsCallback<Order>): WsSubscription;
  abstract subscribePositions(callback: WsCallback<Position[]>): WsSubscription;
  abstract subscribeBalances(callback: WsCallback<Balance[]>): WsSubscription;
}
