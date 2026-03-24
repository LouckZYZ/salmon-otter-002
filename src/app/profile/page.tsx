"use client";

import AppLayout from "@/components/app-layout";
import {
  User, Star, Heart, TrendingUp, Users, DollarSign, Copy, Eye,
  BarChart3, Settings, ChevronRight, Award, Wallet, RefreshCw,
  Loader2, AlertCircle, Activity, Shield,
} from "lucide-react";
import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/lib/auth-context";
import { useExchange } from "@/lib/exchange-context";

function authHeaders() {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

interface ExchangeBalance {
  currency: string;
  free: number;
  locked: number;
  total: number;
}

interface AccountInfo {
  totalEquity: number;
  availableBalance: number;
  unrealizedPnl: number;
  marginUsed: number;
}

interface Position {
  symbol: string;
  side: string;
  size: number;
  entryPrice: number;
  markPrice: number;
  unrealizedPnl: number;
  unrealizedPnlPercent?: number;
  leverage: number;
  marginType: string;
  margin?: number;
  notionalValue?: number;
}

interface OrderRecord {
  orderId: string;
  symbol: string;
  side: string;
  type: string;
  price: number;
  amount: number;
  filled: number;
  status: string;
  timestamp: number;
  avgPrice?: number;
  pnl?: number;
}

type Tab = "overview" | "positions" | "orders" | "strategies";

export default function ProfilePage() {
  const { user } = useAuth();
  const { exchangeId, exchangeMeta } = useExchange();
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [loading, setLoading] = useState(true);

    // Real exchange data
    const [balances, setBalances] = useState<ExchangeBalance[]>([]);
    const [accountInfo, setAccountInfo] = useState<AccountInfo | null>(null);
    const [positions, setPositions] = useState<Position[]>([]);
    const [orders, setOrders] = useState<OrderRecord[]>([]);
    const [ordersLoading, setOrdersLoading] = useState(false);
    const [fetchError, setFetchError] = useState<string | null>(null);

  // Quant stats from API
  const [quantStats, setQuantStats] = useState({ running: 0, total: 0, trades: 0, pnl: 0 });

  const fetchAccountData = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) { setLoading(false); setFetchError("请先登录"); return; }
    setFetchError(null);
    try {
      // 先尝试获取账户信息（包含余额）
      const infoRes = await fetch(`/api/exchange/account/info?exchange=${exchangeId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (infoRes.ok) {
        const json = await infoRes.json();
        if (json.data) {
          setAccountInfo({
            totalEquity: json.data.totalEquity ?? 0,
            availableBalance: json.data.availableBalance ?? 0,
            unrealizedPnl: json.data.unrealizedPnl ?? 0,
            marginUsed: json.data.marginUsed ?? 0,
          });
          // getAccountInfo also returns balances
          if (json.data.balances && Array.isArray(json.data.balances)) {
            setBalances(json.data.balances);
          }
        }
      } else {
        const errJson = await infoRes.json().catch(() => ({}));
        setFetchError(errJson.error || `获取账户信息失败 (${infoRes.status})`);
      }

      // 单独获取余额（作为补充）
      const balRes = await fetch(`/api/exchange/account/balances?exchange=${exchangeId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (balRes.ok) {
        const json = await balRes.json();
        if (json.data && Array.isArray(json.data) && json.data.length > 0) {
          setBalances(json.data);
        }
      }

      // 获取持仓
      const posRes = await fetch(`/api/exchange/account/positions?exchange=${exchangeId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (posRes.ok) {
        const json = await posRes.json();
        if (json.data) setPositions(json.data.filter((p: Position) => p.size > 0));
      }
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : "网络请求失败");
    }
    finally { setLoading(false); }
  }, [exchangeId]);

  const fetchOrders = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) return;
    setOrdersLoading(true);
    try {
      const res = await fetch(`/api/exchange/trade/orders?exchange=${exchangeId}&history=true&limit=50`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        if (json.data) setOrders(json.data);
      }
    } catch { /* */ }
    finally { setOrdersLoading(false); }
  }, [exchangeId]);

  useEffect(() => {
    fetchAccountData();
  }, [fetchAccountData]);

  useEffect(() => {
    if (activeTab === "orders" && orders.length === 0) fetchOrders();
  }, [activeTab, orders.length, fetchOrders]);

  // Auto refresh every 10s
  useEffect(() => {
    const iv = setInterval(fetchAccountData, 10000);
    return () => clearInterval(iv);
  }, [fetchAccountData]);

  // Quant sync from API
  useEffect(() => {
    const sync = async () => {
      const token = localStorage.getItem("token");
      if (!token) return;
      try {
        const res = await fetch("/api/quant-tasks", {
          headers: { Authorization: `Bearer ${token}` },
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
    sync();
    const iv = setInterval(sync, 15000);
    return () => clearInterval(iv);
  }, []);

  const usdtBal = balances.find(b => b.currency === "USDT");
  const totalEquity = accountInfo?.totalEquity ?? usdtBal?.total ?? 0;
  const available = accountInfo?.availableBalance ?? usdtBal?.free ?? 0;
  const frozen = usdtBal?.locked ?? 0;
  const unrealizedPnl = accountInfo?.unrealizedPnl ?? 0;
  const marginUsed = accountInfo?.marginUsed ?? 0;

  // Non-zero balances
  const nonZeroBalances = balances.filter(b => b.total > 0.001);

  return (
    <AppLayout>
      <div className="h-full overflow-y-auto">
        {/* Profile Header */}
        <div className="bg-gradient-to-r from-primary/10 via-primary/5 to-transparent border-b border-border">
          <div className="max-w-7xl mx-auto px-6 py-8">
            <div className="flex items-start gap-5">
              <div className="w-20 h-20 rounded-2xl bg-primary/20 flex items-center justify-center shrink-0">
                <User className="w-10 h-10 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 mb-1">
                  <h1 className="text-2xl font-bold">{user?.username || "用户"}</h1>
                  <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-medium">
                    <Award className="w-3 h-3 inline mr-1" />{exchangeMeta.name} 已连接
                  </span>
                </div>
                <p className="text-sm text-muted-foreground mb-3">{user?.email || "量化交易用户"}</p>
                <div className="flex items-center gap-6 text-sm">
                  <span className="text-muted-foreground">
                    交易所: <span className="text-foreground font-medium">{exchangeMeta.name}</span>
                  </span>
                  <span className="text-muted-foreground">
                    持仓数: <span className="text-foreground font-mono">{positions.length}</span>
                  </span>
                  <span className="text-muted-foreground">
                    量化任务: <span className="text-foreground font-mono">{quantStats.total}</span>
                  </span>
                </div>
              </div>
              <button onClick={() => { fetchAccountData(); fetchOrders(); }}
                className="px-4 py-2 rounded-lg bg-secondary hover:bg-secondary/80 text-sm flex items-center gap-2 shrink-0">
                <RefreshCw className="w-4 h-4" /> 刷新数据
              </button>
            </div>
          </div>
        </div>

        {/* Stats Cards - Real Exchange Data */}
        <div className="max-w-7xl mx-auto px-6 -mt-4">
          <div className="grid grid-cols-4 gap-4">
            {[
              {
                label: "账户总权益",
                value: loading ? "..." : `${totalEquity.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT`,
                sub: loading ? "" : `可用 ${available.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                icon: Wallet, color: "text-[#f0b90b]",
              },
              {
                label: "未实现盈亏",
                value: loading ? "..." : `${unrealizedPnl >= 0 ? "+" : ""}${unrealizedPnl.toFixed(2)} USDT`,
                sub: loading ? "" : `保证金占用 ${marginUsed.toFixed(2)}`,
                icon: TrendingUp, color: unrealizedPnl >= 0 ? "text-emerald-400" : "text-red-400",
              },
              {
                label: "冻结资金",
                value: loading ? "..." : `${frozen.toFixed(2)} USDT`,
                sub: `${nonZeroBalances.length} 个币种有余额`,
                icon: Shield, color: "text-blue-400",
              },
              {
                label: "量化交易盈亏",
                value: `${quantStats.pnl >= 0 ? "+" : ""}${quantStats.pnl.toFixed(2)} USDT`,
                sub: `${quantStats.running} 运行中 · ${quantStats.trades} 笔交易`,
                icon: Activity, color: quantStats.pnl >= 0 ? "text-emerald-400" : "text-red-400",
              },
            ].map((stat) => (
              <div key={stat.label} className="glass-card rounded-xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-muted-foreground">{stat.label}</span>
                  <stat.icon className={`w-4 h-4 ${stat.color}`} />
                </div>
                <p className={`text-xl font-bold font-mono ${stat.color}`}>{stat.value}</p>
                <p className="text-[11px] text-muted-foreground mt-1">{stat.sub}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="max-w-7xl mx-auto px-6 mt-6">
          <div className="flex items-center gap-1 border-b border-border">
            {([
              { key: "overview" as Tab, label: "资产总览", icon: Wallet, count: nonZeroBalances.length },
              { key: "positions" as Tab, label: "当前持仓", icon: BarChart3, count: positions.length },
              { key: "orders" as Tab, label: "历史订单", icon: Copy, count: orders.length },
              { key: "strategies" as Tab, label: "量化任务", icon: Activity, count: quantStats.total },
            ]).map((tab) => (
              <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 px-4 py-3 text-sm border-b-2 transition-colors ${
                  activeTab === tab.key
                    ? "border-primary text-primary font-medium"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}>
                <tab.icon className="w-4 h-4" />
                {tab.label}
                <span className="px-1.5 py-0.5 rounded-full bg-secondary text-[10px]">{tab.count}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Tab Content */}
        <div className="max-w-7xl mx-auto px-6 py-6">
          {loading && (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                <span className="ml-2 text-sm text-muted-foreground">加载账户数据...</span>
              </div>
            )}

            {fetchError && !loading && (
              <div className="mb-4 p-4 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center gap-3">
                <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
                <div>
                  <p className="text-sm text-red-400 font-medium">获取账户数据失败</p>
                  <p className="text-xs text-red-400/70 mt-0.5">{fetchError}</p>
                </div>
                <button onClick={() => { setLoading(true); fetchAccountData(); }}
                  className="ml-auto px-3 py-1.5 rounded-lg bg-red-500/10 text-red-400 text-xs hover:bg-red-500/20">
                  重试
                </button>
              </div>
            )}

          {!loading && activeTab === "overview" && (
            <div className="space-y-4">
              {/* Balance breakdown */}
              <div className="glass-card rounded-xl p-5">
                <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-primary" /> 资产明细 ({exchangeMeta.name})
                </h3>
                {nonZeroBalances.length > 0 ? (
                  <div className="overflow-hidden rounded-lg border border-border">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-secondary/50 text-xs text-muted-foreground">
                          <th className="text-left px-4 py-2.5 font-medium">币种</th>
                          <th className="text-right px-4 py-2.5 font-medium">可用余额</th>
                          <th className="text-right px-4 py-2.5 font-medium">冻结</th>
                          <th className="text-right px-4 py-2.5 font-medium">总计</th>
                        </tr>
                      </thead>
                      <tbody>
                        {nonZeroBalances.map((b) => (
                          <tr key={b.currency} className="border-t border-border/50 hover:bg-secondary/30">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-[10px] font-bold text-primary">
                                  {b.currency[0]}
                                </div>
                                <span className="font-medium">{b.currency}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono">{b.free.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 8 })}</td>
                            <td className="px-4 py-3 text-right font-mono text-muted-foreground">{b.locked.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 8 })}</td>
                            <td className="px-4 py-3 text-right font-mono font-medium">{b.total.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 8 })}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <AlertCircle className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    <p className="text-sm">暂无资产数据</p>
                    <p className="text-xs mt-1">请确保已绑定交易所 API Key</p>
                  </div>
                )}
              </div>

              {/* Account summary card */}
              {accountInfo && (
                <div className="glass-card rounded-xl p-5">
                  <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-primary" /> 合约账户概览
                  </h3>
                  <div className="grid grid-cols-4 gap-4">
                    <div className="bg-secondary/30 rounded-lg p-3">
                      <p className="text-[10px] text-muted-foreground mb-1">总权益</p>
                      <p className="text-sm font-bold font-mono">{totalEquity.toFixed(2)} USDT</p>
                    </div>
                    <div className="bg-secondary/30 rounded-lg p-3">
                      <p className="text-[10px] text-muted-foreground mb-1">可用余额</p>
                      <p className="text-sm font-bold font-mono">{available.toFixed(2)} USDT</p>
                    </div>
                    <div className="bg-secondary/30 rounded-lg p-3">
                      <p className="text-[10px] text-muted-foreground mb-1">已用保证金</p>
                      <p className="text-sm font-bold font-mono">{marginUsed.toFixed(2)} USDT</p>
                    </div>
                    <div className="bg-secondary/30 rounded-lg p-3">
                      <p className="text-[10px] text-muted-foreground mb-1">未实现盈亏</p>
                      <p className={`text-sm font-bold font-mono ${unrealizedPnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                        {unrealizedPnl >= 0 ? "+" : ""}{unrealizedPnl.toFixed(2)} USDT
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {!loading && activeTab === "positions" && (
            <div className="glass-card rounded-xl overflow-hidden">
              {positions.length > 0 ? (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th className="text-left px-4 py-3 font-medium">合约</th>
                      <th className="text-center px-4 py-3 font-medium">方向</th>
                      <th className="text-right px-4 py-3 font-medium">持仓量</th>
                      <th className="text-right px-4 py-3 font-medium">开仓均价</th>
                      <th className="text-right px-4 py-3 font-medium">标记价格</th>
                      <th className="text-right px-4 py-3 font-medium">未实现盈亏</th>
                      <th className="text-center px-4 py-3 font-medium">杠杆</th>
                      <th className="text-center px-4 py-3 font-medium">模式</th>
                    </tr>
                  </thead>
                  <tbody>
                    {positions.map((p, i) => (
                        <tr key={i} className="border-b border-border/50 hover:bg-secondary/30">
                          <td className="px-4 py-3 font-medium">{p.symbol}</td>
                          <td className="px-4 py-3 text-center">
                            <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                              p.side === "long"
                                ? "bg-emerald-500/10 text-emerald-400"
                                : "bg-red-500/10 text-red-400"
                            }`}>
                              {p.side === "long" ? "多" : "空"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono">{p.size}</td>
                        <td className="px-4 py-3 text-right font-mono">{p.entryPrice.toFixed(2)}</td>
                        <td className="px-4 py-3 text-right font-mono">{p.markPrice.toFixed(2)}</td>
                        <td className={`px-4 py-3 text-right font-mono font-medium ${p.unrealizedPnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                          {p.unrealizedPnl >= 0 ? "+" : ""}{p.unrealizedPnl.toFixed(2)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="text-xs font-medium text-orange-400">{p.leverage}x</span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="text-xs text-muted-foreground">{p.marginType === "cross" ? "全仓" : "逐仓"}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="text-center py-12 text-muted-foreground">
                  <Eye className="w-8 h-8 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">暂无持仓</p>
                </div>
              )}
            </div>
          )}

          {!loading && activeTab === "orders" && (
            <div className="glass-card rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <h3 className="text-sm font-medium">历史订单 ({exchangeMeta.name})</h3>
                <button onClick={fetchOrders} className="text-xs text-primary hover:underline flex items-center gap-1">
                  <RefreshCw className={`w-3 h-3 ${ordersLoading ? "animate-spin" : ""}`} /> 刷新
                </button>
              </div>
              {ordersLoading && orders.length === 0 ? (
                <div className="text-center py-12">
                  <Loader2 className="w-5 h-5 mx-auto animate-spin text-muted-foreground" />
                </div>
              ) : orders.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-xs text-muted-foreground">
                        <th className="text-left px-4 py-3 font-medium">时间</th>
                        <th className="text-left px-4 py-3 font-medium">合约</th>
                        <th className="text-center px-4 py-3 font-medium">方向</th>
                        <th className="text-center px-4 py-3 font-medium">类型</th>
                        <th className="text-right px-4 py-3 font-medium">价格</th>
                        <th className="text-right px-4 py-3 font-medium">数量</th>
                        <th className="text-right px-4 py-3 font-medium">已成交</th>
                        <th className="text-center px-4 py-3 font-medium">状态</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((o) => (
                        <tr key={o.orderId} className="border-b border-border/50 hover:bg-secondary/30">
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {new Date(o.timestamp).toLocaleString("zh-CN")}
                          </td>
                          <td className="px-4 py-3 font-medium">{o.symbol}</td>
                          <td className="px-4 py-3 text-center">
                            <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                              o.side === "buy" ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"
                            }`}>
                              {o.side === "buy" ? "买入" : "卖出"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center text-xs text-muted-foreground">{o.type}</td>
                          <td className="px-4 py-3 text-right font-mono">{o.price > 0 ? o.price.toFixed(2) : "市价"}</td>
                          <td className="px-4 py-3 text-right font-mono">{o.amount}</td>
                          <td className="px-4 py-3 text-right font-mono">{o.filled}</td>
                          <td className="px-4 py-3 text-center">
                            <span className={`text-xs px-2 py-0.5 rounded ${
                              o.status === "filled" ? "bg-emerald-500/10 text-emerald-400" :
                              o.status === "canceled" ? "bg-gray-500/10 text-gray-400" :
                              "bg-yellow-500/10 text-yellow-400"
                            }`}>
                              {o.status === "filled" ? "已成交" : o.status === "canceled" ? "已取消" : o.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-12 text-muted-foreground">
                  <Copy className="w-8 h-8 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">暂无历史订单</p>
                </div>
              )}
            </div>
          )}

          {!loading && activeTab === "strategies" && (
            <QuantTasksTab />
          )}
        </div>
      </div>
    </AppLayout>
  );
}

function QuantTasksTab() {
  const [tasks, setTasks] = useState<{ id: string; strategyName: string; symbol: string; status: string; marginMode: string; leverage: number; orderMode: string; orderValue: number; totalTrades: number; totalPnl: number; createdAt: string }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const token = localStorage.getItem("token");
      if (!token) { setLoading(false); return; }
      try {
        const res = await fetch("/api/quant-tasks", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const json = await res.json();
          const mapped = (json.tasks || []).map((t: {
            id: string; name: string; symbol: string; status: string;
            params?: { marginMode?: string; leverage?: number; orderMode?: string; orderValue?: number };
            stats?: { profit?: number; trades?: number };
            created_at: string;
          }) => ({
            id: t.id,
            strategyName: t.name,
            symbol: t.symbol,
            status: t.status,
            marginMode: t.params?.marginMode ?? "cross",
            leverage: t.params?.leverage ?? 10,
            orderMode: t.params?.orderMode ?? "percent",
            orderValue: t.params?.orderValue ?? 10,
            totalTrades: t.stats?.trades ?? 0,
            totalPnl: t.stats?.profit ?? 0,
            createdAt: t.created_at,
          }));
          setTasks(mapped);
        }
      } catch { /* */ }
      finally { setLoading(false); }
    };
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        <span className="ml-2 text-sm text-muted-foreground">加载量化任务...</span>
      </div>
    );
  }

  if (tasks.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <Activity className="w-8 h-8 mx-auto mb-2 opacity-30" />
        <p className="text-sm">暂无量化任务</p>
        <p className="text-xs mt-1">前往量化交易页面创建任务</p>
      </div>
    );
  }

  return (
    <div className="glass-card rounded-xl overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-xs text-muted-foreground">
            <th className="text-left px-4 py-3 font-medium">策略名称</th>
            <th className="text-left px-4 py-3 font-medium">合约</th>
            <th className="text-center px-4 py-3 font-medium">模式</th>
            <th className="text-center px-4 py-3 font-medium">杠杆</th>
            <th className="text-right px-4 py-3 font-medium">交易次数</th>
            <th className="text-right px-4 py-3 font-medium">盈亏</th>
            <th className="text-center px-4 py-3 font-medium">状态</th>
            <th className="text-right px-4 py-3 font-medium">创建时间</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((t) => (
            <tr key={t.id} className="border-b border-border/50 hover:bg-secondary/30">
              <td className="px-4 py-3 font-medium">{t.strategyName}</td>
              <td className="px-4 py-3">{t.symbol}</td>
              <td className="px-4 py-3 text-center">
                <span className={`text-xs px-1.5 py-0.5 rounded ${t.marginMode === "cross" ? "bg-blue-500/10 text-blue-400" : "bg-purple-500/10 text-purple-400"}`}>
                  {t.marginMode === "cross" ? "全仓" : "逐仓"}
                </span>
              </td>
              <td className="px-4 py-3 text-center text-xs text-orange-400 font-medium">{t.leverage ?? 10}x</td>
              <td className="px-4 py-3 text-right font-mono">{t.totalTrades}</td>
              <td className={`px-4 py-3 text-right font-mono font-medium ${t.totalPnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                {t.totalPnl >= 0 ? "+" : ""}{t.totalPnl.toFixed(2)}
              </td>
              <td className="px-4 py-3 text-center">
                <span className={`text-xs px-2 py-0.5 rounded ${
                  t.status === "running" ? "bg-emerald-500/10 text-emerald-400" :
                  t.status === "paused" ? "bg-yellow-500/10 text-yellow-400" :
                  "bg-gray-500/10 text-gray-400"
                }`}>
                  {t.status === "running" ? "运行中" : t.status === "paused" ? "已暂停" : "已停止"}
                </span>
              </td>
              <td className="px-4 py-3 text-right text-xs text-muted-foreground">
                {new Date(t.createdAt).toLocaleDateString("zh-CN")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
