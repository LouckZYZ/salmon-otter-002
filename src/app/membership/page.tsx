"use client";

import AppLayout from "@/components/app-layout";
import { Crown, Check, CreditCard, Wallet, Copy, Clock, CheckCircle, XCircle, Loader2, RefreshCw } from "lucide-react";
import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/lib/auth-context";
import { toast } from "sonner";

const plans = [
  { name: "免费版", level: "free", priceMonthly: 0, priceYearly: 0, features: ["1个交易所API", "3个策略存储", "每日5次回测", "基础K线图表", "模拟交易模式"], color: "text-muted-foreground", bg: "bg-secondary" },
  { name: "基础版", level: "basic", priceMonthly: 29.99, priceYearly: 299.99, features: ["2个交易所API", "10个策略存储", "每日20次回测", "完整K线图表+指标", "实盘交易模式", "邮件支持"], color: "text-chart-4", bg: "bg-chart-4/10" },
  { name: "专业版", level: "pro", priceMonthly: 79.99, priceYearly: 799.99, popular: true, features: ["5个交易所API", "50个策略存储", "每日100次回测", "AI智能交易", "策略市场买卖", "高级回测分析", "优先客服支持"], color: "text-primary", bg: "bg-primary/10" },
  { name: "企业版", level: "enterprise", priceMonthly: 199.99, priceYearly: 1999.99, features: ["无限交易所API", "无限策略存储", "无限回测次数", "AI智能交易", "策略市场买卖", "API接口访问", "专属客服经理", "定制化功能开发"], color: "text-chart-5", bg: "bg-chart-5/10" },
];

interface RechargeOrder {
  id: string; amount: number; payment_method: string; status: string; tx_hash: string | null; created_at: string; admin_note: string | null;
}

