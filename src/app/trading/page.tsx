"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import {
  createChart,
  ColorType,
  CrosshairMode,
  type IChartApi,
  type ISeriesApi,
  type Time,
  LineStyle,
} from "lightweight-charts";
import AppLayout from "@/components/app-layout";
import { useAuth, useAuthHeaders } from "@/lib/auth-context";
import { useExchange } from "@/lib/exchange-context";
import {
  calcMA,
  calcEMA,
  calcBOLL,
  calcMACD,
  calcRSI,
  calcKDJ,
  calcVolume,
  calcVolumeMA,
  type Candle,
  type LinePoint,
} from "@/lib/chart-indicators";
import {
  DrawingManager,
  type DrawingType,
} from "@/lib/chart-drawings";
import {
  Plus,
  X,
  Settings,
  ChevronDown,
  Lock,
  MousePointer2,
  Minus,
  TrendingUp,
  PenTool,
  Type,
  Ruler,
  Trash2,
  Eye,
  EyeOff,
  Search,
  Star,
  Play,
  Pause,
  BarChart3,
  ArrowUp,
  ArrowDown,
  Loader2,
} from "lucide-react";

/* ─── Types ─── */
interface ContractTab {
  symbol: string;
  price: number;
  change: number;
}

interface SymbolResult {
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
}

interface AccountBalance {
  currency: string;
  free: number;
  locked: number;
  total: number;
}

interface AccountInfoData {
  totalEquity: number;
  availableBalance: number;
  unrealizedPnl: number;
  marginUsed: number;
  marginRatio?: number;
  balances: AccountBalance[];
}

interface PositionInfo {
  symbol: string;
  side: string;
  size: number;
  entryPrice: number;
  markPrice: number;
  liquidationPrice?: number;
  unrealizedPnl: number;
  unrealizedPnlPercent: number;
  leverage: number;
  marginType: string;
  margin: number;
  notionalValue: number;
}

interface OrderInfo {
  id: string;
  symbol: string;
  side: string;
  type: string;
  status: string;
  price: number;
  amount: number;
  filled: number;
  remaining: number;
  avgPrice: number;
  createdAt: number;
}

interface OrderBookLevel {
  price: number;
  amount: number;
}

interface RecentTrade {
  id: string;
  price: number;
  amount: number;
  side: string;
  timestamp: number;
}

/* ─── Constants ─── */
const TIMEFRAME_MAP: Record<string, string> = {
  "分时": "1m",
  "1分": "1m",
  "5分": "5m",
  "15分": "15m",
  "30分": "30m",
  "1时": "1h",
  "4时": "4h",
  "1天": "1d",
  "周K": "1w",
};
const TIMEFRAMES = Object.keys(TIMEFRAME_MAP);
const INTERVAL_SECONDS: Record<string, number> = {
  "1m": 60, "5m": 300, "15m": 900, "30m": 1800,
  "1h": 3600, "4h": 14400, "1d": 86400, "1w": 604800,
};
const INDICATORS_TOP = ["MA", "EMA", "BOLL"];
const INDICATORS_BOTTOM = ["Volume", "MACD", "RSI", "KDJ"];
const PRICE_TYPES = ["排队价", "超价", "对手价", "市价"];
const PERCENT_OPTIONS = ["100%", "75%", "50%", "20%", "10%"];

const DRAW_TOOLS = [
  { icon: MousePointer2, label: "选择", type: null as DrawingType | null },
  { icon: Minus, label: "线段", type: "line" as DrawingType | null },
  { icon: TrendingUp, label: "趋势线", type: "trend" as DrawingType | null },
  { icon: PenTool, label: "画笔", type: "pen" as DrawingType | null },
  { icon: Type, label: "文字", type: "text" as DrawingType | null },
  { icon: Ruler, label: "测量", type: "measure" as DrawingType | null },
  { icon: Trash2, label: "删除", type: null as DrawingType | null },
];

/* ─── K线形态识别 ─── */
function detectPatterns(candles: Candle[]): { time: number; label: string; color: string; position: "aboveBar" | "belowBar" }[] {
  const markers: { time: number; label: string; color: string; position: "aboveBar" | "belowBar" }[] = [];
  for (let i = 2; i < candles.length; i++) {
    const c = candles[i], p = candles[i - 1], pp = candles[i - 2];
    const body = Math.abs(c.close - c.open);
    const range = c.high - c.low;
    // 锤子线
    if (range > 0 && body / range < 0.3 && (c.close > c.open ? c.open - c.low : c.close - c.low) > body * 2) {
      markers.push({ time: c.time, label: "锤", color: "#0ecb81", position: "belowBar" });
    }
    // 吞没形态
    if (p.close < p.open && c.close > c.open && c.close > p.open && c.open < p.close) {
      markers.push({ time: c.time, label: "吞", color: "#0ecb81", position: "belowBar" });
    }
    if (p.close > p.open && c.close < c.open && c.close < p.open && c.open > p.close) {
      markers.push({ time: c.time, label: "吞", color: "#f6465d", position: "aboveBar" });
    }
    // 十字星
    if (range > 0 && body / range < 0.1) {
      markers.push({ time: c.time, label: "+", color: "#f0b90b", position: "aboveBar" });
    }
  }
  return markers;
}

/* ─── Strategy data types ─── */
interface StrategyItem {
  id: string; name: string; author_id?: string; description?: string;
  win_rate?: number; monthly_return?: number; max_drawdown?: number;
  rating?: number; total_purchases?: number; price?: number; is_for_sale?: boolean;
  tags?: string[]; symbol?: string; status?: string;
  users?: { username?: string; avatar_url?: string };
}

/* ─── Price formatting utilities ─── */
// Smart price formatter: adapts decimal places to the magnitude of the price
function fmtPrice(n: number | undefined): string {
  if (n == null || isNaN(n)) return "-";
  if (n === 0) return "0.00";
  const abs = Math.abs(n);
  if (abs >= 1000) return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (abs >= 1) return n.toFixed(4);
  if (abs >= 0.01) return n.toFixed(6);
  if (abs >= 0.0001) return n.toFixed(8);
  return n.toPrecision(6);
}
// Round amount to exchange-compatible precision using actual amountPrecision from exchange
// amountPrecision is the number of decimal places (e.g. 0 = integers only, 2 = up to 2 decimals)
function roundAmount(amt: number, amountPrecision: number): number {
  const factor = Math.pow(10, amountPrecision);
  return Math.floor(amt * factor) / factor;
}

