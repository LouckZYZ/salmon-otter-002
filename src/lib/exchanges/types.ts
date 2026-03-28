// ============================================================================
// 交易所统一适配层 - 类型定义
// ============================================================================

// --- 基础枚举 ---

export type ExchangeId = 'binance' | 'okx' | 'bybit' | 'bitget' | 'gate';

export type MarketType = 'spot' | 'linear' | 'inverse'; // linear=U本位合约, inverse=币本位合约

export type OrderSide = 'buy' | 'sell';

export type OrderType = 'limit' | 'market' | 'stop_limit' | 'stop_market' | 'trailing_stop';

export type OrderStatus = 'pending' | 'open' | 'partially_filled' | 'filled' | 'canceled' | 'rejected' | 'expired';

export type PositionSide = 'long' | 'short' | 'both'; // both=单向持仓模式

export type TimeInForce = 'GTC' | 'IOC' | 'FOK' | 'GTX'; // GTX=Post Only

export type KlineInterval =
  | '1m' | '3m' | '5m' | '15m' | '30m'
  | '1h' | '2h' | '4h' | '6h' | '8h' | '12h'
  | '1d' | '3d' | '1w' | '1M';

// --- 行情数据 ---

export interface Ticker {
  symbol: string;
  exchange: ExchangeId;
  last: number;
  bid: number;
  ask: number;
  bidSize: number;
  askSize: number;
  high24h: number;
  low24h: number;
  volume24h: number;       // 基础货币成交量
  quoteVolume24h: number;  // 计价货币成交量
  change24h: number;       // 24h涨跌额
  changePercent24h: number;// 24h涨跌幅 (%)
  openInterest?: number;   // 合约持仓量
  fundingRate?: number;    // 当期资金费率
  nextFundingTime?: number;// 下次资金费率时间 (ms)
  timestamp: number;
}

export interface Kline {
  timestamp: number;  // 开盘时间 (ms)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;           // 基础货币成交量
  quoteVolume: number;      // 计价货币成交量
  trades?: number;          // 成交笔数
  takerBuyVolume?: number;  // 主动买入量
  takerBuyQuoteVolume?: number;
  closed: boolean;          // K线是否已收
}

export interface OrderBookLevel {
  price: number;
  amount: number;
}

export interface OrderBook {
  symbol: string;
  exchange: ExchangeId;
  bids: OrderBookLevel[]; // 按价格降序
  asks: OrderBookLevel[]; // 按价格升序
  timestamp: number;
  lastUpdateId?: number;
}

export interface Trade {
  id: string;
  symbol: string;
  exchange: ExchangeId;
  price: number;
  amount: number;
  side: OrderSide;
  timestamp: number;
  isMaker: boolean;
}

export interface FundingRate {
  symbol: string;
  exchange: ExchangeId;
  fundingRate: number;
  fundingTime: number;       // 当期结算时间
  nextFundingRate?: number;  // 预测下期费率
  nextFundingTime?: number;
}

export interface OpenInterest {
  symbol: string;
  exchange: ExchangeId;
  openInterest: number;      // 持仓量(张/币)
  openInterestValue: number; // 持仓价值(USDT)
  timestamp: number;
}

// --- 交易相关 ---

export interface CreateOrderParams {
  symbol: string;
  side: OrderSide;
  type: OrderType;
  amount: number;           // 数量
  price?: number;           // 限价单价格
  stopPrice?: number;       // 止损触发价
  timeInForce?: TimeInForce;
  reduceOnly?: boolean;
  postOnly?: boolean;
  positionSide?: PositionSide; // 双向持仓时必填
  leverage?: number;
  clientOrderId?: string;
  trailingDelta?: number;   // 追踪止损回调比例(%)
}

export interface ModifyOrderParams {
  orderId: string;
  symbol: string;
  price?: number;
  amount?: number;
  stopPrice?: number;
}