export default function MembershipPage() {
  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");
  const [activeTab, setActiveTab] = useState<"plans" | "recharge" | "orders">("plans");
  const [rechargeAmount, setRechargeAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"bank" | "usdt">("usdt");
  const [txHash, setTxHash] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [orders, setOrders] = useState<RechargeOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [config, setConfig] = useState<Record<string, string>>({});
  const { user } = useAuth();

  const fetchConfig = useCallback(async () => {
    try {
      const res = await fetch("/api/system-config");
      const json = await res.json();
      setConfig(json.data || {});
    } catch { /* silent */ }
  }, []);

  const fetchOrders = useCallback(async () => {
    if (!user) return;
    setLoadingOrders(true);
    try {
      const res = await fetch("/api/recharge", { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
      const json = await res.json();
      setOrders(json.data || []);
    } catch { /* silent */ }
    setLoadingOrders(false);
  }, [user]);

  useEffect(() => { fetchConfig(); }, [fetchConfig]);
  useEffect(() => { if (activeTab === "orders") fetchOrders(); }, [activeTab, fetchOrders]);

  const submitRecharge = async () => {
    if (!user) { toast.error("请先登录"); return; }
    if (!rechargeAmount || Number(rechargeAmount) <= 0) { toast.error("请输入有效金额"); return; }
    setSubmitting(true);
    try {
      const res = await fetch("/api/recharge", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` },
        body: JSON.stringify({ amount: Number(rechargeAmount), payment_method: paymentMethod === "bank" ? "银行卡" : "USDT", tx_hash: txHash || null }),
      });
      const json = await res.json();
      if (!res.ok) { toast.error(json.error); return; }
      toast.success("充值申请已提交，请等待管理员审核");
      setRechargeAmount(""); setTxHash(""); setActiveTab("orders"); fetchOrders();
    } catch { toast.error("提交失败"); }
    finally { setSubmitting(false); }
  };

  return (
    <AppLayout>
      <div className="h-full overflow-y-auto p-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-6">
            <h2 className="text-2xl font-bold flex items-center justify-center gap-2"><Crown className="w-7 h-7 text-primary" /> 会员中心</h2>
            <p className="text-sm text-muted-foreground mt-1">当前等级: <span className="text-primary font-medium capitalize">{user?.membership_level || "free"}</span>
              {user && <span className="ml-3">余额: <span className="text-primary font-bold">${Number(user.balance).toFixed(2)}</span></span>}
            </p>
          </div>

          {/* Tabs */}
          <div className="flex items-center justify-center gap-2 mb-6">
            {[
              { key: "plans", label: "会员方案", icon: Crown },
              { key: "recharge", label: "账户充值", icon: Wallet },
              { key: "orders", label: "充值记录", icon: Clock },
            ].map((tab) => (
              <button key={tab.key} onClick={() => setActiveTab(tab.key as typeof activeTab)}
                className={`px-4 py-2 rounded-lg text-sm flex items-center gap-2 ${activeTab === tab.key ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}>
                <tab.icon className="w-4 h-4" /> {tab.label}
              </button>
            ))}
          </div>

          {/* Plans Tab */}
          {activeTab === "plans" && (
            <>
              <div className="flex items-center justify-center gap-3 mb-6">
                <button onClick={() => setBilling("monthly")} className={`px-4 py-2 rounded-lg text-sm ${billing === "monthly" ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}>月付</button>
                <button onClick={() => setBilling("yearly")} className={`px-4 py-2 rounded-lg text-sm ${billing === "yearly" ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}>年付 <span className="text-xs opacity-80">省17%</span></button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {plans.map((plan) => {
                  const isCurrentPlan = user?.membership_level === plan.level;
                  const price = billing === "monthly" ? plan.priceMonthly : plan.priceYearly;
                  return (
                    <div key={plan.level} className={`glass-card rounded-xl p-6 relative ${plan.popular ? "border-primary/30 glow-primary" : ""}`}>
                      {plan.popular && <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-primary text-primary-foreground text-[10px] font-medium">最受欢迎</div>}
                      <div className="text-center mb-5">
                        <h3 className={`text-lg font-bold ${plan.color}`}>{plan.name}</h3>
                        <div className="mt-3">
                          {price === 0 ? <span className="text-3xl font-bold">免费</span> : <><span className="text-3xl font-bold">${price}</span><span className="text-sm text-muted-foreground">/{billing === "monthly" ? "月" : "年"}</span></>}
                        </div>
                      </div>
                      <div className="space-y-3 mb-6">
                        {plan.features.map((f) => (
                          <div key={f} className="flex items-center gap-2 text-sm"><Check className={`w-4 h-4 flex-shrink-0 ${plan.color}`} /><span className="text-foreground/80">{f}</span></div>
                        ))}
                      </div>
                      <button onClick={() => { if (!isCurrentPlan && price > 0) { setActiveTab("recharge"); setRechargeAmount(String(price)); } }}
                        disabled={isCurrentPlan}
                        className={`w-full py-2.5 rounded-lg text-sm font-medium transition-colors ${isCurrentPlan ? "bg-secondary text-muted-foreground cursor-not-allowed" : plan.popular ? "bg-primary text-primary-foreground hover:bg-primary/90" : `${plan.bg} ${plan.color} hover:opacity-80`}`}>
                        {isCurrentPlan ? "当前方案" : price === 0 ? "免费使用" : "立即升级"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* Recharge Tab */}
          {activeTab === "recharge" && (
            <div className="max-w-2xl mx-auto">
              <div className="glass-card rounded-xl p-6">
                <h3 className="text-lg font-bold mb-6">账户充值</h3>
                {!user ? (
                  <div className="text-center py-8 text-muted-foreground"><p>请先登录后再进行充值</p></div>
                ) : (
                  <div className="space-y-6">
                    {/* Amount */}
                    <div>
                      <label className="text-sm text-muted-foreground mb-2 block">充值金额 (USD)</label>
                      <div className="grid grid-cols-4 gap-2 mb-3">
                        {[50, 100, 500, 1000].map((amt) => (
                          <button key={amt} onClick={() => setRechargeAmount(String(amt))}
                            className={`py-2 rounded-lg text-sm font-medium transition-colors ${rechargeAmount === String(amt) ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"}`}>
                            ${amt}
                          </button>
                        ))}
                      </div>
                      <input type="number" value={rechargeAmount} onChange={(e) => setRechargeAmount(e.target.value)}
                        className="w-full h-11 px-4 rounded-lg bg-secondary border border-border text-sm" placeholder="自定义金额" />
                    </div>

                    {/* Payment method */}
                    <div>
                      <label className="text-sm text-muted-foreground mb-2 block">付款方式</label>
                      <div className="grid grid-cols-2 gap-3">
                        <button onClick={() => setPaymentMethod("usdt")}
                          className={`p-4 rounded-xl border-2 transition-colors flex items-center gap-3 ${paymentMethod === "usdt" ? "border-primary bg-primary/5" : "border-border"}`}>
                          <Wallet className="w-6 h-6 text-primary" />
                          <div className="text-left"><p className="text-sm font-medium">USDT转账</p><p className="text-[10px] text-muted-foreground">TRC20/ERC20/BEP20</p></div>
                        </button>
                        <button onClick={() => setPaymentMethod("bank")}
                          className={`p-4 rounded-xl border-2 transition-colors flex items-center gap-3 ${paymentMethod === "bank" ? "border-primary bg-primary/5" : "border-border"}`}>
                          <CreditCard className="w-6 h-6 text-primary" />
                          <div className="text-left"><p className="text-sm font-medium">银行卡转账</p><p className="text-[10px] text-muted-foreground">支持各大银行</p></div>
                        </button>
                      </div>
                    </div>

                    {/* Payment info */}
                    {paymentMethod === "usdt" && (
                      <div className="bg-secondary/50 rounded-xl p-4 space-y-3">
                        <p className="text-sm font-medium">USDT收款信息</p>
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-muted-foreground">网络</span>
                          <span className="text-sm font-medium">{config.payment_usdt_network || "TRC20"}</span>
                        </div>
                        <div>
                          <span className="text-xs text-muted-foreground block mb-1">收款地址</span>
                          <div className="flex items-center gap-2">
                            <code className="flex-1 text-xs bg-background p-2 rounded font-mono break-all">{config.payment_usdt_address || "请联系管理员配置"}</code>
                            <button onClick={() => { navigator.clipboard.writeText(config.payment_usdt_address || ""); toast.success("已复制"); }}
                              className="p-2 rounded-lg bg-secondary hover:bg-secondary/80"><Copy className="w-4 h-4" /></button>
                          </div>
                        </div>
                        <div>
                          <label className="text-xs text-muted-foreground mb-1 block">交易哈希 (TX Hash)</label>
                          <input type="text" value={txHash} onChange={(e) => setTxHash(e.target.value)}
                            className="w-full h-10 px-4 rounded-lg bg-background border border-border text-sm font-mono" placeholder="转账后请填写TX Hash" />
                        </div>
                      </div>
                    )}

                    {paymentMethod === "bank" && (
                      <div className="bg-secondary/50 rounded-xl p-4 space-y-3">
                        <p className="text-sm font-medium">银行卡收款信息</p>
                        {[
                          ["银行", config.payment_bank_name || "请联系管理员配置"],
                          ["户名", config.payment_bank_holder || "-"],
                          ["账号", config.payment_bank_account || "-"],
                        ].map(([label, val]) => (
                          <div key={label} className="flex items-center justify-between">
                            <span className="text-xs text-muted-foreground">{label}</span>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium">{val}</span>
                              <button onClick={() => { navigator.clipboard.writeText(val); toast.success("已复制"); }}
                                className="p-1 rounded hover:bg-secondary"><Copy className="w-3 h-3" /></button>
                            </div>
                          </div>
                        ))}
                        <p className="text-[10px] text-yellow-400">请在转账备注中填写您的用户名: {user.username}</p>
                      </div>
                    )}

                    <button onClick={submitRecharge} disabled={submitting || !rechargeAmount}
                      className="w-full h-11 rounded-lg bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
                      {submitting ? <><Loader2 className="w-4 h-4 animate-spin" /> 提交中...</> : "提交充值申请"}
                    </button>
                    <p className="text-[10px] text-muted-foreground text-center">充值申请提交后，管理员审核通过后余额将自动到账</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Orders Tab */}
          {activeTab === "orders" && (
            <div className="max-w-3xl mx-auto">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold">充值记录</h3>
                <button onClick={fetchOrders} className="px-3 py-1.5 rounded-lg bg-secondary text-sm flex items-center gap-1"><RefreshCw className={`w-3 h-3 ${loadingOrders ? "animate-spin" : ""}`} /> 刷新</button>
              </div>
              {!user ? <p className="text-center text-muted-foreground py-8">请先登录</p> :
              loadingOrders ? <div className="text-center py-8"><Loader2 className="w-6 h-6 animate-spin mx-auto opacity-30" /></div> :
              orders.length === 0 ? <p className="text-center text-muted-foreground py-8">暂无充值记录</p> :
              <div className="space-y-3">
                {orders.map((o) => (
                  <div key={o.id} className="glass-card rounded-xl p-4 flex items-center gap-4">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${o.status === "approved" ? "bg-emerald-500/10" : o.status === "rejected" ? "bg-red-500/10" : "bg-yellow-500/10"}`}>
                      {o.status === "approved" ? <CheckCircle className="w-5 h-5 text-emerald-400" /> : o.status === "rejected" ? <XCircle className="w-5 h-5 text-red-400" /> : <Clock className="w-5 h-5 text-yellow-400" />}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold">${Number(o.amount).toFixed(2)}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-secondary">{o.payment_method}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded ${o.status === "approved" ? "bg-emerald-500/10 text-emerald-400" : o.status === "rejected" ? "bg-red-500/10 text-red-400" : "bg-yellow-500/10 text-yellow-400"}`}>
                          {o.status === "pending" ? "审核中" : o.status === "approved" ? "已到账" : "已拒绝"}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {new Date(o.created_at).toLocaleString("zh-CN")}
                        {o.tx_hash && <span className="ml-2 font-mono">TX: {o.tx_hash.slice(0, 16)}...</span>}
                        {o.admin_note && <span className="ml-2 text-yellow-400">{o.admin_note}</span>}
                      </p>
                    </div>
                  </div>
                ))}
              </div>}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
