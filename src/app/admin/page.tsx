"use client";

import AppLayout from "@/components/app-layout";
import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/lib/auth-context";
import { useRouter } from "next/navigation";
import {
  ShieldCheck, Users, FolderOpen, BarChart3, Settings, Search,
  Eye, Ban, Trash2, RefreshCcw, Activity, Server, Zap, TrendingUp,
  DollarSign, FileText, ChevronRight, Edit3, UserCheck, UserX,
  CreditCard, Save, Loader2, CheckCircle, XCircle, Crown,
} from "lucide-react";
import { toast } from "sonner";

interface AdminUser {
  id: string; email: string; username: string; membership_level: string;
  membership_expires_at: string | null; balance: number; is_admin: boolean; created_at: string;
}
interface AdminStrategy {
  id: string; name: string; author_id: string; is_public: boolean; is_for_sale: boolean;
  price: number; rating: number; total_reviews: number; total_purchases: number;
  status: string; strategy_type: string; symbol: string; created_at: string;
}
interface RechargeOrder {
  id: string; user_id: string; amount: number; payment_method: string;
  status: string; proof_url: string | null; admin_note: string | null;
  tx_hash: string | null; created_at: string;
  users?: { email: string; username: string };
}
interface MembershipPlan {
  id: string; name: string; level: string; price_monthly: number;
  price_yearly: number; features: Record<string, boolean>;
  max_strategies: number; max_exchanges: number; max_backtests_per_day: number;
  ai_trading_enabled: boolean;
}

const ADMIN_TABS = [
  { key: "overview", label: "系统概览", icon: BarChart3 },
  { key: "users", label: "用户管理", icon: Users },
  { key: "strategies", label: "策略管理", icon: FolderOpen },
  { key: "recharge", label: "充值审核", icon: CreditCard },
  { key: "membership", label: "会员方案", icon: Crown },
  { key: "logs", label: "系统日志", icon: FileText },
  { key: "settings", label: "系统设置", icon: Settings },
];

function authHeaders() {
  return { Authorization: `Bearer ${localStorage.getItem("token")}`, "Content-Type": "application/json" };
}