export interface Order {
  id: string;
  clientOrderId?: string;
  symbol: string;
  exchange: ExchangeId;
  side: OrderSide;
  type: OrderType;
  status: OrderStatus;
  price: number;
  amount: number;
  filled: number;            // 已成交数量
  remaining: number;         // 剩余数量
  avgPrice: number;          // 成交均价
  stopPrice?: number;
  fee: number;
  feeCurrency: string;
  reduceOnly: boolean;
  positionSide?: PositionSide;
  timeInForce?: TimeInForce;
  createdAt: number;
  updatedAt: number;
}

export interface BatchOrderResult {
  success: Order[];
  failed: Array<{ params: CreateOrderParams; error: string }>;
}

// --- 账户 & 持仓 ---

export interface Balance {
  currency: string;
  free: number;          // 可用
  locked: number;        // 冻结
  total: number;         // 总计
  usdValue?: number;     // USD估值
}

export interface AccountInfo {
  exchange: ExchangeId;
  balances: Balance[];
  totalEquity: number;       // 总权益(USDT)
  availableBalance: number;  // 可用余额(USDT)
  unrealizedPnl: number;    // 未实现盈亏
  marginUsed: number;       // 已用保证金
  marginRatio?: number;     // 保证金比率(%)
  timestamp: number;
}

export interface Position {
  symbol: string;
  exchange: ExchangeId;
  side: PositionSide;
  size: number;              // 持仓数量(正数)
  entryPrice: number;        // 开仓均价
  markPrice: number;         // 标记价格
  liquidationPrice?: number; // 预估强平价
  unrealizedPnl: number;
  unrealizedPnlPercent: number;
  leverage: number;
  marginType: 'cross' | 'isolated';
  margin: number;            // 保证金
  notionalValue: number;     // 名义价值
  timestamp: number;
}

export interface FeeRate {
  symbol?: string;
  maker: number;  // maker费率 (如 0.0002 = 0.02%)
  taker: number;  // taker费率
  tier?: string;  // VIP等级
}

// --- 杠杆 & 保证金 ---

export interface SetLeverageParams {
  symbol: string;
  leverage: number;
  positionSide?: PositionSide;
}

export interface SetMarginTypeParams {
  symbol: string;
  marginType: 'cross' | 'isolated';
}

// --- 交易所配置 ---

export interface ExchangeCredentials {
  apiKey: string;
  apiSecret: string;
  passphrase?: string;  // OKX/Bitget 需要
}

export interface ExchangeConfig {
  exchangeId: ExchangeId;
  credentials?: ExchangeCredentials;
  testnet?: boolean;
  marketType?: MarketType;
  timeout?: number;       // 请求超时(ms)
  recvWindow?: number;    // 时间窗口(ms)
  proxyUrl?: string;
}

// --- 交易对信息 ---

export interface SymbolInfo {
  symbol: string;           // 统一格式: BTC/USDT, BTC/USDT:USDT
  baseAsset: string;        // BTC
  quoteAsset: string;       // USDT
  exchangeSymbol: string;   // 交易所原始符号: BTCUSDT
  marketType: MarketType;
  pricePrecision: number;
  amountPrecision: number;
  minAmount: number;
  minNotional: number;      // 最小下单金额
  contractSize?: number;    // 合约面值
  maxLeverage?: number;
  status: 'trading' | 'halt' | 'delisted';
}

// --- WebSocket 事件 ---

export type WsEventType =
  | 'ticker'
  | 'kline'
  | 'orderbook'
  | 'trade'
  | 'order_update'
  | 'position_update'
  | 'balance_update'
  | 'error'
  | 'connected'
  | 'disconnected';

export interface WsEvent<T = unknown> {
  type: WsEventType;
  exchange: ExchangeId;
  data: T;
  timestamp: number;
}

export type WsTickerEvent = WsEvent<Ticker>;
export type WsKlineEvent = WsEvent<Kline & { symbol: string; interval: KlineInterval }>;
export type WsOrderBookEvent = WsEvent<OrderBook>;
export type WsTradeEvent = WsEvent<Trade>;
export type WsOrderEvent = WsEvent<Order>;
export type WsPositionEvent = WsEvent<Position[]>;
export type WsBalanceEvent = WsEvent<Balance[]>;

