"use client";

import AppLayout from "@/components/app-layout";
import { useAuth, useAuthHeaders } from "@/lib/auth-context";
import { useExchange } from "@/lib/exchange-context";
import {
  TrendingUp,
  Wallet,
  Activity,
  BarChart3,
  ChevronDown,
  Search,
  X,
  Settings2,
  Play,
  Pause,
  Clock,
  Zap,
  Target,
  Shield,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import { useState, useEffect, useRef, useCallback } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";

// ─── Helpers ─────────────────────────────────────────────
function fmt(n: number, d = 2) {
  if (n >= 1e9) return (n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(2) + "K";
  return n.toFixed(d);
}
function fmtPrice(p: number) {
  if (p >= 1000) return p.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (p >= 1) return p.toFixed(2);
  return p.toFixed(4);
}

// ─── Types ───────────────────────────────────────────────
interface TickerData {
  symbol: string;
  name: string;
  last: number;
  change24h: number;
  changePercent24h: number;
  volume24h: number;
  high24h: number;
  low24h: number;
}

interface DashboardSummary {
  balance: number;
  totalPnl: number;
  dailyPnl: number;
  totalTrades: number;
  winRate: number;
  runningCount: number;
  monthReturn: number;
  strategies: StrategyInstance[];
}

interface ExchangeBalance {
  currency: string;
  free: number;
  locked: number;
  total: number;
  usdValue?: number;
}

interface StrategyInstance {
  id: string;
  strategyId: string;
  symbol: string;
  status: string;
  leverage: number;
  totalPnl: number;
  dailyPnl: number;
  totalTrades: number;
  winTrades: number;
  positionSide: string | null;
  positionSize: number;
  entryPrice: number;
  stopLoss: number | null;
  takeProfit: number | null;
  runtime: string;
  config: Record<string, unknown> | null;
}

const DEFAULT_SYMBOLS = [
  "BTC/USDT", "ETH/USDT", "SOL/USDT", "BNB/USDT", "XRP/USDT",
  "DOGE/USDT", "ADA/USDT", "AVAX/USDT", "LINK/USDT", "DOT/USDT",
];

// ─── K-Line Chart Component ─────────────────────────────
function KLineChart({ symbol, period, exchangeId }: { symbol: string; period: string; exchangeId: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ReturnType<typeof import("lightweight-charts").createChart> | null>(null);

  const intervalMap: Record<string, string> = {
    "15m": "15m", "1H": "1h", "4H": "4h", "1D": "1d", "1W": "1w",
  };

  useEffect(() => {
    if (!containerRef.current) return;
    let disposed = false;

    const loadChart = async () => {
      const mod = await import("lightweight-charts");
      if (disposed || !containerRef.current) return;
      containerRef.current.innerHTML = "";

      const chart = mod.createChart(containerRef.current, {
        layout: { background: { color: "transparent" }, textColor: "#848e9c", fontSize: 11 },
        grid: { vertLines: { color: "rgba(43,49,57,0.3)" }, horzLines: { color: "rgba(43,49,57,0.3)" } },
        crosshair: { mode: 0 },
        rightPriceScale: { borderColor: "rgba(43,49,57,0.5)" },
        timeScale: { borderColor: "rgba(43,49,57,0.5)", timeVisible: true },
        handleScroll: { mouseWheel: true, pressedMouseMove: true },
        handleScale: { mouseWheel: true, pinch: true },
      });
      chartRef.current = chart;

      const candleSeries = chart.addCandlestickSeries({
        upColor: "#0ecb81", downColor: "#f6465d",
        borderUpColor: "#0ecb81", borderDownColor: "#f6465d",
        wickUpColor: "#0ecb81", wickDownColor: "#f6465d",
      });

      const volumeSeries = chart.addHistogramSeries({
        priceFormat: { type: "volume" },
        priceScaleId: "",
      });
      volumeSeries.priceScale().applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } });

      // Track earliest timestamp for loading history
      let earliestTimestamp = Infinity;
      let isLoadingMore = false;

      type CandleItem = { time: import("lightweight-charts").UTCTimestamp; open: number; high: number; low: number; close: number };
      type VolItem = { time: import("lightweight-charts").UTCTimestamp; value: number; color: string };
      let allCandles: CandleItem[] = [];
      let allVolumes: VolItem[] = [];

      const parseKlines = (data: { timestamp: number; open: number; high: number; low: number; close: number; volume: number }[]) => {
        const candles = data.map(k => ({
          time: Math.floor(k.timestamp / 1000) as import("lightweight-charts").UTCTimestamp,
          open: k.open, high: k.high, low: k.low, close: k.close,
        }));
        const vols = data.map(k => ({
          time: Math.floor(k.timestamp / 1000) as import("lightweight-charts").UTCTimestamp,
          value: k.volume,
          color: k.close >= k.open ? "rgba(14,203,129,0.3)" : "rgba(246,70,93,0.3)",
        }));
        return { candles, vols };
      };

      // Fetch real kline data
      const interval = intervalMap[period] || "1h";
      try {
        const res = await fetch(`/api/exchange/market/klines?exchange=${exchangeId}&symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=500`);
        const json = await res.json();
        if (disposed) return;

        if (json.data && Array.isArray(json.data) && json.data.length > 0) {
          const { candles, vols } = parseKlines(json.data);
          allCandles = candles;
          allVolumes = vols;
          earliestTimestamp = json.data[0].timestamp;
          candleSeries.setData(allCandles);
          volumeSeries.setData(allVolumes);
          chart.timeScale().fitContent();
        }
      } catch {
        // If API fails, chart stays empty
      }

      // Load more historical data when scrolling to the left edge
      const loadMoreHistory = async () => {
        if (isLoadingMore || disposed || earliestTimestamp <= 0) return;
        isLoadingMore = true;
        try {
          const endTime = earliestTimestamp - 1;
          const res = await fetch(
            `/api/exchange/market/klines?exchange=${exchangeId}&symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=500&endTime=${endTime}`
          );
          const json = await res.json();
          if (disposed) return;
          if (json.data && Array.isArray(json.data) && json.data.length > 0) {
            const { candles, vols } = parseKlines(json.data);
            earliestTimestamp = json.data[0].timestamp;
            // Prepend and de-dup
            const existingTimes = new Set(allCandles.map(c => c.time));
            const newCandles = candles.filter(c => !existingTimes.has(c.time));
            const newVols = vols.filter(v => !existingTimes.has(v.time));
            if (newCandles.length > 0) {
              allCandles = [...newCandles, ...allCandles];
              allVolumes = [...newVols, ...allVolumes];
              candleSeries.setData(allCandles);
              volumeSeries.setData(allVolumes);
            }
          } else {
            earliestTimestamp = 0; // no more data
          }
        } catch {
          // ignore
        } finally {
          isLoadingMore = false;
        }
      };

      // Subscribe to visible range changes to detect scrolling to the left edge
      chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (!range) return;
        // If the user scrolled so the left edge of visible range is near the start of data
        if (range.from < 10) {
          loadMoreHistory();
        }
      });

      const ro = new ResizeObserver(() => {
        if (containerRef.current && !disposed) {
          chart.applyOptions({ width: containerRef.current.clientWidth, height: containerRef.current.clientHeight });
        }
      });
      ro.observe(containerRef.current);
    };

    loadChart();

    return () => {
      disposed = true;
      if (chartRef.current) { chartRef.current.remove(); chartRef.current = null; }
    };
    }, [symbol, period, exchangeId]);

  return <div ref={containerRef} className="w-full h-full" />;
}

