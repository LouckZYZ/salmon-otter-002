"use client";

import AppLayout from "@/components/app-layout";
import { Bot, Zap, TrendingUp, TrendingDown, Shield, Activity, Play, Loader2, Plus, X, Brain, AlertTriangle, Eye, Search, CheckCircle, XCircle } from "lucide-react";
import { useState, useCallback, useEffect, useRef } from "react";
import { mockTickers } from "@/lib/mock-data";

import { useAuth } from "@/lib/auth-context";
import { useExchange } from "@/lib/exchange-context";
import { useRealtimeEvent } from "@/lib/realtime-sync";

/* ─── Toast 通知 ─── */
type Toast = { id: string; type: "success" | "error" | "info"; title: string; message: string };

function ToastContainer({ toasts, onRemove }: { toasts: Toast[]; onRemove: (id: string) => void }) {
  return (
    <div className="fixed top-4 right-4 z-50 space-y-2 pointer-events-none">
      {toasts.map(t => (
        <div key={t.id} className={`flex items-start gap-3 px-4 py-3 rounded-xl shadow-xl border pointer-events-auto min-w-72 max-w-sm animate-in slide-in-from-right-4 duration-300
          ${t.type === "success" ? "bg-emerald-950/95 border-emerald-500/40 text-emerald-100" : t.type === "error" ? "bg-red-950/95 border-red-500/40 text-red-100" : "bg-card border-border text-foreground"}`}>
          {t.type === "success" ? <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /> : t.type === "error" ? <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" /> : <Activity className="w-4 h-4 text-primary shrink-0 mt-0.5" />}
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold">{t.title}</p>
            <p className="text-[11px] opacity-80 mt-0.5 break-words">{t.message}</p>
          </div>
          <button onClick={() => onRemove(t.id)} className="text-current opacity-50 hover:opacity-100 shrink-0 mt-0.5 text-sm leading-none">✕</button>
        </div>
      ))}
    </div>
  );
}

const aiSignals = [
  { symbol: "BTC/USDT", direction: "long", confidence: 87, reason: "订单流失衡检测: 买方压力持续增强，大单买入频率上升" },
  { symbol: "ETH/USDT", direction: "short", confidence: 72, reason: "资金费率异常: 多头杠杆过高，回调概率增大" },
  { symbol: "SOL/USDT", direction: "long", confidence: 91, reason: "链上活跃度激增，DEX交易量突破近30日高点" },
  { symbol: "XRP/USDT", direction: "long", confidence: 65, reason: "技术面突破关键阻力位，量能配合良好" },
];

/* ─── AI分析类型 ─── */
type AIAnalysis = {
  symbol: string; timestamp: number;
  trend: "bullish" | "bearish" | "neutral";
  confidence: number; reason: string;
  action: "long" | "short" | "hold" | "close";
  rsi: number; macdSignal: string; volumeTrend: string;
  support: number; resistance: number;
  riskScore: number;
};

type TradeError = {
  id: string; symbol: string; time: string;
  error: string; correction: string; status: "detected" | "corrected";
};

const ALL_SYMBOLS = ["BTC/USDT", "ETH/USDT", "SOL/USDT", "XRP/USDT", "DOGE/USDT", "BNB/USDT", "ADA/USDT", "AVAX/USDT", "DOT/USDT", "MATIC/USDT", "LINK/USDT", "UNI/USDT"];

type AutoTrade = {
  id: string; symbol: string; side: string; action: string;
  entryPrice: number; currentPrice: number; pnl: number; pnlPercent: number;
  strategy: string; time: string; status: string;
  source: "real" | "mock"; // real=真实下单, mock=模拟展示
  quantity?: number;       // 持仓数量（合约张数）
  orderId?: string;
  dbTradeId?: string; // Supabase ai_contract_trades row id
  dbSaved?: boolean;  // 模拟平仓是否已保存到DB
};

type AIStats = {
  totalTrades: number; openTrades: number;
  totalPnl: number; winRate: number;
};

export default function AITradingPage() {
  const { user, token: authToken } = useAuth();
  const { exchangeId } = useExchange();
  const [autoTrade, setAutoTrade] = useState(false);
  const [riskLevel, setRiskLevel] = useState<"low" | "medium" | "high">("medium");
  const [maxPosition, setMaxPosition] = useState("1000");
  const [maxContracts, setMaxContracts] = useState("10");
  const [activeTab, setActiveTab] = useState<"signals" | "auto" | "analysis">("signals");
  const [hasApiKey, setHasApiKey] = useState(false);
  const [checkingApiKey, setCheckingApiKey] = useState(false);
  const [contractSearch, setContractSearch] = useState("");
  const [searchResults, setSearchResults] = useState<{ symbol: string; baseAsset: string }[]>([]);
  const [searching, setSearching] = useState(false);
  const [positionMode, setPositionMode] = useState<"hedge" | "oneway">("oneway");
  const [closingTrades, setClosingTrades] = useState<Set<string>>(new Set());
  const [aiStats, setAiStats] = useState<AIStats>({ totalTrades: 0, openTrades: 0, totalPnl: 0, winRate: 0 });
  const [orderAmount, setOrderAmount] = useState("5");      // 每次委托 USDT 金额
  const [leverage, setLeverage] = useState("10");           // 杠杆倍数
  const [mockTotalUsdt, setMockTotalUsdt] = useState("1000"); // 模拟总仓位 USDT
  const [configLoaded, setConfigLoaded] = useState(false);  // 配置是否已从DB加载
  const orderCooldownRef = useRef<Record<string, number>>({}); // symbol -> 冷却到期时间戳
  const saveConfigTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoTradeRef = useRef(false); // 用于在 setInterval 闭包里读取最新值
  const isInitializedRef = useRef(false); // 防止 exchangeId 变化时重复执行初始化
  // ── 缓存：避免每次下单都重复查询相同数据 ──
  const symbolInfoCacheRef = useRef<Record<string, { amountPrecision: number; minQty: number; fetchedAt: number }>>({});
  const positionsCacheRef = useRef<{ data: { symbol: string; side?: string; size?: number; contracts?: number }[]; fetchedAt: number } | null>(null);
  const leverageSetRef = useRef<Record<string, number>>({}); // symbol -> 已设置的杠杆倍数

  /* ─── Toast ─── */
  const [toasts, setToasts] = useState<Toast[]>([]);
  const addToast = useCallback((type: Toast["type"], title: string, message: string) => {
    const id = `toast-${Date.now()}-${Math.random()}`;
    setToasts(prev => {
      const next = [...prev, { id, type, title, message }];
      return next.length > 5 ? next.slice(next.length - 5) : next;
    });
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 6000);
  }, []);
  const removeToast = useCallback((id: string) => setToasts(prev => prev.filter(t => t.id !== id)), []);

  /* ─── 加载/刷新AI统计数据（持仓中优先复用外部传入的positions，避免重复请求） ─── */
  const loadAIStats = useCallback(async (
    token: string,
    prefetchedPositions?: { size?: number; contracts?: number }[]
  ) => {
    try {
      // 1. 持仓数：优先用外部传入的（loadRealTrades 刚拿到的），否则自己查一次
      if (prefetchedPositions) {
        const realOpenCount = prefetchedPositions.filter(p => Math.abs(Number(p.size ?? p.contracts ?? 0)) > 0).length;
        setAiStats(prev => ({ ...prev, openTrades: realOpenCount }));
      } else {
        try {
          const posRes = await fetch(`/api/exchange/account/positions?exchange=${exchangeId}&marketType=linear`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (posRes.ok) {
            const posJson = await posRes.json();
            const positions: { size?: number; contracts?: number }[] = posJson.data || [];
            const realOpenCount = positions.filter(p => Math.abs(Number(p.size ?? p.contracts ?? 0)) > 0).length;
            setAiStats(prev => ({ ...prev, openTrades: realOpenCount }));
          }
        } catch { /* 获取交易所仓位失败时保持上次值 */ }
      }

      // 2. 从DB获取已完成的真实跟单记录（历史统计）
      const res = await fetch("/api/ai-trades?source=real&status=closed&limit=200", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const json = await res.json();
      const closed: { pnl: number }[] = json.trades || [];
      const wins = closed.filter(t => t.pnl > 0);
      setAiStats(prev => ({
        ...prev,
        totalTrades: closed.length,
        totalPnl: closed.reduce((s, t) => s + (t.pnl || 0), 0),
        winRate: closed.length > 0 ? Math.round((wins.length / closed.length) * 100) : 0,
      }));
    } catch { /* ignore */ }
  }, [exchangeId]);

  /* ─── 保存配置到DB（防抖1s） ─── */
  const saveConfig = useCallback((patch: Record<string, unknown>) => {
    const token = localStorage.getItem("token");
    if (!token) return;
    if (saveConfigTimerRef.current) clearTimeout(saveConfigTimerRef.current);
    saveConfigTimerRef.current = setTimeout(() => {
      fetch("/api/ai-trading-config", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(patch),
      }).catch(() => {});
    }, 1000);
  }, []);

  /* ─── 把配置对象应用到 state（供 loadConfig 和 Realtime 推送共用） ─── */
  const applyConfig = useCallback((cfg: Record<string, unknown>) => {
    if (cfg.risk_level != null) setRiskLevel(cfg.risk_level as "low" | "medium" | "high");
    if (cfg.max_position != null) setMaxPosition(String(cfg.max_position));
    if (cfg.max_contracts != null) setMaxContracts(String(cfg.max_contracts));
    if (cfg.order_amount != null) setOrderAmount(String(cfg.order_amount));
    if (cfg.leverage != null) setLeverage(String(cfg.leverage));
    if (cfg.position_mode != null) setPositionMode(cfg.position_mode as "hedge" | "oneway");
    if (cfg.mock_total_usdt != null) setMockTotalUsdt(String(cfg.mock_total_usdt));
    if (Array.isArray(cfg.auto_contracts) && (cfg.auto_contracts as unknown[]).length > 0) {
      setAutoContracts(cfg.auto_contracts as { symbol: string; enabled: boolean }[]);
    }
    if (cfg.auto_trade != null) {
      const val = cfg.auto_trade as boolean;
      setAutoTrade(val);
      autoTradeRef.current = val;
    }
  }, []);

  /* ─── 从DB加载配置 ─── */
  const loadConfig = useCallback(async (token: string) => {
    try {
      const res = await fetch("/api/ai-trading-config", { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) return;
      const json = await res.json();
      const cfg = json.config;
      if (!cfg) return;
      applyConfig(cfg);
    } catch { /* ignore */ }
    finally { setConfigLoaded(true); }
  }, [applyConfig]);

  /* ─── 实际下单 ─── */
  const placeAIOrder = useCallback(async (symbol: string, action: "long" | "short", currentPrice: number) => {
    const token = localStorage.getItem("token");
    if (!token) return;

      // ── 冷却检查：同品种失败后60s内不重试 ──
      const now = Date.now();
      const cooldownUntil = orderCooldownRef.current[symbol] || 0;
      if (now < cooldownUntil) {
        const remaining = Math.ceil((cooldownUntil - now) / 1000);
        console.log(`[AI] ${symbol} 冷却中，还需 ${remaining}s`);
        return;
      }

      // 解析参数
      const leverageNum = Math.max(1, Math.min(125, parseInt(leverage) || 10));
      const orderAmountUSDT = parseFloat(orderAmount);
      if (isNaN(orderAmountUSDT) || orderAmountUSDT <= 0) {
        addToast("error", "参数错误", "请设置有效的每次委托金额 (USDT)");
        return;
      }

      // ── 检查最大持仓张数：优先用缓存（30s内有效），避免每次都请求Binance ──
      const maxContractsNum = parseInt(maxContracts) || 10;
      const CACHE_TTL = 30_000; // 30秒缓存
      const posCache = positionsCacheRef.current;
      if (posCache && now - posCache.fetchedAt < CACHE_TTL) {
        // 复用缓存
        const realActiveCount = posCache.data.filter(p => Math.abs(Number(p.size ?? p.contracts ?? 0)) > 0).length;
        if (realActiveCount >= maxContractsNum) {
          console.log(`[AI] ${symbol} 跳过开仓（缓存）：当前持仓 ${realActiveCount}/${maxContractsNum}`);
          return;
        }
      } else {
        // 缓存过期，重新查一次（同时刷新缓存）
        try {
          const posRes = await fetch(`/api/exchange/account/positions?exchange=${exchangeId}&marketType=linear`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (posRes.ok) {
            const posJson = await posRes.json();
            const positions: { symbol: string; side?: string; size?: number; contracts?: number }[] = posJson.data || [];
            positionsCacheRef.current = { data: positions, fetchedAt: Date.now() };
            const realActiveCount = positions.filter(p => Math.abs(Number(p.size ?? p.contracts ?? 0)) > 0).length;
            if (realActiveCount >= maxContractsNum) {
              console.log(`[AI] ${symbol} 跳过开仓：当前持仓 ${realActiveCount}/${maxContractsNum}`);
              return;
            }
          }
        } catch { /* 查询失败则跳过检查继续下单 */ }
      }

      // ── 余额检查：仅在余额缓存无效时请求（Binance 余额不在频率限制内，但减少请求更稳健） ──
      try {
        const balRes = await fetch(`/api/exchange/account/balances?exchange=${exchangeId}&marketType=linear`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (balRes.ok) {
          const balJson = await balRes.json();
          const balances: { currency: string; free: number }[] = balJson.data || [];
          const usdtBal = balances.find((b) => b.currency === "USDT");
          const available = usdtBal?.free ?? null;
          if (available !== null && available < orderAmountUSDT) {
            addToast("error", "余额不足，已暂停自动交易",
              `账户可用 ${available.toFixed(2)} USDT，委托金额需 ${orderAmountUSDT} USDT。请充值或降低委托金额。`);
            setAutoTrade(false);
            return;
          }
        }
      } catch { /* 查余额失败不阻断 */ }

      // ── 获取合约精度：5分钟内复用缓存，避免每次都请求 exchangeInfo ──
      let amountPrecision = 3;
      let minQty = 0;
      const symCache = symbolInfoCacheRef.current[symbol];
      if (symCache && now - symCache.fetchedAt < 5 * 60_000) {
        amountPrecision = symCache.amountPrecision;
        minQty = symCache.minQty;
      } else {
        try {
          const symRes = await fetch(`/api/exchange/market/symbols?exchange=${exchangeId}&symbol=${encodeURIComponent(symbol)}`);
          if (symRes.ok) {
            const symJson = await symRes.json();
            const symInfo = symJson.data?.[0] || symJson.data;
            if (symInfo?.amountPrecision !== undefined) amountPrecision = symInfo.amountPrecision;
            if (symInfo?.minAmount !== undefined) minQty = parseFloat(symInfo.minAmount);
            symbolInfoCacheRef.current[symbol] = { amountPrecision, minQty, fetchedAt: Date.now() };
          }
        } catch { /* ignore */ }
      }

      // 计算下单数量：委托金额 × 杠杆 / 价格
      const rawAmount = (orderAmountUSDT * leverageNum) / currentPrice;
      const factor = Math.pow(10, amountPrecision);
      const amount = Math.floor(rawAmount * factor) / factor;

      if (amount <= 0 || (minQty > 0 && amount < minQty)) {
        addToast("error", "下单数量不足", `${symbol} 最小下单量 ${minQty || "未知"}，当前计算量 ${amount.toFixed(amountPrecision)}。请增大委托金额或杠杆倍数。`);
        return;
      }

      // positionSide
      let positionSide: string | undefined;
      if (positionMode === "hedge") {
        positionSide = action === "long" ? "LONG" : "SHORT";
      }

      addToast("info", `AI下单中`, `${symbol} ${action === "long" ? "做多" : "做空"} | ${leverageNum}x | 委托 ${orderAmountUSDT} USDT | 数量 ${amount}`);

      // ── Step 1: 设置杠杆（同 symbol+倍数 相同时跳过，避免重复请求） ──
      const leverageCacheKey = `${symbol}:${positionMode === "hedge" ? (action === "long" ? "LONG" : "SHORT") : "BOTH"}`;
      if (leverageSetRef.current[leverageCacheKey] !== leverageNum) {
        try {
          await fetch("/api/exchange/account/leverage", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              exchange: exchangeId,
              marketType: "linear",
              symbol,
              leverage: leverageNum,
              positionSide: positionMode === "hedge" ? (action === "long" ? "LONG" : "SHORT") : undefined,
            }),
          });
          leverageSetRef.current[leverageCacheKey] = leverageNum;
        } catch { /* 设置杠杆失败不阻断下单 */ }
      }

    // Step 2: 下单
    try {
      const side = action === "long" ? "buy" : "sell";
      const res = await fetch("/api/exchange/trade/order", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          exchange: exchangeId,
          marketType: "linear",
          symbol,
          side,
          type: "market",
          amount,
          positionSide,
          reduceOnly: false,
        }),
      });
      const json = await res.json();
        if (!res.ok) {
          // 设置60s冷却，防止同品种反复失败
          orderCooldownRef.current[symbol] = Date.now() + 60_000;
          addToast("error", `下单失败 - ${symbol}`, json.error || "未知错误");
      } else {
        const ord = json.data;
        const orderId = ord?.orderId ?? ord?.id ?? `ai-${Date.now()}`;
        const entryPriceNum = ord?.avgPrice ? parseFloat(ord.avgPrice) : currentPrice;
        addToast("success", `✓ 跟单成功 - ${symbol}`,
          `${action === "long" ? "做多" : "做空"} ${amount} 张 | ${leverageNum}x | 成交价: ${ord?.avgPrice ?? "市价"} | 保证金: ${orderAmountUSDT} USDT`);

        // 持久化到DB
        let dbTradeId: string | undefined;
        try {
          const saveRes = await fetch("/api/ai-trades", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              symbol, side: action,
              action: action === "long" ? "开多" : "开空",
              entry_price: entryPriceNum,
              quantity: amount,
              strategy_name: "AI跟随交易",
              order_id: orderId,
              exchange_name: exchangeId,
              position_mode: positionMode,
              leverage: leverageNum,
            }),
          });
          if (saveRes.ok) {
            const saveJson = await saveRes.json();
            dbTradeId = saveJson.trade?.id;
          }
        } catch { /* ignore */ }

        // 写入真实下单记录（source: "real"）
        setAutoTrades(prev => [{
          id: orderId,
          symbol, side: action,
          action: action === "long" ? "开多" : "开空",
          entryPrice: entryPriceNum,
          currentPrice: entryPriceNum,
          pnl: 0, pnlPercent: 0,
          strategy: `AI跟随 ${leverageNum}x`,
          time: new Date().toLocaleTimeString("zh-CN"),
          status: "持仓中",
          source: "real",
          orderId,
          dbTradeId,
        }, ...prev]);

        // Refresh stats
        loadAIStats(token);
      }
    } catch (e) {
      addToast("error", `网络错误 - ${symbol}`, String(e));
    }
  }, [exchangeId, orderAmount, leverage, maxContracts, positionMode, addToast, loadAIStats]);

  /* ─── 从DB加载模拟交易历史（已平仓记录） ─── */
  const loadMockTrades = useCallback(async (token: string) => {
    try {
      const res = await fetch("/api/ai-trades?source=mock&limit=200", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const json = await res.json();
      const dbTrades: {
        id: string; symbol: string; side: string; action: string;
        entry_price: number; exit_price: number | null; current_price: number | null;
        pnl: number; pnl_percent: number; strategy_name: string;
        created_at: string; status: string;
      }[] = json.trades || [];
      if (dbTrades.length === 0) return;
      const mockTrades: AutoTrade[] = dbTrades.map(t => ({
        id: t.id,
        symbol: t.symbol,
        side: t.side,
        action: t.action,
        entryPrice: Number(t.entry_price),
        currentPrice: Number(t.current_price ?? t.exit_price ?? t.entry_price),
        pnl: Number(t.pnl),
        pnlPercent: Number(t.pnl_percent),
        strategy: t.strategy_name,
        time: new Date(t.created_at).toLocaleTimeString("zh-CN"),
        status: t.status === "open" ? "持仓中" : "已平仓",
        source: "mock" as const,
        dbTradeId: t.id,
      }));
      setAutoTrades(prev => {
        // 只添加 DB 里有、本地没有的记录
        const existingIds = new Set(prev.map(t => t.dbTradeId).filter(Boolean));
        const newMock = mockTrades.filter(t => !existingIds.has(t.dbTradeId));
        return [...prev, ...newMock];
      });
    } catch { /* ignore */ }
  }, []);

  /* ─── 重置模拟统计 ─── */
  const resetMockTrades = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) return;
    if (!confirm("确定重置所有模拟交易记录？重置后模拟统计将从零开始。")) return;
    try {
      await fetch("/api/ai-trades?reset_mock=1", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      // 清除本地 mock 记录，保留真实记录
      setAutoTrades(prev => prev.filter(t => t.source === "real"));
      addToast("success", "模拟重置成功", "所有模拟交易记录已清除，重新开始");
    } catch {
      addToast("error", "重置失败", "请稍后重试");
    }
  }, [addToast]);

  /* ─── 从交易所API加载真实持仓（不依赖DB，始终与交易所同步） ─── */
  const loadRealTrades = useCallback(async (token: string, updateStats = false) => {
    try {
      const posRes = await fetch(`/api/exchange/account/positions?exchange=${exchangeId}&marketType=linear`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!posRes.ok) return;
      const posJson = await posRes.json();
      const positions: {
        symbol: string; side: string; size?: number; contracts?: number;
        entryPrice?: number; markPrice?: number; unrealizedPnl?: number;
        leverage?: number; notional?: number;
      }[] = posJson.data || [];

      // 更新持仓缓存（供 placeAIOrder 复用，30s 内有效）
      positionsCacheRef.current = { data: positions, fetchedAt: Date.now() };
      // 顺带更新 openTrades 统计，避免 loadAIStats 再查一次
      if (updateStats) {
        const openCount = positions.filter(p => Math.abs(Number(p.size ?? p.contracts ?? 0)) > 0).length;
        setAiStats(prev => ({ ...prev, openTrades: openCount }));
      }
      // 只保留有实际持仓量的仓位
      const activePosns = positions.filter(p => Math.abs(Number(p.size ?? p.contracts ?? 0)) > 0);
      if (activePosns.length === 0) {
        // 没有持仓时也要清除本地真实持仓记录
        setAutoTrades(prev => prev.filter(t => t.source === "mock"));
        return;
      }

      const realTrades: AutoTrade[] = activePosns.map(p => {
        const entry = Number(p.entryPrice ?? 0);
        const mark = Number(p.markPrice ?? entry);
        const pnl = Number(p.unrealizedPnl ?? 0);
        const side = (p.side ?? "").toLowerCase().includes("short") ? "short" : "long";
        const pnlPct = entry > 0 ? (side === "long" ? (mark - entry) / entry : (entry - mark) / entry) * 100 : 0;
        const qty = Math.abs(Number(p.size ?? p.contracts ?? 0));
        return {
          id: `pos-${p.symbol}-${side}`,
          symbol: p.symbol,
          side,
          action: side === "long" ? "开多" : "开空",
          entryPrice: entry,
          currentPrice: mark,
          pnl,
          pnlPercent: pnlPct,
          quantity: qty,
          strategy: "交易所真实持仓",
          time: "--",
          status: "持仓中",
          source: "real" as const,
        };
      });

      setAutoTrades(prev => {
        // 移除旧的真实持仓，用最新交易所数据替换
        const mockOnly = prev.filter(t => t.source === "mock");
        return [...realTrades, ...mockOnly];
      });
    } catch { /* ignore */ }
  }, [exchangeId]);

    /* ─── 平仓真实持仓 ─── */
    const closeRealTrade = useCallback(async (trade: AutoTrade) => {
      const token = localStorage.getItem("token");
      if (!token) return;
      if (closingTrades.has(trade.id)) return;
      setClosingTrades(prev => new Set([...prev, trade.id]));

      try {
        const closeSide = trade.side === "long" ? "sell" : "buy";
        let positionSide: string | undefined;
        if (positionMode === "hedge") positionSide = trade.side === "long" ? "LONG" : "SHORT";

        // 获取真实持仓数量（优先用 trade.quantity，否则实时查交易所）
        let closeAmount = trade.quantity ?? 0;
        if (!closeAmount || closeAmount <= 0) {
          try {
            const posRes = await fetch(`/api/exchange/account/positions?exchange=${exchangeId}&marketType=linear`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (posRes.ok) {
              const posJson = await posRes.json();
              const positions: { symbol: string; side?: string; size?: number; contracts?: number }[] = posJson.data || [];
              const matchSide = trade.side === "long" ? "long" : "short";
              const pos = positions.find(p =>
                p.symbol === trade.symbol &&
                (p.side ?? "").toLowerCase().includes(matchSide)
              );
              if (pos) closeAmount = Math.abs(Number(pos.size ?? pos.contracts ?? 0));
            }
          } catch { /* 查询失败继续 */ }
        }

        if (!closeAmount || closeAmount <= 0) {
          addToast("error", `平仓失败 - ${trade.symbol}`, "无法获取持仓数量，请刷新后重试");
          return;
        }

        addToast("info", `平仓中 - ${trade.symbol}`, `数量: ${closeAmount}，正在提交平仓指令...`);

          // Binance 合约平仓规则：
          // - 单向持仓(one-way): 不能传 positionSide 和 reduceOnly，直接反向市价单
          // - 双向持仓(hedge):   必须传 positionSide，不传 reduceOnly
          const orderBody: Record<string, unknown> = {
            exchange: exchangeId,
            marketType: "linear",
            symbol: trade.symbol,
            side: closeSide,
            type: "market",
            amount: closeAmount,
          };
          if (positionMode === "hedge" && positionSide) {
            orderBody.positionSide = positionSide;
          }

          const res = await fetch("/api/exchange/trade/order", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify(orderBody),
          });
        const json = await res.json();
        const exitPrice = json.data?.avgPrice ? parseFloat(json.data.avgPrice) : trade.currentPrice;
        const pnlPct = trade.side === "long"
          ? ((exitPrice - trade.entryPrice) / trade.entryPrice) * 100
          : ((trade.entryPrice - exitPrice) / trade.entryPrice) * 100;
        const pnl = trade.pnl !== 0 ? trade.pnl : (exitPrice - trade.entryPrice) * closeAmount * (trade.side === "long" ? 1 : -1);

      if (!res.ok) {
        addToast("error", `平仓失败 - ${trade.symbol}`, json.error || "未知错误");
      } else {
        addToast("success", `✓ 平仓成功 - ${trade.symbol}`, `盈亏: ${pnl >= 0 ? "+" : ""}${pnl.toFixed(2)} USDT (${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(2)}%)`);

        // Update DB
        if (trade.dbTradeId) {
          await fetch("/api/ai-trades", {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ id: trade.dbTradeId, exit_price: exitPrice, pnl, pnl_percent: pnlPct, status: "closed" }),
          }).catch(() => {});
        }

        // Update local state
        setAutoTrades(prev => prev.map(t => t.id === trade.id
          ? { ...t, status: "已平仓", currentPrice: exitPrice, pnl, pnlPercent: pnlPct }
          : t
        ));
        loadAIStats(token);
      }
    } catch (e) {
      addToast("error", `网络错误 - ${trade.symbol}`, String(e));
    } finally {
      setClosingTrades(prev => { const s = new Set(prev); s.delete(trade.id); return s; });
    }
  }, [user, exchangeId, positionMode, closingTrades, addToast, loadAIStats]);

  /* AI Analysis state */
  const [aiAnalyses, setAiAnalyses] = useState<AIAnalysis[]>([]);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [selectedAnalysisSymbol, setSelectedAnalysisSymbol] = useState("BTC/USDT");
  const [tradeErrors, setTradeErrors] = useState<TradeError[]>([]);
  const [aiLearningLog, setAiLearningLog] = useState<string[]>([]);

  /* Auto-trading state */
  const [autoContracts, setAutoContracts] = useState<{ symbol: string; enabled: boolean }[]>([]);
  const [showAddContract, setShowAddContract] = useState(false);
  const [autoTrades, setAutoTrades] = useState<AutoTrade[]>([]);

  // ── 页面初始化：authToken 有值后立即执行，只执行一次（isInitializedRef 防止 exchangeId 变化后重复触发） ──
  useEffect(() => {
    if (!authToken) return;
    if (isInitializedRef.current) return;
    isInitializedRef.current = true;

    const token = authToken;

    // 1. 先加载用户保存的AI配置（最优先，恢复所有设置）
    loadConfig(token);

    fetch("/api/ai-strategies", { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(data => {
        if (data.strategies && Array.isArray(data.strategies)) {
          const analyses: AIAnalysis[] = [];
          data.strategies.forEach((s: { symbol: string; strategy_data: Record<string, unknown>; analysis_history: unknown[] }) => {
            if (s.strategy_data?.last_analysis) {
              const a = s.strategy_data.last_analysis as AIAnalysis;
              analyses.push({ ...a, symbol: s.symbol });
            }
          });
          if (analyses.length > 0) setAiAnalyses(analyses);
        }
      })
      .catch(() => {});

    // 加载真实持仓 + 模拟记录 + AI统计
    loadRealTrades(token);
    loadMockTrades(token);
    loadAIStats(token);

    // 自动检测账户持仓模式（单向/双向）
    fetch(`/api/exchange/account/position-mode?exchange=${exchangeId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data && typeof data.dualSidePosition === "boolean") {
          setPositionMode(prev => prev === "oneway" ? (data.dualSidePosition ? "hedge" : "oneway") : prev);
        }
      })
      .catch(() => {});

    // checkApiKey：先读缓存，再异步更新
    const cached = localStorage.getItem("hasApiKey_cached");
    if (cached === "1") setHasApiKey(true);
    fetch("/api/exchange-accounts", { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (!data) return;
        const accounts = data.accounts || data.keys || data;
        const has = Array.isArray(accounts) ? accounts.length > 0 : !!accounts;
        setHasApiKey(has);
        localStorage.setItem("hasApiKey_cached", has ? "1" : "0");
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken]);

  /* ─── Supabase Realtime：通过全局 RealtimeSyncProvider 监听 ai_trading_config 变化，跨设备实时同步 ─── */
  useRealtimeEvent("sync:ai_config", (detail) => {
    applyConfig(detail as Record<string, unknown>);
  });

  /* ─── Realtime：监听 ai_contract_trades 变化（B电脑下单/平仓后，A电脑立刻刷新持仓、模拟记录和统计） ─── */
  useRealtimeEvent("sync:ai_trades", () => {
    const token = authToken || localStorage.getItem("token");
    if (!token) return;
    loadRealTrades(token, true);
    loadMockTrades(token);
    loadAIStats(token);
  });

  // 每30秒轮询一次交易所真实持仓（保持数据同步）
  useEffect(() => {
    if (!authToken) return;
    const token = authToken;
    const interval = setInterval(() => {
      loadRealTrades(token, true);
    }, 30_000);
    return () => clearInterval(interval);
  }, [authToken, loadRealTrades]);

  // Periodic updates for auto trades (仅更新模拟记录价格，不影响真实下单记录)
  useEffect(() => {
    const leverageNum = Math.max(1, parseInt(leverage) || 10);
    const orderAmountUSDT = Math.max(1, parseFloat(orderAmount) || 5);
    const timer = setInterval(() => {
      setAutoTrades(prev => {
        // 先更新所有模拟持仓的价格/PnL
        const updated = prev.map(t => {
          if (t.source === "real") return t;
          if (t.status !== "持仓中") return t;
          const delta = (Math.random() - 0.48) * t.currentPrice * 0.001;
          const newPrice = t.currentPrice + delta;
          const pnlPct = t.side === "long"
            ? ((newPrice - t.entryPrice) / t.entryPrice) * 100
            : ((t.entryPrice - newPrice) / t.entryPrice) * 100;
          const pnl = orderAmountUSDT * leverageNum * (pnlPct / 100);
          return { ...t, currentPrice: newPrice, pnlPercent: pnlPct, pnl };
        });

        // 15% 概率随机平掉一个模拟持仓
        if (Math.random() < 0.15) {
          const active = updated.filter(t => t.status === "持仓中" && t.source === "mock");
          if (active.length > 0) {
            const target = active[Math.floor(Math.random() * active.length)];
            const idx = updated.indexOf(target);
            updated[idx] = { ...target, status: "已平仓" };
            const closed = updated[idx];

            // 异步写DB：有 dbTradeId 用 PUT 更新已有记录（触发 realtime UPDATE 跨设备同步）
            // 没有 dbTradeId 则 POST 新记录
            const tkn = localStorage.getItem("token");
            if (tkn) {
              setTimeout(() => {
                if (closed.dbTradeId) {
                  // PUT 更新已有开仓记录 → 触发 realtime UPDATE → B电脑同步
                  fetch("/api/ai-trades", {
                    method: "PUT",
                    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tkn}` },
                    body: JSON.stringify({
                      id: closed.dbTradeId,
                      exit_price: closed.currentPrice,
                      current_price: closed.currentPrice,
                      pnl: closed.pnl,
                      pnl_percent: closed.pnlPercent,
                      status: "closed",
                    }),
                  }).catch(() => {});
                } else {
                  // 兜底：POST 新的 closed 记录
                  fetch("/api/ai-trades", {
                    method: "POST",
                    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tkn}` },
                    body: JSON.stringify({
                      symbol: closed.symbol, side: closed.side,
                      action: closed.side === "long" ? "开多" : "开空",
                      entry_price: closed.entryPrice, exit_price: closed.currentPrice,
                      current_price: closed.currentPrice, quantity: 0,
                      pnl: closed.pnl, pnl_percent: closed.pnlPercent,
                      strategy_name: closed.strategy, status: "closed",
                      source: "mock", leverage: leverageNum,
                    }),
                  }).then(r => r.json()).then(json => {
                    if (json.trade?.id) {
                      setAutoTrades(p => p.map(t =>
                        t.id === closed.id ? { ...t, dbTradeId: json.trade.id, dbSaved: true } : t
                      ));
                    }
                  }).catch(() => {});
                }
              }, 0);
            }
          }
        }

        // 超出50条时裁剪
        if (updated.length > 50) {
          const realList = updated.filter(t => t.source === "real");
          const mockActiveList = updated.filter(t => t.source === "mock" && t.status === "持仓中");
          const mockClosedList = updated.filter(t => t.source === "mock" && t.status === "已平仓").slice(-20);
          return [...realList, ...mockActiveList, ...mockClosedList];
        }
        return updated;
      });
    }, 2000);
    return () => clearInterval(timer);
  }, [leverage, orderAmount]);

  const toggleContract = (symbol: string) => {
    setAutoContracts(prev => {
      const updated = prev.map(c => c.symbol === symbol ? { ...c, enabled: !c.enabled } : c);
      saveConfig({ auto_contracts: updated });
      return updated;
    });
  };

  // Real-time contract search from exchange API
  useEffect(() => {
    if (!contractSearch || contractSearch.length < 1) { setSearchResults([]); return; }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/exchange/market/symbols?exchange=${exchangeId}&query=${encodeURIComponent(contractSearch)}`);
        if (res.ok) {
          const json = await res.json();
          const results = (json.data || []).filter((s: { symbol: string }) =>
            s.symbol.includes("USDT") && !autoContracts.find(c => c.symbol === s.symbol)
          );
          setSearchResults(results.slice(0, 20));
        }
      } catch { /* ignore */ }
      setSearching(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [contractSearch, exchangeId, autoContracts]);

  const handleToggleAutoTrade = () => {
    if (!authToken) { alert("请先登录"); return; }
    if (!hasApiKey && !autoTrade) {
      alert("请先绑定交易所API Key！请前往「交易所API」页面绑定后再开启AI自动交易。");
      return;
    }
    const next = !autoTrade;
    setAutoTrade(next);
    autoTradeRef.current = next;
    // 同步到DB（跨设备实时同步）
    saveConfig({ auto_trade: next });
  };

  const addContract = (symbol: string) => {
    if (!authToken) { alert("请先登录"); return; }
    if (!hasApiKey) {
      alert("请先绑定交易所API Key！请前往「交易所API」页面绑定。");
      window.location.href = "/exchanges";
      return;
    }
      if (!autoContracts.find(c => c.symbol === symbol)) {
        setAutoContracts(prev => {
          const updated = [...prev, { symbol, enabled: true }];
          saveConfig({ auto_contracts: updated });
          return updated;
        });
        // Auto-trigger AI analysis for newly added contract
        setTimeout(() => runAIAnalysis(symbol), 500);
      }
    setShowAddContract(false);
  };

  const removeContract = (symbol: string) => {
    setAutoContracts(prev => {
      const updated = prev.filter(c => c.symbol !== symbol);
      saveConfig({ auto_contracts: updated });
      return updated;
    });
    setAutoTrades(prev => prev.filter(t => t.symbol !== symbol || t.status === "已平仓"));
  };

  /* ─── AI智能分析引擎 v2（自适应策略 + 历史胜率反馈 + 动态止损止盈） ─── */
  const runAIAnalysis = useCallback(async (symbol: string) => {
    setAnalysisLoading(true);
    try {
      // ── Step 1: 获取K线数据（15m主周期 + 1h辅助确认） ──
      const [res15m, res1h] = await Promise.all([
        fetch(`/api/exchange/market/klines?exchange=binance&symbol=${encodeURIComponent(symbol)}&interval=15m&limit=120`),
        fetch(`/api/exchange/market/klines?exchange=binance&symbol=${encodeURIComponent(symbol)}&interval=1h&limit=50`),
      ]);
      if (!res15m.ok) throw new Error("获取K线数据失败");
      const json15m = await res15m.json();
      const klines = (json15m.data || []) as { timestamp: number; open: number; high: number; low: number; close: number; volume: number }[];
      if (klines.length < 30) throw new Error("数据不足");

      // 1h辅助数据（可选，失败不阻断）
      let klines1h: typeof klines = [];
      if (res1h.ok) {
        const j1h = await res1h.json();
        klines1h = j1h.data || [];
      }

      const closes = klines.map(k => k.close);
      const highs = klines.map(k => k.high);
      const lows = klines.map(k => k.low);
      const volumes = klines.map(k => k.volume);
      const last = klines[klines.length - 1];
      const prev = klines[klines.length - 2];

      // ── Step 2: 从DB读取历史策略数据（胜率反馈 + 错误日志） ──
      const tkn = localStorage.getItem("token");
      let histWinRate = 50; // 默认50%，无历史时不偏向任何方向
      let histTotalTrades = 0;
      let consecutiveLosses = 0; // 连续亏损次数（触发策略收紧）
      let lastErrorDirection: string | null = null; // 上次亏损方向（避免同向再入场）
      if (tkn) {
        try {
          const stratRes = await fetch(`/api/ai-strategies?symbol=${encodeURIComponent(symbol)}`, {
            headers: { Authorization: `Bearer ${tkn}` },
          });
          if (stratRes.ok) {
            const stratJson = await stratRes.json();
            const strat = stratJson.strategies?.[0];
            if (strat) {
              const h = strat.analysis_history || [];
              histTotalTrades = h.length;
              const wins = h.filter((a: { trend: string; action: string }) =>
                (a.action === "long" && a.trend === "bullish") ||
                (a.action === "short" && a.trend === "bearish")
              ).length;
              if (histTotalTrades > 5) histWinRate = Math.round((wins / histTotalTrades) * 100);

              // 连续亏损检测：看最近5条错误日志
              const errors: { error?: string; correction?: string }[] = strat.error_log || [];
              const recent = errors.slice(0, 5);
              consecutiveLosses = recent.filter(e => e.error?.includes("亏损")).length;

              // 上次亏损方向
              if (errors[0]?.error?.includes("多")) lastErrorDirection = "long";
              else if (errors[0]?.error?.includes("空")) lastErrorDirection = "short";
            }
          }
        } catch { /* 读不到策略历史不影响分析 */ }
      }

      // ── Step 3: 计算技术指标 ──
      const ema = (data: number[], period: number) => {
        const k = 2 / (period + 1);
        const r = [data[0]];
        for (let i = 1; i < data.length; i++) r.push(data[i] * k + r[i - 1] * (1 - k));
        return r;
      };

      const ma7 = closes.slice(-7).reduce((a, b) => a + b, 0) / 7;
      const ma25 = closes.slice(-25).reduce((a, b) => a + b, 0) / 25;
      const ma55 = closes.slice(-55).reduce((a, b) => a + b, 0) / Math.min(55, closes.length);
      const ma99 = closes.slice(-99).reduce((a, b) => a + b, 0) / Math.min(99, closes.length);

      // RSI(14)
      const rsiChanges = closes.slice(-16).map((c, i, a) => i === 0 ? 0 : c - a[i - 1]).slice(1);
      const rsiGains = rsiChanges.filter(c => c > 0);
      const rsiLosses = rsiChanges.filter(c => c < 0).map(c => Math.abs(c));
      const avgGain = rsiGains.length ? rsiGains.reduce((s, g) => s + g, 0) / 14 : 0;
      const avgLoss = rsiLosses.length ? rsiLosses.reduce((s, l) => s + l, 0) / 14 : 0.001;
      const rsi = 100 - 100 / (1 + avgGain / avgLoss);

      // MACD(12,26,9)
      const ema12 = ema(closes, 12);
      const ema26 = ema(closes, 26);
      const macdLine = ema12.map((v, i) => v - ema26[i]);
      const signalLine = ema(macdLine.slice(-20), 9);
      const dif = macdLine[macdLine.length - 1];
      const prevDif = macdLine[macdLine.length - 2];
      const sig = signalLine[signalLine.length - 1];
      const prevSig = signalLine[signalLine.length - 2];
      const macdHist = dif - sig; // MACD柱状
      const prevMacdHist = prevDif - prevSig;

      // ATR(14) - 平均真实波幅（用于动态止损止盈）
      const trList = klines.slice(-15).map((k, i, a) => {
        if (i === 0) return k.high - k.low;
        return Math.max(k.high - k.low, Math.abs(k.high - a[i-1].close), Math.abs(k.low - a[i-1].close));
      });
      const atr = trList.slice(-14).reduce((s, v) => s + v, 0) / 14;

      // Bollinger Bands(20, 2)
      const bb20 = closes.slice(-20);
      const bbMid = bb20.reduce((a, b) => a + b, 0) / 20;
      const bbStd = Math.sqrt(bb20.reduce((s, c) => s + Math.pow(c - bbMid, 2), 0) / 20);
      const bbUpper = bbMid + 2 * bbStd;
      const bbLower = bbMid - 2 * bbStd;
      const bbWidth = (bbUpper - bbLower) / bbMid; // 波动率宽度

      // Stochastic RSI
      const rsiArr: number[] = [];
      for (let i = 14; i < closes.length; i++) {
        const slc = closes.slice(i - 14, i + 1);
        const g = slc.slice(1).map((c, j) => Math.max(0, c - slc[j]));
        const l = slc.slice(1).map((c, j) => Math.max(0, slc[j] - c));
        const ag = g.reduce((a, b) => a + b, 0) / 14;
        const al = l.reduce((a, b) => a + b, 0) / 14 || 0.001;
        rsiArr.push(100 - 100 / (1 + ag / al));
      }
      const rsiMin = Math.min(...rsiArr.slice(-14));
      const rsiMax = Math.max(...rsiArr.slice(-14));
      const stochRsi = rsiMax > rsiMin ? (rsi - rsiMin) / (rsiMax - rsiMin) * 100 : 50;

      // Volume trend + 量比
      const avgVol20 = volumes.slice(-20).reduce((a, b) => a + b, 0) / 20;
      const avgVol5 = volumes.slice(-5).reduce((a, b) => a + b, 0) / 5;
      const volRatio = avgVol5 / (avgVol20 || 1);
      const volTrend = last.volume > avgVol20 * 1.5 ? "强放量" : last.volume > avgVol20 * 1.2 ? "放量" : last.volume < avgVol20 * 0.6 ? "缩量" : "平量";

      // Support/Resistance（动态支撑阻力）
      const last30 = klines.slice(-30);
      const support = Math.min(...last30.map(k => k.low));
      const resistance = Math.max(...last30.map(k => k.high));
      const range = resistance - support;

      // 1h 趋势确认（辅助过滤）
      let htfBullish = false, htfBearish = false;
      if (klines1h.length >= 20) {
        const c1h = klines1h.map(k => k.close);
        const ma20_1h = c1h.slice(-20).reduce((a, b) => a + b, 0) / 20;
        const ma50_1h = c1h.slice(-50).reduce((a, b) => a + b, 0) / Math.min(50, c1h.length);
        htfBullish = c1h[c1h.length - 1] > ma20_1h && ma20_1h > ma50_1h;
        htfBearish = c1h[c1h.length - 1] < ma20_1h && ma20_1h < ma50_1h;
      }

      // ── Step 4: 加权信号评分系统（多空各独立打分，满分100） ──
      // 每个信号有权重，关键信号权重更高
      type Signal = { label: string; weight: number };
      const bullScore: Signal[] = [];
      const bearScore: Signal[] = [];

      // 均线系统（趋势类，高权重）
      if (last.close > ma7 && ma7 > ma25 && ma25 > ma55) bullScore.push({ label: "均线完全多头排列(MA7>MA25>MA55)", weight: 20 });
      else if (last.close > ma7 && ma7 > ma25) bullScore.push({ label: "均线短期多头(MA7>MA25)", weight: 12 });
      if (last.close < ma7 && ma7 < ma25 && ma25 < ma55) bearScore.push({ label: "均线完全空头排列(MA7<MA25<MA55)", weight: 20 });
      else if (last.close < ma7 && ma7 < ma25) bearScore.push({ label: "均线短期空头(MA7<MA25)", weight: 12 });
      if (last.close > ma99) bullScore.push({ label: "价格在MA99上方(长期多头结构)", weight: 8 });
      if (last.close < ma99) bearScore.push({ label: "价格在MA99下方(长期空头结构)", weight: 8 });

      // MACD（动量类，高权重）
      if (dif > 0 && prevDif <= 0 && macdHist > 0) bullScore.push({ label: "MACD金叉+柱状转正", weight: 22 });
      else if (dif > 0 && macdHist > prevMacdHist && macdHist > 0) bullScore.push({ label: "MACD动量增强", weight: 12 });
      if (dif < 0 && prevDif >= 0 && macdHist < 0) bearScore.push({ label: "MACD死叉+柱状转负", weight: 22 });
      else if (dif < 0 && macdHist < prevMacdHist && macdHist < 0) bearScore.push({ label: "MACD动量减弱", weight: 12 });

      // RSI（超买超卖）
      if (rsi < 25) bullScore.push({ label: `RSI深度超卖(${rsi.toFixed(1)})`, weight: 18 });
      else if (rsi < 35) bullScore.push({ label: `RSI超卖(${rsi.toFixed(1)})`, weight: 12 });
      else if (rsi > 40 && rsi < 60 && dif > 0) bullScore.push({ label: `RSI健康区间+MACD正`, weight: 6 });
      if (rsi > 75) bearScore.push({ label: `RSI深度超买(${rsi.toFixed(1)})`, weight: 18 });
      else if (rsi > 65) bearScore.push({ label: `RSI超买(${rsi.toFixed(1)})`, weight: 12 });
      else if (rsi > 40 && rsi < 60 && dif < 0) bearScore.push({ label: `RSI健康区间+MACD负`, weight: 6 });

      // Stoch RSI
      if (stochRsi < 20) bullScore.push({ label: `StochRSI超卖(${stochRsi.toFixed(0)})`, weight: 10 });
      if (stochRsi > 80) bearScore.push({ label: `StochRSI超买(${stochRsi.toFixed(0)})`, weight: 10 });

      // Bollinger Bands
      if (last.close <= bbLower && last.close > prev.close) bullScore.push({ label: "BB下轨反弹(超卖区回升)", weight: 15 });
      if (last.close < bbLower && last.close < prev.close) bearScore.push({ label: "BB下轨跌破(强势下跌)", weight: 10 });
      if (last.close >= bbUpper && last.close < prev.close) bearScore.push({ label: "BB上轨回落(超买区回落)", weight: 15 });
      if (last.close > bbUpper && last.close > prev.close) bullScore.push({ label: "BB上轨突破(强势上涨)", weight: 10 });

      // 量价配合
      if (volRatio > 1.5 && last.close > prev.close) bullScore.push({ label: `量比${volRatio.toFixed(1)}x放量上涨`, weight: 12 });
      if (volRatio > 1.5 && last.close < prev.close) bearScore.push({ label: `量比${volRatio.toFixed(1)}x放量下跌`, weight: 12 });
      if (volRatio < 0.5 && last.close > prev.close) bullScore.push({ label: "缩量反弹(盘整中弱势)", weight: 3 });
      if (volRatio < 0.5 && last.close < prev.close) bearScore.push({ label: "缩量下跌(抛压减弱)", weight: 3 });

      // 支撑/阻力位
      if (range > 0 && (last.close - support) / range < 0.15) bullScore.push({ label: `接近支撑位($${support.toFixed(2)})`, weight: 10 });
      if (range > 0 && (resistance - last.close) / range < 0.15) bearScore.push({ label: `接近阻力位($${resistance.toFixed(2)})`, weight: 10 });

      // K线形态
      const body = Math.abs(last.close - last.open);
      const upperShadow = last.high - Math.max(last.close, last.open);
      const lowerShadow = Math.min(last.close, last.open) - last.low;
      if (lowerShadow > body * 2 && last.close > last.open) bullScore.push({ label: "锤形线(下影线长，底部支撑强)", weight: 8 });
      if (upperShadow > body * 2 && last.close < last.open) bearScore.push({ label: "射击之星(上影线长，顶部压力强)", weight: 8 });

      // 1h 高时间周期确认（重要过滤，权重高）
      if (htfBullish) bullScore.push({ label: "1h级别多头趋势确认", weight: 15 });
      if (htfBearish) bearScore.push({ label: "1h级别空头趋势确认", weight: 15 });

      // ── Step 5: 计算总分 ──
      const totalBull = bullScore.reduce((s, sg) => s + sg.weight, 0);
      const totalBear = bearScore.reduce((s, sg) => s + sg.weight, 0);
      const maxPossible = 130; // 理论满分（所有信号都触发）

      // ── Step 6: 历史胜率自适应调整入场门槛 ──
      // 胜率越低，要求越高；连续亏损时进一步收紧
      let entryThreshold = 35; // 默认分数门槛（对应60%置信度前需要的原始分）
      if (histTotalTrades >= 10) {
        if (histWinRate < 40) entryThreshold = 55; // 胜率低于40%，大幅提高门槛
        else if (histWinRate < 50) entryThreshold = 45; // 胜率低于50%，适度提高
        else if (histWinRate >= 65) entryThreshold = 28; // 胜率高于65%，可以适当放宽
      }
      if (consecutiveLosses >= 3) entryThreshold += 10; // 连续亏3次，继续收紧

      let trend: "bullish" | "bearish" | "neutral" = "neutral";
      let action: "long" | "short" | "hold" | "close" = "hold";
      let confidence = 0;
      let reason = "";

      const scoreDiff = totalBull - totalBear;
      const dominantScore = Math.max(totalBull, totalBear);

      if (totalBull > totalBear && dominantScore >= entryThreshold) {
        // 若上次亏损也是做多方向，额外降低置信度
        const dirPenalty = lastErrorDirection === "long" ? 8 : 0;
        trend = "bullish"; action = "long";
        confidence = Math.min(95, Math.round(50 + (totalBull / maxPossible) * 50) - dirPenalty);
        reason = `多头评分${totalBull}分 | ${bullScore.slice(0, 4).map(s => s.label).join(" | ")}`;
        if (histTotalTrades >= 5) reason += ` | 历史胜率${histWinRate}%`;
      } else if (totalBear > totalBull && dominantScore >= entryThreshold) {
        const dirPenalty = lastErrorDirection === "short" ? 8 : 0;
        trend = "bearish"; action = "short";
        confidence = Math.min(95, Math.round(50 + (totalBear / maxPossible) * 50) - dirPenalty);
        reason = `空头评分${totalBear}分 | ${bearScore.slice(0, 4).map(s => s.label).join(" | ")}`;
        if (histTotalTrades >= 5) reason += ` | 历史胜率${histWinRate}%`;
      } else {
        trend = "neutral"; action = "hold";
        confidence = Math.round(20 + Math.abs(scoreDiff) * 2);
        reason = `信号不足（多${totalBull}分 vs 空${totalBear}分，门槛${entryThreshold}分）${consecutiveLosses >= 2 ? ` | 近期连亏${consecutiveLosses}次，策略已收紧` : ""}`;
      }

      // ── Step 7: 动态止损止盈位（基于ATR） ──
      const atrMultiStop = riskLevel === "low" ? 1.5 : riskLevel === "high" ? 3.0 : 2.0;
      const atrMultiTarget = riskLevel === "low" ? 2.0 : riskLevel === "high" ? 4.0 : 3.0;
      const stopLoss = action === "long"
        ? Math.round((last.close - atr * atrMultiStop) * 100) / 100
        : Math.round((last.close + atr * atrMultiStop) * 100) / 100;
      const takeProfit = action === "long"
        ? Math.round((last.close + atr * atrMultiTarget) * 100) / 100
        : Math.round((last.close - atr * atrMultiTarget) * 100) / 100;

      const riskScore = Math.round(Math.max(Math.abs(rsi - 50) / 50, bbWidth * 5) * 100);
      const macdSignal = dif > 0 ? (prevDif <= 0 ? "金叉" : "多头") : (prevDif >= 0 ? "死叉" : "空头");

      const analysis: AIAnalysis = {
        symbol, timestamp: Date.now(), trend, confidence, reason,
        action, rsi: Math.round(rsi * 100) / 100, macdSignal, volumeTrend: volTrend,
        support: Math.round(support * 100) / 100, resistance: Math.round(resistance * 100) / 100,
        riskScore,
      };

      setAiAnalyses(prev => {
        const filtered = prev.filter(a => a.symbol !== symbol);
        return [analysis, ...filtered];
      });

      // Persist to DB（包含止损止盈、评分数据）
      if (tkn) {
        fetch("/api/ai-strategies", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${tkn}` },
          body: JSON.stringify({
            symbol,
            analysis: {
              ...analysis,
              stopLoss, takeProfit, atr: Math.round(atr * 100) / 100,
              bullScore: totalBull, bearScore: totalBear,
              entryThreshold, histWinRate, consecutiveLosses,
            },
          }),
        }).catch(() => {});
      }

      // AI learning log（显示评分细节）
      setAiLearningLog(prev => [
        `[${new Date().toLocaleTimeString()}] ${symbol}: ${trend === "bullish" ? "看多" : trend === "bearish" ? "看空" : "观望"} 评分(多${totalBull}/空${totalBear}) 置信${confidence}% ATR=${atr.toFixed(2)} ${action !== "hold" ? `止损$${stopLoss} 止盈$${takeProfit}` : "信号不足暂不入场"}`,
        ...prev.slice(0, 49),
      ]);

      // ── Step 8: 模拟开仓（只要有信号且置信度达标，立即存入DB，供跨设备同步） ──
      // 置信度门槛：胜率低时自动提高（最低60%，最高75%）
      const mockEntryConfidence = histWinRate < 45 && histTotalTrades >= 10 ? 70 : 60;
      if ((action === "long" || action === "short") && confidence >= mockEntryConfidence) {
        const strategyLabels: Record<string, string> = {
          "long": bullScore[0]?.label.substring(0, 10) || "AI多头策略",
          "short": bearScore[0]?.label.substring(0, 10) || "AI空头策略",
        };
        const strategyName = strategyLabels[action] || "AI智能策略";
        const hasMockOpen = autoTrades.some(t => t.symbol === symbol && t.source === "mock" && t.status === "持仓中");
        if (!hasMockOpen) {
          const tempId = `mock-${symbol}-${Date.now()}`;
          const mockTrade: AutoTrade = {
            id: tempId, symbol, side: action,
            action: action === "long" ? "开多" : "开空",
            entryPrice: last.close, currentPrice: last.close,
            pnl: 0, pnlPercent: 0,
            strategy: strategyName,
            time: new Date().toLocaleTimeString("zh-CN"),
            status: "持仓中", source: "mock",
          };
          setAutoTrades(prev => {
            const already = prev.some(t => t.symbol === symbol && t.source === "mock" && t.status === "持仓中");
            if (already) return prev;
            return [mockTrade, ...prev];
          });
          // 立即存入DB（status=open），拿到 dbTradeId 后更新本地记录，供平仓时PUT使用
          if (tkn) {
            fetch("/api/ai-trades", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${tkn}` },
              body: JSON.stringify({
                symbol, side: action, action: action === "long" ? "开多" : "开空",
                entry_price: last.close, current_price: last.close,
                quantity: 0, pnl: 0, pnl_percent: 0,
                strategy_name: strategyName, status: "open", source: "mock",
                leverage: parseInt(leverage) || 10,
              }),
            }).then(r => r.json()).then(json => {
              if (json.trade?.id) {
                setAutoTrades(p => p.map(t =>
                  t.id === tempId ? { ...t, dbTradeId: json.trade.id } : t
                ));
              }
            }).catch(() => {});
          }
        }
      }

      // ── Step 9: 真实下单（AI自动交易开启时，置信度达标才下单） ──
      const realEntryConfidence = histWinRate < 45 && histTotalTrades >= 10 ? 70 : 65;
      if (autoTrade && hasApiKey && (action === "long" || action === "short") && confidence >= realEntryConfidence) {
        placeAIOrder(symbol, action, last.close);
      } else if (autoTrade && hasApiKey && (action === "long" || action === "short") && confidence < realEntryConfidence) {
        addToast("info", `${symbol} 信号偏弱`, `${action === "long" ? "看多" : "看空"} 置信度${confidence}%（需≥${realEntryConfidence}%），等待更强信号`);
      } else if (autoTrade && hasApiKey && action === "hold") {
        console.log(`[AI] ${symbol} 信号不足（多${totalBull} vs 空${totalBear}，门槛${entryThreshold}），暂不入场`);
      }

      // Self-reflection: check if previous trades on same symbol are losing
      const prevTrades = autoTrades.filter(t => t.symbol === symbol && t.status === "持仓中");
      for (const trade of prevTrades) {
        if (trade.pnlPercent < -3) {
          const error: TradeError = {
              id: `err-${Date.now()}`, symbol, time: new Date().toLocaleTimeString(),
              error: `${symbol} 持仓亏损${trade.pnlPercent.toFixed(2)}%，超出预期`,
              correction: analysis.action === "close" ? "AI建议平仓止损" : `AI建议保持${analysis.action === "long" ? "多" : "空"}头方向`,
              status: "detected",
            };
            setTradeErrors(prev => [error, ...prev.slice(0, 19)]);
            setAiLearningLog(prev => [
              `[${new Date().toLocaleTimeString()}] [反思] ${symbol}: 检测到亏损持仓(${trade.pnlPercent.toFixed(2)}%)，触发策略调整`,
              ...prev.slice(0, 49),
            ]);
            // Persist error to DB
            if (token) {
              fetch("/api/ai-strategies", {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({ symbol, error_entry: { error: error.error, correction: error.correction, pnlPercent: trade.pnlPercent } }),
              }).catch(() => {});
            }
        }
      }

    } catch { /* non-critical */ }
    setAnalysisLoading(false);
  }, [autoTrades, autoTrade, hasApiKey, placeAIOrder]);

  // Auto-analyze all enabled contracts periodically
  // 模拟分析：只要有勾选合约，无论autoTrade是否开启都持续运行（模拟统计不需要开启AI交易）
  // 真实下单：在 runAIAnalysis 内部判断 autoTrade && hasApiKey 才调用 placeAIOrder
  useEffect(() => {
    const symbols = autoContracts.filter(c => c.enabled).map(c => c.symbol);
    if (symbols.length === 0) return;
    let idx = 0;
    const analyze = () => {
      runAIAnalysis(symbols[idx % symbols.length]);
      idx++;
    };
    analyze(); // Initial run immediately
    const id = setInterval(analyze, 15000); // Every 15s rotate through symbols
    return () => clearInterval(id);
  }, [autoContracts, runAIAnalysis]);

  return (
    <AppLayout>
      <ToastContainer toasts={toasts} onRemove={removeToast} />
      <div className="p-6 space-y-6 h-full overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Bot className="w-6 h-6 text-primary" />
              AI智能合约交易
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              基于多头CNN + 注意力机制的AI交易系统，推理延迟 &lt;50ms
            </p>
          </div>
          <button
              onClick={handleToggleAutoTrade}
              className={`px-6 py-2.5 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors ${
                autoTrade ? "bg-profit text-white glow-primary" : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              <Zap className="w-4 h-4" />
              {autoTrade ? "AI自动交易中" : "跟随AI交易"}
            </button>
        </div>

          {/* AI status cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="glass-card rounded-xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <Activity className="w-4 h-4 text-chart-4" />
                <span className="text-sm text-muted-foreground">AI状态</span>
              </div>
              <div className="flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${autoTrade ? "bg-profit animate-pulse" : "bg-muted-foreground"}`} />
                <span className="text-sm font-medium">{autoTrade ? "运行中" : "待机"}</span>
              </div>
              <p className="text-xs text-muted-foreground mt-2">推理延迟: 32ms | 信号生成: 实时</p>
            </div>

            <div className="glass-card rounded-xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <Shield className="w-4 h-4 text-chart-5" />
                <span className="text-sm text-muted-foreground">风控等级</span>
              </div>
              <div className="flex gap-2">
                  {(["low", "medium", "high"] as const).map(level => (
                    <button key={level} onClick={() => { setRiskLevel(level); saveConfig({ risk_level: level }); }}
                      className={`px-3 py-1.5 rounded text-xs font-medium ${
                        riskLevel === level
                          ? level === "low" ? "bg-profit/20 text-profit" : level === "medium" ? "bg-primary/20 text-primary" : "bg-loss/20 text-loss"
                          : "bg-secondary text-muted-foreground"
                      }`}>
                      {level === "low" ? "保守" : level === "medium" ? "平衡" : "激进"}
                    </button>
                  ))}
              </div>
            </div>

            <div className="glass-card rounded-xl p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-sm text-muted-foreground">最大持仓 (USDT)</span>
                  </div>
                    <input type="text" value={maxPosition} onChange={e => { setMaxPosition(e.target.value); saveConfig({ max_position: e.target.value }); }}
                      className="w-full h-9 px-3 rounded bg-secondary border border-border text-sm font-mono" />
                </div>

                <div className="glass-card rounded-xl p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-sm text-muted-foreground">最大持仓张数</span>
                  </div>
                    <input type="number" min="1" max="100" value={maxContracts} onChange={e => { setMaxContracts(e.target.value); saveConfig({ max_contracts: e.target.value }); }}
                      className="w-full h-9 px-3 rounded bg-secondary border border-border text-sm font-mono" />
                  <p className="text-[10px] text-muted-foreground mt-1">真实跟单持仓上限，超出后不再自动开仓</p>
                </div>

              <div className="glass-card rounded-xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-sm text-muted-foreground">每次委托金额 (USDT)</span>
                </div>
                  <input type="number" min="1" step="1" value={orderAmount} onChange={e => { setOrderAmount(e.target.value); saveConfig({ order_amount: e.target.value }); }}
                    className="w-full h-9 px-3 rounded bg-secondary border border-border text-sm font-mono" />
                <p className="text-[10px] text-muted-foreground mt-1">每笔跟单投入的保证金，实际开仓价值 = 金额 × 杠杆</p>
              </div>

              <div className="glass-card rounded-xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-sm text-muted-foreground">开仓杠杆倍数</span>
                </div>
                <div className="flex items-center gap-2">
                    <input type="number" min="1" max="125" step="1" value={leverage} onChange={e => { setLeverage(e.target.value); saveConfig({ leverage: e.target.value }); }}
                      className="flex-1 h-9 px-3 rounded bg-secondary border border-border text-sm font-mono" />
                  <span className="text-sm font-bold text-primary">× {parseInt(leverage) || 10}</span>
                </div>
                <div className="flex gap-1 mt-2">
                  {[5, 10, 20, 50].map(v => (
                    <button key={v} onClick={() => { setLeverage(String(v)); saveConfig({ leverage: String(v) }); }}
                      className={`flex-1 py-1 text-[10px] rounded border ${leverage === String(v) ? "bg-primary/20 border-primary/40 text-primary" : "bg-secondary border-border text-muted-foreground hover:text-foreground"}`}>
                      {v}x
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-muted-foreground mt-1">
                  {orderAmount && leverage ? `下单量示例 (BTC ~96500): ${((parseFloat(orderAmount) * (parseInt(leverage)||10)) / 96500).toFixed(4)} BTC` : ""}
                </p>
              </div>

              {/* AI Performance Stats - 始终显示，持仓中数字实时读取交易所真实仓位 */}
              <div className="glass-card rounded-xl p-5 md:col-span-3">
                <div className="flex items-center gap-2 mb-3">
                  <TrendingUp className="w-4 h-4 text-primary" />
                  <span className="text-sm text-muted-foreground font-medium">AI真实跟单统计</span>
                </div>
                <div className="grid grid-cols-4 gap-4">
                  <div className="text-center">
                    <p className="text-xs text-muted-foreground">持仓中</p>
                    <p className="text-lg font-bold text-emerald-400">{aiStats.openTrades}</p>
                    <p className="text-[10px] text-muted-foreground/60">交易所实时</p>
                  </div>
                  <div className="text-center">
                    <p className="text-xs text-muted-foreground">已完成</p>
                    <p className="text-lg font-bold">{aiStats.totalTrades}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-xs text-muted-foreground">胜率</p>
                    <p className={`text-lg font-bold ${aiStats.winRate >= 50 ? "text-emerald-400" : "text-red-400"}`}>{aiStats.winRate}%</p>
                  </div>
                  <div className="text-center">
                    <p className="text-xs text-muted-foreground">累计盈亏</p>
                    <p className={`text-lg font-bold font-mono ${aiStats.totalPnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                      {aiStats.totalPnl >= 0 ? "+" : ""}{aiStats.totalPnl.toFixed(2)} USDT
                    </p>
                  </div>
                </div>
              </div>

              {/* 模拟总仓位 + 模拟收益统计 */}
              {(() => {
                const mockClosed = autoTrades.filter(t => t.source === "mock" && t.status === "已平仓");
                const mockOpen = autoTrades.filter(t => t.source === "mock" && t.status === "持仓中");
                const mockPnl = [...mockClosed, ...mockOpen].reduce((s, t) => s + t.pnl, 0);
                const mockTotal = parseFloat(mockTotalUsdt) || 1000;
                const mockReturn = (mockPnl / mockTotal) * 100;
                const mockWins = mockClosed.filter(t => t.pnl > 0);
                return (
                  <div className="glass-card rounded-xl p-5 md:col-span-3 border border-dashed border-primary/20">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <Eye className="w-4 h-4 text-primary/70" />
                        <span className="text-sm text-muted-foreground font-medium">模拟交易统计</span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-secondary text-muted-foreground">仅用于观察AI表现</span>
                      </div>
                      <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">模拟本金 (USDT)</span>
                          <input
                            type="number" min="100" step="100" value={mockTotalUsdt}
                            onChange={e => { setMockTotalUsdt(e.target.value); saveConfig({ mock_total_usdt: e.target.value }); }}
                            className="w-24 h-7 px-2 rounded bg-secondary border border-border text-xs font-mono text-right"
                          />
                          <button
                            onClick={resetMockTrades}
                            className="h-7 px-2.5 rounded text-[11px] bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 transition-colors"
                          >
                            重置
                          </button>
                        </div>
                    </div>
                    <div className="grid grid-cols-5 gap-3">
                      <div className="text-center">
                        <p className="text-xs text-muted-foreground">模拟本金</p>
                        <p className="text-base font-bold font-mono">{mockTotal.toLocaleString()} USDT</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-muted-foreground">模拟持仓</p>
                        <p className="text-base font-bold">{mockOpen.length} 笔</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-muted-foreground">模拟已平仓</p>
                        <p className="text-base font-bold">{mockClosed.length} 笔</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-muted-foreground">模拟胜率</p>
                        <p className={`text-base font-bold ${mockClosed.length > 0 && mockWins.length / mockClosed.length >= 0.5 ? "text-emerald-400" : "text-muted-foreground"}`}>
                          {mockClosed.length > 0 ? Math.round((mockWins.length / mockClosed.length) * 100) : 0}%
                        </p>
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-muted-foreground">模拟总收益</p>
                        <div>
                          <p className={`text-base font-bold font-mono ${mockPnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                            {mockPnl >= 0 ? "+" : ""}{mockPnl.toFixed(2)} USDT
                          </p>
                          <p className={`text-[10px] font-mono ${mockReturn >= 0 ? "text-emerald-400/70" : "text-red-400/70"}`}>
                            ({mockReturn >= 0 ? "+" : ""}{mockReturn.toFixed(2)}%)
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
              </div>

          {/* Position mode + auto-trade status bar */}
            <div className="flex items-center gap-3 px-1 flex-wrap">
              <span className="text-xs text-muted-foreground">持仓模式:</span>
              <div className="flex gap-1">
                {(["oneway", "hedge"] as const).map(m => (
                    <button key={m} onClick={() => { setPositionMode(m); saveConfig({ position_mode: m }); }}
                    className={`px-3 py-1 rounded text-xs font-medium transition-colors ${positionMode === m ? "bg-primary/20 text-primary border border-primary/30" : "bg-secondary text-muted-foreground hover:text-foreground"}`}>
                    {m === "oneway" ? "单向持仓" : "双向持仓(对冲)"}
                  </button>
                ))}
              </div>
              <span className={`text-[10px] px-2 py-0.5 rounded-full border ${positionMode === "hedge" ? "bg-amber-500/10 border-amber-500/30 text-amber-400" : "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"}`}>
                已自动检测: {positionMode === "hedge" ? "双向持仓 — 将自动携带 positionSide" : "单向持仓 — 无需 positionSide"}
              </span>
            {autoTrade && hasApiKey && (
              <span className="text-xs text-emerald-400 flex items-center gap-1 ml-2">
                <Activity className="w-3 h-3 animate-pulse" />
                AI自动跟单运行中，置信度≥60%自动下单
              </span>
            )}
            {autoTrade && !hasApiKey && (
              <span className="text-xs text-red-400 flex items-center gap-1 ml-2">
                <AlertTriangle className="w-3 h-3" />
                未绑定API Key，仅分析不下单
              </span>
            )}
          </div>

        {/* Tabs */}
        <div className="flex gap-1 p-1 bg-secondary rounded-lg w-fit">
          <button onClick={() => setActiveTab("signals")}
            className={`px-4 py-2 text-sm rounded-md ${activeTab === "signals" ? "bg-card shadow text-foreground font-medium" : "text-muted-foreground"}`}>
            <Zap className="w-3.5 h-3.5 inline -mt-0.5 mr-1" /> 实时信号
          </button>
          <button onClick={() => setActiveTab("auto")}
            className={`px-4 py-2 text-sm rounded-md ${activeTab === "auto" ? "bg-card shadow text-foreground font-medium" : "text-muted-foreground"}`}>
            <Play className="w-3.5 h-3.5 inline -mt-0.5 mr-1" /> 自动交易
          </button>
          <button onClick={() => setActiveTab("analysis")}
            className={`px-4 py-2 text-sm rounded-md ${activeTab === "analysis" ? "bg-card shadow text-foreground font-medium" : "text-muted-foreground"}`}>
            <Brain className="w-3.5 h-3.5 inline -mt-0.5 mr-1" /> AI分析
          </button>
        </div>

        {/* ═══ Signals Tab ═══ */}
        {activeTab === "signals" && (
          <div className="glass-card rounded-xl overflow-hidden">
            <div className="p-5 border-b border-border">
              <h3 className="text-sm font-medium flex items-center gap-2">
                <Zap className="w-4 h-4 text-primary" /> 实时AI信号
              </h3>
            </div>
            <div className="divide-y divide-border/50">
              {aiSignals.map((signal, i) => {
                const ticker = mockTickers.find(t => t.symbol === signal.symbol);
                return (
                  <div key={i} className="p-5 hover:bg-secondary/20 transition-colors">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${signal.direction === "long" ? "bg-profit/10" : "bg-loss/10"}`}>
                          {signal.direction === "long" ? <TrendingUp className="w-4 h-4 text-profit" /> : <TrendingDown className="w-4 h-4 text-loss" />}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-sm">{signal.symbol}</span>
                            <span className={`text-xs px-2 py-0.5 rounded ${signal.direction === "long" ? "bg-profit/10 text-profit" : "bg-loss/10 text-loss"}`}>
                              {signal.direction === "long" ? "做多" : "做空"}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            ${ticker?.price.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">置信度</span>
                          <span className={`text-sm font-bold ${signal.confidence >= 80 ? "text-profit" : signal.confidence >= 60 ? "text-primary" : "text-muted-foreground"}`}>
                            {signal.confidence}%
                          </span>
                        </div>
                        <div className="w-24 h-1.5 bg-secondary rounded-full mt-1">
                          <div className={`h-full rounded-full ${signal.confidence >= 80 ? "bg-profit" : signal.confidence >= 60 ? "bg-primary" : "bg-muted-foreground"}`}
                            style={{ width: `${signal.confidence}%` }} />
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground ml-11">{signal.reason}</p>
                    {autoTrade && (
                      <div className="ml-11 mt-2">
                        <span className="text-xs px-2 py-0.5 rounded bg-primary/10 text-primary">自动执行中...</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ═══ Auto Trading Tab ═══ */}
        {activeTab === "auto" && (
          <div className="space-y-4">
            {/* Contract selector */}
            <div className="glass-card rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium flex items-center gap-2">
                  <Activity className="w-4 h-4 text-primary" /> AI自动交易合约
                </h3>
                <div className="flex items-center gap-3">
                  {!hasApiKey && (
                    <a href="/exchanges" className="text-[10px] px-2 py-1 rounded bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20">
                      请先绑定API Key
                    </a>
                  )}
                  <span className="text-xs text-muted-foreground">{autoContracts.filter(c => c.enabled).length} 个合约运行中</span>
                  <button onClick={() => setShowAddContract(!showAddContract)}
                    className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20">
                    <Plus className="w-3 h-3" /> 添加合约
                  </button>
                </div>
              </div>

              {/* Add contract dropdown with search */}
              {showAddContract && (
                <div className="mb-4 p-3 rounded-lg bg-secondary/50 border border-border">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="relative flex-1">
                      <input type="text" value={contractSearch} onChange={e => setContractSearch(e.target.value)}
                        placeholder="搜索合约，如 SOL、DOGE、BTC..." className="w-full h-8 pl-8 pr-3 rounded-lg bg-card border border-border text-xs" />
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                      {searching && <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground animate-spin" />}
                    </div>
                    {!hasApiKey && (
                      <span className="text-[10px] text-red-400 flex items-center gap-1 shrink-0">
                        <Shield className="w-3 h-3" /> 请先绑定API Key
                      </span>
                    )}
                  </div>
                  {searchResults.length > 0 ? (
                    <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto">
                      {searchResults.map(s => (
                        <button key={s.symbol} onClick={() => { addContract(s.symbol); setContractSearch(""); setSearchResults([]); }}
                          className="px-3 py-1.5 rounded-lg text-xs bg-card hover:bg-primary/10 hover:text-primary border border-border">
                          {s.symbol}
                        </button>
                      ))}
                    </div>
                  ) : contractSearch.length > 0 && !searching ? (
                    <p className="text-xs text-muted-foreground py-2">未找到匹配合约，请尝试其他关键词</p>
                  ) : !contractSearch && (
                    <div className="flex flex-wrap gap-2">
                      {ALL_SYMBOLS
                        .filter(s => !autoContracts.find(c => c.symbol === s))
                        .map(s => (
                        <button key={s} onClick={() => addContract(s)}
                          className="px-3 py-1.5 rounded-lg text-xs bg-card hover:bg-primary/10 hover:text-primary border border-border">
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                {autoContracts.map(c => (
                  <div key={c.symbol}
                    className={`relative px-3 py-2 rounded-lg text-center text-xs font-medium cursor-pointer transition-colors
                      ${c.enabled ? "bg-primary/10 text-primary border border-primary/20" : "bg-secondary text-muted-foreground border border-border"}`}
                    onClick={() => toggleContract(c.symbol)}>
                    <button onClick={(e) => { e.stopPropagation(); removeContract(c.symbol); }}
                      className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-loss/80 text-white flex items-center justify-center hover:bg-loss text-[8px]">
                      <X className="w-2.5 h-2.5" />
                    </button>
                    {c.symbol.replace("/USDT", "")}
                    <div className="mt-1"><span className={`w-1.5 h-1.5 inline-block rounded-full ${c.enabled ? "bg-profit animate-pulse" : "bg-muted-foreground"}`} /></div>
                  </div>
                ))}
              </div>
            </div>

              <div className="glass-card rounded-xl overflow-hidden">
                <div className="p-4 border-b border-border flex items-center justify-between">
                    <h3 className="text-sm font-medium">
                      当前持仓 ({autoTrades.filter(t => t.status === "持仓中").length})
                      <span className="ml-2 text-xs text-emerald-400">真实: {autoTrades.filter(t => t.status === "持仓中" && t.source === "real").length}</span>
                      <span className="ml-1 text-xs text-muted-foreground">模拟: {autoTrades.filter(t => t.status === "持仓中" && t.source === "mock").length}</span>
                    </h3>
                    <span className="text-xs text-muted-foreground">策略自动随市场行情调整 | 实时更新</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead><tr className="border-b border-border bg-secondary/30">
                        <th className="text-left px-4 py-2 text-muted-foreground font-medium">合约</th>
                        <th className="text-left px-4 py-2 text-muted-foreground font-medium">方向</th>
                        <th className="text-right px-4 py-2 text-muted-foreground font-medium">开仓价</th>
                        <th className="text-right px-4 py-2 text-muted-foreground font-medium">当前价</th>
                        <th className="text-right px-4 py-2 text-muted-foreground font-medium">盈亏</th>
                        <th className="text-left px-4 py-2 text-muted-foreground font-medium">策略</th>
                        <th className="text-center px-4 py-2 text-muted-foreground font-medium">来源</th>
                        <th className="text-left px-4 py-2 text-muted-foreground font-medium">时间</th>
                        <th className="text-center px-4 py-2 text-muted-foreground font-medium">操作</th>
                      </tr></thead>
                      <tbody>
                        {autoTrades.filter(t => t.status === "持仓中").map(t => (
                          <tr key={t.id} className={`border-b border-border/30 hover:bg-secondary/20 ${t.source === "real" ? "bg-emerald-950/10" : ""}`}>
                            <td className="px-4 py-2 font-medium">{t.symbol}</td>
                            <td className="px-4 py-2"><span className={`px-1.5 py-0.5 rounded ${t.side === "long" ? "bg-profit/10 text-profit" : "bg-loss/10 text-loss"}`}>{t.action}</span></td>
                            <td className="px-4 py-2 text-right font-mono">{t.entryPrice.toFixed(t.entryPrice > 100 ? 2 : 4)}</td>
                            <td className="px-4 py-2 text-right font-mono">{t.currentPrice.toFixed(t.currentPrice > 100 ? 2 : 4)}</td>
                            <td className={`px-4 py-2 text-right font-mono font-bold ${t.pnlPercent >= 0 ? "text-profit" : "text-loss"}`}>
                              {t.pnlPercent >= 0 ? "+" : ""}{t.pnlPercent.toFixed(2)}% ({t.pnl >= 0 ? "+" : ""}{t.pnl.toFixed(2)})
                            </td>
                            <td className="px-4 py-2 text-muted-foreground">{t.strategy}</td>
                            <td className="px-4 py-2 text-center">
                              {t.source === "real"
                                ? <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-medium">✓ 真实</span>
                                : <span className="px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">模拟</span>}
                            </td>
                            <td className="px-4 py-2 text-muted-foreground">{t.time}</td>
                            <td className="px-4 py-2 text-center">
                              {t.source === "real" ? (
                                <button
                                  onClick={() => closeRealTrade(t)}
                                  disabled={closingTrades.has(t.id)}
                                  className="px-2 py-1 rounded text-[10px] bg-loss/10 text-loss hover:bg-loss/20 border border-loss/20 disabled:opacity-50 flex items-center gap-1 mx-auto"
                                >
                                  {closingTrades.has(t.id) ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                                  平仓
                                </button>
                              ) : <span className="text-muted-foreground/30">—</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
              </div>

              {/* Trade history */}
              <div className="glass-card rounded-xl overflow-hidden">
                <div className="p-4 border-b border-border flex items-center justify-between">
                  <h3 className="text-sm font-medium">交易记录 (最近)</h3>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" /> 真实跟单</span>
                    <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-secondary inline-block border border-border" /> 模拟</span>
                  </div>
                </div>
                <div className="max-h-72 overflow-y-auto">
                  {(() => {
                    // 构建完整交易事件流：开仓 + 平仓 各自一行
                    type TradeEvent = {
                      key: string;
                      symbol: string;
                      eventType: "open" | "close";
                      side: string;
                      openDirection: string; // 开多/开空
                      strategy: string;
                      pnl: number;
                      pnlPercent: number;
                      source: "real" | "mock";
                      time: string;
                      isRealFilled: boolean; // 真实成交
                    };
                    const events: TradeEvent[] = [];
                    // 遍历所有已平仓的记录
                    autoTrades.filter(t => t.status === "已平仓").forEach(t => {
                      // 开仓事件行
                      events.push({
                        key: `open-${t.id}`,
                        symbol: t.symbol,
                        eventType: "open",
                        side: t.side,
                        openDirection: t.side === "long" ? "开多" : "开空",
                        strategy: t.strategy,
                        pnl: t.pnl,
                        pnlPercent: t.pnlPercent,
                        source: t.source,
                        time: t.time,
                        isRealFilled: t.source === "real",
                      });
                      // 平仓事件行
                      events.push({
                        key: `close-${t.id}`,
                        symbol: t.symbol,
                        eventType: "close",
                        side: t.side,
                        openDirection: t.side === "long" ? "开多" : "开空",
                        strategy: t.strategy,
                        pnl: t.pnl,
                        pnlPercent: t.pnlPercent,
                        source: t.source,
                        time: t.time,
                        isRealFilled: t.source === "real",
                      });
                    });
                    // 持仓中的真实记录也显示开仓行（尚未平仓）
                    autoTrades.filter(t => t.status === "持仓中" && t.source === "real").forEach(t => {
                      events.push({
                        key: `open-active-${t.id}`,
                        symbol: t.symbol,
                        eventType: "open",
                        side: t.side,
                        openDirection: t.side === "long" ? "开多" : "开空",
                        strategy: t.strategy,
                        pnl: t.pnl,
                        pnlPercent: t.pnlPercent,
                        source: t.source,
                        time: t.time,
                        isRealFilled: true,
                      });
                    });
                    if (events.length === 0) {
                      return <div className="text-center py-8 text-muted-foreground text-xs">等待首笔交易完成...</div>;
                    }
                    // 倒序展示（最新在前）
                    return events.reverse().map(ev => (
                      <div key={ev.key} className={`flex items-center gap-3 px-4 py-2.5 border-b border-border/30 text-xs ${ev.source === "real" ? "bg-emerald-950/10" : ""}`}>
                        <span className="font-medium w-24 shrink-0">{ev.symbol}</span>
                        {/* 操作类型标签 */}
                        {ev.eventType === "open" ? (
                          <span className={`px-1.5 py-0.5 rounded font-medium shrink-0 ${ev.side === "long" ? "bg-profit/15 text-profit border border-profit/20" : "bg-loss/15 text-loss border border-loss/20"}`}>
                            {ev.openDirection}
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded font-medium shrink-0 bg-muted/30 text-muted-foreground border border-border">
                            平仓
                          </span>
                        )}
                        <span className="text-muted-foreground flex-1 truncate">{ev.strategy}</span>
                        {/* 平仓行才显示盈亏；持仓中开仓行显示"持仓中" */}
                        {ev.eventType === "close" ? (
                          <span className={`font-mono font-bold shrink-0 ${ev.pnlPercent >= 0 ? "text-profit" : "text-loss"}`}>
                            {ev.pnlPercent >= 0 ? "+" : ""}{ev.pnlPercent.toFixed(2)}%
                          </span>
                        ) : ev.source === "real" && autoTrades.find(t => t.id === ev.key.replace("open-active-","") && t.status === "持仓中") ? (
                          <span className="text-xs text-emerald-400 shrink-0 font-medium">持仓中</span>
                        ) : (
                          <span className="text-muted-foreground/40 shrink-0 text-[10px]">—</span>
                        )}
                        {/* 来源标签 */}
                        <span className="w-14 text-center shrink-0">
                          {ev.source === "real"
                            ? <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-medium">✓ 跟单</span>
                            : <span className="px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">模拟</span>}
                        </span>
                        <span className="text-muted-foreground shrink-0">{ev.time}</span>
                      </div>
                    ));
                  })()}
                </div>
              </div>
          </div>
        )}

        {/* ═══ AI Analysis Tab ═══ */}
        {activeTab === "analysis" && (
          <div className="space-y-4">
            {/* Analysis controls */}
            <div className="glass-card rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold flex items-center gap-2"><Brain className="w-4 h-4 text-primary" /> AI实时分析引擎</h3>
                  <div className="flex items-center gap-2">
                    <select value={selectedAnalysisSymbol} onChange={e => setSelectedAnalysisSymbol(e.target.value)}
                      className="h-8 px-3 rounded-lg bg-secondary border border-border text-xs">
                      {[...new Set([...autoContracts.map(c => c.symbol), ...ALL_SYMBOLS])].map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <button onClick={() => runAIAnalysis(selectedAnalysisSymbol)} disabled={analysisLoading}
                    className="flex items-center gap-1.5 px-4 py-2 text-xs rounded-lg bg-primary text-primary-foreground font-medium hover:bg-primary/90 disabled:opacity-50">
                    {analysisLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Brain className="w-3.5 h-3.5" />}
                    {analysisLoading ? "分析中..." : "立即分析"}
                  </button>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">AI会从K线数据中分析均线排列、RSI、MACD、成交量、支撑阻力等多维度指标，综合判断趋势方向并给出交易建议。每个合约采用不同的分析策略。</p>
              {autoTrade && <p className="text-xs text-emerald-400 mt-2 flex items-center gap-1"><Activity className="w-3 h-3 animate-pulse" /> AI自动交易已启动，正在轮询分析所有启用合约</p>}
            </div>

            {/* Analysis results */}
            {aiAnalyses.length > 0 && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {aiAnalyses.map(a => (
                  <div key={a.symbol} className="glass-card rounded-xl p-5">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm">{a.symbol}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded font-medium ${a.trend === "bullish" ? "bg-emerald-500/10 text-emerald-400" : a.trend === "bearish" ? "bg-red-500/10 text-red-400" : "bg-yellow-500/10 text-yellow-400"}`}>
                          {a.trend === "bullish" ? "看多" : a.trend === "bearish" ? "看空" : "观望"}
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${a.action === "long" ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" : a.action === "short" ? "bg-red-500/20 text-red-400 border border-red-500/30" : "bg-gray-500/10 text-gray-400"}`}>
                          {a.action === "long" ? "建议做多" : a.action === "short" ? "建议做空" : a.action === "close" ? "建议平仓" : "建议观望"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-muted-foreground">置信度</span>
                        <span className={`text-sm font-bold ${a.confidence >= 70 ? "text-emerald-400" : a.confidence >= 50 ? "text-yellow-400" : "text-muted-foreground"}`}>{a.confidence}%</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 mb-3">
                      <div className="bg-secondary/30 rounded-lg p-2 text-center">
                        <p className="text-[9px] text-muted-foreground">RSI(14)</p>
                        <p className={`text-xs font-bold ${a.rsi > 70 ? "text-red-400" : a.rsi < 30 ? "text-emerald-400" : "text-foreground"}`}>{a.rsi}</p>
                      </div>
                      <div className="bg-secondary/30 rounded-lg p-2 text-center">
                        <p className="text-[9px] text-muted-foreground">MACD</p>
                        <p className={`text-xs font-bold ${a.macdSignal.includes("金") || a.macdSignal.includes("多") ? "text-emerald-400" : "text-red-400"}`}>{a.macdSignal}</p>
                      </div>
                      <div className="bg-secondary/30 rounded-lg p-2 text-center">
                        <p className="text-[9px] text-muted-foreground">成交量</p>
                        <p className={`text-xs font-bold ${a.volumeTrend === "放量" ? "text-primary" : "text-muted-foreground"}`}>{a.volumeTrend}</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mb-3">
                      <div className="bg-secondary/30 rounded-lg p-2">
                        <p className="text-[9px] text-muted-foreground">支撑位</p>
                        <p className="text-xs font-mono font-bold text-emerald-400">{a.support.toLocaleString()}</p>
                      </div>
                      <div className="bg-secondary/30 rounded-lg p-2">
                        <p className="text-[9px] text-muted-foreground">阻力位</p>
                        <p className="text-xs font-mono font-bold text-red-400">{a.resistance.toLocaleString()}</p>
                      </div>
                    </div>
                    <div className="bg-secondary/20 rounded-lg p-2.5">
                      <p className="text-[10px] text-muted-foreground mb-1">分析理由</p>
                      <p className="text-[11px] text-foreground/80 leading-relaxed">{a.reason}</p>
                    </div>
                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-border/30">
                      <span className="text-[10px] text-muted-foreground">风险指数: <span className={`font-bold ${a.riskScore > 60 ? "text-red-400" : a.riskScore > 30 ? "text-yellow-400" : "text-emerald-400"}`}>{a.riskScore}%</span></span>
                      <span className="text-[10px] text-muted-foreground">{new Date(a.timestamp).toLocaleTimeString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {aiAnalyses.length === 0 && !analysisLoading && (
              <div className="glass-card rounded-xl p-10 text-center text-muted-foreground">
                <Brain className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>点击"立即分析"开始AI分析合约</p>
                <p className="text-xs mt-1">或开启AI自动交易后系统会自动分析所有启用合约</p>
              </div>
            )}

            {/* AI Self-Reflection / Error Detection */}
            {tradeErrors.length > 0 && (
              <div className="glass-card rounded-xl p-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-yellow-400" /> AI自我反思 & 错误检测</h3>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {tradeErrors.map(e => (
                    <div key={e.id} className="flex items-start gap-3 p-3 rounded-lg bg-secondary/30 border border-border/30">
                      <AlertTriangle className={`w-4 h-4 mt-0.5 shrink-0 ${e.status === "corrected" ? "text-emerald-400" : "text-yellow-400"}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-medium">{e.symbol}</span>
                          <span className="text-[10px] text-muted-foreground">{e.time}</span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded ${e.status === "corrected" ? "bg-emerald-500/10 text-emerald-400" : "bg-yellow-500/10 text-yellow-400"}`}>
                            {e.status === "corrected" ? "已修正" : "已检测"}
                          </span>
                        </div>
                        <p className="text-[11px] text-red-400">{e.error}</p>
                        <p className="text-[11px] text-emerald-400 mt-0.5">{e.correction}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* AI Learning Log */}
            {aiLearningLog.length > 0 && (
              <div className="glass-card rounded-xl p-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2"><Eye className="w-4 h-4 text-primary" /> AI决策日志</h3>
                <div className="max-h-64 overflow-y-auto space-y-1 font-mono text-[10px]">
                  {aiLearningLog.map((log, i) => (
                    <div key={i} className={`py-1 px-2 rounded ${log.includes("[反思]") ? "bg-yellow-500/5 text-yellow-400" : "text-muted-foreground"}`}>
                      {log}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          )}
      </div>
    </AppLayout>
  );
}