export type WsCallback<T = unknown> = (event: WsEvent<T>) => void;

export interface WsSubscription {
  id: string;
  channel: string;
  symbol?: string;
  interval?: KlineInterval;
  unsubscribe: () => void;
}

// --- 统一交易所接口 ---

export interface IExchange {
  readonly id: ExchangeId;
  readonly name: string;
  readonly marketType: MarketType;

  // 初始化
  init(): Promise<void>;
  dispose(): Promise<void>;

  // 行情 REST
  getTicker(symbol: string): Promise<Ticker>;
  getTickers(symbols?: string[]): Promise<Ticker[]>;
  getKlines(symbol: string, interval: KlineInterval, limit?: number, startTime?: number, endTime?: number): Promise<Kline[]>;
  getOrderBook(symbol: string, limit?: number): Promise<OrderBook>;
  getTrades(symbol: string, limit?: number): Promise<Trade[]>;
  getFundingRate(symbol: string): Promise<FundingRate>;
  getFundingRateHistory(symbol: string, limit?: number, startTime?: number, endTime?: number): Promise<FundingRate[]>;
  getOpenInterest(symbol: string): Promise<OpenInterest>;

  // 交易对信息
  getSymbolInfo(symbol: string): Promise<SymbolInfo>;
  getSymbols(): Promise<SymbolInfo[]>;

  // 交易 REST (需要 credentials)
  createOrder(params: CreateOrderParams): Promise<Order>;
  batchCreateOrders(paramsList: CreateOrderParams[]): Promise<BatchOrderResult>;
  cancelOrder(symbol: string, orderId: string): Promise<Order>;
  cancelAllOrders(symbol: string): Promise<Order[]>;
  modifyOrder(params: ModifyOrderParams): Promise<Order>;
  getOrder(symbol: string, orderId: string): Promise<Order>;
  getOpenOrders(symbol?: string): Promise<Order[]>;
  getOrderHistory(symbol?: string, limit?: number, startTime?: number, endTime?: number): Promise<Order[]>;

  // 账户 REST (需要 credentials)
  getAccountInfo(): Promise<AccountInfo>;
  getBalances(): Promise<Balance[]>;
  getPositions(symbol?: string): Promise<Position[]>;
  getFeeRate(symbol?: string): Promise<FeeRate>;
  setLeverage(params: SetLeverageParams): Promise<void>;
  setMarginType(params: SetMarginTypeParams): Promise<void>;

  // WebSocket
  subscribeTicker(symbol: string, callback: WsCallback<Ticker>): WsSubscription;
  subscribeKline(symbol: string, interval: KlineInterval, callback: WsCallback<Kline & { symbol: string; interval: KlineInterval }>): WsSubscription;
  subscribeOrderBook(symbol: string, callback: WsCallback<OrderBook>): WsSubscription;
  subscribeTrades(symbol: string, callback: WsCallback<Trade>): WsSubscription;
  subscribeOrders(callback: WsCallback<Order>): WsSubscription;
  subscribePositions(callback: WsCallback<Position[]>): WsSubscription;
  subscribeBalances(callback: WsCallback<Balance[]>): WsSubscription;
}

// --- 工具类型 ---

export interface ExchangeError {
  code: string;
  message: string;
  exchange: ExchangeId;
  httpStatus?: number;
  raw?: unknown;
}

export class ExchangeApiError extends Error {
  code: string;
  exchange: ExchangeId;
  httpStatus?: number;
  raw?: unknown;

  constructor(error: ExchangeError) {
    super(error.message);
    this.name = 'ExchangeApiError';
    this.code = error.code;
    this.exchange = error.exchange;
    this.httpStatus = error.httpStatus;
    this.raw = error.raw;
  }
}

// 签名工具
export interface SignatureParams {
  method: string;
  path: string;
  timestamp: number;
  body?: string;
  queryString?: string;
}
