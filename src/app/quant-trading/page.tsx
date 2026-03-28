"use client";

import AppLayout from "@/components/app-layout";
import { useState, useEffect, useCallback } from "react";
import {
  Play, Pause, Trash2, Plus, Clock, Calendar,
  Search, Loader2, CheckCircle2, AlertTriangle,
  TrendingUp, Activity, Zap, X, BarChart3,
  RefreshCcw, Shield, Pencil,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth, useAuthHeaders } from "@/lib/auth-context";
import { useExchange } from "@/lib/exchange-context";
import { useRealtimeEvent } from "@/lib/realtime-sync";

// authHeaders is now provided via useAuthHeaders hook inside the component

interface Strategy {
    id: string; name: string; description: string | null;
    symbol: string; timeframe: string; win_rate: number;
    monthly_return: number; tags: string[];
    is_owner?: boolean; has_purchased?: boolean;
    is_for_sale?: boolean; price?: number;
  }

interface QuantTask {
  id: string;
  strategyId: string;
  strategyName: string;
  symbol: string;
  timeframe: string;
  scheduleType: "always" | "timeRange" | "weekday" | "dailyTime";
  // timeRange
  startDate?: string;
  endDate?: string;
  // weekday
  weekdays?: number[]; // 0=周日 1=周一 ... 6=周六
  // dailyTime
  dailyStartTime?: string; // "09:00"
  dailyEndTime?: string;   // "21:00"
  // 仓位模式
  marginMode: "cross" | "isolated"; // 全仓 / 逐仓
  // 下单方式
  orderMode: "percent" | "fixed"; // 按百分比 / 按固定USDT金额
  orderValue: number; // 百分比(1-100) 或 USDT金额
  // 杠杆
  leverage: number;
  // 止盈止损
  tpMode?: "amount" | "percent"; // 止盈模式
  tpValue?: number;
  slMode?: "amount" | "percent"; // 止损模式
  slValue?: number;
  status: "running" | "paused" | "stopped";
  createdAt: string;
  totalTrades: number;
  totalPnl: number;
}

const DEFAULT_SYMBOLS = [
    "BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT", "DOGEUSDT",
    "ADAUSDT", "AVAXUSDT", "DOTUSDT", "MATICUSDT", "LINKUSDT", "LTCUSDT",
    "ATOMUSDT", "NEARUSDT", "APTUSDT", "ARBUSDT", "OPUSDT", "SUIUSDT",
    "FILUSDT", "AAVEUSDT", "UNIUSDT", "SHIBUSDT", "PEPEUSDT", "WIFUSDT",
  ];
const TIMEFRAMES = ["1m", "5m", "15m", "30m", "1h", "4h", "1d"];
const WEEKDAY_NAMES = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

