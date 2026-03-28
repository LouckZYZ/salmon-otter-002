// Mock market data for demo/simulation mode
export interface MarketTicker {
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  changePercent24h: number;
  volume24h: number;
  high24h: number;
  low24h: number;
  marketCap: number;
}

export const mockTickers: MarketTicker[] = [
  { symbol: "BTC/USDT", name: "Bitcoin", price: 97542.80, change24h: 1253.40, changePercent24h: 1.30, volume24h: 28500000000, high24h: 98100, low24h: 95800, marketCap: 1920000000000 },
  { symbol: "ETH/USDT", name: "Ethereum", price: 3421.56, change24h: -45.23, changePercent24h: -1.31, volume24h: 15200000000, high24h: 3520, low24h: 3380, marketCap: 411000000000 },
  { symbol: "SOL/USDT", name: "Solana", price: 198.34, change24h: 8.76, changePercent24h: 4.62, volume24h: 5800000000, high24h: 203, low24h: 188, marketCap: 86000000000 },
  { symbol: "BNB/USDT", name: "BNB", price: 685.20, change24h: 12.30, changePercent24h: 1.83, volume24h: 2100000000, high24h: 692, low24h: 670, marketCap: 99000000000 },
  { symbol: "XRP/USDT", name: "Ripple", price: 2.85, change24h: 0.15, changePercent24h: 5.56, volume24h: 8900000000, high24h: 2.92, low24h: 2.65, marketCap: 146000000000 },
  { symbol: "DOGE/USDT", name: "Dogecoin", price: 0.3842, change24h: -0.012, changePercent24h: -3.03, volume24h: 3200000000, high24h: 0.402, low24h: 0.378, marketCap: 51000000000 },
  { symbol: "ADA/USDT", name: "Cardano", price: 1.05, change24h: 0.03, changePercent24h: 2.94, volume24h: 1800000000, high24h: 1.08, low24h: 1.01, marketCap: 37000000000 },
  { symbol: "AVAX/USDT", name: "Avalanche", price: 42.15, change24h: -1.85, changePercent24h: -4.20, volume24h: 980000000, high24h: 44.80, low24h: 41.20, marketCap: 16000000000 },
  { symbol: "LINK/USDT", name: "Chainlink", price: 28.90, change24h: 1.20, changePercent24h: 4.33, volume24h: 1200000000, high24h: 29.50, low24h: 27.30, marketCap: 17000000000 },
  { symbol: "DOT/USDT", name: "Polkadot", price: 8.45, change24h: 0.35, changePercent24h: 4.32, volume24h: 650000000, high24h: 8.62, low24h: 8.05, marketCap: 11000000000 },
];

export function generateCandlestickData(basePrice: number, count: number = 200) {
  const data = [];
  let price = basePrice * 0.85;
  const now = Date.now();
  for (let i = count; i >= 0; i--) {
    const time = (now - i * 3600000) / 1000;
    const volatility = price * 0.02;
    const open = price;
    const close = open + (Math.random() - 0.48) * volatility;
    const high = Math.max(open, close) + Math.random() * volatility * 0.5;
    const low = Math.min(open, close) - Math.random() * volatility * 0.5;
    const volume = Math.random() * 1000 + 100;
    data.push({ time: Math.floor(time), open, high, low, close, volume });
    price = close;
  }
  return data;
}

export function generateEquityCurve(initialCapital: number, trades: number) {
  const curve = [];
  let equity = initialCapital;
  for (let i = 0; i <= trades; i++) {
    const change = (Math.random() - 0.45) * equity * 0.03;
    equity += change;
    curve.push({ day: i, equity: Math.round(equity * 100) / 100 });
  }
  return curve;
}

export function generateBacktestTrades(count: number) {
  const symbols = ["BTC/USDT", "ETH/USDT", "SOL/USDT"];
  const trades = [];
  for (let i = 0; i < count; i++) {
    const symbol = symbols[Math.floor(Math.random() * symbols.length)];
    const side = Math.random() > 0.5 ? "buy" : "sell";
    const entryPrice = symbol === "BTC/USDT" ? 95000 + Math.random() * 5000 : symbol === "ETH/USDT" ? 3200 + Math.random() * 400 : 180 + Math.random() * 30;
    const pnlPercent = (Math.random() - 0.4) * 10;
    const pnl = entryPrice * Math.abs(pnlPercent) / 100 * (pnlPercent > 0 ? 1 : -1);
    trades.push({
      id: i + 1,
      symbol,
      side,
      entryPrice: Math.round(entryPrice * 100) / 100,
      exitPrice: Math.round((entryPrice + pnl) * 100) / 100,
      pnl: Math.round(pnl * 100) / 100,
      pnlPercent: Math.round(pnlPercent * 100) / 100,
      entryTime: new Date(Date.now() - (count - i) * 86400000).toISOString(),
      exitTime: new Date(Date.now() - (count - i) * 86400000 + 3600000 * Math.random() * 24).toISOString(),
    });
  }
  return trades;
}

export const mockOrderBook = {
  asks: Array.from({ length: 15 }, (_, i) => ({
    price: 97600 + i * 12 + Math.random() * 5,
    amount: Math.random() * 2 + 0.1,
    total: 0,
  })),
  bids: Array.from({ length: 15 }, (_, i) => ({
    price: 97550 - i * 12 - Math.random() * 5,
    amount: Math.random() * 2 + 0.1,
    total: 0,
  })),
};

// Compute cumulative totals
mockOrderBook.asks.forEach((a, i) => { a.total = (i === 0 ? 0 : mockOrderBook.asks[i - 1].total) + a.amount; });
mockOrderBook.bids.forEach((b, i) => { b.total = (i === 0 ? 0 : mockOrderBook.bids[i - 1].total) + b.amount; });

export const exchangeOptions = [
  { value: "binance", label: "币安 Binance", logo: "B", fields: ["api_key", "api_secret"] },
  { value: "okx", label: "欧意 OKX", logo: "O", fields: ["api_key", "api_secret", "passphrase"] },
  { value: "bybit", label: "Bybit", logo: "By", fields: ["api_key", "api_secret"] },
  { value: "bitget", label: "Bitget", logo: "Bg", fields: ["api_key", "api_secret", "passphrase"] },
  { value: "gate", label: "Gate.io", logo: "G", fields: ["api_key", "api_secret"] },
  { value: "hyperliquid", label: "Hyperliquid (DEX)", logo: "H", fields: ["api_key", "api_secret"] },
];