/* ─── Main Trading Component ─── */
export default function TradingPage() {
  /* exchange context */
  const { exchangeId, exchangeMeta } = useExchange();
  const { user } = useAuth();
  const authHeaders = useAuthHeaders();

  /* authenticated fetch helper */
  const authFetch = useCallback(async (url: string, options?: RequestInit) => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token) return null;
    const res = await fetch(url, {
      ...options,
      headers: {
        ...options?.headers,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "请求失败" }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  }, []);

  /* account / order state */
  const [accountInfo, setAccountInfo] = useState<AccountInfoData | null>(null);
  const [positions, setPositions] = useState<PositionInfo[]>([]);
  const [openOrders, setOpenOrders] = useState<OrderInfo[]>([]);
  const [orderHistory, setOrderHistory] = useState<OrderInfo[]>([]);
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [orderSuccess, setOrderSuccess] = useState<string | null>(null);
    const [accountError, setAccountError] = useState<string | null>(null);
    const [bottomSubTab, setBottomSubTab] = useState<"current" | "history" | "trades" | "positions">("current");

    /* orderbook & recent trades */
    const [orderBookAsks, setOrderBookAsks] = useState<OrderBookLevel[]>([]);
    const [orderBookBids, setOrderBookBids] = useState<OrderBookLevel[]>([]);
    const [recentTrades, setRecentTrades] = useState<RecentTrade[]>([]);
    const [rightDataTab, setRightDataTab] = useState<"orderbook" | "trades">("orderbook");

  /* refs */
  const mainChartRef = useRef<HTMLDivElement>(null);
  const subChartRef = useRef<HTMLDivElement>(null);
  const mainChartApi = useRef<IChartApi | null>(null);
  const subChartApi = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const lineSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);

    /* data */
    const [candles, setCandles] = useState<Candle[]>([]);
    const [loading, setLoading] = useState(false);
    const loadingMoreRef = useRef(false);
    const candlesRef = useRef<Candle[]>([]);       // always-current candles for use in callbacks
    const prevCandlesLenRef = useRef(0);             // track previous candles length for prepend detection
      const savedRangeRef = useRef<{ from: number; to: number } | null>(null); // persist visible range across rebuilds
      const chartStructureKeyRef = useRef(0);         // bumped on structural changes to distinguish from data-only updates
      const lastFetchKeyRef = useRef("__init__");       // "symbol|tf" – skip redundant fetches on tab switch; "__init__" forces first load

  /* tabs */
  const [tabs, setTabs] = useState<ContractTab[]>([
    { symbol: "BTC/USDT", price: 0, change: 0 },
  ]);
  const [activeTab, setActiveTab] = useState(0);
  const [selectedTf, setSelectedTf] = useState("15分");

  /* indicators */
  const [showTopIndicators, setShowTopIndicators] = useState<string[]>(["MA"]);
  const [activeBottomIndicator, setActiveBottomIndicator] = useState("MACD");
  const [showPatterns, setShowPatterns] = useState(false);

  /* OHLCV crosshair data */
  const [crosshairData, setCrosshairData] = useState<{
    o: number; h: number; l: number; c: number; v: number; change: number;
    ma7?: number; ma25?: number; ma99?: number;
  } | null>(null);

  /* right panel */
  const [orderMode, setOrderMode] = useState<"open" | "close">("open");
  const [positionMode, setPositionMode] = useState<"cross" | "isolated">("cross");
    const [leverageVal, setLeverageVal] = useState(10);
    const [direction, setDirection] = useState("双向");
    const [showLeverageModal, setShowLeverageModal] = useState(false);
    const [showMarginModal, setShowMarginModal] = useState(false);
    const [showDirectionModal, setShowDirectionModal] = useState(false);
    const [pendingLeverage, setPendingLeverage] = useState(10);
    const [leverageSaving, setLeverageSaving] = useState(false);
    const [marginSaving, setMarginSaving] = useState(false);
  const [priceType, setPriceType] = useState("排队价");
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState("");
  const [quantityUnit, setQuantityUnit] = useState("USDT");
  const [signalOrder, setSignalOrder] = useState(false);
  const [makerOnly, setMakerOnly] = useState(false);
  const [priceNotify, setPriceNotify] = useState(true);
  const [rightPanelTab, setRightPanelTab] = useState<"order" | "ipo">("order");

    /* symbolInfo: precision from exchange */
    const [symbolAmountPrecision, setSymbolAmountPrecision] = useState(0); // default 0 = integers
    const [symbolPricePrecision, setSymbolPricePrecision] = useState(2);

    /* add-tab modal */
  const [showAddModal, setShowAddModal] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState<SymbolResult[]>([]);
  const [searching, setSearching] = useState(false);

  /* bottom tabs */
    const [activeBottomTab, setActiveBottomTab] = useState("委单区");
    /* AI Grid state */
    const [gridUpper, setGridUpper] = useState("");
    const [gridLower, setGridLower] = useState("");
    const [gridCount, setGridCount] = useState("10");
    /* DCA state */
    const [dcaAmount, setDcaAmount] = useState("");
    const [dcaInterval, setDcaInterval] = useState("4小时");
    const [dcaTakeProfit, setDcaTakeProfit] = useState("");
    /* toast */
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const showToast = useCallback((msg: string) => { setToastMsg(msg); setTimeout(() => setToastMsg(null), 2500); }, []);
    /* status bar live data */
    const [fundingRate, setFundingRate] = useState<{ rate: number; nextTime?: number } | null>(null);
    const [openInterest, setOpenInterest] = useState<{ value: number } | null>(null);

      /* chart height (persisted) */
      const [chartHeight, setChartHeight] = useState(() => {
        if (typeof window !== "undefined") {
          const saved = localStorage.getItem("trading_chart_height");
          if (saved) return parseInt(saved, 10);
        }
        return 420;
      });
      const chartResizing = useRef(false);
      const chartResizeStart = useRef({ y: 0, h: 0 });

      /* draw tools */
    const [activeTool, setActiveTool] = useState("选择");
  const drawingManagerRef = useRef<DrawingManager>(null!);
    if (!drawingManagerRef.current) drawingManagerRef.current = new DrawingManager();
  const drawCanvasRef = useRef<HTMLCanvasElement>(null);
    const drawingStateRef = useRef<{
      isDrawing: boolean;
      currentPoints: { time: number; price: number }[];
      tempId: string | null;
    }>({ isDrawing: false, currentPoints: [], tempId: null });
    const [drawingCount, setDrawingCount] = useState(0);

    // Pre-computed MA lookup maps (updated when candles change, O(1) crosshair lookup)
    const maLookupRef = useRef<{
      ma7: Map<number, number>;
      ma25: Map<number, number>;
      ma99: Map<number, number>;
    }>({ ma7: new Map(), ma25: new Map(), ma99: new Map() });

    const currentTab = tabs[activeTab] || tabs[0];
    const isTimeline = selectedTf === "分时";

    // Keep candlesRef always in sync
    candlesRef.current = candles;

      // Track indicator line series so we can update data in-place
      const indicatorSeriesRef = useRef<ISeriesApi<"Line">[]>([]);
      const areaSeriesRef = useRef<ISeriesApi<"Area"> | null>(null);

      // Sub-chart series refs (structure/data split like main chart)
      const subSeriesRef = useRef<(ISeriesApi<"Histogram"> | ISeriesApi<"Line">)[]>([]);

      // Cached sub-indicator label (updated when candles change, not on every render)
      const [subIndicatorLabel, setSubIndicatorLabel] = useState("");

      // Real-time polling interval ref
      const realtimeIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
      // Ref for throttled state sync (we push .update() to chart immediately but batch setCandles)
      const lastStateSyncRef = useRef(0);

    /* ─── Pre-compute MA lookups when candles change ─── */
    useEffect(() => {
      const toMap = (arr: LinePoint[]) => {
        const m = new Map<number, number>();
        for (const p of arr) m.set(p.time, p.value);
        return m;
      };
      maLookupRef.current = {
        ma7: toMap(calcMA(candles, 7)),
        ma25: toMap(calcMA(candles, 25)),
        ma99: toMap(calcMA(candles, 99)),
      };
    }, [candles]);

  /* ─── Fetch klines ─── */
  const fetchKlines = useCallback(
    async (symbol: string, interval: string, limit: number, endTime?: number) => {
      const params = new URLSearchParams({
        exchange: exchangeId,
        symbol,
        interval,
        limit: String(limit),
      });
      if (endTime) params.set("endTime", String(endTime));
      const res = await fetch(`/api/exchange/market/klines?${params}`);
      if (!res.ok) return [];
      const json = await res.json();
      return (json.data || []).map((k: { timestamp: number; open: number; high: number; low: number; close: number; volume: number }) => ({
        time: Math.floor(k.timestamp / 1000),
        open: k.open,
        high: k.high,
        low: k.low,
        close: k.close,
        volume: k.volume,
      })) as Candle[];
    },
    [exchangeId]
  );

      /* ─── Load initial klines ─── */
        useEffect(() => {
          const interval = TIMEFRAME_MAP[selectedTf] || "15m";
          const fetchKey = `${currentTab.symbol}|${interval}`;
          // Skip if same symbol+tf AND we already have data (e.g. switching between tabs with identical symbol)
          if (lastFetchKeyRef.current === fetchKey && candlesRef.current.length > 0) return;
          lastFetchKeyRef.current = fetchKey;

          let cancelled = false;
          setLoading(true);
          // Reset tracking for new symbol/timeframe
          prevCandlesLenRef.current = 0;
          savedRangeRef.current = null;
        fetchKlines(currentTab.symbol, interval, 200).then((data) => {
        if (cancelled) return;
        setLoading(false);
        if (!data || data.length === 0) return;
        setCandles(data);
        const last = data[data.length - 1];
        const first = data[0];
        if (last && first) {
          const change = first.open ? ((last.close - first.open) / first.open) * 100 : 0;
          setTabs((prev) =>
            prev.map((t) =>
              t.symbol === currentTab.symbol ? { ...t, price: last.close, change } : t
            )
          );
          setPrice(fmtP(last.close));
        }
      });
      return () => { cancelled = true; };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentTab.symbol, selectedTf, fetchKlines]);

    /* ─── Create main chart structure ───
       Only rebuilds when structural options change (timeframe mode, indicator toggles, patterns).
       Does NOT depend on `candles` — data is pushed in a separate effect. */
    useEffect(() => {
      if (!mainChartRef.current) return;

      // Save current visible range before destroying the old chart
      if (mainChartApi.current) {
        try {
          const vr = mainChartApi.current.timeScale().getVisibleLogicalRange();
          if (vr) savedRangeRef.current = vr;
        } catch { /* chart may be disposed */ }
        mainChartApi.current.remove();
        mainChartApi.current = null;
      }

      chartStructureKeyRef.current += 1;

      const container = mainChartRef.current;
      const chart = createChart(container, {
        layout: {
          background: { type: ColorType.Solid, color: "#0b0e11" },
          textColor: "#848e9c",
          fontSize: 11,
        },
        grid: {
          vertLines: { color: "rgba(43,49,57,0.5)" },
          horzLines: { color: "rgba(43,49,57,0.5)" },
        },
        crosshair: { mode: CrosshairMode.Normal },
          rightPriceScale: {
              borderColor: "#2b3139",
              scaleMargins: { top: 0.02, bottom: 0.02 },
              minimumWidth: 90,
            },
        timeScale: {
          borderColor: "#2b3139",
          timeVisible: true,
          secondsVisible: false,
          rightOffset: 5,
          shiftVisibleRangeOnNewBar: true,
        },
        width: container.clientWidth,
        height: container.clientHeight,
      });

        mainChartApi.current = chart;
        indicatorSeriesRef.current = [];
        areaSeriesRef.current = null;

        // Restore persisted barSpacing
        if (barSpacingRef.current != null) {
          chart.timeScale().applyOptions({ barSpacing: barSpacingRef.current });
        }

      if (isTimeline) {
          // ─── 分时线 (line chart) ───
          const lineSeries = chart.addLineSeries({
            color: "#f0b90b",
            lineWidth: 1,
            priceLineVisible: true,
            lastValueVisible: true,
            crosshairMarkerVisible: true,
          });
          const areaSeries = chart.addAreaSeries({
            topColor: "rgba(240,185,11,0.15)",
            bottomColor: "rgba(240,185,11,0.01)",
            lineColor: "transparent",
            lineWidth: 1,
          });

          lineSeriesRef.current = lineSeries as unknown as ISeriesApi<"Line">;
          areaSeriesRef.current = areaSeries as unknown as ISeriesApi<"Area">;
          candleSeriesRef.current = null;

          // ─── 分时图均线 (MA5, MA10, MA20) ───
          const indSeries: ISeriesApi<"Line">[] = [];
          indSeries.push(chart.addLineSeries({ color: "#3498db", lineWidth: 1, priceLineVisible: false }));  // MA5
          indSeries.push(chart.addLineSeries({ color: "#e67e22", lineWidth: 1, priceLineVisible: false }));  // MA10
          indSeries.push(chart.addLineSeries({ color: "#9b59b6", lineWidth: 1, priceLineVisible: false }));  // MA20
          indicatorSeriesRef.current = indSeries;

          if (drawCanvasRef.current) {
            drawingManagerRef.current.attach(chart, lineSeries, drawCanvasRef.current);
          }
      } else {
        // ─── K线 (candlestick) ───
        const candleSeries = chart.addCandlestickSeries({
          upColor: "#0ecb81",
          downColor: "#f6465d",
          borderUpColor: "#0ecb81",
          borderDownColor: "#f6465d",
          wickUpColor: "#0ecb81",
          wickDownColor: "#f6465d",
        });
        candleSeriesRef.current = candleSeries;
        lineSeriesRef.current = null;
        areaSeriesRef.current = null;

        if (drawCanvasRef.current) {
          drawingManagerRef.current.attach(chart, candleSeries, drawCanvasRef.current);
        }

        // ─── Top indicator series (create empty, data pushed later) ───
        const indSeries: ISeriesApi<"Line">[] = [];
        if (showTopIndicators.includes("MA")) {
          indSeries.push(chart.addLineSeries({ color: "#f0b90b", lineWidth: 1, priceLineVisible: false }));  // MA7
          indSeries.push(chart.addLineSeries({ color: "#f6465d", lineWidth: 1, priceLineVisible: false }));  // MA25
          indSeries.push(chart.addLineSeries({ color: "#9b59b6", lineWidth: 1, priceLineVisible: false }));  // MA99
        }
        if (showTopIndicators.includes("EMA")) {
          indSeries.push(chart.addLineSeries({ color: "#3498db", lineWidth: 1, priceLineVisible: false }));  // EMA7
          indSeries.push(chart.addLineSeries({ color: "#e67e22", lineWidth: 1, priceLineVisible: false }));  // EMA25
        }
        if (showTopIndicators.includes("BOLL")) {
          indSeries.push(chart.addLineSeries({ color: "#f0b90b", lineWidth: 1, priceLineVisible: false }));  // BOLL mid
          indSeries.push(chart.addLineSeries({ color: "#0ecb81", lineWidth: 1, priceLineVisible: false, lineStyle: LineStyle.Dashed }));  // BOLL upper
          indSeries.push(chart.addLineSeries({ color: "#f6465d", lineWidth: 1, priceLineVisible: false, lineStyle: LineStyle.Dashed }));  // BOLL lower
        }
        indicatorSeriesRef.current = indSeries;
      }

    // ─── Crosshair move (O(1) lookup via pre-computed maps + binary search) ───
        chart.subscribeCrosshairMove((param) => {
          if (!param.time || !param.seriesData) {
            setCrosshairData(null);
            return;
          }
          const ts = param.time as number;
          const data = candlesRef.current;
          // Binary search for the candle by time
          let lo = 0, hi = data.length - 1, candle: Candle | undefined;
          while (lo <= hi) {
            const mid = (lo + hi) >>> 1;
            if (data[mid].time === ts) { candle = data[mid]; break; }
            if (data[mid].time < ts) lo = mid + 1; else hi = mid - 1;
          }
          if (candle) {
            const lookup = maLookupRef.current;
            const change = candle.open ? ((candle.close - candle.open) / candle.open) * 100 : 0;
            setCrosshairData({
              o: candle.open, h: candle.high, l: candle.low, c: candle.close, v: candle.volume, change,
              ma7: lookup.ma7.get(ts),
              ma25: lookup.ma25.get(ts),
              ma99: lookup.ma99.get(ts),
            });
          }
        });

      // ─── Scroll to load more history (uses candlesRef — never stale) ───
      chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (!range || loadingMoreRef.current) return;
        const data = candlesRef.current;
        if (range.from < 10 && data.length > 0) {
          loadingMoreRef.current = true;
          const oldest = data[0];
          const interval = TIMEFRAME_MAP[selectedTf] || "15m";
          fetchKlines(currentTab.symbol, interval, 500, oldest.time * 1000 - 1).then((older) => {
              if (older.length > 0) {
                const existTimes = new Set(candlesRef.current.map((c) => c.time));
                const newCandles = older.filter((c) => !existTimes.has(c.time));
                if (newCandles.length > 0) {
                  setCandles((prev) => [...newCandles, ...prev]);
                  return; // loadingMoreRef unlocked by data-update effect
                }
              }
              // No new data — unlock immediately
              loadingMoreRef.current = false;
            }).catch(() => {
              loadingMoreRef.current = false;
            });
        }
      });

      // Resize
      const ro = new ResizeObserver(() => {
        chart.applyOptions({ width: container.clientWidth, height: container.clientHeight });
      });
      ro.observe(container);

      return () => {
        ro.disconnect();
        drawingManagerRef.current.detach();
        chart.remove();
        mainChartApi.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [showTopIndicators, showPatterns, isTimeline, selectedTf, currentTab.symbol]);

    /* ─── Push candle data into existing series (no chart rebuild) ───
       Also re-runs after structural rebuild (showTopIndicators/showPatterns/isTimeline change)
       because indicator series are recreated empty. */
    useEffect(() => {
      if (candles.length === 0) return;

      const chart = mainChartApi.current;
      if (!chart) return;

      // Detect whether candles were prepended (history load)
      const prevLen = prevCandlesLenRef.current;
      const isPrepend = prevLen > 0 && candles.length > prevLen;

      // Remember the current visible range BEFORE we push data
      let rangeBeforeUpdate: { from: number; to: number } | null = null;
      try {
        rangeBeforeUpdate = chart.timeScale().getVisibleLogicalRange();
      } catch { /* chart not yet rendered */ }

      if (isTimeline) {
          const lineData = candles.map((c) => ({ time: c.time as Time, value: c.close }));
          if (lineSeriesRef.current) lineSeriesRef.current.setData(lineData);
          if (areaSeriesRef.current) (areaSeriesRef.current as unknown as ISeriesApi<"Line">).setData(lineData);
          // ─── 分时图均线 MA5, MA10, MA20 ───
          const indSeries = indicatorSeriesRef.current;
          if (indSeries.length >= 3) {
            const ma5 = calcMA(candles, 5);
            const ma10 = calcMA(candles, 10);
            const ma20 = calcMA(candles, 20);
            if (indSeries[0]) indSeries[0].setData(ma5.map((p) => ({ time: p.time as Time, value: p.value })));
            if (indSeries[1]) indSeries[1].setData(ma10.map((p) => ({ time: p.time as Time, value: p.value })));
            if (indSeries[2]) indSeries[2].setData(ma20.map((p) => ({ time: p.time as Time, value: p.value })));
          }
        } else {
        const candleData = candles.map((c) => ({
          time: c.time as Time,
          open: c.open, high: c.high, low: c.low, close: c.close,
        }));
        if (candleSeriesRef.current) candleSeriesRef.current.setData(candleData);

        // ─── Update indicator data ───
        let idx = 0;
        const indSeries = indicatorSeriesRef.current;

        if (showTopIndicators.includes("MA")) {
          const ma7 = calcMA(candles, 7);
          const ma25 = calcMA(candles, 25);
          const ma99 = calcMA(candles, 99);
          if (indSeries[idx]) indSeries[idx].setData(ma7.map((p) => ({ time: p.time as Time, value: p.value })));
          idx++;
          if (indSeries[idx]) indSeries[idx].setData(ma25.map((p) => ({ time: p.time as Time, value: p.value })));
          idx++;
          if (indSeries[idx]) indSeries[idx].setData(ma99.map((p) => ({ time: p.time as Time, value: p.value })));
          idx++;
        }
        if (showTopIndicators.includes("EMA")) {
          const ema7 = calcEMA(candles, 7);
          const ema25 = calcEMA(candles, 25);
          if (indSeries[idx]) indSeries[idx].setData(ema7.map((p) => ({ time: p.time as Time, value: p.value })));
          idx++;
          if (indSeries[idx]) indSeries[idx].setData(ema25.map((p) => ({ time: p.time as Time, value: p.value })));
          idx++;
        }
        if (showTopIndicators.includes("BOLL")) {
          const boll = calcBOLL(candles);
          if (indSeries[idx]) indSeries[idx].setData(boll.mid.map((p) => ({ time: p.time as Time, value: p.value })));
          idx++;
          if (indSeries[idx]) indSeries[idx].setData(boll.upper.map((p) => ({ time: p.time as Time, value: p.value })));
          idx++;
          if (indSeries[idx]) indSeries[idx].setData(boll.lower.map((p) => ({ time: p.time as Time, value: p.value })));
          idx++;
        }

        // ─── Pattern markers ───
        if (showPatterns && candleSeriesRef.current) {
          const patterns = detectPatterns(candles);
          candleSeriesRef.current.setMarkers(
            patterns.map((p) => ({
              time: p.time as Time,
              position: p.position,
              color: p.color,
              shape: p.position === "aboveBar" ? ("arrowDown" as const) : ("arrowUp" as const),
              text: p.label,
            }))
          );
        }
      }

      // ─── Restore / adjust visible range ───
      // If we had a saved range from a structural rebuild, restore it
      if (savedRangeRef.current) {
        try {
          chart.timeScale().setVisibleLogicalRange(savedRangeRef.current);
        } catch { /* noop */ }
        savedRangeRef.current = null;
      } else if (isPrepend && rangeBeforeUpdate) {
        // Data was prepended: shift the visible range to keep the same candles in view
        const prepended = candles.length - prevLen;
        try {
          chart.timeScale().setVisibleLogicalRange({
            from: rangeBeforeUpdate.from + prepended,
            to: rangeBeforeUpdate.to + prepended,
          });
        } catch { /* noop */ }
        } else if (!rangeBeforeUpdate) {
          // First load — scroll to show the latest candles (right edge visible)
          chart.timeScale().scrollToRealTime();
          // Re-apply persisted barSpacing after scroll (scroll may reset it)
          if (barSpacingRef.current != null) {
            chart.timeScale().applyOptions({ barSpacing: barSpacingRef.current });
          }
        }
      // else: normal data update (e.g. new candle appended) — leave range as-is

        // Update tracking ref AFTER all logic
        prevCandlesLenRef.current = candles.length;

        // Unlock history loading now that data is rendered
        loadingMoreRef.current = false;

          // After main chart renders data, sync price scale widths (expand both to the wider)
          requestAnimationFrame(() => {
            if (mainChartApi.current && subChartApi.current) {
              try {
                const mainW = mainChartApi.current.priceScale("right").width();
                const subW = subChartApi.current.priceScale("right").width();
                const maxW = Math.max(mainW, subW);
                if (maxW > 0) {
                  mainChartApi.current.applyOptions({ rightPriceScale: { minimumWidth: maxW } });
                  subChartApi.current.applyOptions({ rightPriceScale: { minimumWidth: maxW } });
                }
              } catch { /* not available */ }
            }
          });

        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [candles, showTopIndicators, showPatterns, isTimeline]);

  /* ─── Create sub chart structure (no candles dep) ─── */
    useEffect(() => {
      if (!subChartRef.current || isTimeline) return;

        if (subChartApi.current) {
          subChartApi.current.remove();
          subChartApi.current = null;
          // Reset main chart price scale width so the bidirectional sync re-calculates cleanly
          if (mainChartApi.current) {
            try { mainChartApi.current.applyOptions({ rightPriceScale: { minimumWidth: 90 } }); } catch { /* noop */ }
          }
        }
      subSeriesRef.current = [];

      const container = subChartRef.current;
      const chart = createChart(container, {
          layout: {
            background: { type: ColorType.Solid, color: "#0b0e11" },
            textColor: "#848e9c",
            fontSize: 10,
          },
          grid: {
            vertLines: { color: "rgba(43,49,57,0.3)" },
            horzLines: { color: "rgba(43,49,57,0.3)" },
          },
          crosshair: { mode: CrosshairMode.Normal },
              rightPriceScale: {
                borderColor: "#2b3139",
                scaleMargins: { top: 0.1, bottom: 0.05 },
                minimumWidth: 90,
              },
        timeScale: {
              borderColor: "#2b3139",
              timeVisible: true,
              secondsVisible: false,
              visible: false,
              rightOffset: 5,
              shiftVisibleRangeOnNewBar: true,
              // Prevent auto-fit after setData() so our manual sync is not overridden
              lockVisibleTimeRangeOnResize: true,
            },
            handleScroll: false,
            handleScale: false,
          width: container.clientWidth,
          height: container.clientHeight,
        });
        subChartApi.current = chart;

        // Immediately sync barSpacing from main chart so sub chart matches from creation
        if (mainChartApi.current) {
          try {
            const bs = mainChartApi.current.timeScale().options().barSpacing;
            if (bs) chart.timeScale().applyOptions({ barSpacing: bs });
          } catch { /* noop */ }
        }

        // Notify sync effect that a new sub chart exists
        setSubChartVersion(v => v + 1);

      // Create empty series based on indicator type
      const series: (ISeriesApi<"Histogram"> | ISeriesApi<"Line">)[] = [];
      if (activeBottomIndicator === "Volume") {
        series.push(chart.addHistogramSeries({ color: "#2962FF", priceFormat: { type: "volume" } }));
        series.push(chart.addLineSeries({ color: "#f0b90b", lineWidth: 1, priceLineVisible: false }));
        series.push(chart.addLineSeries({ color: "#f6465d", lineWidth: 1, priceLineVisible: false }));
      } else if (activeBottomIndicator === "MACD") {
        series.push(chart.addHistogramSeries({ priceFormat: { type: "price", precision: 4, minMove: 0.0001 } }));
        series.push(chart.addLineSeries({ color: "#f0b90b", lineWidth: 1, priceLineVisible: false }));
        series.push(chart.addLineSeries({ color: "#9b59b6", lineWidth: 1, priceLineVisible: false }));
      } else if (activeBottomIndicator === "RSI") {
        series.push(chart.addLineSeries({ color: "#f0b90b", lineWidth: 1, priceLineVisible: false }));
        series.push(chart.addLineSeries({ color: "#9b59b6", lineWidth: 1, priceLineVisible: false }));
        // Overbought/Oversold reference lines
        series.push(chart.addLineSeries({ color: "rgba(246,70,93,0.3)", lineWidth: 1, priceLineVisible: false, lineStyle: LineStyle.Dashed }));
        series.push(chart.addLineSeries({ color: "rgba(14,203,129,0.3)", lineWidth: 1, priceLineVisible: false, lineStyle: LineStyle.Dashed }));
      } else if (activeBottomIndicator === "KDJ") {
        series.push(chart.addLineSeries({ color: "#f0b90b", lineWidth: 1, priceLineVisible: false }));
        series.push(chart.addLineSeries({ color: "#9b59b6", lineWidth: 1, priceLineVisible: false }));
        series.push(chart.addLineSeries({ color: "#3498db", lineWidth: 1, priceLineVisible: false }));
      }
      subSeriesRef.current = series;

      const ro = new ResizeObserver(() => {
          chart.applyOptions({ width: container.clientWidth, height: container.clientHeight });
        });
        ro.observe(container);

        return () => {
          ro.disconnect();
          chart.remove();
          subChartApi.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [activeBottomIndicator, isTimeline, currentTab.symbol, selectedTf]);

    /* ─── Push sub chart data ─── */
    useEffect(() => {
      if (candles.length === 0 || isTimeline) return;
      const series = subSeriesRef.current;
      if (series.length === 0) return;

      if (activeBottomIndicator === "Volume") {
        const volData = calcVolume(candles);
        (series[0] as ISeriesApi<"Histogram">).setData(volData.map((d) => ({ time: d.time as Time, value: d.value, color: d.color })));
        const vma5 = calcVolumeMA(candles, 5);
        const vma10 = calcVolumeMA(candles, 10);
        (series[1] as ISeriesApi<"Line">).setData(vma5.map((p) => ({ time: p.time as Time, value: p.value })));
        (series[2] as ISeriesApi<"Line">).setData(vma10.map((p) => ({ time: p.time as Time, value: p.value })));
        setSubIndicatorLabel(`VOL:${candles[candles.length - 1]?.volume.toFixed(0) || "-"}`);
      } else if (activeBottomIndicator === "MACD") {
        const macd = calcMACD(candles);
        (series[0] as ISeriesApi<"Histogram">).setData(macd.histogram.map((d) => ({ time: d.time as Time, value: d.value, color: d.color })));
        (series[1] as ISeriesApi<"Line">).setData(macd.dif.map((p) => ({ time: p.time as Time, value: p.value })));
        (series[2] as ISeriesApi<"Line">).setData(macd.dea.map((p) => ({ time: p.time as Time, value: p.value })));
        const lastDif = macd.dif[macd.dif.length - 1];
        const lastDea = macd.dea[macd.dea.length - 1];
        const lastH = macd.histogram[macd.histogram.length - 1];
          setSubIndicatorLabel(`MACD(12,26,9) DIF:${lastDif?.value != null ? fmtPrice(lastDif.value) : "-"} DEA:${lastDea?.value != null ? fmtPrice(lastDea.value) : "-"} MACD:${lastH?.value != null ? fmtPrice(lastH.value) : "-"}`);
      } else if (activeBottomIndicator === "RSI") {
        const rsi14 = calcRSI(candles, 14);
        const rsi6 = calcRSI(candles, 6);
        (series[0] as ISeriesApi<"Line">).setData(rsi14.map((p) => ({ time: p.time as Time, value: p.value })));
        (series[1] as ISeriesApi<"Line">).setData(rsi6.map((p) => ({ time: p.time as Time, value: p.value })));
          if (candles.length > 1) {
            const times = candles.map((c) => c.time as Time);
            (series[2] as ISeriesApi<"Line">).setData(times.map((t) => ({ time: t, value: 70 })));
            (series[3] as ISeriesApi<"Line">).setData(times.map((t) => ({ time: t, value: 30 })));
          }
          setSubIndicatorLabel(`RSI(14):${rsi14.length > 0 ? rsi14[rsi14.length - 1].value.toFixed(2) : "-"} RSI(6):${rsi6.length > 0 ? rsi6[rsi6.length - 1].value.toFixed(2) : "-"}`);
      } else if (activeBottomIndicator === "KDJ") {
        const kdj = calcKDJ(candles);
        (series[0] as ISeriesApi<"Line">).setData(kdj.k.map((p) => ({ time: p.time as Time, value: p.value })));
        (series[1] as ISeriesApi<"Line">).setData(kdj.d.map((p) => ({ time: p.time as Time, value: p.value })));
        (series[2] as ISeriesApi<"Line">).setData(kdj.j.map((p) => ({ time: p.time as Time, value: p.value })));
        setSubIndicatorLabel(`KDJ(9,3,3) K:${kdj.k.length > 0 ? kdj.k[kdj.k.length - 1].value.toFixed(2) : "-"} D:${kdj.d.length > 0 ? kdj.d[kdj.d.length - 1].value.toFixed(2) : "-"} J:${kdj.j.length > 0 ? kdj.j[kdj.j.length - 1].value.toFixed(2) : "-"}`);
      }

            // Sync sub-chart to main chart via scrollPosition + barSpacing.
            // scrollToPosition(n) means "the last data point is n bars from the right edge",
            // which is completely independent of how many data points each chart has.
            // This is the only method that works correctly when sub-chart (MACD/RSI/KDJ)
            // has fewer bars than the main chart due to indicator warm-up periods.
            const doSync = () => {
              if (!subChartApi.current || !mainChartApi.current) return;
              try {
                const mainTs = mainChartApi.current.timeScale();
                const subTs = subChartApi.current.timeScale();
                // 1. Sync barSpacing first (must match before scroll calc)
                const bs = mainTs.options().barSpacing;
                if (bs) subTs.applyOptions({ barSpacing: bs });
                // 2. Sync scroll position — getScrollPosition() returns the number of bars
                //    the last bar is offset from the right edge (positive = scrolled left).
                //    This value is independent of chart data length so MACD/RSI/KDJ always
                //    align with main chart regardless of warm-up bar differences.
                const scrollPos = mainTs.scrollPosition();
                subTs.scrollToPosition(scrollPos, false);
              } catch { /* chart disposed */ }
            };
            // Run immediately + staggered rAF to beat lightweight-charts internal auto-fit
            doSync();
            requestAnimationFrame(() => {
              doSync();
              setTimeout(doSync, 80);
              setTimeout(doSync, 300);
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [candles, activeBottomIndicator, isTimeline]);

    /* ─── Sync main → sub chart time scale ───
       Uses a version counter (subChartVersion) that increments each time the sub chart
       is recreated, so this effect re-runs and re-subscribes to the NEW main chart instance.
       Both chartStructureKey (main chart rebuilt) and subChartVersion (sub chart rebuilt)
       are used as dependencies so the subscription is always on the live instances. */
        const [subChartVersion, setSubChartVersion] = useState(0);

          useEffect(() => {
            if (isTimeline) return;
            // Poll for mainChartApi since main chart may still be rendering when this runs
            let attempts = 0;
            const tryBind = () => {
              const mainChart = mainChartApi.current;
              const subChart = subChartApi.current;
              if (!mainChart || !subChart) {
                if (++attempts < 20) setTimeout(tryBind, 50);
                return;
              }
              const mainTs = mainChart.timeScale();

              // Sync price scale width — always expand both charts to the maximum of the two
              // so that main chart content area and sub chart content area start at the same X position
              const syncPriceScaleWidth = () => {
                try {
                  if (!subChartApi.current) return;
                  const mainW = mainChart.priceScale("right").width();
                  const subW = subChartApi.current.priceScale("right").width();
                  const maxW = Math.max(mainW, subW);
                  if (maxW > 0) {
                    mainChart.applyOptions({ rightPriceScale: { minimumWidth: maxW } });
                    subChartApi.current.applyOptions({ rightPriceScale: { minimumWidth: maxW } });
                  }
                } catch { /* not available */ }
              };

               const sync = () => {
                  try {
                    if (!subChartApi.current) return;
                    const subTs = subChartApi.current.timeScale();
                    // Sync barSpacing first — must match before scroll position means anything
                    const bs = mainTs.options().barSpacing;
                    if (bs) subTs.applyOptions({ barSpacing: bs });
                    // Sync via scrollPosition — number of bars from last bar to right edge.
                    // This is independent of data length, so MACD (35 bars shorter than main)
                    // will always align correctly. setVisibleRange / setVisibleLogicalRange both
                    // fail when sub-chart data range doesn't cover the requested window.
                    const scrollPos = mainTs.scrollPosition();
                    subTs.scrollToPosition(scrollPos, false);
                    syncPriceScaleWidth();
                  } catch { /* chart disposed */ }
                };

              mainTs.subscribeVisibleLogicalRangeChange(sync);

              // Subscribe to time scale size changes — fires when price scale width changes
              try {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                (mainTs as any).subscribeSizeChange?.(syncPriceScaleWidth);
              } catch { /* not available */ }

              // Initial alignment — stagger across 4 points to win the race against
              // lightweight-charts' internal auto-fit after setData()
              requestAnimationFrame(() => {
                sync();
                syncPriceScaleWidth();
                setTimeout(() => { sync(); syncPriceScaleWidth(); }, 100);
                setTimeout(() => { sync(); syncPriceScaleWidth(); }, 350);
                setTimeout(() => { sync(); syncPriceScaleWidth(); }, 700);
              });

              return () => {
                try { mainTs.unsubscribeVisibleLogicalRangeChange(sync); } catch { /* disposed */ }
                try {
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  (mainTs as any).unsubscribeSizeChange?.(syncPriceScaleWidth);
                } catch { /* disposed */ }
              };
            };

            const cleanup = tryBind();
            return () => { cleanup?.(); };
            // eslint-disable-next-line react-hooks/exhaustive-deps
          }, [subChartVersion, isTimeline, activeBottomIndicator, showTopIndicators, showPatterns, selectedTf, currentTab.symbol]);

  /* ─── Real-time K-line polling ───
     Fetches the latest 2 candles every 3s.
     - Immediately pushes .update() to the chart series (zero-lag visual update)
     - Syncs to React state (setCandles) every 10s so indicators recalc periodically
     - On new candle: immediately syncs state so indicators update */
  useEffect(() => {
    if (candles.length === 0) return;         // wait until initial data is loaded

    const interval = TIMEFRAME_MAP[selectedTf] || "15m";
    const symbol = currentTab.symbol;

    const poll = async () => {
      try {
        const latest = await fetchKlines(symbol, interval, 2);
        if (!latest || latest.length === 0) return;

        const current = candlesRef.current;
        if (current.length === 0) return;

        const lastExisting = current[current.length - 1];
        let didAppend = false;
        let updatedCandles = current;

        for (const c of latest) {
          if (c.time === lastExisting.time) {
            // ─── Update existing last candle ───
            // Fast path: push to chart series directly (no React state)
            if (candleSeriesRef.current) {
              candleSeriesRef.current.update({
                time: c.time as Time,
                open: c.open, high: c.high, low: c.low, close: c.close,
              });
            }
            if (lineSeriesRef.current) {
              lineSeriesRef.current.update({ time: c.time as Time, value: c.close });
            }
            // Update the last element in our ref (mutate for fast path)
            updatedCandles = [...current.slice(0, -1), c];
            candlesRef.current = updatedCandles;
          } else if (c.time > lastExisting.time) {
            // ─── New candle appeared ───
            updatedCandles = [...candlesRef.current, c];
            candlesRef.current = updatedCandles;
            didAppend = true;

            if (candleSeriesRef.current) {
              candleSeriesRef.current.update({
                time: c.time as Time,
                open: c.open, high: c.high, low: c.low, close: c.close,
              });
            }
            if (lineSeriesRef.current) {
              lineSeriesRef.current.update({ time: c.time as Time, value: c.close });
            }
          }
        }

        // Update tab price/change
        const last = updatedCandles[updatedCandles.length - 1];
        const first = updatedCandles[0];
        if (last && first) {
          const change = first.open ? ((last.close - first.open) / first.open) * 100 : 0;
          setTabs((prev) =>
            prev.map((t) => t.symbol === symbol ? { ...t, price: last.close, change } : t)
          );
        }

        // Sync to React state: immediately on new candle, throttled every 30s otherwise.
        // Chart series are already updated in-place via .update(); React state is only
        // needed for indicator recalculation which doesn't need sub-second accuracy.
        const now = Date.now();
        if (didAppend || now - lastStateSyncRef.current > 30_000) {
          lastStateSyncRef.current = now;
          setCandles(updatedCandles);
        }
      } catch {
        // Network error — silently skip this poll
      }
    };

    // Start polling — 10s is sufficient, avoids hammering the exchange API
    const id = setInterval(poll, 10000);
    realtimeIntervalRef.current = id;

    return () => {
      clearInterval(id);
      realtimeIntervalRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTab.symbol, selectedTf, fetchKlines]);

  /* ─── Drawing Tool Helpers ─── */
  const getActiveDrawingType = (): DrawingType | null => {
    const tool = DRAW_TOOLS.find((t) => t.label === activeTool);
    return tool?.type ?? null;
  };

  const getMouseChartCoords = (e: React.MouseEvent): { time: number; price: number } | null => {
    if (!mainChartRef.current) return null;
    const rect = mainChartRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
      return drawingManagerRef.current!.toChartCoords(x, y);
  };

  const getMousePixel = (e: React.MouseEvent): { x: number; y: number } => {
    const rect = mainChartRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handleChartMouseDown = (e: React.MouseEvent) => {
    const drawType = getActiveDrawingType();
    const dm = drawingManagerRef.current;

    // Select tool: hit-test existing drawings
    if (activeTool === "选择") {
      const px = getMousePixel(e);
      const hitId = dm.hitTest(px.x, px.y);
      dm.selectDrawing(hitId);
      setDrawingCount(dm.getDrawingCount());
      return;
    }

    // Delete tool: hit-test and delete
    if (activeTool === "删除") {
      const px = getMousePixel(e);
      const hitId = dm.hitTest(px.x, px.y);
      if (hitId) {
        dm.removeDrawing(hitId);
        setDrawingCount(dm.getDrawingCount());
      }
      return;
    }

    if (!drawType) return;

    const coords = getMouseChartCoords(e);
    if (!coords) return;

    const state = drawingStateRef.current;

    // Text tool: single click places text
    if (drawType === "text") {
      const text = prompt("输入文字标注:");
      if (!text) return;
      dm.addDrawing({
        type: "text",
        points: [coords],
        color: "#f0b90b",
        lineWidth: 1,
        text,
      });
      setDrawingCount(dm.getDrawingCount());
      return;
    }

    // Pen tool: start collecting points
    if (drawType === "pen") {
      state.isDrawing = true;
      state.currentPoints = [coords];
      return;
    }

    // Line / Trend / Measure: first click sets start point
    if (!state.isDrawing) {
      state.isDrawing = true;
      state.currentPoints = [coords];
    }
  };

  const handleChartMouseMove = (e: React.MouseEvent) => {
    const state = drawingStateRef.current;
    if (!state.isDrawing) return;

    const coords = getMouseChartCoords(e);
    if (!coords) return;

    const drawType = getActiveDrawingType();
    if (!drawType) return;

    const dm = drawingManagerRef.current;

    if (drawType === "pen") {
      state.currentPoints.push(coords);
      if (state.tempId) {
        dm.updateDrawing(state.tempId, { points: [...state.currentPoints] });
      } else {
        state.tempId = dm.addDrawing({
          type: "pen",
          points: [...state.currentPoints],
          color: "#3498db",
          lineWidth: 1.5,
        });
      }
      return;
    }

    // Line / Trend / Measure: update second point
    if (state.currentPoints.length >= 1) {
      const pts = [state.currentPoints[0], coords];
      if (state.tempId) {
        dm.updateDrawing(state.tempId, { points: pts });
      } else {
        const color = drawType === "measure" ? "#f0b90b" : drawType === "trend" ? "#0ecb81" : "#3498db";
          const barInterval = drawType === "measure"
            ? INTERVAL_SECONDS[TIMEFRAME_MAP[selectedTf] || "15m"] || 60
            : undefined;
          state.tempId = dm.addDrawing({
            type: drawType,
            points: pts,
            color,
            lineWidth: 1.5,
            barInterval,
          });
      }
    }
  };

  const handleChartMouseUp = () => {
    const state = drawingStateRef.current;
    if (!state.isDrawing) return;

    const drawType = getActiveDrawingType();
    state.isDrawing = false;

    // For pen, remove if too few points
    if (drawType === "pen" && state.currentPoints.length < 2 && state.tempId) {
      drawingManagerRef.current.removeDrawing(state.tempId);
    }

    state.tempId = null;
    state.currentPoints = [];
    setDrawingCount(drawingManagerRef.current.getDrawingCount());
  };

  /* ─── Contract search ─── */
  useEffect(() => {
    if (!searchText || searchText.length < 1) { setSearchResults([]); return; }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/exchange/market/symbols?exchange=${exchangeId}&query=${encodeURIComponent(searchText)}`);
        if (res.ok) {
          const json = await res.json();
          setSearchResults(json.data || []);
        } else {
          setSearchResults([]);
        }
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText, exchangeId]);

  /* ─── Fetch account data (balance, positions, orders) ─── */
    const refreshAccountData = useCallback(async () => {
      if (!user) { setAccountError("请先登录"); return; }
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      if (!token) { setAccountError("请先登录"); return; }
      try {
        const [infoRes, posRes, ordRes] = await Promise.allSettled([
          authFetch(`/api/exchange/account/info?exchange=${exchangeId}`),
          authFetch(`/api/exchange/account/positions?exchange=${exchangeId}&symbol=${encodeURIComponent(currentTab.symbol)}`),
          authFetch(`/api/exchange/trade/orders?exchange=${exchangeId}&symbol=${encodeURIComponent(currentTab.symbol)}`),
        ]);

        // Check if all failed or returned null (likely no API key bound)
        const infoOk = infoRes.status === "fulfilled" && infoRes.value?.data;
        const posOk = posRes.status === "fulfilled" && posRes.value?.data;
        const ordOk = ordRes.status === "fulfilled" && ordRes.value?.data;

        if (!infoOk && !posOk && !ordOk) {
          // Extract error message from rejected promises or error responses
          let errMsg = "";
          for (const r of [infoRes, posRes, ordRes]) {
            if (r.status === "rejected") {
              errMsg = r.reason?.message || "";
              break;
            }
          }
          if (errMsg.includes("API Key") || errMsg.includes("未找到") || errMsg.includes("绑定")) {
            setAccountError(`未绑定 ${exchangeId} API Key`);
          } else if (errMsg) {
            setAccountError(errMsg);
          } else {
            setAccountError(`未绑定 ${exchangeId} API Key，请前往交易所管理绑定`);
          }
          return;
        }
        setAccountError(null);

        if (infoOk) {
          const info = infoRes.value.data as AccountInfoData;
          setAccountInfo(info);
        }
        if (posOk) {
          setPositions(
            (posRes.value.data as PositionInfo[]).filter((p: PositionInfo) => Number(p.size) > 0)
          );
        }
        if (ordOk) {
          setOpenOrders(ordRes.value.data as OrderInfo[]);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "账户数据获取失败";
        if (msg.includes("API Key") || msg.includes("未找到")) {
          setAccountError(`未绑定 ${exchangeId} API Key`);
        } else {
          setAccountError(msg);
        }
      }
    }, [user, exchangeId, currentTab.symbol, authFetch]);

    // Periodically refresh account data (every 5s when logged in)
  useEffect(() => {
      if (!user) return;
      refreshAccountData();
      const id = setInterval(refreshAccountData, 30000);
      return () => clearInterval(id);
      }, [user, refreshAccountData]);

    /* ─── Fetch symbol precision (amountPrecision / pricePrecision) ─── */
    useEffect(() => {
      let cancelled = false;
      const fetchPrecision = async () => {
        try {
          const params = new URLSearchParams({
            exchange: exchangeId,
            symbol: currentTab.symbol,
            marketType: "linear",
          });
          const res = await fetch(`/api/exchange/market/symbols?${params}`);
          if (!res.ok || cancelled) return;
          const json = await res.json();
          const info = json.data;
          if (info && !cancelled) {
            setSymbolAmountPrecision(typeof info.amountPrecision === "number" ? info.amountPrecision : 0);
            setSymbolPricePrecision(typeof info.pricePrecision === "number" ? info.pricePrecision : 2);
          }
        } catch { /* non-critical, keep defaults */ }
      };
      fetchPrecision();
      return () => { cancelled = true; };
    }, [currentTab.symbol, exchangeId]);

    /* ─── Orderbook & Recent Trades polling ─── */
    const fetchOrderBook = useCallback(async () => {
        try {
        const params = new URLSearchParams({
          exchange: exchangeId,
          symbol: currentTab.symbol,
          limit: "20",
          marketType: "linear",
        });
        const res = await fetch(`/api/exchange/market/depth?${params}`);
        if (!res.ok) return;
        const json = await res.json();
        const ob = json.data;
        if (ob) {
          setOrderBookAsks((ob.asks || []).slice(0, 10));
          setOrderBookBids((ob.bids || []).slice(0, 10));
        }
      } catch { /* skip */ }
    }, [exchangeId, currentTab.symbol]);

    const fetchRecentTrades = useCallback(async () => {
      try {
        const params = new URLSearchParams({
          exchange: exchangeId,
          symbol: currentTab.symbol,
          limit: "30",
          marketType: "linear",
        });
        const res = await fetch(`/api/exchange/market/trades?${params}`);
        if (!res.ok) return;
        const json = await res.json();
        if (json.data) {
          setRecentTrades(json.data.slice(0, 30));
        }
      } catch { /* skip */ }
    }, [exchangeId, currentTab.symbol]);

    useEffect(() => {
    fetchOrderBook();
    fetchRecentTrades();
    const id = setInterval(() => {
      fetchOrderBook();
      fetchRecentTrades();
    }, 15000);
    return () => clearInterval(id);
    }, [fetchOrderBook, fetchRecentTrades]);

  /* ─── Status bar: funding rate & open interest polling ─── */
    useEffect(() => {
      let cancelled = false;
      const fetchStatusData = async () => {
        const sym = encodeURIComponent(currentTab.symbol);
        try {
          const [frRes, oiRes] = await Promise.allSettled([
            fetch(`/api/exchange/market/funding-rate?exchange=${exchangeId}&symbol=${sym}`),
            fetch(`/api/exchange/market/open-interest?exchange=${exchangeId}&symbol=${sym}`),
          ]);
          if (cancelled) return;
          if (frRes.status === "fulfilled" && frRes.value.ok) {
            const d = await frRes.value.json();
            if (d.data) setFundingRate({ rate: d.data.fundingRate, nextTime: d.data.nextFundingTime });
          }
          if (oiRes.status === "fulfilled" && oiRes.value.ok) {
            const d = await oiRes.value.json();
            if (d.data) setOpenInterest({ value: d.data.openInterestValue });
          }
        } catch { /* non-critical */ }
      };
      fetchStatusData();
      const id = setInterval(fetchStatusData, 30_000);
      return () => { cancelled = true; clearInterval(id); };
    }, [currentTab.symbol, exchangeId]);

    /* ─── Fetch strategies for right panel ─── */
    useEffect(() => {
      if (rightPanelTab !== "strategy") return;
      let cancelled = false;
      const load = async () => {
        setStrategiesLoading(true);
        try {
          const [myRes, mktRes] = await Promise.allSettled([
            authFetch(`/api/strategies?scope=mine&limit=20`),
            fetch(`/api/strategies?scope=market&limit=20`).then(r => r.ok ? r.json() : null),
          ]);
          if (cancelled) return;
          if (myRes.status === "fulfilled" && myRes.value?.strategies) setMyStrategies(myRes.value.strategies);
          if (mktRes.status === "fulfilled" && mktRes.value?.strategies) setMarketStrategies(mktRes.value.strategies);
        } catch { /* non-critical */ }
        if (!cancelled) setStrategiesLoading(false);
      };
      load();
      return () => { cancelled = true; };
    }, [rightPanelTab, authFetch]);

    /* ─── Leverage / Margin Mode handlers ─── */
    const handleSetLeverage = useCallback(async () => {
      if (!user || pendingLeverage < 1 || pendingLeverage > 125) return;
      setLeverageSaving(true);
      try {
        await authFetch(`/api/exchange/account/leverage`, {
          method: "POST",
          body: JSON.stringify({
            exchange: exchangeId,
            symbol: currentTab.symbol,
            leverage: pendingLeverage,
            marketType: "linear",
          }),
        });
        setLeverageVal(pendingLeverage);
        setShowLeverageModal(false);
      } catch (err) {
        alert(err instanceof Error ? err.message : "杠杆设置失败");
      } finally {
        setLeverageSaving(false);
      }
    }, [user, pendingLeverage, exchangeId, currentTab.symbol, authFetch]);

    const handleSetMarginMode = useCallback(async (mode: "cross" | "isolated") => {
      if (!user || mode === positionMode) { setShowMarginModal(false); return; }
      setMarginSaving(true);
      try {
        await authFetch(`/api/exchange/account/margin-type`, {
          method: "POST",
          body: JSON.stringify({
            exchange: exchangeId,
            symbol: currentTab.symbol,
            marginType: mode,
            marketType: "linear",
          }),
        });
        setPositionMode(mode);
        setShowMarginModal(false);
      } catch (err) {
        alert(err instanceof Error ? err.message : "保证金模式设置失败");
      } finally {
        setMarginSaving(false);
      }
    }, [user, positionMode, exchangeId, currentTab.symbol, authFetch]);

  /* ─── Place order handler ─── */
  const placeOrder = useCallback(async (side: "buy" | "sell") => {
    if (!user) { setOrderError("请先登录"); return; }
    setOrderError(null);
    setOrderSuccess(null);
    setOrderSubmitting(true);

    try {
      const isMarket = priceType === "市价";
      const orderType = isMarket ? "market" : "limit";
      const orderPrice = isMarket ? undefined : parseFloat(price);

      // Parse quantity
      let amount: number;
      const refPrice = orderPrice || currentTab.price || 1;
      if (quantityUnit === "USDT") {
        // Convert USDT value to contract amount
        if (!refPrice || refPrice <= 0) { setOrderError("价格无效"); setOrderSubmitting(false); return; }
        amount = parseFloat(quantity) / refPrice;
      } else {
        amount = parseFloat(quantity);
      }
      // Round to exchange-compatible precision to avoid "Precision over maximum" errors
      amount = roundAmount(amount, symbolAmountPrecision);

      if (!amount || amount <= 0 || isNaN(amount)) {
        setOrderError("请输入有效数量");
        setOrderSubmitting(false);
        return;
      }
      if (!isMarket && (!orderPrice || orderPrice <= 0 || isNaN(orderPrice))) {
        setOrderError("请输入有效价格");
        setOrderSubmitting(false);
        return;
      }

       // Determine positionSide for hedge mode
       let positionSide: string | undefined;
       if (direction === "双向") {
         // Hedge mode (双向持仓): must send positionSide LONG or SHORT
         // open: buy=LONG, sell=SHORT; close: buy=SHORT (close short), sell=LONG (close long)
         if (orderMode === "open") {
           positionSide = side === "buy" ? "LONG" : "SHORT";
         } else {
           positionSide = side === "buy" ? "SHORT" : "LONG";
         }
       } else {
         // One-way mode (单向): do NOT send positionSide
         positionSide = undefined;
       }

      const body: Record<string, unknown> = {
        exchange: exchangeId,
        symbol: currentTab.symbol,
        side,
        type: orderType,
        amount,
        positionSide,
        // In hedge mode (positionSide set), reduceOnly must be false — Binance rejects the combination
        reduceOnly: positionSide ? false : (orderMode === "close"),
        postOnly: makerOnly,
      };
      if (!isMarket) body.price = orderPrice;
      // Price type adjustments
      if (priceType === "对手价") {
        // Use opponent's price (best bid for sell, best ask for buy)
        body.type = "limit";
        body.timeInForce = "IOC";
      } else if (priceType === "超价") {
        // Use a slightly better price for aggressive fill
        body.type = "limit";
        body.timeInForce = "IOC";
      } else if (priceType === "排队价") {
        body.timeInForce = makerOnly ? "GTX" : "GTC";
      }

      const result = await authFetch("/api/exchange/trade/order", {
        method: "POST",
        body: JSON.stringify(body),
      });

      if (result?.data) {
        setOrderSuccess(`${side === "buy" ? "买入" : "卖出"}成功 #${result.data.id}`);
        setQuantity("");
        // Refresh account data immediately
        setTimeout(refreshAccountData, 500);
      }
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : "下单失败");
    } finally {
      setOrderSubmitting(false);
    }
    }, [user, priceType, price, quantity, quantityUnit, direction, orderMode, makerOnly, currentTab.symbol, currentTab.price, exchangeId, symbolAmountPrecision, authFetch, refreshAccountData]);

  /* ─── Cancel order handler ─── */
  const cancelOrder = useCallback(async (orderId: string) => {
    try {
      await authFetch(`/api/exchange/trade/cancel?exchange=${exchangeId}&symbol=${encodeURIComponent(currentTab.symbol)}&orderId=${orderId}`, { method: "DELETE" });
      setOpenOrders((prev) => prev.filter((o) => o.id !== orderId));
      setTimeout(refreshAccountData, 500);
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : "撤单失败");
    }
  }, [exchangeId, currentTab.symbol, authFetch, refreshAccountData]);

  /* ─── Close position ─── */
  const closePosition = useCallback(async (pos: PositionInfo) => {
    try {
      // opposite side to close
      const side = pos.side === "long" ? "sell" : "buy";
      const amt = roundAmount(pos.size, symbolAmountPrecision);
      if (!amt || amt <= 0) { setOrderError("持仓数量无效"); return; }

      // positionSide for hedge mode
      let positionSide: string | undefined;
      if (direction === "双向") {
        positionSide = pos.side === "long" ? "LONG" : "SHORT";
      }

      const body: Record<string, unknown> = {
        exchange: exchangeId,
        symbol: pos.symbol,
        side,
        type: "market",
        amount: amt,
        positionSide,
        reduceOnly: positionSide ? false : true,
      };

      const result = await authFetch("/api/exchange/trade/order", {
        method: "POST",
        body: JSON.stringify(body),
      });
      if (result?.data) {
        showToast(`平仓成功 ${pos.symbol} ${pos.side === "long" ? "多" : "空"} x${amt}`);
        setTimeout(refreshAccountData, 600);
      }
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : "平仓失败");
    }
  }, [direction, exchangeId, symbolAmountPrecision, authFetch, refreshAccountData, showToast]);

  /* ─── Close all positions ─── */
  const closeAllPositions = useCallback(async () => {
    if (positions.length === 0) return;
    try {
      await Promise.all(positions.map((pos) => closePosition(pos)));
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : "一键平仓失败");
    }
  }, [positions, closePosition]);

  /* ─── Cancel all orders ─── */
  const cancelAllOrders = useCallback(async () => {
    try {
      await authFetch(`/api/exchange/trade/cancel?exchange=${exchangeId}&symbol=${encodeURIComponent(currentTab.symbol)}&all=true`, { method: "DELETE" });
      setOpenOrders([]);
      setTimeout(refreshAccountData, 500);
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : "撤单失败");
    }
  }, [exchangeId, currentTab.symbol, authFetch, refreshAccountData]);

  /* ─── Percent button handler ─── */
  const handlePercentClick = useCallback((pct: string) => {
    const pctNum = parseInt(pct) / 100;
    const available = accountInfo?.availableBalance || 0;
    if (quantityUnit === "USDT") {
      setQuantity((available * pctNum).toFixed(2));
    } else {
      const p = parseFloat(price) || currentTab.price;
      if (p > 0) {
        const rawAmt = (available * pctNum) / p;
        setQuantity(String(roundAmount(rawAmt, symbolAmountPrecision)));
      }
    }
  }, [accountInfo, quantityUnit, price, currentTab.price, symbolAmountPrecision]);

  /* ─── Fetch order history ─── */
  const fetchOrderHistory = useCallback(async () => {
    if (!user) return;
    try {
      const res = await authFetch(`/api/exchange/trade/orders?exchange=${exchangeId}&symbol=${encodeURIComponent(currentTab.symbol)}&history=true&limit=20`);
      if (res?.data) setOrderHistory(res.data);
    } catch { /* silent */ }
  }, [user, exchangeId, currentTab.symbol, authFetch]);

  /* ─── Handlers ─── */
  function addTab(symbol: string) {
    if (tabs.some((t) => t.symbol === symbol)) {
      setActiveTab(tabs.findIndex((t) => t.symbol === symbol));
    } else {
      setTabs((prev) => [...prev, { symbol, price: 0, change: 0 }]);
      setActiveTab(tabs.length);
    }
    setShowAddModal(false);
    setSearchText("");
    setSearchResults([]);
  }

  function removeTab(idx: number) {
    if (tabs.length <= 1) return;
    const newTabs = tabs.filter((_, i) => i !== idx);
    setTabs(newTabs);
    if (activeTab >= newTabs.length) setActiveTab(newTabs.length - 1);
    else if (activeTab === idx) setActiveTab(Math.max(0, idx - 1));
  }

    const toggleTopIndicator = (ind: string) => {
      setShowTopIndicators((prev) =>
        prev.includes(ind) ? prev.filter((i) => i !== ind) : [...prev, ind]
      );
    };

      /* ─── Bar spacing zoom (persisted) ─── */
        const barSpacingRef = useRef<number | null>(
          typeof window !== "undefined" ? (() => {
            const saved = localStorage.getItem("trading_bar_spacing");
            return saved ? parseFloat(saved) : null;
          })() : null
        );

        const zoomChart = useCallback((dir: "in" | "out") => {
          const chart = mainChartApi.current;
          if (!chart) return;
          const ts = chart.timeScale();
          const cur = ts.options().barSpacing ?? 6;
          const next = dir === "in" ? Math.min(cur + 3, 50) : Math.max(cur - 3, 2);
          ts.applyOptions({ barSpacing: next });
          // Keep sub chart in sync
          if (subChartApi.current) {
            try { subChartApi.current.timeScale().applyOptions({ barSpacing: next }); } catch { /* noop */ }
          }
          barSpacingRef.current = next;
          localStorage.setItem("trading_bar_spacing", String(next));
        }, []);

      /* ─── AI Analysis state ─── */
      const [aiAnalysisResult, setAiAnalysisResult] = useState<{ type: string; loading: boolean; content: string | null }>({ type: "", loading: false, content: null });

      const runAiAnalysis = useCallback((type: string) => {
        if (aiAnalysisResult.loading) return;
        setAiAnalysisResult({ type, loading: true, content: null });
        // Build analysis from real candle data
        const data = candlesRef.current;
        if (data.length < 10) {
          setAiAnalysisResult({ type, loading: false, content: "K线数据不足，请等待数据加载完成后再分析。" });
          return;
        }
        // Simulate analysis delay then compute from real data
        setTimeout(() => {
          const last = data[data.length - 1];
          const prev = data[data.length - 2];
          const last20 = data.slice(-20);
          const last50 = data.slice(-50);
          const avgVol = last20.reduce((s, c) => s + c.volume, 0) / last20.length;
          const highestHigh = Math.max(...last20.map(c => c.high));
          const lowestLow = Math.min(...last20.map(c => c.low));
          const ma7 = last20.slice(-7).reduce((s, c) => s + c.close, 0) / 7;
          const ma25 = last50.slice(-25).reduce((s, c) => s + c.close, 0) / Math.min(25, last50.slice(-25).length);
          const change = prev.close ? ((last.close - prev.close) / prev.close * 100) : 0;
          const bullCandles = last20.filter(c => c.close > c.open).length;
          const bearCandles = last20.length - bullCandles;
          const bullRatio = (bullCandles / last20.length * 100).toFixed(0);
          const volTrend = last.volume > avgVol * 1.2 ? "放量" : last.volume < avgVol * 0.8 ? "缩量" : "平量";
          const trend = last.close > ma7 && ma7 > ma25 ? "上升趋势" : last.close < ma7 && ma7 < ma25 ? "下降趋势" : "震荡整理";
          const rsi14 = (() => {
            const changes = data.slice(-15).map((c, i, a) => i === 0 ? 0 : c.close - a[i-1].close).slice(1);
            const gains = changes.filter(c => c > 0);
            const losses = changes.filter(c => c < 0).map(c => Math.abs(c));
            const avgGain = gains.length ? gains.reduce((s, g) => s + g, 0) / 14 : 0;
            const avgLoss = losses.length ? losses.reduce((s, l) => s + l, 0) / 14 : 0.001;
            return (100 - 100 / (1 + avgGain / avgLoss)).toFixed(1);
          })();

          if (type === "走势") {
            setAiAnalysisResult({ type, loading: false, content:
              `【${currentTab.symbol} 走势分析】\n` +
              `当前价: ${last.close.toFixed(2)} | 涨跌: ${change >= 0 ? "+" : ""}${change.toFixed(2)}%\n` +
              `趋势判断: ${trend}\n` +
              `MA7: ${ma7.toFixed(2)} | MA25: ${ma25.toFixed(2)}\n` +
              `RSI(14): ${rsi14} ${parseFloat(rsi14) > 70 ? "(超买区)" : parseFloat(rsi14) < 30 ? "(超卖区)" : "(中性)"}\n` +
              `成交量: ${volTrend} (当前 ${last.volume.toFixed(0)} / 均量 ${avgVol.toFixed(0)})\n` +
              `20根K线支撑: ${lowestLow.toFixed(2)} | 阻力: ${highestHigh.toFixed(2)}\n\n` +
              `建议: ${trend === "上升趋势" ? "多头趋势延续，回调至MA7附近可考虑轻仓做多" : trend === "下降趋势" ? "空头趋势中，反弹至MA7附近可考虑轻仓做空" : "区间震荡，建议在支撑/阻力位附近高抛低吸"}`
            });
          } else if (type === "多空") {
            setAiAnalysisResult({ type, loading: false, content:
              `【${currentTab.symbol} 多空情绪】\n` +
              `近20根K线: 阳线 ${bullCandles}根 (${bullRatio}%) | 阴线 ${bearCandles}根 (${100 - parseInt(bullRatio)}%)\n` +
              `多空比: ${(bullCandles / Math.max(bearCandles, 1)).toFixed(2)}\n` +
              `RSI(14): ${rsi14}\n` +
              `成交量趋势: ${volTrend}\n` +
              `价格位置: ${last.close > ma25 ? "MA25上方(偏多)" : "MA25下方(偏空)"}\n\n` +
              `情绪判断: ${parseInt(bullRatio) > 60 ? "偏多头，市场情绪乐观" : parseInt(bullRatio) < 40 ? "偏空头，市场情绪悲观" : "多空均衡，市场观望"}`
            });
          } else {
            setAiAnalysisResult({ type, loading: false, content:
              `【${currentTab.symbol} 支撑阻力位】\n` +
              `强阻力: ${highestHigh.toFixed(2)} (近20根最高)\n` +
              `弱阻力: ${(last.close + (highestHigh - lowestLow) * 0.382).toFixed(2)} (Fib 38.2%)\n` +
              `当前价: ${last.close.toFixed(2)}\n` +
              `弱支撑: ${(last.close - (highestHigh - lowestLow) * 0.382).toFixed(2)} (Fib 38.2%)\n` +
              `强支撑: ${lowestLow.toFixed(2)} (近20根最低)\n` +
              `振幅: ${((highestHigh - lowestLow) / lowestLow * 100).toFixed(2)}%`
            });
          }
        }, 800);
      }, [aiAnalysisResult.loading, currentTab.symbol]);

      /* ─── Chart resize drag handlers ─── */
    const handleChartResizeStart = useCallback((e: React.MouseEvent) => {
      e.preventDefault();
      chartResizing.current = true;
      chartResizeStart.current = { y: e.clientY, h: chartHeight };
      const onMove = (ev: MouseEvent) => {
        if (!chartResizing.current) return;
        const diff = ev.clientY - chartResizeStart.current.y;
        const newH = Math.max(200, Math.min(900, chartResizeStart.current.h + diff));
        setChartHeight(newH);
      };
      const onUp = () => {
        chartResizing.current = false;
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
        // persist
        setChartHeight((h) => { localStorage.setItem("trading_chart_height", String(h)); return h; });
      };
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    }, [chartHeight]);

    /* ─── Current candle for OHLCV bar ─── */
  const lastCandle = candles.length > 0 ? candles[candles.length - 1] : null;
  const displayData = crosshairData || (lastCandle ? {
    o: lastCandle.open, h: lastCandle.high, l: lastCandle.low,
    c: lastCandle.close, v: lastCandle.volume,
    change: lastCandle.open ? ((lastCandle.close - lastCandle.open) / lastCandle.open) * 100 : 0,
  } : null);

  const fmt = (n: number | undefined) => n != null ? fmtPrice(n) : "-";
  const fmtP = fmtPrice;

  return (
    <AppLayout>
      <div className="h-screen flex flex-col overflow-hidden text-xs">
        {/* ═══ Row 1: Contract Tabs ═══ */}
        <div className="flex items-center bg-[#0b0e11] border-b border-border h-9 shrink-0">
          {tabs.map((tab, idx) => (
            <div
              key={tab.symbol}
              onClick={() => setActiveTab(idx)}
              className={`flex items-center gap-2 px-4 h-full cursor-pointer border-r border-border relative group ${
                idx === activeTab
                  ? "bg-[#1e2329] text-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-[#161a1e]"
              }`}
            >
              <span className={`w-2 h-2 rounded-full shrink-0 ${tab.change >= 0 ? "bg-profit" : "bg-loss"}`} />
              <span className="font-medium whitespace-nowrap">{tab.symbol}</span>
              {tab.price > 0 && (
                <>
                  <span className="font-mono text-[11px]">{fmtP(tab.price)}</span>
                  <span className={`font-mono text-[11px] ${tab.change >= 0 ? "text-profit" : "text-loss"}`}>
                    {tab.change >= 0 ? "+" : ""}{tab.change.toFixed(2)}%
                  </span>
                </>
              )}
              {tabs.length > 1 && (
                <button
                  onClick={(e) => { e.stopPropagation(); removeTab(idx); }}
                  className="opacity-0 group-hover:opacity-100 ml-1 p-0.5 hover:bg-secondary rounded"
                >
                  <X size={10} />
                </button>
              )}
            </div>
          ))}
          <button
            onClick={() => setShowAddModal(true)}
            className="h-full px-3 text-muted-foreground hover:text-foreground hover:bg-[#161a1e] border-r border-border"
          >
            <Plus size={14} />
          </button>
          <div className="flex-1" />
        </div>

        {/* ═══ Row 2: Toolbar ═══ */}
        <div className="flex items-center gap-1 px-2 bg-[#0b0e11] border-b border-border h-8 shrink-0 overflow-x-auto">
          <button className="p-1 text-muted-foreground hover:text-foreground">
            <Settings size={13} />
          </button>
          <span className="w-px h-4 bg-border mx-1" />

          {/* Timeframes */}
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              onClick={() => setSelectedTf(tf)}
              className={`px-2 py-0.5 rounded text-[11px] whitespace-nowrap ${
                selectedTf === tf
                  ? "bg-primary text-primary-foreground font-bold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {tf}
            </button>
          ))}

          <span className="w-px h-4 bg-border mx-1" />

          {/* Drawing tools */}
            {DRAW_TOOLS.map((tool) => (
              <button
                key={tool.label}
                title={tool.label}
                onClick={() => {
                  if (tool.label === "删除") {
                    // If something is selected, delete it; otherwise enter delete mode
                    const dm = drawingManagerRef.current;
                    if (dm.deleteSelected()) {
                      setDrawingCount(dm.getDrawingCount());
                      setActiveTool("选择");
                      return;
                    }
                  }
                  setActiveTool(tool.label);
                }}
                className={`p-1 ${activeTool === tool.label ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
              >
                <tool.icon size={13} />
              </button>
            ))}

          <span className="w-px h-4 bg-border mx-1" />

            {/* Pattern toggle */}
            <button
              onClick={() => setShowPatterns(!showPatterns)}
              className={`px-2 py-0.5 rounded text-[11px] ${showPatterns ? "bg-primary/20 text-primary" : "text-muted-foreground hover:text-foreground"}`}
              title="K线形态识别"
            >
              形态
            </button>

            <span className="w-px h-4 bg-border mx-1" />

            {/* Zoom controls */}
            <button
              onClick={() => zoomChart("out")}
              className="p-1 text-muted-foreground hover:text-foreground"
              title="缩小K线 (减小柱宽)"
            >
              <Minus size={13} />
            </button>
            <button
              onClick={() => zoomChart("in")}
              className="p-1 text-muted-foreground hover:text-foreground"
              title="放大K线 (增大柱宽)"
            >
              <Plus size={13} />
            </button>
          </div>

        {/* ═══ Row 3: OHLCV + indicator values ═══ */}
        <div className="flex items-center gap-3 px-3 bg-[#0b0e11] border-b border-border h-7 shrink-0 text-[11px] text-muted-foreground overflow-x-auto">
          <span className="text-foreground font-medium">{currentTab.symbol} 永续</span>
          {displayData && (
            <>
              <span>开 <span className="text-foreground font-mono">{fmtP(displayData.o)}</span></span>
              <span>高 <span className="text-profit font-mono">{fmtP(displayData.h)}</span></span>
              <span>低 <span className="text-loss font-mono">{fmtP(displayData.l)}</span></span>
              <span>收 <span className={`font-mono ${displayData.change >= 0 ? "text-profit" : "text-loss"}`}>{fmtP(displayData.c)}</span></span>
              <span>涨幅 <span className={displayData.change >= 0 ? "text-profit" : "text-loss"}>
                {displayData.change >= 0 ? "+" : ""}{displayData.change.toFixed(2)}%
              </span></span>
              <span>量 <span className="text-foreground font-mono">{displayData.v?.toFixed(0)}</span></span>
            </>
          )}
          {showTopIndicators.includes("MA") && crosshairData && (
            <>
              <span className="ml-2" style={{ color: "#f0b90b" }}>MA7:{fmt(crosshairData.ma7)}</span>
              <span style={{ color: "#f6465d" }}>MA25:{fmt(crosshairData.ma25)}</span>
              <span style={{ color: "#9b59b6" }}>MA99:{fmt(crosshairData.ma99)}</span>
            </>
          )}
        </div>

          {/* ═══ Main Content ═══ */}
        <div className="flex-1 flex overflow-hidden min-h-0">
            {/* ─── Left: Chart area ─── */}
            <div className="flex-1 flex flex-col overflow-y-auto overflow-x-hidden min-w-0">
              {/* Charts wrapper */}
              <div className="flex flex-col min-h-0">
                {/* Main Chart */}
                  <div className="relative" style={{ height: chartHeight }}
                    onClickCapture={(activeTool === "选择" || activeTool === "删除") ? handleChartMouseDown : undefined}
                  >
                  {loading && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0b0e11]/80">
                      <Loader2 className="w-6 h-6 animate-spin text-primary" />
                    </div>
                  )}
                  <div ref={mainChartRef} className="absolute inset-0" />
                  {/* Drawing canvas overlay */}
                  <canvas
                    ref={drawCanvasRef}
                    className="absolute inset-0 pointer-events-none z-[4]"
                    style={{ width: "100%", height: "100%" }}
                  />
                  {/* Drawing overlay - captures mouse when a draw tool is active */}
                  {activeTool !== "选择" && activeTool !== "删除" && getActiveDrawingType() !== null && (
                    <div
                      className="absolute inset-0 z-[5]"
                      style={{ cursor: activeTool === "文字" ? "text" : "crosshair" }}
                      onMouseDown={handleChartMouseDown}
                      onMouseMove={handleChartMouseMove}
                      onMouseUp={handleChartMouseUp}
                      onMouseLeave={handleChartMouseUp}
                    />
                  )}
                  {/* Drawing count badge */}
                  {drawingCount > 0 && (
                    <div className="absolute top-1 right-1 z-[6] flex items-center gap-1 bg-[#1e2329]/90 rounded px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      <PenTool size={10} />
                      <span>{drawingCount}</span>
                      <button
                        onClick={() => { drawingManagerRef.current.clearAll(); setDrawingCount(0); }}
                        className="ml-1 text-loss hover:text-loss/80"
                        title="清除所有画线"
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                  )}
                  </div>

                {/* ─── Resize Handle ─── */}
                <div
                  className="h-1.5 bg-[#0b0e11] border-y border-border cursor-row-resize hover:bg-primary/20 active:bg-primary/30 flex items-center justify-center shrink-0 select-none"
                  onMouseDown={handleChartResizeStart}
                  title="拖拽调整K线高度"
                >
                  <div className="w-8 h-0.5 rounded bg-muted-foreground/30" />
                </div>

                {/* Sub indicator chart (not shown in 分时) */}
              {!isTimeline && (
                <>
                  {/* Sub indicator info line */}
                  <div className="flex items-center gap-2 px-3 h-5 bg-[#0b0e11] border-t border-border text-[10px] text-muted-foreground shrink-0">
                    <span>{subIndicatorLabel}</span>
                  </div>
                    <div className="relative h-[120px] border-t border-border">
                      <div ref={subChartRef} className="absolute inset-0" />
                    </div>
                </>
              )}
            </div>

            {/* ─── Indicator Toggle Bar ─── */}
            <div className="flex items-center gap-1 px-2 h-7 bg-[#0b0e11] border-t border-border shrink-0 overflow-x-auto">
              <span className="text-[10px] text-muted-foreground mr-1">主图</span>
              {INDICATORS_TOP.map((ind) => (
                <button
                  key={ind}
                  onClick={() => toggleTopIndicator(ind)}
                  className={`px-2 py-0.5 rounded text-[11px] ${
                    showTopIndicators.includes(ind)
                      ? "bg-primary/20 text-primary font-medium"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {ind}
                </button>
              ))}
              <span className="w-px h-4 bg-border mx-1" />
              <span className="text-[10px] text-muted-foreground mr-1">副图</span>
              {INDICATORS_BOTTOM.map((ind) => (
                <button
                  key={ind}
                  onClick={() => setActiveBottomIndicator(ind)}
                  className={`px-2 py-0.5 rounded text-[11px] ${
                    activeBottomIndicator === ind
                      ? "bg-primary/20 text-primary font-medium"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {ind}
                </button>
              ))}
            </div>

            {/* ─── Bottom Function Tabs ─── */}
            <div className="flex items-center gap-3 px-3 h-8 bg-[#161a1e] border-t border-border shrink-0 text-[11px] overflow-x-auto">
              {["委单区", "自定义指标/回测/实盘", "AI 网格", "合约DCA", "组合下单", "AI分析"].map((label) => (
                <button
                  key={label}
                  onClick={() => setActiveBottomTab(label)}
                  className={`whitespace-nowrap ${
                    activeBottomTab === label
                      ? "text-foreground font-medium border-b border-primary pb-0.5"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

              {/* ─── Bottom Tab Content ─── */}
              <div className="min-h-[160px] bg-[#0b0e11] border-t border-border overflow-y-auto px-3 py-2 shrink-0">
                {activeBottomTab === "委单区" && (
                  <div className="text-[11px] text-muted-foreground">
                    {/* Error / not-logged-in banner */}
                    {(!user || accountError) && (
                      <div className="flex items-center justify-between py-2 px-2 mb-2 rounded bg-[#1e2329]">
                        <span className="text-[11px] text-muted-foreground">
                          {!user ? "请先登录以查看持仓和委托" : accountError}
                        </span>
                        {!user ? (
                          <button
                            onClick={() => window.location.href = "/login"}
                            className="px-2 py-0.5 text-[10px] bg-primary/20 text-primary rounded hover:bg-primary/30"
                          >
                            去登录
                          </button>
                        ) : accountError?.includes("API Key") || accountError?.includes("未绑定") ? (
                          <button
                            onClick={() => window.location.href = "/exchanges"}
                            className="px-2 py-0.5 text-[10px] bg-primary/20 text-primary rounded hover:bg-primary/30"
                          >
                            绑定API Key
                          </button>
                        ) : null}
                      </div>
                    )}
                  <div className="flex items-center gap-4 mb-2">
                    <button
                      onClick={() => setBottomSubTab("current")}
                      className={bottomSubTab === "current" ? "text-foreground font-medium" : "hover:text-foreground"}
                    >
                      当前委托 ({openOrders.length})
                    </button>
                    <button
                      onClick={() => { setBottomSubTab("history"); fetchOrderHistory(); }}
                      className={bottomSubTab === "history" ? "text-foreground font-medium" : "hover:text-foreground"}
                    >
                      历史委托
                    </button>
                      <button
                        onClick={() => setBottomSubTab("positions")}
                        className={bottomSubTab === "positions" ? "text-foreground font-medium" : "hover:text-foreground"}
                      >
                        当前持仓 ({positions.length})
                      </button>
                      {openOrders.length > 0 && bottomSubTab === "current" && (
                        <button
                          onClick={cancelAllOrders}
                          className="ml-auto text-loss hover:text-loss/80"
                        >
                          全部撤单
                        </button>
                      )}
                      {positions.length > 0 && bottomSubTab === "positions" && (
                        <button
                          onClick={closeAllPositions}
                          className="ml-auto text-loss hover:text-loss/80"
                        >
                          一键平仓
                        </button>
                      )}
                  </div>

                  {bottomSubTab === "current" && (
                    openOrders.length === 0 ? (
                      <div className="text-center py-3 text-muted-foreground">暂无委托</div>
                    ) : (
                      <div className="space-y-1">
                        <div className="grid grid-cols-7 gap-2 text-[10px] text-muted-foreground px-1">
                          <span>合约</span><span>方向</span><span>类型</span><span>价格</span><span>数量</span><span>已成交</span><span>操作</span>
                        </div>
                        {openOrders.map((o) => (
                          <div key={o.id} className="grid grid-cols-7 gap-2 text-[10px] px-1 py-0.5 hover:bg-secondary/50 rounded">
                            <span className="text-foreground truncate">{o.symbol}</span>
                            <span className={o.side === "buy" ? "text-profit" : "text-loss"}>{o.side === "buy" ? "买入" : "卖出"}</span>
                            <span>{o.type === "limit" ? "限价" : o.type === "market" ? "市价" : o.type}</span>
                              <span className="font-mono">{o.price > 0 ? fmtPrice(o.price) : "市价"}</span>
                            <span className="font-mono">{o.amount}</span>
                            <span className="font-mono">{o.filled}/{o.amount}</span>
                            <button onClick={() => cancelOrder(o.id)} className="text-loss hover:text-loss/80">撤单</button>
                          </div>
                        ))}
                      </div>
                    )
                  )}

                  {bottomSubTab === "history" && (
                    orderHistory.length === 0 ? (
                      <div className="text-center py-3 text-muted-foreground">暂无历史委托</div>
                    ) : (
                      <div className="space-y-1">
                        <div className="grid grid-cols-7 gap-2 text-[10px] text-muted-foreground px-1">
                          <span>合约</span><span>方向</span><span>类型</span><span>价格</span><span>成交价</span><span>数量</span><span>状态</span>
                        </div>
                        {orderHistory.map((o) => (
                          <div key={o.id} className="grid grid-cols-7 gap-2 text-[10px] px-1 py-0.5 hover:bg-secondary/50 rounded">
                            <span className="text-foreground truncate">{o.symbol}</span>
                            <span className={o.side === "buy" ? "text-profit" : "text-loss"}>{o.side === "buy" ? "买入" : "卖出"}</span>
                            <span>{o.type === "limit" ? "限价" : o.type === "market" ? "市价" : o.type}</span>
                              <span className="font-mono">{o.price > 0 ? fmtPrice(o.price) : "-"}</span>
                              <span className="font-mono">{o.avgPrice > 0 ? fmtPrice(o.avgPrice) : "-"}</span>
                            <span className="font-mono">{o.filled}/{o.amount}</span>
                            <span className={o.status === "filled" ? "text-profit" : o.status === "canceled" ? "text-muted-foreground" : "text-foreground"}>
                              {o.status === "filled" ? "已成交" : o.status === "canceled" ? "已撤销" : o.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )
                  )}

                  {bottomSubTab === "positions" && (
                    positions.length === 0 ? (
                      <div className="text-center py-3 text-muted-foreground">暂无持仓</div>
                    ) : (
                        <div className="space-y-1">
                          <div className="grid grid-cols-9 gap-2 text-[10px] text-muted-foreground px-1">
                            <span>合约</span><span>方向</span><span>数量</span><span>开仓价</span><span>标记价</span><span>未实现盈亏</span><span>杠杆</span><span>保证金</span><span>操作</span>
                          </div>
                          {positions.map((p, i) => (
                            <div key={i} className="grid grid-cols-9 gap-2 text-[10px] px-1 py-0.5 hover:bg-secondary/50 rounded">
                              <span className="text-foreground truncate">{p.symbol}</span>
                              <span className={p.side === "long" ? "text-profit" : "text-loss"}>{p.side === "long" ? "多" : "空"}</span>
                              <span className="font-mono">{p.size}</span>
                                <span className="font-mono">{fmtPrice(p.entryPrice)}</span>
                                <span className="font-mono">{fmtPrice(p.markPrice)}</span>
                              <span className={`font-mono ${p.unrealizedPnl >= 0 ? "text-profit" : "text-loss"}`}>
                                {p.unrealizedPnl >= 0 ? "+" : ""}{p.unrealizedPnl.toFixed(2)} ({p.unrealizedPnlPercent.toFixed(2)}%)
                              </span>
                              <span className="font-mono">{p.leverage}x</span>
                              <span className="font-mono">{p.margin.toFixed(2)}</span>
                              <button
                                onClick={() => closePosition(p)}
                                className="text-loss hover:text-loss/80 font-medium"
                              >
                                平仓
                              </button>
                            </div>
                          ))}
                      </div>
                    )
                  )}
                </div>
              )}
              {activeBottomTab === "自定义指标/回测/实盘" && (
                <div className="text-[11px] text-muted-foreground">
                  <div className="flex items-center gap-4 mb-2">
                    <span className="text-foreground font-medium">策略回测</span>
                    <span>实盘运行</span>
                    <span>指标编辑</span>
                  </div>
                  <div className="flex items-center gap-2 py-2">
                    <button
                        onClick={() => window.location.href = "/strategies?tab=backtest"}
                        className="px-3 py-1.5 bg-primary/20 text-primary rounded text-[11px] hover:bg-primary/30"
                      >
                        打开回测系统
                    </button>
                    <button
                      onClick={() => window.location.href = "/strategies"}
                      className="px-3 py-1.5 bg-secondary text-foreground rounded text-[11px] hover:bg-secondary/80"
                    >
                      管理策略
                    </button>
                  </div>
                </div>
              )}
              {activeBottomTab === "AI 网格" && (
                <div className="text-[11px] text-muted-foreground">
                  <div className="flex items-center gap-2 mb-2">
                    <BarChart3 size={14} className="text-primary" />
                    <span className="text-foreground font-medium">AI 智能网格</span>
                    <span className="text-[10px]">{currentTab.symbol}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="bg-[#1e2329] rounded p-2">
                      <div className="text-muted-foreground text-[10px]">网格上限</div>
                      <input value={gridUpper} onChange={(e) => setGridUpper(e.target.value)} className="w-full bg-transparent text-foreground font-mono text-[11px] outline-none mt-1" placeholder="0.00" />
                    </div>
                    <div className="bg-[#1e2329] rounded p-2">
                      <div className="text-muted-foreground text-[10px]">网格下限</div>
                      <input value={gridLower} onChange={(e) => setGridLower(e.target.value)} className="w-full bg-transparent text-foreground font-mono text-[11px] outline-none mt-1" placeholder="0.00" />
                    </div>
                    <div className="bg-[#1e2329] rounded p-2">
                      <div className="text-muted-foreground text-[10px]">网格数量</div>
                      <input value={gridCount} onChange={(e) => setGridCount(e.target.value)} className="w-full bg-transparent text-foreground font-mono text-[11px] outline-none mt-1" placeholder="10" />
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      const upper = parseFloat(gridUpper), lower = parseFloat(gridLower), count = parseInt(gridCount);
                      if (!upper || !lower || !count || upper <= lower || count < 2) { showToast("请正确填写网格参数"); return; }
                      showToast(`网格策略已提交: ${currentTab.symbol} [${lower}-${upper}] x${count} 格`);
                    }}
                    className="mt-2 px-3 py-1.5 bg-primary text-primary-foreground rounded text-[11px] hover:bg-primary/90"
                  >
                    启动网格
                  </button>
                </div>
              )}
              {activeBottomTab === "合约DCA" && (
                  <div className="text-[11px] text-muted-foreground">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-foreground font-medium">合约 DCA (定投策略)</span>
                        <span className="text-[10px]">{currentTab.symbol}</span>
                      </div>
                      <button onClick={async () => {
                        const token = localStorage.getItem("token");
                        if (!token) { showToast("请先登录"); return; }
                        try {
                          const res = await fetch("/api/dca", { headers: { Authorization: `Bearer ${token}` } });
                          const json = await res.json();
                          if (json.data?.length > 0) {
                            const plans = json.data.map((p: { symbol: string; total_amount: number; status: string; id: string }) =>
                              `${p.symbol}: $${p.total_amount} [${p.status}]`
                            ).join("\n");
                            showToast(`我的DCA计划:\n${plans}`);
                          } else { showToast("暂无DCA计划"); }
                        } catch { showToast("获取失败"); }
                      }} className="text-primary text-[10px]">查看我的DCA</button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="bg-[#1e2329] rounded p-2">
                        <div className="text-muted-foreground text-[10px]">每次买入</div>
                        <input value={dcaAmount} onChange={(e) => setDcaAmount(e.target.value)} className="w-full bg-transparent text-foreground font-mono text-[11px] outline-none mt-1" placeholder="100 USDT" />
                      </div>
                      <div className="bg-[#1e2329] rounded p-2">
                        <div className="text-muted-foreground text-[10px]">间隔</div>
                        <select value={dcaInterval} onChange={(e) => setDcaInterval(e.target.value)} className="w-full bg-transparent text-foreground text-[11px] outline-none mt-1">
                          <option>1小时</option><option>4小时</option><option>1天</option>
                        </select>
                      </div>
                      <div className="bg-[#1e2329] rounded p-2">
                        <div className="text-muted-foreground text-[10px]">止盈(%)</div>
                        <input value={dcaTakeProfit} onChange={(e) => setDcaTakeProfit(e.target.value)} className="w-full bg-transparent text-foreground font-mono text-[11px] outline-none mt-1" placeholder="10" />
                      </div>
                    </div>
                    <button
                      onClick={async () => {
                        const token = localStorage.getItem("token");
                        if (!token) { showToast("请先登录后再创建DCA计划"); return; }
                        const amt = parseFloat(dcaAmount);
                        if (!amt || amt <= 0) { showToast("请输入有效的买入金额"); return; }
                        const intervalMap: Record<string, number> = { "1小时": 1, "4小时": 4, "1天": 24 };
                        try {
                          const res = await fetch("/api/dca", {
                            method: "POST",
                            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                            body: JSON.stringify({
                              symbol: currentTab.symbol, side: "buy",
                              total_amount: amt * 10, interval_hours: intervalMap[dcaInterval] || 24,
                              num_orders: 10, leverage: leverageVal,
                            }),
                          });
                          const json = await res.json();
                          if (!res.ok) { showToast(json.error || "创建失败"); return; }
                          showToast(`DCA计划已创建: ${currentTab.symbol} 每${dcaInterval}买入 ${amt} USDT`);
                        } catch { showToast("创建失败，请检查网络"); }
                      }}
                      className="mt-2 px-3 py-1.5 bg-profit text-white rounded text-[11px] hover:bg-profit/90"
                    >
                      启动DCA
                    </button>
                  </div>
                )}
              {activeBottomTab === "组合下单" && (
                <div className="text-[11px] text-muted-foreground">
                  <div className="text-foreground font-medium mb-2">组合下单 (条件单 / 止盈止损)</div>
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => showToast("止盈止损单 — 请在下单面板设置止盈止损后下单")} className="bg-[#1e2329] rounded p-2 text-left hover:bg-[#252930]">
                      <div className="text-foreground text-[11px] font-medium">止盈止损单</div>
                      <div className="text-[10px] text-muted-foreground">设置止盈止损自动平仓</div>
                    </button>
                    <button onClick={() => showToast("计划委托 — 功能开发中，敬请期待")} className="bg-[#1e2329] rounded p-2 text-left hover:bg-[#252930]">
                      <div className="text-foreground text-[11px] font-medium">计划委托</div>
                      <div className="text-[10px] text-muted-foreground">达到触发价后自动下单</div>
                    </button>
                    <button onClick={() => showToast("追踪止损 — 功能开发中，敬请期待")} className="bg-[#1e2329] rounded p-2 text-left hover:bg-[#252930]">
                      <div className="text-foreground text-[11px] font-medium">追踪止损</div>
                      <div className="text-[10px] text-muted-foreground">价格回调自动止损</div>
                    </button>
                    <button onClick={() => showToast("冰山委托 — 功能开发中，敬请期待")} className="bg-[#1e2329] rounded p-2 text-left hover:bg-[#252930]">
                      <div className="text-foreground text-[11px] font-medium">冰山委托</div>
                      <div className="text-[10px] text-muted-foreground">大单拆分隐藏真实数量</div>
                    </button>
                  </div>
                </div>
              )}
              {activeBottomTab === "AI分析" && (
                <div className="text-[11px] text-muted-foreground">
                  <div className="text-foreground font-medium mb-2">AI 智能分析 — {currentTab.symbol}</div>
                  <div className="flex items-center gap-2 mb-2">
                    <button
                      onClick={() => runAiAnalysis("走势")}
                      disabled={aiAnalysisResult.loading}
                      className="px-3 py-1.5 bg-primary/20 text-primary rounded text-[11px] hover:bg-primary/30 disabled:opacity-50"
                    >
                      {aiAnalysisResult.loading && aiAnalysisResult.type === "走势" ? "分析中..." : "分析当前走势"}
                    </button>
                    <button
                      onClick={() => runAiAnalysis("多空")}
                      disabled={aiAnalysisResult.loading}
                      className="px-3 py-1.5 bg-secondary text-foreground rounded text-[11px] hover:bg-secondary/80 disabled:opacity-50"
                    >
                      {aiAnalysisResult.loading && aiAnalysisResult.type === "多空" ? "分析中..." : "多空情绪分析"}
                    </button>
                    <button
                      onClick={() => runAiAnalysis("支撑阻力")}
                      disabled={aiAnalysisResult.loading}
                      className="px-3 py-1.5 bg-secondary text-foreground rounded text-[11px] hover:bg-secondary/80 disabled:opacity-50"
                    >
                      {aiAnalysisResult.loading && aiAnalysisResult.type === "支撑阻力" ? "计算中..." : "支撑阻力位"}
                    </button>
                  </div>
                  {aiAnalysisResult.loading && (
                    <div className="flex items-center gap-2 py-3 text-muted-foreground">
                      <Loader2 size={14} className="animate-spin" /> 正在分析 {currentTab.symbol} 数据...
                    </div>
                  )}
                  {aiAnalysisResult.content && !aiAnalysisResult.loading && (
                    <div className="bg-[#1e2329] rounded p-3 text-[11px] text-foreground whitespace-pre-line leading-relaxed max-h-[200px] overflow-y-auto font-mono">
                      {aiAnalysisResult.content}
                    </div>
                  )}
                  {!aiAnalysisResult.content && !aiAnalysisResult.loading && (
                    <div className="text-center py-3 text-muted-foreground text-[10px]">点击上方按钮开始分析</div>
                  )}
                </div>
              )}
            </div>

              {/* ─── Status Bar ─── */}
              <div className="flex items-center gap-3 px-3 h-7 bg-[#0b0e11] border-t border-border shrink-0 text-[10px] overflow-x-auto">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-profit" />
                  <span className="text-profit">正常</span>
                </span>
                <span className="text-muted-foreground">
                  资金费率{" "}
                  <span className={fundingRate ? (fundingRate.rate >= 0 ? "text-profit" : "text-loss") : ""}>
                    {fundingRate ? `${(fundingRate.rate * 100).toFixed(4)}%` : "--"}
                  </span>
                  {fundingRate?.nextTime && (
                    <span className="text-muted-foreground/60 ml-1">
                      ({new Date(fundingRate.nextTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})
                    </span>
                  )}
                </span>
                <span className="text-muted-foreground">
                  持仓量{" "}
                  <span className="text-foreground font-mono">
                    {openInterest ? (openInterest.value >= 1e9 ? `${(openInterest.value / 1e9).toFixed(2)}B` : openInterest.value >= 1e6 ? `${(openInterest.value / 1e6).toFixed(2)}M` : openInterest.value.toLocaleString()) : "--"}
                  </span>
                </span>
              <div className="flex-1" />
              <span className="text-muted-foreground">SGT {new Date().toLocaleDateString()}</span>
            </div>
          </div>

          {/* ─── Right Panel ─── */}
          <div className="w-[300px] border-l border-border flex flex-col bg-[#161a1e] shrink-0 overflow-y-auto">
            {/* Contract name header */}
              <div className="flex items-center justify-between px-3 h-10 border-b border-border shrink-0">
                <span className="font-medium text-sm text-foreground">{currentTab.symbol}永续</span>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <span className="text-[11px]">{exchangeMeta.name}</span>
                    <ChevronDown size={12} />
                </div>
              </div>

              {/* ─── Orderbook / Recent Trades ─── */}
              <div className="border-b border-border shrink-0">
                <div className="flex items-center gap-3 px-3 h-7 text-[11px]">
                  <button
                    onClick={() => setRightDataTab("orderbook")}
                    className={rightDataTab === "orderbook" ? "text-foreground font-medium" : "text-muted-foreground hover:text-foreground"}
                  >
                    盘口
                  </button>
                  <button
                    onClick={() => setRightDataTab("trades")}
                    className={rightDataTab === "trades" ? "text-foreground font-medium" : "text-muted-foreground hover:text-foreground"}
                  >
                    最近成交
                  </button>
                </div>

                {rightDataTab === "orderbook" && (
                  <div className="px-2 pb-2">
                    {/* Header */}
                    <div className="grid grid-cols-3 gap-1 text-[9px] text-muted-foreground px-1 mb-0.5">
                      <span>价格(USDT)</span>
                      <span className="text-right">数量</span>
                      <span className="text-right">累计</span>
                    </div>
                    {/* Asks (reversed so lowest ask is at bottom) */}
                    <div className="space-y-0">
                      {(orderBookAsks.length > 0 ? [...orderBookAsks].reverse() : Array.from({ length: 10 }, () => null)).map((ask, i, arr) => {
                        const maxAmt = orderBookAsks.reduce((m, a) => Math.max(m, a.amount), 1);
                        const cumAmt = ask ? orderBookAsks.slice(0, arr.length - i).reduce((s, a) => s + a.amount, 0) : 0;
                        return (
                            <div key={`a${i}`} className="grid grid-cols-3 gap-1 text-[10px] px-1 py-[1px] relative cursor-pointer hover:bg-loss/5" onClick={() => ask && setPrice(fmtPrice(ask.price))}>
                              {ask && <div className="absolute right-0 top-0 bottom-0 bg-loss/10" style={{ width: `${(ask.amount / maxAmt) * 100}%` }} />}
                              <span className="text-loss font-mono relative z-10">{ask ? fmtPrice(ask.price) : "-"}</span>
                            <span className="text-right font-mono text-foreground/70 relative z-10">{ask ? ask.amount.toFixed(4) : "-"}</span>
                            <span className="text-right font-mono text-foreground/50 relative z-10">{ask ? cumAmt.toFixed(4) : "-"}</span>
                          </div>
                        );
                      })}
                    </div>
                      {/* Spread / mid price */}
                      <div className="flex items-center justify-between px-1 py-1 border-y border-border/50 my-0.5">
                        <span className="text-[12px] font-mono font-bold text-foreground">
                          {orderBookBids[0]?.price && orderBookAsks[orderBookAsks.length - 1]?.price
                            ? fmtPrice((orderBookBids[0].price + orderBookAsks[orderBookAsks.length - 1].price) / 2)
                            : fmtPrice(currentTab.price)}
                        </span>
                        <span className="text-[9px] text-muted-foreground">
                          {orderBookBids[0]?.price && orderBookAsks[orderBookAsks.length - 1]?.price
                            ? `差价 ${fmtPrice(orderBookAsks[orderBookAsks.length - 1].price - orderBookBids[0].price)}`
                            : ""}
                        </span>
                      </div>
                    {/* Bids */}
                    <div className="space-y-0">
                      {(orderBookBids.length > 0 ? orderBookBids.slice(0, 10) : Array.from({ length: 10 }, () => null)).map((bid, i) => {
                        const maxAmt = orderBookBids.reduce((m, b) => Math.max(m, b.amount), 1);
                        const cumAmt = bid ? orderBookBids.slice(0, i + 1).reduce((s, b) => s + b.amount, 0) : 0;
                        return (
                            <div key={`b${i}`} className="grid grid-cols-3 gap-1 text-[10px] px-1 py-[1px] relative cursor-pointer hover:bg-profit/5" onClick={() => bid && setPrice(fmtPrice(bid.price))}>
                              {bid && <div className="absolute right-0 top-0 bottom-0 bg-profit/10" style={{ width: `${(bid.amount / maxAmt) * 100}%` }} />}
                              <span className="text-profit font-mono relative z-10">{bid ? fmtPrice(bid.price) : "-"}</span>
                            <span className="text-right font-mono text-foreground/70 relative z-10">{bid ? bid.amount.toFixed(4) : "-"}</span>
                            <span className="text-right font-mono text-foreground/50 relative z-10">{bid ? cumAmt.toFixed(4) : "-"}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {rightDataTab === "trades" && (
                  <div className="px-2 pb-2">
                    <div className="grid grid-cols-3 gap-1 text-[9px] text-muted-foreground px-1 mb-0.5">
                      <span>价格(USDT)</span>
                      <span className="text-right">数量</span>
                      <span className="text-right">时间</span>
                    </div>
                    <div className="max-h-[340px] overflow-y-auto space-y-0">
                      {recentTrades.length === 0 ? (
                        <div className="text-center py-4 text-muted-foreground text-[10px]">加载中...</div>
                      ) : (
                        recentTrades.map((t, i) => (
                          <div key={t.id || i} className="grid grid-cols-3 gap-1 text-[10px] px-1 py-[1px] hover:bg-secondary/30">
                              <span className={`font-mono ${t.side === "buy" ? "text-profit" : "text-loss"}`}>{fmtPrice(t.price)}</span>
                            <span className="text-right font-mono text-foreground/70">{t.amount.toFixed(4)}</span>
                            <span className="text-right font-mono text-foreground/50">
                              {new Date(t.timestamp).toLocaleTimeString("zh-CN", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

            {/* Tab: 下单 / 抢新开盘 (仅手动交易) */}
            <div className="flex items-center gap-4 px-3 h-9 border-b border-border shrink-0 text-[12px]">
              {([
                { key: "order" as const, label: "下单" },
                { key: "ipo" as const, label: "抢新开盘" },
              ]).map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setRightPanelTab(tab.key)}
                  className={`${
                    rightPanelTab === tab.key
                      ? "text-foreground font-medium border-b-2 border-primary pb-0.5"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* ─── IPO Panel ─── */}
            {rightPanelTab === "ipo" && (
              <div className="flex-1 flex items-center justify-center text-muted-foreground text-[12px]">
                暂无新币开盘信息
              </div>
            )}

              {/* ─── Order Panel ─── */}
              {rightPanelTab === "order" && (
                <>
                  {/* No API Key Banner */}
                  {user && accountError && !accountInfo && (
                    <div className="mx-3 mt-2 mb-1 p-2.5 rounded-lg bg-yellow-500/10 border border-yellow-500/20 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-yellow-400/90">未绑定 API Key，下单功能不可用</span>
                      <a href="/exchanges" className="text-[10px] px-2 py-1 rounded bg-yellow-500/15 text-yellow-400 hover:bg-yellow-500/25 shrink-0">去绑定</a>
                    </div>
                  )}
                  {/* Position mode / Leverage / Direction */}
                <div className="flex items-center gap-2 px-3 py-2 border-b border-border shrink-0">
                    <button onClick={() => setShowMarginModal(true)} className="flex items-center gap-1 px-2 py-1 bg-secondary rounded text-[11px] text-foreground hover:bg-secondary/80">
                      {positionMode === "cross" ? "全仓" : "逐仓"} <ChevronDown size={10} />
                    </button>
                    <button onClick={() => { setPendingLeverage(leverageVal); setShowLeverageModal(true); }} className="flex items-center gap-1 px-2 py-1 bg-secondary rounded text-[11px] text-primary font-bold hover:bg-secondary/80">
                      {leverageVal}X
                    </button>
                    <button onClick={() => setShowDirectionModal(!showDirectionModal)} className="relative flex items-center gap-1 px-2 py-1 bg-secondary rounded text-[11px] text-foreground hover:bg-secondary/80">
                      {direction} <ChevronDown size={10} />
                      {showDirectionModal && (
                        <div className="absolute top-full left-0 mt-1 bg-[#1e2329] border border-border rounded shadow-lg z-50 min-w-[80px]">
                          {["双向", "单向"].map((d) => (
                            <button key={d} onClick={(e) => { e.stopPropagation(); setDirection(d); setShowDirectionModal(false); }} className={`block w-full text-left px-3 py-1.5 text-[11px] hover:bg-secondary/50 ${direction === d ? "text-primary" : "text-foreground"}`}>
                              {d}
                            </button>
                          ))}
                        </div>
                      )}
                    </button>
                  </div>

                {/* Available balance */}
                <div className="flex items-center justify-between px-3 py-1.5 text-[11px] border-b border-border shrink-0">
                  <span className="text-muted-foreground">可用(USDT)</span>
                    <span className="text-foreground font-mono flex items-center gap-1">
                      {accountInfo ? accountInfo.availableBalance.toFixed(2) : (user ? (accountError ? "未绑定" : "加载中...") : "未登录")} <Eye size={10} className="text-muted-foreground" />
                  </span>
                </div>

                {/* Open / Close */}
                <div className="flex shrink-0">
                  <button
                    onClick={() => setOrderMode("open")}
                    className={`flex-1 py-2.5 text-sm font-medium ${
                      orderMode === "open" ? "bg-profit text-white" : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    开仓
                  </button>
                  <button
                    onClick={() => setOrderMode("close")}
                    className={`flex-1 py-2.5 text-sm font-medium ${
                      orderMode === "close" ? "bg-[#2b3139] text-foreground" : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    平仓
                  </button>
                </div>

                {/* Price */}
                <div className="flex items-center gap-3 px-3 py-2 border-b border-border shrink-0">
                  <label className="text-[11px] text-muted-foreground">价格</label>
                  <input
                    type="text"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="flex-1 h-7 px-2 bg-secondary rounded border border-border text-xs font-mono text-foreground text-right"
                  />
                  <span className="text-[11px] text-muted-foreground">USDT</span>
                </div>

                <div className="flex items-center gap-1 px-3 py-1.5 shrink-0">
                  {PRICE_TYPES.map((pt) => (
                    <button
                      key={pt}
                      onClick={() => setPriceType(pt)}
                      className={`px-2 py-0.5 rounded text-[10px] ${
                        priceType === pt ? "bg-primary/20 text-primary" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {pt}
                    </button>
                  ))}
                </div>

                {/* Quantity */}
                <div className="px-3 py-2 border-b border-border space-y-2 shrink-0">
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] text-muted-foreground flex items-center gap-1">
                      数量 <Lock size={10} />
                    </label>
                    <div className="flex-1 flex items-center h-7 bg-secondary rounded border border-border">
                      <input
                        type="text"
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        placeholder="0"
                        className="flex-1 h-full px-2 bg-transparent text-xs font-mono text-foreground text-right"
                      />
                    </div>
                    <button
                      onClick={() => setQuantityUnit((u) => u === "USDT" ? "张" : "USDT")}
                      className="flex items-center gap-0.5 px-2 py-1 bg-secondary rounded text-[11px] text-primary cursor-pointer"
                    >
                      {quantityUnit} <ChevronDown size={10} />
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    {PERCENT_OPTIONS.map((pct) => (
                      <button
                        key={pct}
                        onClick={() => handlePercentClick(pct)}
                        className="flex-1 py-1 rounded bg-secondary text-[10px] text-muted-foreground hover:text-foreground text-center"
                      >
                        {pct}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Signal order */}
                <div className="flex items-center justify-between px-3 py-2 border-b border-border shrink-0">
                  <label className="flex items-center gap-1.5 text-[11px]">
                    <input type="checkbox" checked={signalOrder} onChange={(e) => setSignalOrder(e.target.checked)} className="w-3.5 h-3.5 accent-primary" />
                    <span className="text-muted-foreground">信号触发下单</span>
                  </label>
                      <button className="text-[11px] text-primary flex items-center gap-1" onClick={() => {
                        showToast("信号下单已启用: 当策略产生买卖信号时将自动下单。在策略面板选择策略并激活即可。");
                      }}>
                      <Settings size={10} /> 信号管理
                    </button>
                </div>

                {/* Buy/Sell */}
                <div className="flex gap-2 px-3 py-2 shrink-0">
                  <button
                    onClick={() => placeOrder("buy")}
                    disabled={orderSubmitting}
                    className="flex-1 py-2.5 rounded text-sm font-medium bg-profit hover:bg-profit/90 text-white flex items-center justify-center gap-1 disabled:opacity-50"
                  >
                    {orderSubmitting ? <Loader2 size={14} className="animate-spin" /> : <ArrowUp size={14} />}
                    {orderMode === "open" ? "买入(开多)" : "买入(平空)"}
                  </button>
                  <button
                    onClick={() => placeOrder("sell")}
                    disabled={orderSubmitting}
                    className="flex-1 py-2.5 rounded text-sm font-medium bg-loss hover:bg-loss/90 text-white flex items-center justify-center gap-1 disabled:opacity-50"
                  >
                    {orderSubmitting ? <Loader2 size={14} className="animate-spin" /> : <ArrowDown size={14} />}
                    {orderMode === "open" ? "卖出(开空)" : "卖出(平多)"}
                  </button>
                </div>

                {/* Order feedback */}
                {orderError && (
                  <div className="px-3 py-1.5 shrink-0">
                    <div className="text-[11px] text-loss bg-loss/10 rounded px-2 py-1">{orderError}</div>
                  </div>
                )}
                {orderSuccess && (
                  <div className="px-3 py-1.5 shrink-0">
                    <div className="text-[11px] text-profit bg-profit/10 rounded px-2 py-1">{orderSuccess}</div>
                  </div>
                )}

                {/* Checkboxes */}
                <div className="px-3 py-2 space-y-1.5 shrink-0">
                  <label className="flex items-center gap-1.5 text-[11px]">
                    <input type="checkbox" checked={makerOnly} onChange={(e) => setMakerOnly(e.target.checked)} className="w-3.5 h-3.5 accent-primary" />
                    <span className="text-muted-foreground">只做Maker (Post Only)</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px]">
                    <input type="checkbox" checked={priceNotify} onChange={(e) => setPriceNotify(e.target.checked)} className="w-3.5 h-3.5 accent-primary" />
                    <span className="text-muted-foreground">到达委托价通知</span>
                  </label>
                </div>

                {/* Account */}
                <div className="mt-auto border-t border-border px-3 py-3 space-y-2 shrink-0">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-foreground font-medium">账户</span>
                    <button className="text-primary">盈亏分析</button>
                  </div>
                  <div className="space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">类型</span>
                      <span className="text-foreground">USDT{positionMode === "cross" ? "全仓" : "逐仓"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">维持保证金率</span>
                      <span className="text-foreground font-mono">{accountInfo?.marginRatio != null ? `${accountInfo.marginRatio.toFixed(2)}%` : (positions.length > 0 ? `${positions.length} 仓位` : "无仓位")}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">账户总权益</span>
                      <span className="text-foreground font-mono">{accountInfo ? accountInfo.totalEquity.toFixed(2) : "0.00"} USDT</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">未实现盈亏</span>
                      <span className={`font-mono ${(accountInfo?.unrealizedPnl ?? positions.reduce((s, p) => s + p.unrealizedPnl, 0)) >= 0 ? "text-profit" : "text-loss"}`}>
                        {(accountInfo?.unrealizedPnl ?? positions.reduce((s, p) => s + p.unrealizedPnl, 0)).toFixed(2)} USDT
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* ═══ Add Contract Modal ═══ */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setShowAddModal(false)}>
            <div className="bg-card rounded-lg w-96 p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-medium">添加合约</h3>
                <button onClick={() => setShowAddModal(false)} className="text-muted-foreground hover:text-foreground">
                  <X size={16} />
                </button>
              </div>
              <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="搜索合约名称，如 BTC、ETH、PEPE..."
                  className="w-full h-9 pl-9 pr-3 rounded bg-secondary border border-border text-xs text-foreground"
                  autoFocus
                />
                {searching && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-muted-foreground" />}
              </div>
              <div className="max-h-72 overflow-y-auto space-y-0.5">
                {searchText.length === 0 && (
                  <div className="text-center py-8 text-muted-foreground text-[11px]">
                    输入关键词搜索合约
                  </div>
                )}
                {searchText.length > 0 && !searching && searchResults.length === 0 && (
                  <div className="text-center py-8 text-muted-foreground text-[11px]">
                    未找到匹配的合约
                  </div>
                )}
                {searchResults.map((s) => {
                  const exists = tabs.some((t) => t.symbol === s.symbol);
                  return (
                    <button
                      key={s.symbol}
                      onClick={() => addTab(s.symbol)}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded hover:bg-secondary text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-foreground font-medium">{s.symbol}</span>
                        <span className="text-[10px] text-muted-foreground">永续</span>
                      </div>
                      {exists ? (
                        <span className="text-[10px] text-muted-foreground">已添加</span>
                      ) : (
                        <span className="text-[10px] text-primary">+ 添加</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
        {/* ─── Leverage Modal ─── */}
        {showLeverageModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60" onClick={() => setShowLeverageModal(false)}>
            <div className="bg-[#1e2329] rounded-lg w-[320px] p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-medium text-foreground">调整杠杆</span>
                <button onClick={() => setShowLeverageModal(false)} className="text-muted-foreground hover:text-foreground"><X size={16} /></button>
              </div>
              <div className="text-[11px] text-muted-foreground mb-3">{currentTab.symbol}永续</div>
              <div className="flex items-center gap-3 mb-4">
                <button onClick={() => setPendingLeverage(Math.max(1, pendingLeverage - 1))} className="w-8 h-8 flex items-center justify-center bg-secondary rounded text-foreground hover:bg-secondary/80"><Minus size={14} /></button>
                <input
                  type="number"
                  min={1}
                  max={125}
                  value={pendingLeverage}
                  onChange={(e) => setPendingLeverage(Math.min(125, Math.max(1, parseInt(e.target.value) || 1)))}
                  className="flex-1 h-8 px-3 bg-secondary rounded border border-border text-center text-sm font-mono font-bold text-primary"
                />
                <button onClick={() => setPendingLeverage(Math.min(125, pendingLeverage + 1))} className="w-8 h-8 flex items-center justify-center bg-secondary rounded text-foreground hover:bg-secondary/80"><Plus size={14} /></button>
              </div>
              <input
                type="range"
                min={1}
                max={125}
                value={pendingLeverage}
                onChange={(e) => setPendingLeverage(parseInt(e.target.value))}
                className="w-full mb-3 accent-primary"
              />
              <div className="flex justify-between text-[10px] text-muted-foreground mb-4">
                {[1, 5, 10, 20, 50, 75, 100, 125].map((v) => (
                  <button key={v} onClick={() => setPendingLeverage(v)} className={`hover:text-primary ${pendingLeverage === v ? "text-primary font-bold" : ""}`}>{v}x</button>
                ))}
              </div>
              <div className="text-[10px] text-muted-foreground mb-4">
                最大可开仓位将随杠杆变化。请注意控制风险。
              </div>
              <button
                onClick={handleSetLeverage}
                disabled={leverageSaving}
                className="w-full py-2 rounded bg-primary text-white text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
              >
                {leverageSaving ? "设置中..." : `确认 ${pendingLeverage}X`}
              </button>
            </div>
          </div>
        )}

        {/* ─── Margin Mode Modal ─── */}
        {showMarginModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60" onClick={() => setShowMarginModal(false)}>
            <div className="bg-[#1e2329] rounded-lg w-[300px] p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-medium text-foreground">保证金模式</span>
                <button onClick={() => setShowMarginModal(false)} className="text-muted-foreground hover:text-foreground"><X size={16} /></button>
              </div>
              <div className="text-[11px] text-muted-foreground mb-4">{currentTab.symbol}永续</div>
              <div className="space-y-2 mb-4">
                <button
                  onClick={() => handleSetMarginMode("cross")}
                  disabled={marginSaving}
                  className={`w-full flex items-start gap-3 p-3 rounded border text-left ${positionMode === "cross" ? "border-primary bg-primary/10" : "border-border hover:border-primary/50"}`}
                >
                  <div>
                    <div className={`text-[12px] font-medium ${positionMode === "cross" ? "text-primary" : "text-foreground"}`}>全仓模式</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">所有仓位共享账户全部可用余额作为保证金</div>
                  </div>
                </button>
                <button
                  onClick={() => handleSetMarginMode("isolated")}
                  disabled={marginSaving}
                  className={`w-full flex items-start gap-3 p-3 rounded border text-left ${positionMode === "isolated" ? "border-primary bg-primary/10" : "border-border hover:border-primary/50"}`}
                >
                  <div>
                    <div className={`text-[12px] font-medium ${positionMode === "isolated" ? "text-primary" : "text-foreground"}`}>逐仓模式</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">每个仓位使用独立的保证金，亏损不超过该仓位保证金</div>
                  </div>
                </button>
              </div>
              {marginSaving && <div className="text-center text-[11px] text-muted-foreground">切换中...</div>}
            </div>
          </div>
          )}

          {/* ─── Toast ─── */}
          {toastMsg && (
            <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[200] px-4 py-2 rounded-lg bg-[#1e2329] border border-border shadow-xl text-[12px] text-foreground animate-in fade-in slide-in-from-bottom-2 duration-200">
              {toastMsg}
            </div>
          )}

        </AppLayout>
  );
}