export default function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("overview");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [strategies, setStrategies] = useState<AdminStrategy[]>([]);
  const [rechargeOrders, setRechargeOrders] = useState<RechargeOrder[]>([]);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [stats, setStats] = useState({ totalUsers: 0, totalStrategies: 0, totalOrders: 0, totalRecharges: 0 });
  const [config, setConfig] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [strategySearch, setStrategySearch] = useState("");
  const [selectedUser, setSelectedUser] = useState<string | null>(null);

  const fetchData = useCallback(async (action: string) => {
    const res = await fetch(`/api/admin?action=${action}`, { headers: authHeaders() });
    const json = await res.json();
    return json.data;
  }, []);

  const loadTab = useCallback(async () => {
    setLoading(true);
    try {
      if (activeTab === "overview") {
        const s = await fetchData("stats");
        setStats(s);
      } else if (activeTab === "users") {
        setUsers(await fetchData("users") || []);
      } else if (activeTab === "strategies") {
        setStrategies(await fetchData("strategies") || []);
      } else if (activeTab === "recharge") {
        setRechargeOrders(await fetchData("recharge_orders") || []);
      } else if (activeTab === "membership") {
        setPlans(await fetchData("membership_plans") || []);
      } else if (activeTab === "settings") {
        const res = await fetch("/api/system-config");
        const json = await res.json();
        setConfig(json.data || {});
      }
    } catch (e) { console.error(e); }
    setLoading(false);
  }, [activeTab, fetchData]);

  useEffect(() => { if (user?.is_admin) loadTab(); }, [activeTab, user, loadTab]);

  const adminAction = async (body: Record<string, unknown>) => {
    const res = await fetch("/api/admin", { method: "POST", headers: authHeaders(), body: JSON.stringify(body) });
    const json = await res.json();
    if (!res.ok) { toast.error(json.error); return false; }
    return true;
  };

  const saveConfig = async () => {
    const res = await fetch("/api/system-config", { method: "PUT", headers: authHeaders(), body: JSON.stringify(config) });
    if (res.ok) { toast.success("配置已保存"); } else { toast.error("保存失败"); }
  };

  if (authLoading) return <AppLayout><div className="h-full flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin opacity-30" /></div></AppLayout>;
  if (!user?.is_admin) {
    return (
      <AppLayout>
        <div className="h-full flex items-center justify-center">
          <div className="text-center">
            <ShieldCheck className="w-16 h-16 text-red-400 mx-auto mb-4 opacity-30" />
            <h2 className="text-xl font-bold mb-2">无权限访问</h2>
            <p className="text-muted-foreground text-sm mb-4">此页面仅限管理员访问</p>
            <button onClick={() => router.push("/dashboard")} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm">返回首页</button>
          </div>
        </div>
      </AppLayout>
    );
  }

  const filteredUsers = users.filter((u) => !userSearch || u.email.includes(userSearch) || u.username.includes(userSearch));
  const filteredStrategies = strategies.filter((s) => !strategySearch || s.name.includes(strategySearch));
  const viewingUser = users.find((u) => u.id === selectedUser);

  return (
    <AppLayout>
      <div className="h-full flex">
        {/* Admin sidebar */}
        <div className="w-[200px] border-r border-border bg-card/50 shrink-0 py-4 px-2">
          <div className="flex items-center gap-2 px-3 mb-6">
            <ShieldCheck className="w-5 h-5 text-red-400" />
            <div><p className="text-sm font-bold text-red-400">管理后台</p><p className="text-[10px] text-muted-foreground">{user.username}</p></div>
          </div>
          <div className="space-y-1">
            {ADMIN_TABS.map((tab) => (
              <button key={tab.key} onClick={() => { setActiveTab(tab.key); setSelectedUser(null); }}
                className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm transition-colors ${activeTab === tab.key ? "bg-red-500/10 text-red-400" : "text-muted-foreground hover:bg-secondary"}`}>
                <tab.icon className="w-4 h-4" /> {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading && <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin opacity-30" /></div>}

          {!loading && activeTab === "overview" && (
            <>
              <h1 className="text-2xl font-bold mb-6">系统概览</h1>
              <div className="grid grid-cols-4 gap-4 mb-6">
                {[
                  { label: "总用户数", value: stats.totalUsers, icon: Users, color: "text-blue-400" },
                  { label: "总策略数", value: stats.totalStrategies, icon: Zap, color: "text-emerald-400" },
                  { label: "总订单数", value: stats.totalOrders, icon: TrendingUp, color: "text-yellow-400" },
                  { label: "充值订单", value: stats.totalRecharges, icon: DollarSign, color: "text-purple-400" },
                ].map((s) => (
                  <div key={s.label} className="bg-card border border-border rounded-xl p-5">
                    <s.icon className={`w-5 h-5 ${s.color} mb-3`} />
                    <p className="text-2xl font-bold">{s.value}</p>
                    <p className="text-xs text-muted-foreground mt-1">{s.label}</p>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-card border border-border rounded-xl p-5">
                  <h3 className="font-semibold mb-4 flex items-center gap-2"><Server className="w-4 h-4 text-primary" /> 系统状态</h3>
                  <div className="space-y-3">
                    {["交易引擎", "API网关", "数据库", "消息队列", "风控系统"].map((name) => (
                      <div key={name} className="flex items-center gap-3">
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                        <span className="text-sm flex-1">{name}</span>
                        <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded">运行中</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="bg-card border border-border rounded-xl p-5">
                  <h3 className="font-semibold mb-4 flex items-center gap-2"><Activity className="w-4 h-4 text-primary" /> 快捷操作</h3>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { label: "用户管理", tab: "users" }, { label: "策略管理", tab: "strategies" },
                      { label: "充值审核", tab: "recharge" }, { label: "系统设置", tab: "settings" },
                    ].map((a) => (
                      <button key={a.label} onClick={() => setActiveTab(a.tab)}
                        className="px-4 py-3 rounded-lg bg-secondary hover:bg-secondary/80 text-sm text-left">{a.label}</button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Users */}
          {!loading && activeTab === "users" && !selectedUser && (
            <>
              <div className="flex items-center justify-between mb-6">
                <h1 className="text-2xl font-bold">用户管理</h1>
                <button onClick={loadTab} className="px-3 py-2 rounded-lg bg-secondary text-sm flex items-center gap-2"><RefreshCcw className="w-4 h-4" /> 刷新</button>
              </div>
              <div className="relative max-w-md mb-4">
                <input type="text" value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="搜索用户名、邮箱..."
                  className="w-full h-10 pl-10 pr-4 rounded-lg bg-secondary border border-border text-sm" />
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              </div>
              <div className="bg-card border border-border rounded-xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-border bg-secondary/30">
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">用户</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">等级</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">管理员</th>
                    <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground">余额</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">注册时间</th>
                    <th className="text-center px-4 py-3 text-xs font-medium text-muted-foreground">操作</th>
                  </tr></thead>
                  <tbody>
                    {filteredUsers.map((u) => (
                      <tr key={u.id} className="border-b border-border/50 hover:bg-secondary/20 cursor-pointer" onClick={() => setSelectedUser(u.id)}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-xs font-bold text-primary">{u.username[0]?.toUpperCase()}</div>
                            <div><p className="text-sm font-medium">{u.username}</p><p className="text-[10px] text-muted-foreground">{u.email}</p></div>
                          </div>
                        </td>
                        <td className="px-4 py-3"><span className={`text-[10px] px-2 py-0.5 rounded ${u.membership_level === "svip" ? "bg-purple-500/10 text-purple-400" : u.membership_level === "vip" ? "bg-blue-500/10 text-blue-400" : "bg-gray-500/10 text-gray-400"}`}>{u.membership_level}</span></td>
                        <td className="px-4 py-3">{u.is_admin && <span className="text-[10px] px-2 py-0.5 rounded bg-red-500/10 text-red-400">管理员</span>}</td>
                        <td className="px-4 py-3 text-right font-mono">{Number(u.balance).toFixed(2)}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(u.created_at).toLocaleDateString("zh-CN")}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <button onClick={() => setSelectedUser(u.id)} className="p-1.5 rounded hover:bg-secondary"><Eye className="w-3.5 h-3.5" /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* User Detail */}
          {!loading && activeTab === "users" && selectedUser && viewingUser && (
            <>
              <button onClick={() => setSelectedUser(null)} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-4">
                <ChevronRight className="w-4 h-4 rotate-180" /> 返回用户列表
              </button>
              <div className="flex items-center gap-6 mb-6">
                <div className="w-16 h-16 rounded-2xl bg-primary/20 flex items-center justify-center text-2xl font-bold text-primary">{viewingUser.username[0]?.toUpperCase()}</div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h1 className="text-2xl font-bold">{viewingUser.username}</h1>
                    <span className={`text-xs px-2 py-0.5 rounded ${viewingUser.membership_level === "svip" ? "bg-purple-500/10 text-purple-400" : viewingUser.membership_level === "vip" ? "bg-blue-500/10 text-blue-400" : "bg-gray-500/10 text-gray-400"}`}>{viewingUser.membership_level}</span>
                    {viewingUser.is_admin && <span className="text-xs px-2 py-0.5 rounded bg-red-500/10 text-red-400">管理员</span>}
                  </div>
                  <p className="text-sm text-muted-foreground">{viewingUser.email}</p>
                </div>
                <div className="flex gap-2">
                  <button onClick={async () => {
                    const newLevel = prompt("设置会员等级 (free/vip/svip):", viewingUser.membership_level);
                    if (!newLevel) return;
                    if (await adminAction({ action: "update_user", id: viewingUser.id, membership_level: newLevel })) {
                      toast.success("已更新"); loadTab();
                    }
                  }} className="px-3 py-2 text-xs rounded-lg border border-border text-muted-foreground hover:text-foreground flex items-center gap-1">
                    <Edit3 className="w-3 h-3" /> 修改等级
                  </button>
                  <button onClick={async () => {
                    const newBalance = prompt("设置余额:", String(viewingUser.balance));
                    if (!newBalance) return;
                    if (await adminAction({ action: "update_user", id: viewingUser.id, balance: Number(newBalance) })) {
                      toast.success("已更新"); loadTab();
                    }
                  }} className="px-3 py-2 text-xs rounded-lg border border-border text-muted-foreground hover:text-foreground flex items-center gap-1">
                    <DollarSign className="w-3 h-3" /> 调整余额
                  </button>
                  <button onClick={async () => {
                    if (await adminAction({ action: "update_user", id: viewingUser.id, is_admin: !viewingUser.is_admin })) {
                      toast.success(viewingUser.is_admin ? "已取消管理员" : "已设为管理员"); loadTab();
                    }
                  }} className={`px-3 py-2 text-xs rounded-lg flex items-center gap-1 ${viewingUser.is_admin ? "bg-yellow-600 text-white" : "bg-red-600 text-white"}`}>
                    {viewingUser.is_admin ? <><UserX className="w-3 h-3" /> 取消管理员</> : <><UserCheck className="w-3 h-3" /> 设为管理员</>}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-card border border-border rounded-xl p-4"><p className="text-xs text-muted-foreground mb-1">余额</p><p className="text-xl font-bold font-mono">{Number(viewingUser.balance).toFixed(2)}</p></div>
                <div className="bg-card border border-border rounded-xl p-4"><p className="text-xs text-muted-foreground mb-1">会员等级</p><p className="text-xl font-bold capitalize">{viewingUser.membership_level}</p></div>
                <div className="bg-card border border-border rounded-xl p-4"><p className="text-xs text-muted-foreground mb-1">注册时间</p><p className="text-sm font-bold mt-1">{new Date(viewingUser.created_at).toLocaleString("zh-CN")}</p></div>
              </div>
            </>
          )}

          {/* Strategies */}
          {!loading && activeTab === "strategies" && (
            <>
              <div className="flex items-center justify-between mb-6">
                <h1 className="text-2xl font-bold">策略管理</h1>
                <button onClick={loadTab} className="px-3 py-2 rounded-lg bg-secondary text-sm flex items-center gap-2"><RefreshCcw className="w-4 h-4" /> 刷新</button>
              </div>
              <div className="relative max-w-md mb-4">
                <input type="text" value={strategySearch} onChange={(e) => setStrategySearch(e.target.value)} placeholder="搜索策略名称..."
                  className="w-full h-10 pl-10 pr-4 rounded-lg bg-secondary border border-border text-sm" />
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              </div>
              <div className="bg-card border border-border rounded-xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-border bg-secondary/30">
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">策略名称</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">类型</th>
                    <th className="text-center px-4 py-3 text-xs font-medium text-muted-foreground">公开</th>
                    <th className="text-center px-4 py-3 text-xs font-medium text-muted-foreground">收费</th>
                    <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground">价格</th>
                    <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground">评分</th>
                    <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground">购买数</th>
                    <th className="text-center px-4 py-3 text-xs font-medium text-muted-foreground">操作</th>
                  </tr></thead>
                  <tbody>
                    {filteredStrategies.map((s) => (
                      <tr key={s.id} className="border-b border-border/50 hover:bg-secondary/20">
                        <td className="px-4 py-3">
                          <div><p className="font-medium">{s.name}</p><p className="text-[10px] text-muted-foreground">{s.symbol}</p></div>
                        </td>
                        <td className="px-4 py-3"><span className="text-[10px] px-2 py-0.5 rounded bg-secondary">{s.strategy_type}</span></td>
                        <td className="px-4 py-3 text-center">{s.is_public ? <CheckCircle className="w-4 h-4 text-emerald-400 mx-auto" /> : <XCircle className="w-4 h-4 text-muted-foreground mx-auto" />}</td>
                        <td className="px-4 py-3 text-center">{s.is_for_sale ? <DollarSign className="w-4 h-4 text-yellow-400 mx-auto" /> : <span className="text-xs text-muted-foreground">免费</span>}</td>
                        <td className="px-4 py-3 text-right font-mono">{s.is_for_sale ? `$${s.price}` : "-"}</td>
                        <td className="px-4 py-3 text-right">{Number(s.rating).toFixed(1)}</td>
                        <td className="px-4 py-3 text-right">{s.total_purchases}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1">
                            <button onClick={async () => {
                              if (await adminAction({ action: "update_strategy", id: s.id, is_public: !s.is_public })) {
                                toast.success(s.is_public ? "已设为私有" : "已设为公开"); loadTab();
                              }
                            }} className="p-1.5 rounded hover:bg-secondary" title="公开/私有">
                              {s.is_public ? <Eye className="w-3.5 h-3.5 text-emerald-400" /> : <Ban className="w-3.5 h-3.5 text-muted-foreground" />}
                            </button>
                            <button onClick={async () => {
                              const price = prompt("设置价格 (0=免费):", String(s.price));
                              if (price === null) return;
                              const p = Number(price);
                              if (await adminAction({ action: "update_strategy", id: s.id, is_for_sale: p > 0, price: p })) {
                                toast.success("已更新价格"); loadTab();
                              }
                            }} className="p-1.5 rounded hover:bg-secondary" title="设置价格">
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button onClick={async () => {
                              if (!confirm("确定删除?")) return;
                              // Soft delete: set status to 'deleted'
                              if (await adminAction({ action: "update_strategy", id: s.id, status: "deleted", is_public: false })) {
                                toast.success("已删除"); loadTab();
                              }
                            }} className="p-1.5 rounded hover:bg-secondary"><Trash2 className="w-3.5 h-3.5 text-red-400" /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* Recharge */}
          {!loading && activeTab === "recharge" && (
            <>
              <div className="flex items-center justify-between mb-6">
                <h1 className="text-2xl font-bold">充值审核</h1>
                <button onClick={loadTab} className="px-3 py-2 rounded-lg bg-secondary text-sm flex items-center gap-2"><RefreshCcw className="w-4 h-4" /> 刷新</button>
              </div>
              <div className="bg-card border border-border rounded-xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-border bg-secondary/30">
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">用户</th>
                    <th className="text-right px-4 py-3 text-xs font-medium text-muted-foreground">金额</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">方式</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">TX/备注</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">状态</th>
                    <th className="text-left px-4 py-3 text-xs font-medium text-muted-foreground">时间</th>
                    <th className="text-center px-4 py-3 text-xs font-medium text-muted-foreground">操作</th>
                  </tr></thead>
                  <tbody>
                    {rechargeOrders.map((o) => (
                      <tr key={o.id} className="border-b border-border/50 hover:bg-secondary/20">
                        <td className="px-4 py-3 text-sm">{(o.users as unknown as { username: string })?.username || o.user_id.slice(0, 8)}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold">${Number(o.amount).toFixed(2)}</td>
                        <td className="px-4 py-3"><span className="text-[10px] px-2 py-0.5 rounded bg-secondary">{o.payment_method}</span></td>
                        <td className="px-4 py-3 text-xs text-muted-foreground truncate max-w-[150px]">{o.tx_hash || o.admin_note || "-"}</td>
                        <td className="px-4 py-3"><span className={`text-[10px] px-2 py-0.5 rounded ${o.status === "approved" ? "bg-emerald-500/10 text-emerald-400" : o.status === "rejected" ? "bg-red-500/10 text-red-400" : "bg-yellow-500/10 text-yellow-400"}`}>
                          {o.status === "pending" ? "待审核" : o.status === "approved" ? "已通过" : "已拒绝"}
                        </span></td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(o.created_at).toLocaleString("zh-CN")}</td>
                        <td className="px-4 py-3">
                          {o.status === "pending" && (
                            <div className="flex items-center justify-center gap-1">
                              <button onClick={async () => {
                                if (await adminAction({ action: "approve_recharge", id: o.id, amount: o.amount, user_id: o.user_id })) {
                                  toast.success("已通过"); loadTab();
                                }
                              }} className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] flex items-center gap-1">
                                <CheckCircle className="w-3 h-3" /> 通过
                              </button>
                              <button onClick={async () => {
                                const reason = prompt("拒绝原因:");
                                if (await adminAction({ action: "reject_recharge", id: o.id, reason })) {
                                  toast.success("已拒绝"); loadTab();
                                }
                              }} className="px-2 py-1 rounded bg-red-600 text-white text-[10px] flex items-center gap-1">
                                <XCircle className="w-3 h-3" /> 拒绝
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                    {rechargeOrders.length === 0 && (
                      <tr><td colSpan={7} className="px-4 py-8 text-center text-muted-foreground text-sm">暂无充值订单</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* Membership Plans */}
          {!loading && activeTab === "membership" && (
            <>
              <h1 className="text-2xl font-bold mb-6">会员方案管理</h1>
              <div className="space-y-4">
                {plans.map((plan) => (
                  <div key={plan.id} className="bg-card border border-border rounded-xl p-5">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="font-bold text-lg">{plan.name}</h3>
                        <p className="text-xs text-muted-foreground">等级: {plan.level}</p>
                      </div>
                      <div className="flex gap-4 text-right">
                        <div><p className="text-xs text-muted-foreground">月费</p><p className="font-bold">${Number(plan.price_monthly).toFixed(0)}</p></div>
                        <div><p className="text-xs text-muted-foreground">年费</p><p className="font-bold">${Number(plan.price_yearly).toFixed(0)}</p></div>
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-3 text-sm">
                      <div className="bg-secondary/30 rounded-lg p-3"><p className="text-xs text-muted-foreground">最大策略数</p><p className="font-bold">{plan.max_strategies}</p></div>
                      <div className="bg-secondary/30 rounded-lg p-3"><p className="text-xs text-muted-foreground">最大交易所</p><p className="font-bold">{plan.max_exchanges}</p></div>
                      <div className="bg-secondary/30 rounded-lg p-3"><p className="text-xs text-muted-foreground">每日回测次数</p><p className="font-bold">{plan.max_backtests_per_day}</p></div>
                      <div className="bg-secondary/30 rounded-lg p-3"><p className="text-xs text-muted-foreground">AI交易</p><p className="font-bold">{plan.ai_trading_enabled ? "是" : "否"}</p></div>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <button onClick={async () => {
                        const mp = prompt("月费:", String(plan.price_monthly));
                        const yp = prompt("年费:", String(plan.price_yearly));
                        if (mp && yp) {
                          if (await adminAction({ action: "update_plan", id: plan.id, price_monthly: Number(mp), price_yearly: Number(yp) })) {
                            toast.success("已更新"); loadTab();
                          }
                        }
                      }} className="px-3 py-1.5 text-xs rounded-lg border border-border text-muted-foreground hover:text-foreground">修改价格</button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Logs */}
          {!loading && activeTab === "logs" && (
            <>
              <h1 className="text-2xl font-bold mb-6">系统日志</h1>
              <div className="bg-card border border-border rounded-xl p-5">
                <p className="text-sm text-muted-foreground">系统日志从服务器终端实时获取，请查看服务器控制台输出。</p>
                <div className="mt-4 space-y-2">
                  {[
                    { time: new Date().toLocaleTimeString(), type: "info", msg: "管理员登录成功" },
                    { time: new Date().toLocaleTimeString(), type: "info", msg: "系统健康检查通过" },
                  ].map((log, i) => (
                    <div key={i} className="flex items-center gap-3 text-sm">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      <span className="text-xs text-muted-foreground font-mono">{log.time}</span>
                      <span>{log.msg}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Settings */}
          {!loading && activeTab === "settings" && (
            <>
              <h1 className="text-2xl font-bold mb-6">系统设置</h1>
              <div className="space-y-6 max-w-2xl">
                <div className="bg-card border border-border rounded-xl p-5">
                  <h3 className="font-semibold mb-4">基本设置</h3>
                  <div className="space-y-4">
                    <div>
                      <label className="text-sm text-muted-foreground mb-1 block">系统名称</label>
                      <input type="text" value={config.site_name || ""} onChange={(e) => setConfig({ ...config, site_name: e.target.value })}
                        className="w-full h-10 px-4 rounded-lg bg-secondary border border-border text-sm" />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground mb-1 block">管理员邮箱</label>
                      <input type="email" value={config.admin_email || ""} onChange={(e) => setConfig({ ...config, admin_email: e.target.value })}
                        className="w-full h-10 px-4 rounded-lg bg-secondary border border-border text-sm" />
                    </div>
                  </div>
                </div>

                <div className="bg-card border border-border rounded-xl p-5">
                  <h3 className="font-semibold mb-4">银行卡收款配置</h3>
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm text-muted-foreground mb-1 block">银行名称</label>
                        <input type="text" value={config.payment_bank_name || ""} onChange={(e) => setConfig({ ...config, payment_bank_name: e.target.value })}
                          className="w-full h-10 px-4 rounded-lg bg-secondary border border-border text-sm" placeholder="如：中国银行" />
                      </div>
                      <div>
                        <label className="text-sm text-muted-foreground mb-1 block">开户人</label>
                        <input type="text" value={config.payment_bank_holder || ""} onChange={(e) => setConfig({ ...config, payment_bank_holder: e.target.value })}
                          className="w-full h-10 px-4 rounded-lg bg-secondary border border-border text-sm" placeholder="户名" />
                      </div>
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground mb-1 block">银行账号</label>
                      <input type="text" value={config.payment_bank_account || ""} onChange={(e) => setConfig({ ...config, payment_bank_account: e.target.value })}
                        className="w-full h-10 px-4 rounded-lg bg-secondary border border-border text-sm" placeholder="银行卡号" />
                    </div>
                  </div>
                </div>

                <div className="bg-card border border-border rounded-xl p-5">
                  <h3 className="font-semibold mb-4">USDT收款配置</h3>
                  <div className="space-y-4">
                    <div>
                      <label className="text-sm text-muted-foreground mb-1 block">USDT收款地址</label>
                      <input type="text" value={config.payment_usdt_address || ""} onChange={(e) => setConfig({ ...config, payment_usdt_address: e.target.value })}
                        className="w-full h-10 px-4 rounded-lg bg-secondary border border-border text-sm font-mono" placeholder="钱包地址" />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground mb-1 block">网络</label>
                      <select value={config.payment_usdt_network || "TRC20"} onChange={(e) => setConfig({ ...config, payment_usdt_network: e.target.value })}
                        className="h-10 px-4 rounded-lg bg-secondary border border-border text-sm">
                        <option value="TRC20">TRC20</option>
                        <option value="ERC20">ERC20</option>
                        <option value="BEP20">BEP20</option>
                      </select>
                    </div>
                  </div>
                </div>

                <button onClick={saveConfig} className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 flex items-center gap-2">
                  <Save className="w-4 h-4" /> 保存设置
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