// ─── Time-Sharing Chart (分时图) ────────────────────────
function TimeShareChart({ symbol, exchangeId }: { symbol: string; exchangeId: string }) {
  const [data, setData] = useState<{ time: string; price: number; avg: number }[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState({ w: 0, h: 0 });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`/api/exchange/market/klines?exchange=${exchangeId}&symbol=${encodeURIComponent(symbol)}&interval=1m&limit=240`);
        const json = await res.json();
        if (cancelled || !json.data) return;

        let sum = 0;
        const pts = json.data.map((k: { timestamp: number; close: number }, i: number) => {
          const d = new Date(k.timestamp);
          sum += k.close;
          return {
            time: `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}`,
            price: k.close,
            avg: Math.round((sum / (i + 1)) * 100) / 100,
          };
        });
        setData(pts);
      } catch {
        // fallback empty
      }
    }
    load();
    return () => { cancelled = true; };
    }, [symbol, exchangeId]);

  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect;
      setDims({ w: Math.floor(width), h: Math.floor(height) });
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  if (!data.length) return <div ref={containerRef} className="absolute inset-0 flex items-center justify-center text-xs text-[#848e9c]">加载中...</div>;

  return (
    <div ref={containerRef} className="absolute inset-0">
      {dims.w > 0 && dims.h > 0 && (
        <AreaChart data={data} width={dims.w} height={dims.h} margin={{ top: 10, right: 10, bottom: 20, left: 10 }}>
          <defs>
            <linearGradient id="tsGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#f0b90b" stopOpacity={0.15} />
              <stop offset="95%" stopColor="#f0b90b" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="time" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#848e9c" }} interval={59} />
          <YAxis domain={["auto", "auto"]} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#848e9c" }} width={60} />
          <Tooltip contentStyle={{ background: "#1e2329", border: "1px solid #2b3139", borderRadius: 8, fontSize: 12 }} />
          <Area type="monotone" dataKey="price" stroke="#f0b90b" fill="url(#tsGrad)" strokeWidth={1.5} dot={false} name="价格" />
          <Area type="monotone" dataKey="avg" stroke="#1e90ff" fill="none" strokeWidth={1} strokeDasharray="4 2" dot={false} name="均价" />
        </AreaChart>
      )}
    </div>
  );
}