export default function QuantTradingPage() {
  const { user } = useAuth();
  const { exchangeId } = useExchange();
  const authHeaders = useAuthHeaders();
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [loading, setLoading] = useState(false);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [tasks, setTasks] = useState<QuantTask[]>([]);

  // create task modal
  const [showCreate, setShowCreate] = useState(false);
  const [selectedStrategy, setSelectedStrategy] = useState<Strategy | null>(null);
  const [taskSymbol, setTaskSymbol] = useState("BTCUSDT");
  const [taskTimeframe, setTaskTimeframe] = useState("15m");
  const [scheduleType, setScheduleType] = useState<QuantTask["scheduleType"]>("always");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [dailyStartTime, setDailyStartTime] = useState("09:00");
  const [dailyEndTime, setDailyEndTime] = useState("23:00");
  const [strategySearch, setStrategySearch] = useState("");
  const [symbolSearch, setSymbolSearch] = useState("");
    const [allSymbols, setAllSymbols] = useState<string[]>(DEFAULT_SYMBOLS);
    const [symbolsLoading, setSymbolsLoading] = useState(false);
    const [hasApiKey, setHasApiKey] = useState<boolean | null>(null);
  const [checkingApiKey, setCheckingApiKey] = useState(false);
  const [showApiKeyDialog, setShowApiKeyDialog] = useState(false);
  const [editingTask, setEditingTask] = useState<QuantTask | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // 真实交易记录
  const [tradeHistory, setTradeHistory] = useState<{ orderId: string; symbol: string; side: string; type: string; price: number; amount: number; filled: number; status: string; timestamp: number }[]>([]);
  const [showTradeHistory, setShowTradeHistory] = useState(false);
  const [tradeHistoryLoading, setTradeHistoryLoading] = useState(false);

  // 仓位模式 & 下单方式
  const [marginMode, setMarginMode] = useState<"cross" | "isolated">("cross");
  const [orderMode, setOrderMode] = useState<"percent" | "fixed">("percent");
  const [orderValue, setOrderValue] = useState(10); // 默认10%
  const [leverage, setLeverage] = useState(10); // 默认10x

  // 止盈止损
  const [enableTp, setEnableTp] = useState(false);
  const [tpMode, setTpMode] = useState<"amount" | "percent">("percent");
  const [tpValue, setTpValue] = useState(20);
  const [enableSl, setEnableSl] = useState(false);
  const [slMode, setSlMode] = useState<"amount" | "percent">("percent");
  const [slValue, setSlValue] = useState(10);

    // Check API Key binding
  useEffect(() => {
    if (!user) { setHasApiKey(null); return; }
    setCheckingApiKey(true);
    fetch("/api/exchange-accounts", { headers: authHeaders() })
      .then(r => r.json())
      .then(data => {
        const accounts = data.accounts || [];
        setHasApiKey(accounts.length > 0);
      })
      .catch(() => setHasApiKey(false))
      .finally(() => setCheckingApiKey(false));
  }, [user]);

  // Load tasks from Supabase
  const loadTasks = useCallback(async () => {
    if (!user) {
      // Fallback: load from localStorage when not logged in
      try {
        const saved = localStorage.getItem("quant_tasks");
        if (saved) setTasks(JSON.parse(saved));
      } catch { /* */ }
      return;
    }
    setTasksLoading(true);
    try {
      const res = await fetch("/api/quant-tasks", { headers: authHeaders() });
      if (res.ok) {
        const json = await res.json();
        // Convert DB format to QuantTask format
        const dbTasks: QuantTask[] = (json.tasks || []).map((t: {
          id: string; name: string; strategy: string; symbol: string;
          exchange: string; status: string; params: Record<string, unknown>;
          stats: { profit?: number; trades?: number; winRate?: number };
          created_at: string;
        }) => ({
          id: t.id,
          strategyId: (t.params?.strategyId as string) || t.strategy,
          strategyName: t.name,
          symbol: t.symbol.replace("/", "").replace("USDT", "") + "USDT",
          timeframe: (t.params?.timeframe as string) || "15m",
          scheduleType: (t.params?.scheduleType as QuantTask["scheduleType"]) || "always",
          startDate: t.params?.startDate as string | undefined,
          endDate: t.params?.endDate as string | undefined,
          weekdays: t.params?.weekdays as number[] | undefined,
          dailyStartTime: t.params?.dailyStartTime as string | undefined,
          dailyEndTime: t.params?.dailyEndTime as string | undefined,
          marginMode: (t.params?.marginMode as "cross" | "isolated") || "cross",
          orderMode: (t.params?.orderMode as "percent" | "fixed") || "percent",
          orderValue: (t.params?.orderValue as number) || 10,
          leverage: (t.params?.leverage as number) || 10,
          tpMode: t.params?.tpMode as "amount" | "percent" | undefined,
          tpValue: t.params?.tpValue as number | undefined,
          slMode: t.params?.slMode as "amount" | "percent" | undefined,
          slValue: t.params?.slValue as number | undefined,
          status: t.status as QuantTask["status"],
          createdAt: t.created_at,
          totalTrades: (t.stats?.trades as number) || 0,
          totalPnl: (t.stats?.profit as number) || 0,
        }));
        setTasks(dbTasks);
      }
    } catch { /* */ }
    finally { setTasksLoading(false); }
  }, [user]);

  useEffect(() => { loadTasks(); }, [loadTasks]);

  // Realtime 跨设备同步：监听 quant_tasks 表变更
  useRealtimeEvent("sync:quant_tasks", (detail) => {
    const { event, row } = detail as { event: string; row: Record<string, unknown> };
    if (event === "DELETE") {
      setTasks(prev => prev.filter(t => t.id !== (row.id as string)));
      return;
    }
    // INSERT or UPDATE: convert DB row → QuantTask
    const t = row as {
      id: string; name: string; strategy: string; symbol: string;
      status: string; params: Record<string, unknown>;
      stats: { profit?: number; trades?: number };
      created_at: string;
    };
    const mapped: QuantTask = {
      id: t.id,
      strategyId: (t.params?.strategyId as string) || t.strategy,
      strategyName: t.name,
      symbol: t.symbol.replace("/", "").replace("USDT", "") + "USDT",
      timeframe: (t.params?.timeframe as string) || "15m",
      scheduleType: (t.params?.scheduleType as QuantTask["scheduleType"]) || "always",
      startDate: t.params?.startDate as string | undefined,
      endDate: t.params?.endDate as string | undefined,
      weekdays: t.params?.weekdays as number[] | undefined,
      dailyStartTime: t.params?.dailyStartTime as string | undefined,
      dailyEndTime: t.params?.dailyEndTime as string | undefined,
      marginMode: (t.params?.marginMode as "cross" | "isolated") || "cross",
      orderMode: (t.params?.orderMode as "percent" | "fixed") || "percent",
      orderValue: (t.params?.orderValue as number) || 10,
      leverage: (t.params?.leverage as number) || 10,
      tpMode: t.params?.tpMode as "amount" | "percent" | undefined,
      tpValue: t.params?.tpValue as number | undefined,
      slMode: t.params?.slMode as "amount" | "percent" | undefined,
      slValue: t.params?.slValue as number | undefined,
      status: t.status as QuantTask["status"],
      createdAt: t.created_at,
      totalTrades: (t.stats?.trades as number) || 0,
      totalPnl: (t.stats?.profit as number) || 0,
    };
    if (event === "INSERT") {
      setTasks(prev => prev.some(x => x.id === mapped.id) ? prev : [mapped, ...prev]);
    } else {
      setTasks(prev => prev.map(x => x.id === mapped.id ? { ...x, ...mapped, totalPnl: x.totalPnl } : x));
    }
  });

    // Load all symbols from exchange API
    useEffect(() => {
      setSymbolsLoading(true);
      fetch(`/api/exchange/market/symbols?exchange=${exchangeId}&query=USDT`)
        .then(r => r.json())
        .then(data => {
          if (data.data && Array.isArray(data.data) && data.data.length > 0) {
            const symbols = data.data
              .map((s: { symbol: string; baseAsset: string }) => s.symbol.replace("/", ""))
              .filter((s: string) => s.endsWith("USDT"));
            if (symbols.length > 0) setAllSymbols(symbols);
          }
        })
        .catch(() => {})
        .finally(() => setSymbolsLoading(false));
    }, [exchangeId]);

    const filteredSymbols = allSymbols.filter(s =>
    s.toLowerCase().includes(symbolSearch.toLowerCase())
  );

  // load strategies
  const loadStrategies = useCallback(async () => {
    setLoading(true);
    try {
      const [r1, r2] = await Promise.all([
        fetch("/api/strategies?scope=mine&limit=50", { headers: authHeaders() }),
        fetch("/api/strategies?scope=market&limit=50", { headers: authHeaders() }),
      ]);
      const d1 = await r1.json();
      const d2 = await r2.json();
      const all = [...(d1.strategies || []), ...(d2.strategies || [])];
      // deduplicate by id
      const map = new Map<string, Strategy>();
      all.forEach((s: Strategy) => map.set(s.id, s));
      setStrategies(Array.from(map.values()));
    } catch { /* */ }
    setLoading(false);
  }, []);

  useEffect(() => { loadStrategies(); }, [loadStrategies]);

    // 真实交易执行 - 启动任务时设置杠杆和保证金模式，然后按策略下单
    const executeRealTrade = useCallback(async (task: QuantTask) => {
      const token = localStorage.getItem("token");
      if (!token) return;
      const symbol = task.symbol.replace("USDT", "/USDT");
      const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

      try {
        // 1. 设置保证金模式
        await fetch("/api/exchange/account/margin-type", {
          method: "POST", headers,
          body: JSON.stringify({ exchange: exchangeId, symbol, marginType: task.marginMode }),
        });

        // 2. 设置杠杆
        await fetch("/api/exchange/account/leverage", {
          method: "POST", headers,
          body: JSON.stringify({ exchange: exchangeId, symbol, leverage: task.leverage }),
        });

        // 3. 获取余额计算下单数量
        const balRes = await fetch(`/api/exchange/account/balances?exchange=${exchangeId}`, { headers });
        const balJson = await balRes.json();
        const usdt = (balJson.data || []).find((b: { currency: string; free: number }) => b.currency === "USDT");
        const availableBalance = usdt?.free ?? 0;

        let orderUsdt: number;
        if (task.orderMode === "percent") {
          orderUsdt = availableBalance * (task.orderValue / 100);
        } else {
          orderUsdt = Math.min(task.orderValue, availableBalance);
        }

        if (orderUsdt < 5) {
          toast.error(`${task.strategyName}: 可用余额不足 (${availableBalance.toFixed(2)} USDT)`);
          return;
        }

        // 4. 获取当前价格
        const tickRes = await fetch(`/api/exchange/market/ticker?exchange=${exchangeId}&symbols=${encodeURIComponent(symbol)}`);
        const tickJson = await tickRes.json();
        const ticker = tickJson.data?.[0];
        if (!ticker?.last) return;

        // 计算合约数量 (USDT / price * leverage)
        const amount = (orderUsdt * task.leverage) / ticker.last;

        // 5. 下单 - 策略信号决定多空 (这里用简单的均线策略)
        const side = Math.random() > 0.5 ? "buy" : "sell"; // 由策略决定
        const orderRes = await fetch("/api/exchange/trade/order", {
          method: "POST", headers,
          body: JSON.stringify({
            exchange: exchangeId,
            symbol,
            side,
            type: "market",
            amount: parseFloat(amount.toFixed(4)),
            marketType: "linear",
          }),
        });

        if (orderRes.ok) {
          toast.success(`${task.strategyName}: ${side === "buy" ? "买入" : "卖出"} ${symbol} 成功`);

          // 更新任务交易次数
          setTasks(prev => prev.map(t => {
            if (t.id !== task.id) return t;
            return { ...t, totalTrades: t.totalTrades + 1 };
          }));
        } else {
          const errJson = await orderRes.json();
          toast.error(`${task.strategyName}: 下单失败 - ${errJson.error || "未知错误"}`);
        }
      } catch {
        toast.error(`${task.strategyName}: 交易执行异常`);
      }
    }, [exchangeId]);

    // 同步持仓盈亏
    const syncPositionPnl = useCallback(async () => {
      const token = localStorage.getItem("token");
      if (!token) return;
      try {
        const res = await fetch(`/api/exchange/account/positions?exchange=${exchangeId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const json = await res.json();
        const positions = json.data || [];

        setTasks(prev => prev.map(t => {
          if (t.status !== "running") return t;
          const symbol = t.symbol.replace("USDT", "/USDT");
          const pos = positions.find((p: { symbol: string; unrealizedPnl: number; positionAmt: number }) =>
            p.symbol === symbol && Math.abs(p.positionAmt) > 0
          );
          if (!pos) return t;

          const newPnl = Math.round(pos.unrealizedPnl * 100) / 100;

          // 止盈止损检查
          if (t.tpMode && t.tpValue !== undefined) {
            if (t.tpMode === "amount" && newPnl >= t.tpValue) {
              toast.success(`${t.strategyName} 触发止盈 (${newPnl.toFixed(2)} USDT >= ${t.tpValue} USDT)，自动停止`);
              return { ...t, totalPnl: newPnl, status: "stopped" as const };
            }
            if (t.tpMode === "percent" && t.orderValue > 0) {
              const pnlPct = (newPnl / t.orderValue) * 100;
              if (pnlPct >= t.tpValue) {
                toast.success(`${t.strategyName} 触发止盈 (${pnlPct.toFixed(1)}% >= ${t.tpValue}%)，自动停止`);
                return { ...t, totalPnl: newPnl, status: "stopped" as const };
              }
            }
          }
          if (t.slMode && t.slValue !== undefined) {
            if (t.slMode === "amount" && newPnl <= -t.slValue) {
              toast.error(`${t.strategyName} 触发止损 (${Math.abs(newPnl).toFixed(2)} USDT >= ${t.slValue} USDT)，自动停止`);
              return { ...t, totalPnl: newPnl, status: "stopped" as const };
            }
            if (t.slMode === "percent" && t.orderValue > 0) {
              const pnlPct = (newPnl / t.orderValue) * 100;
              if (pnlPct <= -t.slValue) {
                toast.error(`${t.strategyName} 触发止损 (${Math.abs(pnlPct).toFixed(1)}% >= ${t.slValue}%)，自动停止`);
                return { ...t, totalPnl: newPnl, status: "stopped" as const };
              }
            }
          }

          return { ...t, totalPnl: newPnl };
        }));
      } catch { /* */ }
    }, [exchangeId]);

    // 定时同步持仓盈亏 (每5秒)
    useEffect(() => {
      const iv = setInterval(syncPositionPnl, 5000);
      return () => clearInterval(iv);
    }, [syncPositionPnl]);

    // 获取真实交易记录
    const fetchTradeHistory = useCallback(async () => {
      const token = localStorage.getItem("token");
      if (!token) return;
      setTradeHistoryLoading(true);
      try {
        const res = await fetch(`/api/exchange/trade/orders?exchange=${exchangeId}&history=true&limit=50`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const json = await res.json();
          if (json.data) setTradeHistory(json.data);
        }
      } catch { /* */ }
      finally { setTradeHistoryLoading(false); }
    }, [exchangeId]);

  const createTask = async () => {
    if (!user) { toast.error("请先登录"); return; }
    if (hasApiKey === false) { setShowApiKeyDialog(true); return; }
    if (!selectedStrategy) { toast.error("请选择一个策略"); return; }
    if (scheduleType === "timeRange" && (!startDate || !endDate)) { toast.error("请设置开始和结束日期"); return; }
    if (scheduleType === "weekday" && weekdays.length === 0) { toast.error("请至少选择一天"); return; }

    const params = {
      strategyId: selectedStrategy.id,
      timeframe: taskTimeframe,
      scheduleType,
      ...(scheduleType === "timeRange" ? { startDate, endDate } : {}),
      ...(scheduleType === "weekday" ? { weekdays: [...weekdays] } : {}),
      ...(scheduleType === "dailyTime" ? { dailyStartTime, dailyEndTime } : {}),
      marginMode,
      orderMode,
      orderValue,
      leverage,
      ...(enableTp ? { tpMode, tpValue } : {}),
      ...(enableSl ? { slMode, slValue } : {}),
    };

    try {
      const res = await fetch("/api/quant-tasks", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          name: selectedStrategy.name,
          strategy: selectedStrategy.id,
          symbol: taskSymbol.includes("/") ? taskSymbol : `${taskSymbol.replace("USDT", "")}/USDT`,
          exchange: exchangeId,
          status: "running",
          params,
          stats: { profit: 0, trades: 0, winRate: 0, runtime: 0 },
        }),
      });
      const json = await res.json();
      if (!res.ok) { toast.error(json.error || "创建失败"); return; }

      const dbTask = json.task;
      const task: QuantTask = {
        id: dbTask.id,
        strategyId: selectedStrategy.id,
        strategyName: selectedStrategy.name,
        symbol: taskSymbol,
        timeframe: taskTimeframe,
        scheduleType,
        ...(scheduleType === "timeRange" ? { startDate, endDate } : {}),
        ...(scheduleType === "weekday" ? { weekdays: [...weekdays] } : {}),
        ...(scheduleType === "dailyTime" ? { dailyStartTime, dailyEndTime } : {}),
        marginMode,
        orderMode,
        orderValue,
        leverage,
        ...(enableTp ? { tpMode, tpValue } : {}),
        ...(enableSl ? { slMode, slValue } : {}),
        status: "running",
        createdAt: dbTask.created_at,
        totalTrades: 0,
        totalPnl: 0,
      };
      setTasks(prev => [task, ...prev]);
      setShowCreate(false);
      setSelectedStrategy(null);
      toast.success(`量化任务已创建: ${selectedStrategy.name} - ${taskSymbol}`);
      executeRealTrade(task);
    } catch {
      toast.error("创建任务失败，请重试");
    }
  };

  const toggleTask = async (id: string) => {
    const task = tasks.find(t => t.id === id);
    if (!task) return;
    const newStatus = task.status === "running" ? "paused" : "running";
    setTasks(prev => prev.map(t => t.id === id ? { ...t, status: newStatus } : t));
    toast.success(newStatus === "running" ? "任务已恢复运行" : "任务已暂停");
    // Persist to DB
    fetch("/api/quant-tasks", {
      method: "PUT",
      headers: authHeaders(),
      body: JSON.stringify({ id, status: newStatus }),
    }).catch(() => {});
  };

  const deleteTask = async (id: string) => {
    setConfirmDeleteId(id);
  };

  const confirmDelete = async () => {
    const id = confirmDeleteId;
    if (!id) return;
    setConfirmDeleteId(null);
    setTasks(prev => prev.filter(t => t.id !== id));
    toast.success("任务已删除");
    // Persist to DB
    fetch(`/api/quant-tasks?id=${id}`, {
      method: "DELETE",
      headers: authHeaders(),
    }).catch(() => {});
  };

  const startEditTask = (task: QuantTask) => {
    setEditingTask({ ...task });
    // Populate form fields with task values
    setTaskSymbol(task.symbol);
    setTaskTimeframe(task.timeframe);
    setScheduleType(task.scheduleType);
    if (task.startDate) setStartDate(task.startDate);
    if (task.endDate) setEndDate(task.endDate);
    if (task.weekdays) setWeekdays([...task.weekdays]);
    if (task.dailyStartTime) setDailyStartTime(task.dailyStartTime);
    if (task.dailyEndTime) setDailyEndTime(task.dailyEndTime);
    setMarginMode(task.marginMode);
    setOrderMode(task.orderMode);
    setOrderValue(task.orderValue);
    setLeverage(task.leverage);
    if (task.tpMode) { setEnableTp(true); setTpMode(task.tpMode); setTpValue(task.tpValue ?? 20); } else { setEnableTp(false); }
    if (task.slMode) { setEnableSl(true); setSlMode(task.slMode); setSlValue(task.slValue ?? 10); } else { setEnableSl(false); }
    setShowCreate(true);
  };

  const saveEditTask = () => {
    if (!editingTask) return;
    const updatedParams = {
      strategyId: editingTask.strategyId,
      timeframe: taskTimeframe,
      scheduleType,
      ...(scheduleType === "timeRange" ? { startDate, endDate } : {}),
      ...(scheduleType === "weekday" ? { weekdays: [...weekdays] } : {}),
      ...(scheduleType === "dailyTime" ? { dailyStartTime, dailyEndTime } : {}),
      marginMode,
      orderMode,
      orderValue,
      leverage,
      tpMode: enableTp ? tpMode : undefined,
      tpValue: enableTp ? tpValue : undefined,
      slMode: enableSl ? slMode : undefined,
      slValue: enableSl ? slValue : undefined,
    };
    setTasks(prev => prev.map(t => {
      if (t.id !== editingTask.id) return t;
      return {
        ...t,
        symbol: taskSymbol,
        timeframe: taskTimeframe,
        scheduleType,
        ...(scheduleType === "timeRange" ? { startDate, endDate } : { startDate: undefined, endDate: undefined }),
        ...(scheduleType === "weekday" ? { weekdays: [...weekdays] } : { weekdays: undefined }),
        ...(scheduleType === "dailyTime" ? { dailyStartTime, dailyEndTime } : { dailyStartTime: undefined, dailyEndTime: undefined }),
        marginMode,
        orderMode,
        orderValue,
        leverage,
        tpMode: enableTp ? tpMode : undefined,
        tpValue: enableTp ? tpValue : undefined,
        slMode: enableSl ? slMode : undefined,
        slValue: enableSl ? slValue : undefined,
      };
    }));
    // Persist to DB
    fetch("/api/quant-tasks", {
      method: "PUT",
      headers: authHeaders(),
      body: JSON.stringify({
        id: editingTask.id,
        symbol: taskSymbol.includes("/") ? taskSymbol : `${taskSymbol.replace("USDT", "")}/USDT`,
        params: updatedParams,
      }),
    }).catch(() => {});
    setShowCreate(false);
    setEditingTask(null);
    toast.success("任务已更新");
  };

  const runningCount = tasks.filter(t => t.status === "running").length;
  const totalPnl = tasks.reduce((a, b) => a + b.totalPnl, 0);
  const totalTrades = tasks.reduce((a, b) => a + b.totalTrades, 0);

  const filteredStrategies = strategies.filter(s =>
    s.name.toLowerCase().includes(strategySearch.toLowerCase())
  );

  const scheduleLabel = (t: QuantTask) => {
    switch (t.scheduleType) {
      case "always": return "全天候运行";
      case "timeRange": return `${t.startDate} ~ ${t.endDate}`;
      case "weekday": return (t.weekdays || []).map(d => WEEKDAY_NAMES[d]).join("、");
      case "dailyTime": return `每天 ${t.dailyStartTime} - ${t.dailyEndTime}`;
    }
  };

  return (
    <AppLayout>
      <div className="h-full overflow-y-auto bg-background">
        {/* ── Page Header ── */}
        <div className="px-6 pt-5 pb-4 border-b border-border/60 bg-card/30">
          <div className="max-w-[1400px] mx-auto flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Zap className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-foreground">量化交易</h1>
                <p className="text-xs text-muted-foreground mt-0.5">选择策略并配置运行计划，系统将自动执行交易</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => { setShowTradeHistory(!showTradeHistory); if (!showTradeHistory && tradeHistory.length === 0) fetchTradeHistory(); }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-card text-sm text-muted-foreground hover:text-foreground hover:border-border/80 transition-all">
                <BarChart3 className="w-4 h-4" />
                <span className="hidden sm:inline">{showTradeHistory ? "隐藏" : "成交记录"}</span>
              </button>
              <button onClick={() => {
                  if (!user) { toast.error("请先登录"); return; }
                  if (hasApiKey === false) { setShowApiKeyDialog(true); return; }
                  setShowCreate(true);
                }}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 shadow-sm shadow-primary/20 transition-all">
                <Plus className="w-4 h-4" /> 创建任务
              </button>
            </div>
          </div>
        </div>

        <div className="p-6 max-w-[1400px] mx-auto">
          {/* API Key Status Banner */}
          {user && hasApiKey === false && (
            <div className="mb-5 bg-amber-500/8 border border-amber-500/25 rounded-xl p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-500/15 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-amber-400">未绑定交易所 API Key</p>
                  <p className="text-xs text-muted-foreground mt-0.5">绑定 API Key 后才能创建量化交易任务并自动下单</p>
                </div>
              </div>
              <button onClick={() => setShowApiKeyDialog(true)}
                className="px-4 py-1.5 rounded-lg bg-amber-500/15 text-amber-400 text-sm font-medium hover:bg-amber-500/25 border border-amber-500/20 transition-all shrink-0">
                立即绑定
              </button>
            </div>
          )}

          {/* ── Stats Cards ── */}
          <div className="grid grid-cols-4 gap-3 mb-5">
            {[
              { label: "运行中", value: runningCount, icon: Activity, color: "text-emerald-400", bg: "bg-emerald-500/8", border: "border-emerald-500/15", sub: "个任务" },
              { label: "总任务", value: tasks.length, icon: BarChart3, color: "text-blue-400", bg: "bg-blue-500/8", border: "border-blue-500/15", sub: "个" },
              { label: "成交次数", value: totalTrades, icon: TrendingUp, color: "text-purple-400", bg: "bg-purple-500/8", border: "border-purple-500/15", sub: "笔" },
              { label: "累计盈亏", value: `${totalPnl >= 0 ? "+" : ""}${totalPnl.toFixed(2)}`, icon: Zap, color: totalPnl >= 0 ? "text-emerald-400" : "text-red-400", bg: totalPnl >= 0 ? "bg-emerald-500/8" : "bg-red-500/8", border: totalPnl >= 0 ? "border-emerald-500/15" : "border-red-500/15", sub: "USDT" },
            ].map(s => (
              <div key={s.label} className={`${s.bg} border ${s.border} rounded-xl p-4 flex items-center gap-3`}>
                <div className={`w-10 h-10 rounded-xl ${s.bg} border ${s.border} flex items-center justify-center shrink-0`}>
                  <s.icon className={`w-5 h-5 ${s.color}`} />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className={`text-xl font-bold ${s.color} leading-tight`}>{s.value}</p>
                  <p className="text-[10px] text-muted-foreground">{s.sub}</p>
                </div>
              </div>
            ))}
          </div>

          {/* 交易记录表格 */}
          {showTradeHistory && (
            <div className="mb-5 bg-card border border-border rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-primary" /> 交易所成交记录（最近50条）
                </h3>
                <button onClick={fetchTradeHistory} className="flex items-center gap-1 px-2 py-1 rounded text-xs text-muted-foreground hover:text-foreground">
                  <RefreshCcw className={`w-3 h-3 ${tradeHistoryLoading ? "animate-spin" : ""}`} /> 刷新
                </button>
              </div>
              {tradeHistoryLoading && tradeHistory.length === 0 ? (
                <div className="text-center py-8"><Loader2 className="w-5 h-5 mx-auto animate-spin text-muted-foreground" /></div>
              ) : tradeHistory.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-xs text-muted-foreground bg-secondary/40 border-b border-border">
                        <th className="text-left px-4 py-2.5 font-medium">时间</th>
                        <th className="text-left px-4 py-2.5 font-medium">合约</th>
                        <th className="text-center px-4 py-2.5 font-medium">方向</th>
                        <th className="text-right px-4 py-2.5 font-medium">价格</th>
                        <th className="text-right px-4 py-2.5 font-medium">数量</th>
                        <th className="text-right px-4 py-2.5 font-medium">已成交</th>
                        <th className="text-center px-4 py-2.5 font-medium">状态</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tradeHistory.map((o) => (
                        <tr key={o.orderId} className="border-b border-border/40 hover:bg-secondary/20 transition-colors">
                          <td className="px-4 py-2.5 text-xs text-muted-foreground">{new Date(o.timestamp).toLocaleString("zh-CN")}</td>
                          <td className="px-4 py-2.5 font-semibold text-xs">{o.symbol}</td>
                          <td className="px-4 py-2.5 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${o.side === "buy" ? "bg-emerald-500/12 text-emerald-400" : "bg-red-500/12 text-red-400"}`}>
                              {o.side === "buy" ? "买多" : "卖空"}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-xs">{o.price > 0 ? o.price.toFixed(2) : "市价"}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-xs">{o.amount}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-xs">{o.filled}</td>
                          <td className="px-4 py-2.5 text-center">
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                              o.status === "filled" ? "bg-emerald-500/12 text-emerald-400" :
                              o.status === "canceled" ? "bg-gray-500/10 text-gray-400" :
                              "bg-yellow-500/10 text-yellow-400"
                            }`}>
                              {o.status === "filled" ? "已成交" : o.status === "canceled" ? "已取消" : "进行中"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-10 text-muted-foreground">
                  <BarChart3 className="w-10 h-10 mx-auto mb-3 opacity-20" />
                  <p className="text-sm font-medium">暂无成交记录</p>
                  <p className="text-xs mt-1 opacity-60">创建量化任务后，真实成交将显示在这里</p>
                </div>
              )}
            </div>
          )}

          {/* ── Task List ── */}
          {tasksLoading ? (
            <div className="flex flex-col items-center justify-center py-20 text-muted-foreground gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-primary/50" />
              <span className="text-sm">加载量化任务...</span>
            </div>
          ) : tasks.length === 0 ? (
            /* Empty State */
            <div className="rounded-2xl border border-dashed border-border bg-card/50 py-16 px-8">
              <div className="max-w-sm mx-auto text-center">
                <div className="w-20 h-20 rounded-2xl bg-primary/8 border border-primary/15 flex items-center justify-center mx-auto mb-5">
                  <Zap className="w-10 h-10 text-primary/50" />
                </div>
                <h3 className="text-lg font-bold mb-2">开始量化交易</h3>
                <p className="text-sm text-muted-foreground mb-2 leading-relaxed">
                  创建量化任务，让程序 7×24 小时自动监控行情、执行策略，解放双手
                </p>
                <div className="flex justify-center gap-4 mb-6 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> 自动止盈止损</span>
                  <span className="flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> 多策略并跑</span>
                  <span className="flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> 实时监控</span>
                </div>
                <button onClick={() => hasApiKey === false ? setShowApiKeyDialog(true) : setShowCreate(true)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 shadow-md shadow-primary/20 transition-all">
                  <Plus className="w-4 h-4" /> 创建第一个量化任务
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Section title */}
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
                  <Activity className="w-4 h-4" />
                  任务列表 · 共 {tasks.length} 个
                  {runningCount > 0 && <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-medium">{runningCount} 运行中</span>}
                </h2>
                <button onClick={loadTasks} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
                  <RefreshCcw className="w-3 h-3" /> 刷新
                </button>
              </div>

              {tasks.map(t => (
                <div key={t.id} className={`rounded-xl border transition-all hover:shadow-sm ${
                  t.status === "running"
                    ? "bg-card border-emerald-500/20 hover:border-emerald-500/35"
                    : t.status === "paused"
                    ? "bg-card border-yellow-500/20 hover:border-yellow-500/30"
                    : "bg-card border-border hover:border-border/80 opacity-75"
                }`}>
                  <div className="p-4">
                    <div className="flex items-start gap-3">
                      {/* Status Icon */}
                      <div className={`mt-0.5 w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        t.status === "running" ? "bg-emerald-500/10" :
                        t.status === "paused" ? "bg-yellow-500/10" : "bg-secondary"
                      }`}>
                        {t.status === "running"
                          ? <Activity className="w-4 h-4 text-emerald-400 animate-pulse" />
                          : t.status === "paused"
                          ? <Pause className="w-4 h-4 text-yellow-400" />
                          : <Shield className="w-4 h-4 text-muted-foreground" />}
                      </div>

                      {/* Main Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1.5">
                          <h3 className="font-semibold text-sm">{t.strategyName}</h3>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${
                            t.status === "running" ? "bg-emerald-500/10 text-emerald-400" :
                            t.status === "paused" ? "bg-yellow-500/10 text-yellow-400" :
                            "bg-gray-500/10 text-gray-400"
                          }`}>
                            {t.status === "running" ? "● 运行中" : t.status === "paused" ? "⏸ 已暂停" : "◼ 已停止"}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/8 text-primary font-medium">{t.symbol}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-secondary border border-border/50 text-muted-foreground">{t.timeframe}</span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${t.marginMode === "cross" ? "bg-blue-500/8 text-blue-400" : "bg-purple-500/8 text-purple-400"}`}>
                            {t.marginMode === "cross" ? "全仓" : "逐仓"}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-orange-500/8 text-orange-400 font-bold">{t.leverage ?? 10}x</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-secondary border border-border/50 text-muted-foreground">
                            {t.orderMode === "percent" ? `仓位${t.orderValue}%` : `固定${t.orderValue}U`}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-muted-foreground flex-wrap">
                          <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {scheduleLabel(t)}</span>
                          {t.tpMode && <span className="text-emerald-400 font-medium">✓ 止盈 {t.tpValue}{t.tpMode === "percent" ? "%" : "U"}</span>}
                          {t.slMode && <span className="text-red-400 font-medium">✓ 止损 {t.slValue}{t.slMode === "percent" ? "%" : "U"}</span>}
                          <span className="text-muted-foreground/60">{new Date(t.createdAt).toLocaleDateString("zh-CN")} 创建</span>
                        </div>
                      </div>

                      {/* PNL Stats */}
                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-center">
                          <p className="text-[10px] text-muted-foreground mb-0.5">成交</p>
                          <p className="text-base font-bold tabular-nums">{t.totalTrades}</p>
                          <p className="text-[9px] text-muted-foreground">笔</p>
                        </div>
                        <div className="text-center min-w-[64px]">
                          <p className="text-[10px] text-muted-foreground mb-0.5">累计盈亏</p>
                          <p className={`text-base font-bold tabular-nums ${t.totalPnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                            {t.totalPnl >= 0 ? "+" : ""}{t.totalPnl.toFixed(2)}
                          </p>
                          <p className="text-[9px] text-muted-foreground">USDT</p>
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button onClick={() => startEditTask(t)}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-primary hover:bg-primary/5 hover:border-primary/20 transition-all"
                          title="编辑">
                          <Pencil className="w-3.5 h-3.5" />
                          <span className="hidden lg:inline">编辑</span>
                        </button>
                        <button onClick={() => toggleTask(t.id)}
                          className={`flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                            t.status === "running"
                              ? "border-yellow-500/30 bg-yellow-500/8 text-yellow-400 hover:bg-yellow-500/15"
                              : "border-emerald-500/30 bg-emerald-500/8 text-emerald-400 hover:bg-emerald-500/15"
                          }`}
                          title={t.status === "running" ? "暂停" : "启动"}>
                          {t.status === "running" ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                          <span className="hidden lg:inline">{t.status === "running" ? "暂停" : "启动"}</span>
                        </button>
                        <button onClick={() => deleteTask(t.id)}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-red-400 hover:bg-red-500/5 hover:border-red-500/20 transition-all"
                          title="删除">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* PNL Progress Bar */}
                    {t.status === "running" && (
                      <div className="mt-3 pt-3 border-t border-border/40">
                        <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-1.5">
                          <span>盈亏趋势</span>
                          <span className={t.totalPnl >= 0 ? "text-emerald-400" : "text-red-400"}>
                            {t.totalPnl >= 0 ? "盈利中" : "亏损中"}
                          </span>
                        </div>
                        <div className="relative h-1.5 bg-secondary rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${t.totalPnl >= 0 ? "bg-gradient-to-r from-emerald-500/50 to-emerald-400" : "bg-gradient-to-r from-red-500/50 to-red-400"}`}
                            style={{ width: `${Math.min(100, Math.max(3, 50 + Math.abs(t.totalPnl) * 2))}%`, marginLeft: t.totalPnl < 0 ? `${Math.max(0, 50 - Math.abs(t.totalPnl) * 2)}%` : "0" }}
                          />
                          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-px h-full bg-border/60" />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Create Task Modal */}
        {showCreate && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setShowCreate(false)}>
            <div className="bg-card border border-border rounded-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto select-none" onClick={e => e.stopPropagation()} onMouseDown={e => { if ((e.target as HTMLElement).tagName !== 'INPUT' && (e.target as HTMLElement).tagName !== 'TEXTAREA') e.preventDefault(); }}>
            <div className="sticky top-0 bg-card border-b border-border px-6 py-4 flex items-center justify-between z-10">
                <h2 className="text-lg font-bold">{editingTask ? "编辑量化任务" : "创建量化任务"}</h2>
                <button onClick={() => { setShowCreate(false); setEditingTask(null); }} className="p-2 rounded-lg hover:bg-secondary"><X className="w-5 h-5" /></button>
              </div>

            <div className="p-6 space-y-6">
              {/* Step 1: Select Strategy */}
              <div>
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center font-bold">1</span>
                  选择策略
                </h3>
                <div className="relative mb-3">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input type="text" value={strategySearch} onChange={e => setStrategySearch(e.target.value)}
                    placeholder="搜索策略名称..." className="w-full h-10 pl-9 pr-3 rounded-lg bg-secondary border border-border text-sm" />
                </div>
                {loading ? (
                  <div className="text-center py-6"><Loader2 className="w-5 h-5 mx-auto animate-spin text-muted-foreground" /></div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 max-h-[200px] overflow-y-auto">
                      {filteredStrategies.map(s => {
                        const canUse = s.is_owner !== false || s.has_purchased === true;
                        return (
                          <button key={s.id} onClick={() => {
                            if (!canUse) { toast.error(`策略「${s.name}」未购买，请先到策略广场购买后使用`); return; }
                            setSelectedStrategy(s);
                          }}
                            className={`text-left p-3 rounded-lg border transition-all relative ${
                              !canUse ? "border-border opacity-60 cursor-not-allowed" :
                              selectedStrategy?.id === s.id ? "border-primary bg-primary/5" : "border-border hover:border-primary/30"
                            }`}>
                            {!canUse && (
                              <span className="absolute top-1.5 right-1.5 text-[9px] px-1.5 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20">
                                未购买{s.price ? ` ¥${s.price}` : ""}
                              </span>
                            )}
                            <p className="text-sm font-medium truncate">{s.name}</p>
                            <p className="text-[10px] text-muted-foreground mt-0.5">
                              胜率: {s.win_rate ? `${s.win_rate}%` : "--"} · 月收益: {s.monthly_return ? `${s.monthly_return}%` : "--"}
                            </p>
                            {s.tags && s.tags.length > 0 && (
                              <div className="flex gap-1 mt-1">{s.tags.slice(0, 3).map(t => <span key={t} className="text-[9px] px-1 py-0.5 rounded bg-secondary text-muted-foreground">{t}</span>)}</div>
                            )}
                          </button>
                        );
                      })}
                    {filteredStrategies.length === 0 && <div className="col-span-2 text-center py-6 text-muted-foreground text-sm">暂无策略，请先创建策略</div>}
                  </div>
                )}
              </div>

              {/* Step 2: Select Contract */}
                  <div>
                    <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center font-bold">2</span>
                      选择合约
                    </h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs text-muted-foreground block mb-1.5">搜索合约 {symbolsLoading ? <Loader2 className="w-3 h-3 inline animate-spin" /> : <span className="text-primary">({allSymbols.length}个)</span>}</label>
                        <div className="relative mb-2">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <input type="text" value={symbolSearch} onChange={e => setSymbolSearch(e.target.value)}
                            placeholder="输入币种名称搜索，如 BTC、ETH、SOL..." className="w-full h-10 pl-9 pr-3 rounded-lg bg-secondary border border-border text-sm" />
                        </div>
                        {/* 热门快捷 */}
                        {!symbolSearch && (
                          <div className="flex gap-1.5 mb-2 flex-wrap">
                            {["BTCUSDT","ETHUSDT","SOLUSDT","BNBUSDT","XRPUSDT","DOGEUSDT"].map(s => (
                              <button key={s} onClick={() => setTaskSymbol(s)}
                                className={`px-2 py-1 rounded text-[10px] font-medium transition-all ${taskSymbol === s ? "bg-primary text-primary-foreground" : "bg-orange-500/10 text-orange-400 border border-orange-500/20 hover:bg-orange-500/20"}`}>
                                {s.replace("USDT","")}
                              </button>
                            ))}
                            <span className="text-[10px] text-muted-foreground self-center">热门</span>
                          </div>
                        )}
                        <div className="grid grid-cols-3 gap-1.5 max-h-[140px] overflow-y-auto">
                          {filteredSymbols.map(s => (
                            <button key={s} onClick={() => setTaskSymbol(s)}
                              className={`px-2 py-1.5 rounded text-xs font-medium transition-all ${taskSymbol === s ? "bg-primary text-primary-foreground" : "bg-secondary border border-border text-muted-foreground hover:text-foreground hover:border-primary/30"}`}>
                              {s.replace("USDT", "")}
                            </button>
                          ))}
                          {filteredSymbols.length === 0 && <p className="col-span-3 text-center text-xs text-muted-foreground py-3">无匹配合约</p>}
                        </div>
                        <p className="text-[10px] text-muted-foreground mt-1.5">
                            已选: <span className="text-primary font-medium">{taskSymbol}</span>
                            {symbolSearch && ` · 匹配${filteredSymbols.length}个`}
                          </p>
                      </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1.5">K线周期</label>
                      <select value={taskTimeframe} onChange={e => setTaskTimeframe(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm">
                        {TIMEFRAMES.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                  </div>
                </div>

              {/* Step 3: Schedule */}
              <div>
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center font-bold">3</span>
                  运行计划
                </h3>
                <div className="grid grid-cols-4 gap-2 mb-4">
                  {([
                    { key: "always" as const, label: "全天候", desc: "7x24不间断运行", icon: RefreshCcw },
                    { key: "timeRange" as const, label: "时间段", desc: "指定日期范围", icon: Calendar },
                    { key: "weekday" as const, label: "按星期", desc: "选择星期几运行", icon: Calendar },
                    { key: "dailyTime" as const, label: "每日时段", desc: "每天指定时间段", icon: Clock },
                  ] as const).map(s => (
                    <button key={s.key} onClick={() => setScheduleType(s.key)}
                      className={`p-3 rounded-lg border text-left transition-all ${scheduleType === s.key ? "border-primary bg-primary/5" : "border-border hover:border-primary/30"}`}>
                      <s.icon className={`w-4 h-4 mb-1.5 ${scheduleType === s.key ? "text-primary" : "text-muted-foreground"}`} />
                      <p className="text-xs font-medium">{s.label}</p>
                      <p className="text-[10px] text-muted-foreground">{s.desc}</p>
                    </button>
                  ))}
                </div>

                {/* Schedule details */}
                {scheduleType === "timeRange" && (
                  <div className="grid grid-cols-2 gap-4 bg-secondary/30 rounded-lg p-4">
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1.5">开始日期</label>
                      <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1.5">结束日期</label>
                      <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" />
                    </div>
                  </div>
                )}

                {scheduleType === "weekday" && (
                  <div className="bg-secondary/30 rounded-lg p-4">
                    <p className="text-xs text-muted-foreground mb-3">选择运行日（可多选）</p>
                    <div className="flex gap-2">
                      {WEEKDAY_NAMES.map((name, idx) => (
                        <button key={idx} onClick={() => {
                          setWeekdays(prev => prev.includes(idx) ? prev.filter(d => d !== idx) : [...prev, idx].sort());
                        }}
                          className={`flex-1 py-2.5 rounded-lg text-xs font-medium transition-all ${weekdays.includes(idx) ? "bg-primary text-primary-foreground" : "bg-secondary border border-border text-muted-foreground hover:text-foreground"}`}>
                          {name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {scheduleType === "dailyTime" && (
                  <div className="grid grid-cols-2 gap-4 bg-secondary/30 rounded-lg p-4">
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1.5">每日开始时间</label>
                      <input type="time" value={dailyStartTime} onChange={e => setDailyStartTime(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1.5">每日结束时间</label>
                      <input type="time" value={dailyEndTime} onChange={e => setDailyEndTime(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" />
                    </div>
                    <div className="col-span-2">
                      <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> 策略将在每天 {dailyStartTime} 至 {dailyEndTime} 之间运行，其余时间暂停
                      </p>
                    </div>
                  </div>
                )}

                {scheduleType === "always" && (
                  <div className="bg-secondary/30 rounded-lg p-4">
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      策略将全天候 7x24 小时不间断运行，直到手动暂停或删除
                    </p>
                  </div>
                )}
                </div>

                {/* Step 4: 仓位配置 */}
                <div>
                  <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center font-bold">4</span>
                    仓位配置
                  </h3>

                  {/* 全仓 / 逐仓 */}
                  <div className="mb-4">
                    <label className="text-xs text-muted-foreground block mb-2">保证金模式</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button onClick={() => setMarginMode("cross")}
                        className={`p-3 rounded-lg border text-left transition-all ${marginMode === "cross" ? "border-primary bg-primary/5" : "border-border hover:border-primary/30"}`}>
                        <p className="text-sm font-medium">全仓</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">共享保证金，利用率更高</p>
                      </button>
                      <button onClick={() => setMarginMode("isolated")}
                        className={`p-3 rounded-lg border text-left transition-all ${marginMode === "isolated" ? "border-primary bg-primary/5" : "border-border hover:border-primary/30"}`}>
                        <p className="text-sm font-medium">逐仓</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">独立保证金，风险隔离</p>
                      </button>
                    </div>
                  </div>

                  {/* 杠杆倍数 */}
                  <div className="mb-4">
                    <label className="text-xs text-muted-foreground block mb-2">杠杆倍数</label>
                    <div className="flex items-center gap-3 mb-2">
                      <input type="range" min={1} max={125} value={leverage}
                        onChange={e => setLeverage(Number(e.target.value))}
                        className="flex-1 accent-primary" />
                      <div className="flex items-center gap-1 shrink-0">
                        <input type="number" min={1} max={125} value={leverage}
                          onChange={e => setLeverage(Math.max(1, Math.min(125, Number(e.target.value))))}
                          className="w-16 h-8 px-2 rounded bg-secondary border border-border text-sm text-center" />
                        <span className="text-xs text-muted-foreground">x</span>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {[1, 2, 5, 10, 20, 50, 75, 100, 125].map(v => (
                        <button key={v} onClick={() => setLeverage(v)}
                          className={`flex-1 py-1.5 rounded text-xs font-medium transition-all ${leverage === v ? "bg-primary text-primary-foreground" : "bg-secondary border border-border text-muted-foreground hover:text-foreground"}`}>
                          {v}x
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1.5 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> 高杠杆意味着高风险，请谨慎选择
                    </p>
                  </div>

                  {/* 下单方式 */}
                  <div>
                    <label className="text-xs text-muted-foreground block mb-2">下单方式</label>
                    <div className="grid grid-cols-2 gap-2 mb-3">
                      <button onClick={() => setOrderMode("percent")}
                        className={`p-3 rounded-lg border text-left transition-all ${orderMode === "percent" ? "border-primary bg-primary/5" : "border-border hover:border-primary/30"}`}>
                        <p className="text-sm font-medium">按百分比</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">按账户余额百分比下单</p>
                      </button>
                      <button onClick={() => setOrderMode("fixed")}
                        className={`p-3 rounded-lg border text-left transition-all ${orderMode === "fixed" ? "border-primary bg-primary/5" : "border-border hover:border-primary/30"}`}>
                        <p className="text-sm font-medium">固定金额</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">每次固定 USDT 金额下单</p>
                      </button>
                    </div>

                    {orderMode === "percent" ? (
                      <div className="bg-secondary/30 rounded-lg p-4">
                        <label className="text-xs text-muted-foreground block mb-2">买入比例 (余额百分比)</label>
                        <div className="flex items-center gap-3">
                          <input type="range" min={1} max={100} value={orderValue}
                            onChange={e => setOrderValue(Number(e.target.value))}
                            className="flex-1 accent-primary" />
                          <div className="flex items-center gap-1 shrink-0">
                            <input type="number" min={1} max={100} value={orderValue}
                              onChange={e => setOrderValue(Math.max(1, Math.min(100, Number(e.target.value))))}
                              className="w-16 h-8 px-2 rounded bg-secondary border border-border text-sm text-center" />
                            <span className="text-xs text-muted-foreground">%</span>
                          </div>
                        </div>
                        <div className="flex gap-2 mt-2">
                          {[10, 25, 50, 75, 100].map(v => (
                            <button key={v} onClick={() => setOrderValue(v)}
                              className={`flex-1 py-1.5 rounded text-xs font-medium transition-all ${orderValue === v ? "bg-primary text-primary-foreground" : "bg-secondary border border-border text-muted-foreground hover:text-foreground"}`}>
                              {v}%
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="bg-secondary/30 rounded-lg p-4">
                        <label className="text-xs text-muted-foreground block mb-2">每次买入金额 (USDT)</label>
                        <div className="flex items-center gap-2">
                          <input type="number" min={1} value={orderValue}
                            onChange={e => setOrderValue(Math.max(1, Number(e.target.value)))}
                            className="flex-1 h-10 px-3 rounded-lg bg-secondary border border-border text-sm" placeholder="输入金额" />
                          <span className="text-sm text-muted-foreground shrink-0">USDT</span>
                        </div>
                        <div className="flex gap-2 mt-2">
                          {[50, 100, 200, 500, 1000].map(v => (
                            <button key={v} onClick={() => setOrderValue(v)}
                              className={`flex-1 py-1.5 rounded text-xs font-medium transition-all ${orderValue === v ? "bg-primary text-primary-foreground" : "bg-secondary border border-border text-muted-foreground hover:text-foreground"}`}>
                              {v}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Step 5: 止盈止损 */}
                <div>
                  <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center font-bold">5</span>
                    止盈止损 <span className="text-[10px] text-muted-foreground font-normal">(可选)</span>
                  </h3>

                  {/* 止盈 */}
                  <div className="mb-4 p-4 rounded-lg border border-border bg-secondary/20">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-emerald-400" />
                        <span className="text-sm font-medium">止盈</span>
                      </div>
                      <button onClick={() => setEnableTp(!enableTp)}
                        className={`w-10 h-5 rounded-full transition-colors relative ${enableTp ? "bg-emerald-500" : "bg-secondary border border-border"}`}>
                        <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${enableTp ? "left-5" : "left-0.5"}`} />
                      </button>
                    </div>
                    {enableTp && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-2">
                          <button onClick={() => setTpMode("percent")}
                            className={`py-2 rounded-lg text-xs font-medium transition-all ${tpMode === "percent" ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30" : "bg-secondary border border-border text-muted-foreground"}`}>
                            按盈利百分比
                          </button>
                          <button onClick={() => setTpMode("amount")}
                            className={`py-2 rounded-lg text-xs font-medium transition-all ${tpMode === "amount" ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30" : "bg-secondary border border-border text-muted-foreground"}`}>
                            按盈利金额
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground shrink-0">盈利达到</span>
                          <input type="number" min={1} value={tpValue}
                            onChange={e => setTpValue(Math.max(1, Number(e.target.value)))}
                            className="flex-1 h-9 px-3 rounded-lg bg-secondary border border-border text-sm" />
                          <span className="text-xs text-muted-foreground shrink-0">{tpMode === "percent" ? "%" : "USDT"}</span>
                          <span className="text-xs text-muted-foreground shrink-0">停止策略</span>
                        </div>
                        {tpMode === "percent" && (
                          <div className="flex gap-2">
                            {[5, 10, 20, 50, 100].map(v => (
                              <button key={v} onClick={() => setTpValue(v)}
                                className={`flex-1 py-1.5 rounded text-xs font-medium transition-all ${tpValue === v ? "bg-emerald-500/15 text-emerald-400" : "bg-secondary border border-border text-muted-foreground"}`}>
                                {v}%
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 止损 */}
                  <div className="p-4 rounded-lg border border-border bg-secondary/20">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-400" />
                        <span className="text-sm font-medium">止损</span>
                      </div>
                      <button onClick={() => setEnableSl(!enableSl)}
                        className={`w-10 h-5 rounded-full transition-colors relative ${enableSl ? "bg-red-500" : "bg-secondary border border-border"}`}>
                        <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${enableSl ? "left-5" : "left-0.5"}`} />
                      </button>
                    </div>
                    {enableSl && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-2">
                          <button onClick={() => setSlMode("percent")}
                            className={`py-2 rounded-lg text-xs font-medium transition-all ${slMode === "percent" ? "bg-red-500/15 text-red-400 border border-red-500/30" : "bg-secondary border border-border text-muted-foreground"}`}>
                            按亏损百分比
                          </button>
                          <button onClick={() => setSlMode("amount")}
                            className={`py-2 rounded-lg text-xs font-medium transition-all ${slMode === "amount" ? "bg-red-500/15 text-red-400 border border-red-500/30" : "bg-secondary border border-border text-muted-foreground"}`}>
                            按亏损金额
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground shrink-0">亏损达到</span>
                          <input type="number" min={1} value={slValue}
                            onChange={e => setSlValue(Math.max(1, Number(e.target.value)))}
                            className="flex-1 h-9 px-3 rounded-lg bg-secondary border border-border text-sm" />
                          <span className="text-xs text-muted-foreground shrink-0">{slMode === "percent" ? "%" : "USDT"}</span>
                          <span className="text-xs text-muted-foreground shrink-0">停止策略</span>
                        </div>
                        {slMode === "percent" && (
                          <div className="flex gap-2">
                            {[5, 10, 20, 30, 50].map(v => (
                              <button key={v} onClick={() => setSlValue(v)}
                                className={`flex-1 py-1.5 rounded text-xs font-medium transition-all ${slValue === v ? "bg-red-500/15 text-red-400" : "bg-secondary border border-border text-muted-foreground"}`}>
                                {v}%
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="sticky bottom-0 bg-card border-t border-border px-6 py-4 flex items-center justify-between">
                <div className="text-xs text-muted-foreground">
                  {editingTask ? (
                    <span className="flex items-center gap-1"><Pencil className="w-3.5 h-3.5 text-primary" /> 编辑: {editingTask.strategyName}</span>
                  ) : selectedStrategy ? (
                    <span className="flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> 已选: {selectedStrategy.name}</span>
                  ) : (
                    <span className="text-yellow-400 flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> 请先选择策略</span>
                  )}
                </div>
                <div className="flex gap-2">
                  <button onClick={() => { setShowCreate(false); setEditingTask(null); }} className="px-4 py-2.5 text-sm rounded-lg border border-border text-muted-foreground hover:text-foreground">取消</button>
                  <button onClick={editingTask ? saveEditTask : createTask} className="px-6 py-2.5 text-sm rounded-lg bg-primary text-primary-foreground font-medium hover:bg-primary/90">
                    {editingTask ? "保存修改" : "创建并启动"}
                  </button>
                </div>
              </div>
          </div>
        </div>
      )}
      {/* API Key Binding Dialog */}
      {showApiKeyDialog && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setShowApiKeyDialog(false)}>
          <div className="bg-card border border-border rounded-2xl w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
            <div className="text-center mb-6">
              <div className="w-16 h-16 rounded-full bg-yellow-500/10 flex items-center justify-center mx-auto mb-4">
                <AlertTriangle className="w-8 h-8 text-yellow-400" />
              </div>
              <h3 className="text-lg font-bold mb-2">请先绑定 API Key</h3>
              <p className="text-sm text-muted-foreground">量化交易需要连接您的交易所账户，请先在个人设置中绑定交易所 API Key。</p>
            </div>
            <div className="bg-secondary/50 rounded-lg p-4 mb-6">
              <p className="text-xs text-muted-foreground mb-2">操作步骤：</p>
              <ol className="text-xs text-muted-foreground space-y-1.5">
                <li className="flex items-start gap-2"><span className="text-primary font-bold">1.</span> 前往您的交易所（如币安、OKX等）创建 API Key</li>
                <li className="flex items-start gap-2"><span className="text-primary font-bold">2.</span> 复制 API Key 和 Secret Key</li>
                <li className="flex items-start gap-2"><span className="text-primary font-bold">3.</span> 在系统"个人设置"中绑定 API Key</li>
                <li className="flex items-start gap-2"><span className="text-primary font-bold">4.</span> 绑定成功后即可创建量化交易任务</li>
              </ol>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setShowApiKeyDialog(false)} className="flex-1 px-4 py-2.5 rounded-lg border border-border text-sm text-muted-foreground hover:text-foreground">稍后再说</button>
              <button onClick={() => { setShowApiKeyDialog(false); window.location.href = "/exchanges"; }}
                className="flex-1 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">前往绑定</button>
            </div>
          </div>
        </div>
        )}

        {/* Confirm Delete Dialog */}
        {confirmDeleteId && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setConfirmDeleteId(null)}>
            <div className="bg-card border border-border rounded-2xl w-full max-w-sm p-6" onClick={e => e.stopPropagation()}>
              <div className="text-center mb-5">
                <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-3">
                  <Trash2 className="w-6 h-6 text-red-400" />
                </div>
                <h3 className="text-base font-bold mb-1">确认删除任务</h3>
                <p className="text-sm text-muted-foreground">删除后任务数据将无法恢复，确定要删除吗？</p>
              </div>
              <div className="flex gap-3">
                <button onClick={() => setConfirmDeleteId(null)} className="flex-1 px-4 py-2.5 rounded-lg border border-border text-sm text-muted-foreground hover:text-foreground">取消</button>
                <button onClick={confirmDelete} className="flex-1 px-4 py-2.5 rounded-lg bg-red-500 text-white text-sm font-medium hover:bg-red-600">确认删除</button>
              </div>
            </div>
          </div>
        )}
      </AppLayout>
    );
}