// ─── Strategy Detail Modal ──────────────────────────────
function StrategyModal({ strategy, onClose, onAction }: {
  strategy: StrategyInstance;
  onClose: () => void;
  onAction: (id: string, action: string) => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div className="relative w-full max-w-lg mx-4 bg-[#1e2329] border border-[#2b3139] rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#2b3139]">
          <div className="flex items-center gap-3">
            <div className={`w-2 h-2 rounded-full ${strategy.status === "running" ? "bg-[#0ecb81]" : "bg-[#f0b90b]"}`} />
            <h3 className="text-base font-semibold text-[#eaecef]">{strategy.symbol}</h3>
            <span className="text-xs text-[#848e9c]">x{strategy.leverage}</span>
          </div>
          <button onClick={onClose} className="text-[#848e9c] hover:text-[#eaecef] transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          <div className="flex items-center justify-between p-3 rounded-xl bg-[#0b0e11]">
            <div className="flex items-center gap-2 text-sm">
              <Clock className="w-4 h-4 text-[#848e9c]" />
              <span className="text-[#848e9c]">运行时间</span>
              <span className="text-[#eaecef] font-medium">{strategy.runtime}</span>
            </div>
            <div className={`text-sm font-bold ${strategy.totalPnl >= 0 ? "text-[#0ecb81]" : "text-[#f6465d]"}`}>
              {strategy.totalPnl >= 0 ? "+" : ""}{strategy.totalPnl.toFixed(2)} USDT
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <InfoBlock icon={<Activity className="w-3.5 h-3.5" />} label="总交易" value={`${strategy.totalTrades}笔`} />
            <InfoBlock icon={<Target className="w-3.5 h-3.5" />} label="胜率" value={strategy.totalTrades > 0 ? `${(strategy.winTrades / strategy.totalTrades * 100).toFixed(1)}%` : "N/A"} />
            <InfoBlock icon={<Shield className="w-3.5 h-3.5" />} label="止损" value={strategy.stopLoss ? `${strategy.stopLoss}%` : "未设置"} />
            <InfoBlock icon={<Zap className="w-3.5 h-3.5" />} label="止盈" value={strategy.takeProfit ? `${strategy.takeProfit}%` : "未设置"} />
          </div>

          {strategy.positionSide && strategy.positionSize > 0 && (
            <div className="p-3 rounded-xl bg-[#0b0e11] border border-[#2b3139]/50">
              <p className="text-xs font-medium text-[#848e9c] mb-2">当前持仓</p>
              <div className="flex items-center justify-between">
                <span className={`text-sm font-bold ${strategy.positionSide === "long" ? "text-[#0ecb81]" : "text-[#f6465d]"}`}>
                  {strategy.positionSide === "long" ? "多" : "空"} {strategy.positionSize}
                </span>
                <span className="text-sm text-[#eaecef]">均价 {fmtPrice(strategy.entryPrice)}</span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-3 px-6 py-4 border-t border-[#2b3139]">
          <button onClick={() => onAction(strategy.id, strategy.status === "running" ? "pause" : "resume")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              strategy.status === "running"
                ? "bg-[#f6465d]/10 text-[#f6465d] hover:bg-[#f6465d]/20"
                : "bg-[#0ecb81]/10 text-[#0ecb81] hover:bg-[#0ecb81]/20"
            }`}>
            {strategy.status === "running" ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {strategy.status === "running" ? "暂停策略" : "恢复策略"}
          </button>
          <button onClick={onClose}
            className="flex-1 px-4 py-2 rounded-lg text-sm text-[#848e9c] hover:text-[#eaecef] hover:bg-[#2b3139] transition-colors">
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}

function InfoBlock({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="p-3 rounded-xl bg-[#0b0e11] border border-[#2b3139]/50">
      <div className="flex items-center gap-1.5 mb-1">
        <span className="text-[#848e9c]">{icon}</span>
        <span className="text-xs text-[#848e9c]">{label}</span>
      </div>
      <p className="text-sm font-medium text-[#eaecef]">{value}</p>
    </div>
  );
}

// ─── Main Dashboard ─────────────────────────────────────
export default function DashboardPage() {
  const { user } = useAuth();
  const authHeaders = useAuthHeaders();
  const { exchangeId, exchangeMeta } = useExchange();
  const [tickers, setTickers] = useState<TickerData[]>([]);
  const [selectedSymbol, setSelectedSymbol] = useState("BTC/USDT");
  const [chartPeriod, setChartPeriod] = useState("1H");
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [editStrategy, setEditStrategy] = useState<StrategyInstance | null>(null);
  const [showSymbolPicker, setShowSymbolPicker] = useState(false);
  const [tickerLoading, setTickerLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(true);

  // 交易所真实余额
  const [exchangeBalances, setExchangeBalances] = useState<ExchangeBalance[]>([]);
  const [accountInfo, setAccountInfo] = useState<{ totalEquity: number; availableBalance: number; unrealizedPnl: number; marginUsed: number } | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(true);
  const [hasExchangeKey, setHasExchangeKey] = useState<boolean | null>(null);

  // 量化交易数据同步
  const [quantStats, setQuantStats] = useState({ running: 0, total: 0, trades: 0, pnl: 0 });

  // --- Symbol search state ---
  const [symbolSearch, setSymbolSearch] = useState("");  // search input for symbol picker dropdown
  const [marketSearch, setMarketSearch] = useState("");  // search input for right-side market list
  const [searchResults, setSearchResults] = useState<{ symbol: string; baseAsset: string }[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  // Track which symbols to show tickers for (default + any user-added)
  const [watchlist, setWatchlist] = useState<string[]>(DEFAULT_SYMBOLS);

  // Search symbols from API with debounce
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchSymbols = useCallback((query: string) => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!query.trim()) { setSearchResults([]); return; }
    setSearchLoading(true);
    searchTimerRef.current = setTimeout(async () => {
      try {
          const res = await fetch(`/api/exchange/market/symbols?exchange=${exchangeId}&query=${encodeURIComponent(query)}`);
          const json = await res.json();
          if (json.data && Array.isArray(json.data)) {
            setSearchResults(json.data.map((s: { symbol: string; baseAsset: string }) => ({
              symbol: s.symbol,
              baseAsset: s.baseAsset,
            })));
          }
        } catch { /* ignore */ }
        finally { setSearchLoading(false); }
      }, 300);
    }, [exchangeId]);

  // Fetch tickers for watchlist
  const fetchTickers = useCallback(async () => {
    try {
      const symbols = watchlist.join(",");
      const res = await fetch(`/api/exchange/market/ticker?exchange=${exchangeId}&symbols=${encodeURIComponent(symbols)}`);
      const json = await res.json();
        if (json.data && Array.isArray(json.data)) {
          const seen = new Set<string>();
          const mapped: TickerData[] = [];
          for (const t of json.data as { symbol: string; last: number; change24h: number; changePercent24h: number; volume24h: number; high24h: number; low24h: number }[]) {
            if (seen.has(t.symbol)) continue;
            seen.add(t.symbol);
            mapped.push({
              symbol: t.symbol,
              name: t.symbol.replace("/USDT", ""),
              last: t.last,
              change24h: t.change24h,
              changePercent24h: t.changePercent24h,
              volume24h: t.volume24h,
              high24h: t.high24h,
              low24h: t.low24h,
            });
          }
          setTickers(mapped);
        }
    } catch {
      // keep previous tickers
    } finally {
      setTickerLoading(false);
    }
  }, [watchlist, exchangeId]);

  // Fetch real exchange balances
    const fetchBalances = useCallback(async () => {
      const headers = authHeaders();
      if (!headers.Authorization || headers.Authorization === "Bearer ") { setBalanceLoading(false); return; }
      // Skip if we already know there's no API key bound
      if (hasExchangeKey === false) { setBalanceLoading(false); return; }
      try {
        // 优先使用 account info（一次调用获取总权益+余额）
        const infoRes = await fetch(`/api/exchange/account/info?exchange=${exchangeId}`, {
          headers: { Authorization: headers.Authorization },
        });
        if (infoRes.status === 403) {
          setHasExchangeKey(false);
          setBalanceLoading(false);
          return;
        }
        if (infoRes.ok) {
          setHasExchangeKey(true);
          const json = await infoRes.json();
          if (json.data) {
            setAccountInfo({
              totalEquity: json.data.totalEquity ?? 0,
              availableBalance: json.data.availableBalance ?? 0,
              unrealizedPnl: json.data.unrealizedPnl ?? 0,
              marginUsed: json.data.marginUsed ?? 0,
            });
            if (json.data.balances && Array.isArray(json.data.balances)) {
              setExchangeBalances(json.data.balances);
            }
          }
        }

        // 单独获取余额（补充/覆盖）
        const balRes = await fetch(`/api/exchange/account/balances?exchange=${exchangeId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (balRes.ok) {
          const json = await balRes.json();
          if (json.data && Array.isArray(json.data) && json.data.length > 0) {
            setExchangeBalances(json.data);
          }
        }
      } catch {
        // keep previous
      } finally {
        setBalanceLoading(false);
      }
    }, [exchangeId, hasExchangeKey, authHeaders]);

  // Fetch dashboard summary
  const fetchSummary = useCallback(async () => {
    const headers = authHeaders();
    if (!headers.Authorization || headers.Authorization === "Bearer ") { setSummaryLoading(false); return; }
    try {
      const res = await fetch("/api/dashboard/summary", {
        headers: { Authorization: headers.Authorization },
      });
      if (res.ok) {
        const data = await res.json();
        setSummary(data);
      }
    } catch {
      // keep previous summary
    } finally {
      setSummaryLoading(false);
    }
  }, [authHeaders]);

  // Reset hasExchangeKey when exchange changes so we re-probe
  useEffect(() => {
    setHasExchangeKey(null);
  }, [exchangeId]);

  // Initial load
  useEffect(() => {
    fetchTickers();
    fetchSummary();
    fetchBalances();
  }, [fetchTickers, fetchSummary, fetchBalances]);

  // Auto-refresh tickers every 5s
  useEffect(() => {
    const iv = setInterval(fetchTickers, 5000);
    return () => clearInterval(iv);
  }, [fetchTickers]);

  // Auto-refresh summary every 15s, balances every 10s
  useEffect(() => {
    const iv = setInterval(fetchSummary, 15000);
    return () => clearInterval(iv);
  }, [fetchSummary]);

  useEffect(() => {
    const iv = setInterval(fetchBalances, 10000);
    return () => clearInterval(iv);
  }, [fetchBalances]);

  // 量化交易数据同步 (从 Supabase API 读取)
  useEffect(() => {
    if (!user) return;
    const headers = authHeaders();
    if (!headers.Authorization || headers.Authorization === "Bearer ") return;
    const syncQuant = async () => {
      try {
        const res = await fetch("/api/quant-tasks", {
          headers: { Authorization: headers.Authorization },
        });
        if (!res.ok) return;
        const json = await res.json();
        const tasks = (json.tasks || []) as { status: string; stats?: { profit?: number; trades?: number } }[];
        setQuantStats({
          running: tasks.filter(t => t.status === "running").length,
          total: tasks.length,
          trades: tasks.reduce((a, b) => a + (b.stats?.trades ?? 0), 0),
          pnl: Math.round(tasks.reduce((a, b) => a + (b.stats?.profit ?? 0), 0) * 100) / 100,
        });
      } catch { /* */ }
    };
    syncQuant();
    const iv = setInterval(syncQuant, 15000);
    return () => clearInterval(iv);
  }, [user]);

  const selected = tickers.find((t) => t.symbol === selectedSymbol);

  // 计算真实余额
  const bal = summary?.balance ?? 0;
  const usdtBalance = exchangeBalances.find(b => b.currency === "USDT");
  const realAvailable = usdtBalance?.free ?? 0;
  const realFrozen = usdtBalance?.locked ?? 0;
  const realTotal = usdtBalance?.total ?? 0;
  const unrealizedPnl = accountInfo?.unrealizedPnl ?? 0;
  // 优先使用 accountInfo.totalEquity，否则用 USDT balance，最后用 DB
  const totalAsset = accountInfo?.totalEquity
    ? accountInfo.totalEquity
    : realTotal > 0 ? realTotal : (bal + (summary?.totalPnl ?? 0));
  const dailyPnl = (summary?.dailyPnl ?? 0) + quantStats.pnl;
  const dailyPct = totalAsset > 0 ? (dailyPnl / totalAsset * 100) : 0;
  const strategies = summary?.strategies ?? [];
  const allRunning = (summary?.runningCount ?? 0) + quantStats.running;

  const handleStrategyAction = async (instanceId: string, action: string) => {
    const token = localStorage.getItem("token");
    if (!token) return;
    try {
      await fetch("/api/trading/instances", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ instanceId, action }),
      });
      setEditStrategy(null);
      fetchSummary();
    } catch {
      // ignore
    }
  };

  // Select a symbol (from search or watchlist)
  const selectSymbol = useCallback((sym: string) => {
    setSelectedSymbol(sym);
    // Add to watchlist if not already there
    setWatchlist(prev => prev.includes(sym) ? prev : [...prev, sym]);
    setShowSymbolPicker(false);
    setSymbolSearch("");
    setSearchResults([]);
  }, []);

  // Filter right-side market list
  const filteredTickers = marketSearch
    ? tickers.filter((t) =>
        t.symbol.toLowerCase().includes(marketSearch.toLowerCase()) ||
        t.name.toLowerCase().includes(marketSearch.toLowerCase())
      )
    : tickers;

  return (
    <AppLayout>
      <div className="h-full flex flex-col overflow-hidden">
        {/* ─── Top Bar: Stats ─── */}
        <div className="shrink-0 px-5 pt-4 pb-3">
          <div className="grid grid-cols-4 gap-3">
              {[
                {
                  label: "总资产 (USDT)",
                  value: balanceLoading && summaryLoading ? "..." : totalAsset.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                  sub: balanceLoading ? "" : realTotal > 0
                    ? `可用 ${realAvailable.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} | 冻结 ${realFrozen.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                    : `余额 ${bal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                icon: Wallet,
                color: "text-[#f0b90b]",
              },
              {
                label: "今日盈亏",
                value: summaryLoading ? "..." : `${dailyPnl >= 0 ? "+" : ""}${dailyPnl.toFixed(2)}`,
                sub: unrealizedPnl !== 0
                  ? `${dailyPct >= 0 ? "+" : ""}${dailyPct.toFixed(2)}% | 未实现 ${unrealizedPnl >= 0 ? "+" : ""}${unrealizedPnl.toFixed(2)}`
                  : summaryLoading ? "" : `${dailyPct >= 0 ? "+" : ""}${dailyPct.toFixed(2)}%`,
                icon: TrendingUp,
                color: dailyPnl >= 0 ? "text-[#0ecb81]" : "text-[#f6465d]",
              },
              {
                label: "运行策略",
                value: summaryLoading ? "..." : `${allRunning}`,
                sub: `${strategies.length}个实例 · 量化${quantStats.running}个`,
                icon: Activity,
                color: "text-[#1e90ff]",
              },
              {
                label: "本月收益率",
                value: summaryLoading ? "..." : `${(summary?.monthReturn ?? 0) >= 0 ? "+" : ""}${(summary?.monthReturn ?? 0).toFixed(2)}%`,
                sub: summaryLoading ? "" : `胜率 ${summary?.winRate ?? 0}%`,
                icon: BarChart3,
                color: "text-[#a855f7]",
              },
            ].map((c) => (
              <div key={c.label} className="flex items-center gap-3 px-4 py-3 rounded-xl bg-[#1e2329]/80 border border-[#2b3139]/50 hover:border-[#2b3139] transition-all">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${c.color} shrink-0`}
                  style={{ backgroundColor: `${c.color === "text-[#f0b90b]" ? "#f0b90b" : c.color === "text-[#0ecb81]" ? "#0ecb81" : c.color === "text-[#1e90ff]" ? "#1e90ff" : "#a855f7"}12` }}>
                  <c.icon className="w-[18px] h-[18px]" style={{ color: "currentColor" }} />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-[#848e9c] truncate">{c.label}</p>
                  <p className={`text-lg font-bold leading-tight ${c.color}`}>{c.value}</p>
                  <p className="text-[11px] text-[#848e9c]">{c.sub}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

          {/* ─── Main Content ─── */}
          <div className="flex-1 min-h-0 px-5 pb-4 flex gap-3">
            {/* ─── Left: Chart + Strategies ─── */}
            <div className="flex-1 min-w-0 flex flex-col gap-3">

              {/* API Account Balance Card - always show */}
                <div className="shrink-0 rounded-xl bg-[#1e2329]/80 border border-[#2b3139]/50 p-3">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-xs font-medium text-[#848e9c] uppercase tracking-wider flex items-center gap-1.5">
                        <Wallet className="w-3.5 h-3.5 text-[#f0b90b]" /> {exchangeMeta.name} 账户余额
                      </h4>
                      <button onClick={fetchBalances} className="text-[10px] text-[#848e9c] hover:text-[#eaecef] flex items-center gap-1">
                        <RefreshCw className={`w-3 h-3 ${balanceLoading ? "animate-spin" : ""}`} /> 刷新
                      </button>
                    </div>
                    {balanceLoading ? (
                      <div className="flex items-center justify-center gap-2 py-3 text-[#848e9c]">
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        <span className="text-xs">加载账户余额...</span>
                      </div>
                    ) : hasExchangeKey === false ? (
                      <div className="flex items-center justify-between py-2 px-1">
                        <div className="flex items-center gap-2 text-[#848e9c]">
                          <AlertCircle className="w-4 h-4 text-yellow-500/80 shrink-0" />
                          <span className="text-xs">未绑定 API Key，无法获取真实余额数据</span>
                        </div>
                        <a href="/exchanges" className="text-xs px-3 py-1.5 rounded-lg bg-[#f0b90b]/10 text-[#f0b90b] hover:bg-[#f0b90b]/20 transition-colors shrink-0">
                          前往绑定
                        </a>
                      </div>
                    ) : (
                    <div className="grid grid-cols-5 gap-2">
                      <div className="p-2 rounded-lg bg-[#0b0e11] border border-[#2b3139]/50">
                        <p className="text-[10px] text-[#848e9c]">总权益</p>
                        <p className="text-sm font-bold font-mono text-[#f0b90b]">{totalAsset.toFixed(2)}</p>
                      </div>
                      <div className="p-2 rounded-lg bg-[#0b0e11] border border-[#2b3139]/50">
                        <p className="text-[10px] text-[#848e9c]">可用余额</p>
                        <p className="text-sm font-bold font-mono text-[#eaecef]">{realAvailable.toFixed(2)}</p>
                      </div>
                      <div className="p-2 rounded-lg bg-[#0b0e11] border border-[#2b3139]/50">
                        <p className="text-[10px] text-[#848e9c]">冻结</p>
                        <p className="text-sm font-bold font-mono text-[#eaecef]">{realFrozen.toFixed(2)}</p>
                      </div>
                      <div className="p-2 rounded-lg bg-[#0b0e11] border border-[#2b3139]/50">
                        <p className="text-[10px] text-[#848e9c]">已用保证金</p>
                        <p className="text-sm font-bold font-mono text-[#eaecef]">{(accountInfo?.marginUsed ?? 0).toFixed(2)}</p>
                      </div>
                      <div className="p-2 rounded-lg bg-[#0b0e11] border border-[#2b3139]/50">
                        <p className="text-[10px] text-[#848e9c]">未实现盈亏</p>
                        <p className={`text-sm font-bold font-mono ${unrealizedPnl >= 0 ? "text-[#0ecb81]" : "text-[#f6465d]"}`}>
                          {unrealizedPnl >= 0 ? "+" : ""}{unrealizedPnl.toFixed(2)}
                        </p>
                      </div>
                    </div>
                    )}
                    {/* Non-zero balances */}
                    {exchangeBalances.filter(b => b.total > 0.001 && b.currency !== "USDT").length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {exchangeBalances.filter(b => b.total > 0.001 && b.currency !== "USDT").map(b => (
                          <span key={b.currency} className="text-[10px] px-2 py-1 rounded bg-[#0b0e11] border border-[#2b3139]/50 text-[#848e9c]">
                            {b.currency}: <span className="text-[#eaecef] font-mono">{b.total.toFixed(4)}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
            {/* Chart Card */}
            <div className="flex-1 min-h-0 rounded-xl bg-[#1e2329]/80 border border-[#2b3139]/50 flex flex-col overflow-hidden">
              {/* Chart Header */}
              <div className="shrink-0 px-4 py-2.5 border-b border-[#2b3139]/50 space-y-2">
                <div className="flex items-center gap-3">
                    {/* Symbol Picker */}
                    <div className="relative">
                      <button onClick={() => setShowSymbolPicker(!showSymbolPicker)}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0b0e11] border border-[#2b3139] hover:border-[#f0b90b]/30 transition-colors">
                        <span className="w-5 h-5 rounded-full bg-[#f0b90b]/15 flex items-center justify-center text-[10px] font-bold text-[#f0b90b]">
                          {selectedSymbol.replace("/USDT", "")[0]}
                        </span>
                        <span className="text-sm font-semibold text-[#eaecef]">{selectedSymbol}</span>
                        <ChevronDown className="w-3.5 h-3.5 text-[#848e9c]" />
                      </button>

                      {showSymbolPicker && (
                        <div className="absolute top-full left-0 mt-1 w-72 bg-[#1e2329] border border-[#2b3139] rounded-xl shadow-2xl z-50 overflow-hidden">
                          <div className="p-2 border-b border-[#2b3139]">
                            <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-[#0b0e11]">
                              <Search className="w-3.5 h-3.5 text-[#848e9c]" />
                              <input autoFocus placeholder="搜索合约 (如 BTC, DOGE, PEPE)..." value={symbolSearch}
                                onChange={(e) => { setSymbolSearch(e.target.value); searchSymbols(e.target.value); }}
                                className="flex-1 bg-transparent text-xs text-[#eaecef] outline-none placeholder:text-[#848e9c]" />
                              {symbolSearch && (
                                <button onClick={() => { setSymbolSearch(""); setSearchResults([]); }}><X className="w-3 h-3 text-[#848e9c]" /></button>
                              )}
                            </div>
                          </div>
                          <div className="max-h-72 overflow-y-auto py-1">
                            {searchLoading && (
                              <div className="flex items-center justify-center gap-2 py-3 text-[#848e9c]">
                                <RefreshCw className="w-3 h-3 animate-spin" />
                                <span className="text-xs">搜索中...</span>
                              </div>
                            )}
                            {/* Show search results when searching, otherwise show watchlist tickers */}
                              {(symbolSearch && searchResults.length > 0 ? searchResults.map(r => {
                                const ticker = tickers.find(t => t.symbol === r.symbol);
                                return (
                                  <button key={`picker-search-${r.symbol}`}
                                    onClick={() => selectSymbol(r.symbol)}
                                    className={`w-full flex items-center justify-between px-3 py-2 text-left hover:bg-[#2b3139]/50 transition-colors ${
                                      r.symbol === selectedSymbol ? "bg-[#f0b90b]/5" : ""
                                    }`}>
                                  <div className="flex items-center gap-2">
                                    <span className="w-5 h-5 rounded-full bg-[#f0b90b]/15 flex items-center justify-center text-[9px] font-bold text-[#f0b90b]">
                                      {r.baseAsset[0]}
                                    </span>
                                    <div>
                                      <p className="text-xs font-medium text-[#eaecef]">{r.symbol}</p>
                                      <p className="text-[10px] text-[#848e9c]">{r.baseAsset}</p>
                                    </div>
                                  </div>
                                  {ticker && ticker.last > 0 && (
                                    <div className="text-right">
                                      <p className="text-xs font-mono text-[#eaecef]">${fmtPrice(ticker.last)}</p>
                                      <p className={`text-[10px] font-mono ${ticker.changePercent24h >= 0 ? "text-[#0ecb81]" : "text-[#f6465d]"}`}>
                                        {ticker.changePercent24h >= 0 ? "+" : ""}{ticker.changePercent24h.toFixed(2)}%
                                      </p>
                                    </div>
                                  )}
                                </button>
                              );
                              }) : !symbolSearch ? (tickers.length > 0 ? tickers : DEFAULT_SYMBOLS.map(s => ({ symbol: s, name: s.replace("/USDT", ""), last: 0, change24h: 0, changePercent24h: 0, volume24h: 0, high24h: 0, low24h: 0 }))).map((t) => (
                                <button key={`picker-list-${t.symbol}`}
                                onClick={() => selectSymbol(t.symbol)}
                                className={`w-full flex items-center justify-between px-3 py-2 text-left hover:bg-[#2b3139]/50 transition-colors ${
                                  t.symbol === selectedSymbol ? "bg-[#f0b90b]/5" : ""
                                }`}>
                                <div className="flex items-center gap-2">
                                  <span className="w-5 h-5 rounded-full bg-[#f0b90b]/15 flex items-center justify-center text-[9px] font-bold text-[#f0b90b]">
                                    {t.name[0]}
                                  </span>
                                  <div>
                                    <p className="text-xs font-medium text-[#eaecef]">{t.symbol}</p>
                                    <p className="text-[10px] text-[#848e9c]">{t.name}</p>
                                  </div>
                                </div>
                                {t.last > 0 && (
                                  <div className="text-right">
                                    <p className="text-xs font-mono text-[#eaecef]">${fmtPrice(t.last)}</p>
                                    <p className={`text-[10px] font-mono ${t.changePercent24h >= 0 ? "text-[#0ecb81]" : "text-[#f6465d]"}`}>
                                      {t.changePercent24h >= 0 ? "+" : ""}{t.changePercent24h.toFixed(2)}%
                                    </p>
                                  </div>
                                )}
                              </button>
                            )) : !searchLoading && searchResults.length === 0 && symbolSearch ? (
                              <p className="text-center text-xs text-[#848e9c] py-4">未找到合约 &quot;{symbolSearch}&quot;</p>
                            ) : null)}
                          </div>
                        </div>
                      )}
                    </div>

                  {/* Price Display */}
                  {selected ? (
                    <div className="flex items-baseline gap-2">
                      <span className="text-xl font-bold text-[#eaecef]">${fmtPrice(selected.last)}</span>
                      <span className={`text-sm font-medium ${selected.changePercent24h >= 0 ? "text-[#0ecb81]" : "text-[#f6465d]"}`}>
                        {selected.changePercent24h >= 0 ? "+" : ""}{selected.changePercent24h.toFixed(2)}%
                      </span>
                    </div>
                  ) : tickerLoading ? (
                    <span className="text-sm text-[#848e9c]">加载行情...</span>
                  ) : (
                    <span className="text-sm text-[#848e9c]">--</span>
                  )}

                  {/* Refresh */}
                  <button onClick={fetchTickers} className="ml-auto text-[#848e9c] hover:text-[#eaecef] transition-colors" title="刷新行情">
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Period tabs */}
                <div className="flex items-center gap-1">
                  {["分时", "15m", "1H", "4H", "1D", "1W"].map((p) => (
                    <button key={p} onClick={() => setChartPeriod(p)}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                        chartPeriod === p
                          ? "bg-[#f0b90b]/15 text-[#f0b90b]"
                          : "text-[#848e9c] hover:text-[#eaecef] hover:bg-[#2b3139]/50"
                      }`}>
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              {/* Chart Body */}
              <div className="flex-1 min-h-0 p-3">
                <div className="w-full h-full relative">
                  {chartPeriod === "分时" ? (
                    <TimeShareChart symbol={selectedSymbol} exchangeId={exchangeId} />
                  ) : (
                    <KLineChart symbol={selectedSymbol} period={chartPeriod} exchangeId={exchangeId} />
                  )}
                </div>
              </div>
            </div>

              {/* Strategies Bar */}
              <div className="shrink-0 rounded-xl bg-[#1e2329]/80 border border-[#2b3139]/50 p-3">
                <div className="flex items-center justify-between mb-2.5">
                  <h4 className="text-xs font-medium text-[#848e9c] uppercase tracking-wider">运行策略</h4>
                  {(strategies.length > 0 || quantStats.total > 0) && (
                    <span className="text-[10px] text-[#848e9c]">{strategies.length > 0 ? "点击查看详情" : ""}</span>
                  )}
                </div>

                {/* 量化交易实时数据 */}
                {quantStats.total > 0 && (
                  <div className="mb-2.5 p-2.5 rounded-xl bg-[#0b0e11] border border-[#2b3139]/50">
                    <div className="flex items-center gap-2 mb-2">
                      <Zap className="w-3.5 h-3.5 text-[#f0b90b]" />
                      <span className="text-[11px] font-medium text-[#eaecef]">量化交易</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded ${quantStats.running > 0 ? "bg-[#0ecb81]/10 text-[#0ecb81]" : "bg-[#848e9c]/10 text-[#848e9c]"}`}>
                        {quantStats.running} 运行中
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="text-center">
                        <p className="text-[10px] text-[#848e9c]">任务数</p>
                        <p className="text-xs font-bold text-[#eaecef]">{quantStats.total}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-[10px] text-[#848e9c]">交易次数</p>
                        <p className="text-xs font-bold text-[#eaecef]">{quantStats.trades}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-[10px] text-[#848e9c]">盈亏</p>
                        <p className={`text-xs font-bold ${quantStats.pnl >= 0 ? "text-[#0ecb81]" : "text-[#f6465d]"}`}>
                          {quantStats.pnl >= 0 ? "+" : ""}{quantStats.pnl.toFixed(2)}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              {strategies.length > 0 ? (
                <div className="grid grid-cols-3 gap-2.5">
                  {strategies.map((s) => (
                    <button key={s.id} onClick={() => setEditStrategy(s)}
                      className="flex items-center gap-2 p-2.5 rounded-xl bg-[#0b0e11] border border-[#2b3139]/50 hover:border-[#f0b90b]/30 transition-all group text-left overflow-hidden">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        s.status === "running" ? "bg-[#0ecb81]/10" : "bg-[#f0b90b]/10"
                      }`}>
                        {s.status === "running" ? (
                          <Play className="w-3 h-3 text-[#0ecb81]" />
                        ) : (
                          <Pause className="w-3 h-3 text-[#f0b90b]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 overflow-hidden">
                        <p className="text-xs font-medium text-[#eaecef] truncate">{s.symbol}</p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[10px] text-[#848e9c] shrink-0">x{s.leverage}</span>
                          <span className={`text-[10px] font-mono font-medium truncate ${s.totalPnl >= 0 ? "text-[#0ecb81]" : "text-[#f6465d]"}`}>
                            {s.totalPnl >= 0 ? "+" : ""}{s.totalPnl.toFixed(0)}U
                          </span>
                        </div>
                      </div>
                      <Settings2 className="w-3 h-3 text-[#848e9c] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2 py-4 text-[#848e9c]">
                  {summaryLoading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <AlertCircle className="w-4 h-4" />
                      <span className="text-xs">{user ? "暂无运行中的策略" : "请先登录"}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* ─── Right: Market List ─── */}
          <div className="w-[320px] shrink-0 rounded-xl bg-[#1e2329]/80 border border-[#2b3139]/50 flex flex-col overflow-hidden">
              <div className="shrink-0 px-4 py-3 border-b border-[#2b3139]/50">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-sm font-semibold text-[#eaecef]">实时行情</h4>
                  <span className="text-[10px] text-[#848e9c]">{exchangeMeta.name} · 24H</span>
                </div>
                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#0b0e11]">
                  <Search className="w-3.5 h-3.5 text-[#848e9c]" />
                  <input placeholder="搜索合约 (如 BTC, PEPE)..." value={marketSearch}
                    onChange={(e) => { setMarketSearch(e.target.value); searchSymbols(e.target.value); }}
                    className="flex-1 bg-transparent text-xs text-[#eaecef] outline-none placeholder:text-[#848e9c]" />
                  {marketSearch && (
                    <button onClick={() => { setMarketSearch(""); setSearchResults([]); }}>
                      <X className="w-3 h-3 text-[#848e9c]" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto">
                {tickerLoading && tickers.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-[#848e9c]">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span className="text-xs">加载行情数据...</span>
                  </div>
                ) : tickers.length === 0 && !marketSearch ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-[#848e9c]">
                    <AlertCircle className="w-4 h-4" />
                    <span className="text-xs">无法加载行情</span>
                  </div>
                ) : (
                  <>
                    {/* When searching, show API search results that aren't already in watchlist tickers */}
                    {marketSearch && searchResults.length > 0 && (
                      <>
                        {searchResults
                          .filter(r => !tickers.some(t => t.symbol === r.symbol))
                          .map(r => (
                            <button key={`search-${r.symbol}`}
                              onClick={() => selectSymbol(r.symbol)}
                              className="w-full flex items-center gap-3 px-4 py-2.5 transition-colors border-l-2 border-l-transparent hover:bg-[#2b3139]/30">
                              <div className="w-8 h-8 rounded-full bg-[#f0b90b]/10 flex items-center justify-center text-[11px] font-bold text-[#f0b90b] shrink-0">
                                {r.baseAsset[0]}
                              </div>
                              <div className="flex-1 min-w-0 text-left">
                                <p className="text-xs font-semibold text-[#eaecef]">{r.baseAsset}</p>
                                <p className="text-[10px] text-[#848e9c]">{r.symbol}</p>
                              </div>
                              <span className="text-[10px] text-[#f0b90b]">+ 添加</span>
                            </button>
                          ))}
                      </>
                    )}
                    {marketSearch && searchLoading && (
                      <div className="flex items-center justify-center gap-2 py-3 text-[#848e9c]">
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        <span className="text-xs">搜索中...</span>
                      </div>
                    )}
                    {/* Always show watchlist tickers (filtered by search) */}
            {filteredTickers.map((t) => {
                          const isSelected = t.symbol === selectedSymbol;
                          const isUp = t.changePercent24h >= 0;
                          return (
                            <button key={`market-${t.symbol}`}
                            onClick={() => selectSymbol(t.symbol)}
                            className={`w-full flex items-center gap-3 px-4 py-2.5 transition-all border-l-2 ${
                              isSelected
                                ? "bg-[#f0b90b]/5 border-l-[#f0b90b]"
                                : isUp
                                ? "border-l-transparent hover:bg-[#0ecb81]/5"
                                : "border-l-transparent hover:bg-[#f6465d]/5"
                            }`}>
                          <div className="w-8 h-8 rounded-full bg-[#f0b90b]/10 flex items-center justify-center text-[11px] font-bold text-[#f0b90b] shrink-0">
                            {t.name[0]}
                          </div>
                          <div className="flex-1 min-w-0 text-left">
                            <p className="text-xs font-semibold text-[#eaecef]">{t.symbol.replace("/USDT", "")}</p>
                            <p className="text-[10px] text-[#848e9c]">Vol {fmt(t.volume24h, 1)}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-xs font-mono font-medium text-[#eaecef]">${fmtPrice(t.last)}</p>
                            <p className={`text-[10px] font-mono font-medium ${isUp ? "text-[#0ecb81]" : "text-[#f6465d]"}`}>
                              {isUp ? "+" : ""}{t.changePercent24h.toFixed(2)}%
                            </p>
                          </div>
                        </button>
                      );
                    })}
                    {filteredTickers.length === 0 && (!marketSearch || (searchResults.length === 0 && !searchLoading)) && (
                      <p className="text-center text-xs text-[#848e9c] py-4">未找到合约</p>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Strategy Modal */}
        {editStrategy && (
          <StrategyModal strategy={editStrategy} onClose={() => setEditStrategy(null)} onAction={handleStrategyAction} />
        )}

        {/* Click outside to close symbol picker */}
        {showSymbolPicker && (
          <div className="fixed inset-0 z-40" onClick={() => { setShowSymbolPicker(false); setSymbolSearch(""); setSearchResults([]); }} />
        )}
      </AppLayout>
    );
}
