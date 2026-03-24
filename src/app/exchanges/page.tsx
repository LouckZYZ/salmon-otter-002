"use client";

import AppLayout from "@/components/app-layout";
import { exchangeOptions } from "@/lib/mock-data";
import {
  Link2,
  Plus,
  Trash2,
  CheckCircle,
  XCircle,
  Eye,
  EyeOff,
  Loader2,
  Wifi,
  WifiOff,
  ToggleLeft,
  ToggleRight,
  AlertTriangle,
} from "lucide-react";
import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-context";
import { useRouter } from "next/navigation";
import { useRealtimeEvent } from "@/lib/realtime-sync";

// 支持的交易所配置（与 exchangeOptions 对齐但排除不支持的）
const SUPPORTED_EXCHANGES = exchangeOptions.filter((e) =>
  ["binance", "okx", "bybit", "bitget", "gate"].includes(e.value)
);

const EXCHANGE_COLORS: Record<string, string> = {
  binance: "#f0b90b", okx: "#00acff", bybit: "#f7a600", bitget: "#00c48d", gate: "#2354e6",
};

interface ExchangeAccount {
  id: string;
  exchange_name: string;
  api_key: string; // masked
  label: string;
  is_active: boolean;
  permissions: { spot: boolean; futures: boolean; withdraw: boolean };
  test_net: boolean;
  created_at: string;
  updated_at: string;
}

interface TestResult {
    success: boolean;
    latency: number;
    exchange: string;
    balances?: { currency: string; total: number }[];
    permissions?: Record<string, boolean>;
    error?: string;
    rawError?: string;
  }

export default function ExchangesPage() {
  const { user, token, loading: authLoading } = useAuth();
  const router = useRouter();
  const [accounts, setAccounts] = useState<ExchangeAccount[]>([]);
  const [loading, setLoading] = useState(true);

  function authHeaders() {
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token ?? ""}`,
    };
  }

  // 未登录则跳转
  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [authLoading, user, router]);
  const [showForm, setShowForm] = useState(false);
  const [selectedExchange, setSelectedExchange] = useState("binance");
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [showSecrets, setShowSecrets] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, TestResult>>({});
  const [preTestResult, setPreTestResult] = useState<TestResult | null>(null);
  const [preTesting, setPreTesting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const currentExchangeConfig = SUPPORTED_EXCHANGES.find((e) => e.value === selectedExchange);

  // 加载账户列表
  const fetchAccounts = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch("/api/exchange-accounts", {
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("加载失败");
      const data = await res.json();
      setAccounts(data.accounts || []);
    } catch {
      toast.error("加载交易所账户失败");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  // Realtime 跨设备同步：监听 exchange_apis 表变更
  useRealtimeEvent("sync:exchange_apis", (detail) => {
    const { event, row } = detail as { event: string; row: ExchangeAccount };
    if (event === "DELETE") {
      setAccounts(prev => prev.filter(a => a.id !== row.id));
    } else if (event === "INSERT") {
      setAccounts(prev => prev.some(a => a.id === row.id) ? prev : [...prev, row]);
    } else {
      setAccounts(prev => prev.map(a => a.id === row.id ? { ...a, ...row } : a));
    }
  });

  // 绑定前预测试
  const handlePreTest = async () => {
    if (!formData.api_key || !formData.api_secret) {
      toast.error("请先填写 API Key 和 Secret");
      return;
    }
    setPreTesting(true);
    setPreTestResult(null);
    try {
      const res = await fetch("/api/exchange-accounts/test", {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            exchange_name: selectedExchange,
            api_key: (formData.api_key || '').trim(),
            api_secret: (formData.api_secret || '').trim(),
            passphrase: formData.passphrase ? formData.passphrase.trim() : undefined,
            test_net: formData.test_net === "true",
          }),
        });
      const result = await res.json();
      setPreTestResult(result);
      if (result.success) {
        toast.success(`连接成功! 延迟 ${result.latency}ms`);
      } else {
        toast.error(result.error || "连接失败");
      }
    } catch {
      toast.error("测试请求失败");
    } finally {
      setPreTesting(false);
    }
  };

  // 绑定交易所
  const handleBind = async () => {
    if (!formData.api_key || !formData.api_secret) {
      toast.error("请填写所有必填字段");
      return;
    }
    if ((selectedExchange === "okx" || selectedExchange === "bitget") && !formData.passphrase) {
      toast.error(`${selectedExchange.toUpperCase()} 需要填写 Passphrase`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/exchange-accounts", {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            exchange_name: selectedExchange,
            api_key: (formData.api_key || '').trim(),
            api_secret: (formData.api_secret || '').trim(),
            passphrase: formData.passphrase ? formData.passphrase.trim() : undefined,
            label: formData.label || undefined,
            test_net: formData.test_net === "true",
          }),
        });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "绑定失败");
        return;
      }
      toast.success("交易所API绑定成功!");
      setFormData({});
      setShowForm(false);
      setPreTestResult(null);
      fetchAccounts();
    } catch {
      toast.error("网络错误");
    } finally {
      setSubmitting(false);
    }
  };

  // 测试已绑定的账户
  const handleTestAccount = async (accountId: string) => {
    setTestingId(accountId);
    try {
      const res = await fetch("/api/exchange-accounts/test", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ account_id: accountId }),
      });
      const result = await res.json();
      setTestResults((prev) => ({ ...prev, [accountId]: result }));
      if (result.success) {
        toast.success(`连接正常! 延迟 ${result.latency}ms`);
      } else {
        toast.error(result.error || "连接失败");
      }
    } catch {
      toast.error("测试请求失败");
    } finally {
      setTestingId(null);
    }
  };

  // 切换启用/禁用
  const handleToggleActive = async (account: ExchangeAccount) => {
    try {
      const res = await fetch("/api/exchange-accounts", {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({ id: account.id, is_active: !account.is_active }),
      });
      if (!res.ok) throw new Error();
      setAccounts((prev) =>
        prev.map((a) => (a.id === account.id ? { ...a, is_active: !a.is_active } : a))
      );
      toast.success(account.is_active ? "已禁用" : "已启用");
    } catch {
      toast.error("操作失败");
    }
  };

  // 删除账户
  const handleRemove = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/exchange-accounts?id=${id}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error();
      setAccounts((prev) => prev.filter((a) => a.id !== id));
      toast.success("已解绑交易所账户");
    } catch {
      toast.error("删除失败");
    } finally {
      setDeletingId(null);
    }
  };

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const getExchangeConfig = (name: string) =>
    SUPPORTED_EXCHANGES.find((e) => e.value === name) || { label: name, logo: name[0]?.toUpperCase() };

  return (
    <AppLayout>
      <div className="h-full overflow-y-auto bg-background">
        {/* ── Page Header ── */}
        <div className="px-6 pt-5 pb-4 border-b border-border/60 bg-card/30">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Link2 className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h2 className="text-xl font-bold">交易所API管理</h2>
                <p className="text-xs text-muted-foreground mt-0.5">绑定交易所API进行真实交易，密钥使用 AES-256-GCM 加密存储</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {accounts.length > 0 && (
                <span className="text-xs text-muted-foreground px-3 py-1.5 rounded-lg bg-secondary border border-border">
                  已绑定 {accounts.length} 个账户
                </span>
              )}
              <button
                onClick={() => setShowForm(!showForm)}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 shadow-sm shadow-primary/20 transition-all"
              >
                <Plus className="w-4 h-4" />
                绑定新交易所
              </button>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5">

        {/* Bind form */}
        {showForm && (
          <div className="glass-card rounded-xl p-6">
            <h3 className="text-sm font-medium mb-4">绑定交易所API</h3>

            {/* Exchange selector */}
            <div className="grid grid-cols-3 md:grid-cols-5 gap-2 mb-5">
              {SUPPORTED_EXCHANGES.map((ex) => (
                <button
                  key={ex.value}
                  onClick={() => {
                    setSelectedExchange(ex.value);
                    setFormData({});
                    setPreTestResult(null);
                  }}
                  className={`flex flex-col items-center gap-1.5 p-3 rounded-lg border transition-colors ${
                    selectedExchange === ex.value
                      ? "border-primary bg-primary/10"
                      : "border-border bg-secondary hover:border-primary/30"
                  }`}
                >
                  <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-xs font-bold text-primary">
                    {ex.logo}
                  </div>
                  <span className="text-[10px] text-center">{ex.label.split(" ")[0]}</span>
                </button>
              ))}
            </div>

            {/* API fields */}
            <div className="space-y-3 max-w-lg">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">标签 (可选)</label>
                <input
                  type="text"
                  value={formData.label || ""}
                  onChange={(e) => setFormData({ ...formData, label: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm"
                  placeholder="例如: 主账户"
                />
              </div>

              {currentExchangeConfig?.fields.map((field) => (
                <div key={field}>
                  <label className="text-xs text-muted-foreground mb-1 block capitalize">
                    {field.replace("_", " ")} *
                  </label>
                    <div className="relative">
                      <input
                        type={showSecrets ? "text" : "password"}
                        value={formData[field] || ""}
                        onChange={(e) => setFormData({ ...formData, [field]: e.target.value })}
                        onBlur={(e) => setFormData({ ...formData, [field]: e.target.value.trim() })}
                        className="w-full h-10 px-3 pr-10 rounded-lg bg-secondary border border-border text-sm font-mono"
                        placeholder={`输入 ${field.replace("_", " ")}`}
                      />
                    <button
                      type="button"
                      onClick={() => setShowSecrets(!showSecrets)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                    >
                      {showSecrets ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              ))}

                {/* Testnet toggle - advanced, collapsed by default */}
                <details className="group">
                  <summary className="text-xs text-muted-foreground cursor-pointer select-none list-none flex items-center gap-1 w-fit hover:text-foreground">
                    <span className="text-[10px] border border-border rounded px-1.5 py-0.5 group-open:bg-secondary">高级设置</span>
                  </summary>
                  <div className="mt-2 p-3 rounded-lg border border-orange-500/20 bg-orange-500/5">
                    <div className="flex items-center gap-2 mb-2">
                      <button
                        onClick={() =>
                          setFormData({ ...formData, test_net: formData.test_net === "true" ? "false" : "true" })
                        }
                        className="text-muted-foreground hover:text-foreground"
                      >
                        {formData.test_net === "true" ? (
                          <ToggleRight className="w-6 h-6 text-orange-400" />
                        ) : (
                          <ToggleLeft className="w-6 h-6" />
                        )}
                      </button>
                      <span className="text-xs text-muted-foreground">测试网 (Testnet)</span>
                    </div>
                    <p className="text-[11px] text-orange-400/80 leading-relaxed">
                      ⚠ 测试网需要专用的 Testnet API Key，正式网的 Key 在此模式下无法使用。普通用户请保持关闭。
                    </p>
                  </div>
                </details>

              {/* Pre-test result */}
              {preTestResult && (
                <div
                  className={`p-3 rounded-lg border text-xs ${
                    preTestResult.success
                      ? "bg-green-500/5 border-green-500/20 text-green-400"
                      : "bg-red-500/5 border-red-500/20 text-red-400"
                  }`}
                >
                  {preTestResult.success ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>连接成功 · 延迟 {preTestResult.latency}ms</span>
                      </div>
                      {preTestResult.balances && preTestResult.balances.length > 0 && (
                        <div className="pl-5 text-muted-foreground">
                          账户余额:{" "}
                          {preTestResult.balances.map((b) => `${b.currency}: ${b.total}`).join(", ")}
                        </div>
                      )}
                      {preTestResult.permissions && (
                        <div className="pl-5 text-muted-foreground">
                          权限: 读取{preTestResult.permissions.trade ? " · 交易" : ""}
                          {preTestResult.permissions.futures ? " · 合约" : ""}
                        </div>
                      )}
                    </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="flex items-start gap-1.5">
                          <XCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                          <span className="whitespace-pre-line">{preTestResult.error}</span>
                        </div>
                        {preTestResult.rawError && preTestResult.rawError !== preTestResult.error && (
                          <div className="pl-5 text-[10px] text-red-400/60 font-mono break-all">
                            原始错误: {preTestResult.rawError}
                          </div>
                        )}
                      </div>
                    )}
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  onClick={handlePreTest}
                  disabled={preTesting}
                  className="px-4 py-2.5 rounded-lg bg-secondary border border-border text-sm font-medium hover:bg-secondary/80 disabled:opacity-50 flex items-center gap-2"
                >
                  {preTesting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Wifi className="w-4 h-4" />
                  )}
                  测试连接
                </button>
                <button
                  onClick={handleBind}
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50 flex items-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  确认绑定
                </button>
                <button
                  onClick={() => {
                    setShowForm(false);
                    setPreTestResult(null);
                    setFormData({});
                  }}
                  className="px-6 py-2.5 rounded-lg bg-secondary text-muted-foreground text-sm"
                >
                  取消
                </button>
              </div>
            </div>

            <div className="mt-4 p-3 rounded-lg bg-primary/5 border border-primary/10">
              <p className="text-xs text-muted-foreground">
                <strong className="text-primary">安全提示:</strong> API密钥将使用AES-256-GCM加密存储。
                建议只开启交易权限，不要开启提币权限。绑定前可先点击&ldquo;测试连接&rdquo;验证。
              </p>
            </div>
          </div>
        )}

        {/* Loading state */}
        {loading && (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <span className="ml-2 text-sm text-muted-foreground">加载中...</span>
          </div>
        )}

        {/* Bound exchanges list */}
          {!loading && (
            <div className="space-y-3">
              {accounts.map((account) => {
                const config = getExchangeConfig(account.exchange_name);
                const testResult = testResults[account.id];
                const isTesting = testingId === account.id;
                const isDeleting = deletingId === account.id;
                const exchangeColor = EXCHANGE_COLORS[account.exchange_name] ?? "#f0b90b";

                return (
                  <div
                    key={account.id}
                    className={`rounded-xl border transition-all ${
                      !account.is_active ? "opacity-60 bg-card border-border" : "bg-card border-border hover:border-primary/20"
                    }`}
                  >
                    <div className="p-4">
                      <div className="flex items-center gap-4">
                        {/* Exchange Icon */}
                        <div className="w-11 h-11 rounded-xl flex items-center justify-center text-base font-bold shrink-0"
                          style={{ backgroundColor: `${exchangeColor}18`, color: exchangeColor, border: `1px solid ${exchangeColor}30` }}>
                          {"logo" in config ? config.logo : account.exchange_name[0]?.toUpperCase()}
                        </div>

                        {/* Info */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            <h3 className="text-sm font-semibold">{config.label}</h3>
                            {account.label && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-secondary border border-border/50 text-muted-foreground">
                                {account.label}
                              </span>
                            )}
                            {account.test_net && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 font-medium">
                                Testnet
                              </span>
                            )}
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${
                              account.is_active
                                ? "bg-emerald-500/10 text-emerald-400"
                                : "bg-gray-500/10 text-gray-400"
                            }`}>
                              {account.is_active ? "● 已启用" : "○ 已禁用"}
                            </span>
                            {testResult && (
                              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                                testResult.success ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"
                              }`}>
                                {testResult.success ? `✓ ${testResult.latency}ms` : "✗ 连接失败"}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-muted-foreground flex-wrap">
                            <span className="font-mono">{account.api_key}</span>
                            {account.permissions && (
                              <>
                                {account.permissions.spot && <span className="text-blue-400">现货</span>}
                                {account.permissions.futures && <span className="text-purple-400">合约</span>}
                                {account.permissions.withdraw && <span className="text-red-400 flex items-center gap-0.5"><AlertTriangle className="w-2.5 h-2.5" />提币</span>}
                              </>
                            )}
                            <span className="text-muted-foreground/60">绑定于 {new Date(account.created_at).toLocaleDateString("zh-CN")}</span>
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => handleTestAccount(account.id)}
                            disabled={isTesting}
                            className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:bg-secondary transition-all disabled:opacity-50"
                            title="测试连接"
                          >
                            {isTesting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}
                            <span className="hidden lg:inline">测试</span>
                          </button>
                          <button
                            onClick={() => handleToggleActive(account)}
                            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                              account.is_active
                                ? "border-yellow-500/30 bg-yellow-500/8 text-yellow-400 hover:bg-yellow-500/15"
                                : "border-emerald-500/30 bg-emerald-500/8 text-emerald-400 hover:bg-emerald-500/15"
                            }`}
                            title={account.is_active ? "禁用" : "启用"}
                          >
                            {account.is_active ? <ToggleRight className="w-3.5 h-3.5" /> : <ToggleLeft className="w-3.5 h-3.5" />}
                            <span className="hidden lg:inline">{account.is_active ? "禁用" : "启用"}</span>
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(account.id)}
                            disabled={isDeleting}
                            className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-red-400 hover:bg-red-500/5 hover:border-red-500/20 transition-all disabled:opacity-50"
                            title="解绑"
                          >
                            {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                            <span className="hidden lg:inline">解绑</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

        {!loading && accounts.length === 0 && !showForm && (
          <div className="rounded-2xl border border-dashed border-border bg-card/50 p-10">
            <div className="max-w-lg mx-auto">
              <div className="text-center mb-8">
                <div className="w-16 h-16 rounded-2xl bg-primary/8 border border-primary/15 flex items-center justify-center mx-auto mb-4">
                  <Link2 className="w-8 h-8 text-primary/60" />
                </div>
                <h3 className="text-lg font-bold mb-1.5">还没有绑定交易所</h3>
                <p className="text-sm text-muted-foreground">绑定交易所 API Key 后，即可使用量化交易、实时行情、自动下单等全部功能</p>
              </div>
              <div className="grid grid-cols-3 gap-3 mb-8">
                {[
                  { step: "1", title: "创建 API Key", desc: "登录交易所，在账户安全设置中创建 API Key，勾选交易权限（不要开启提币权限）" },
                  { step: "2", title: "复制密钥", desc: "复制 API Key 和 Secret Key，OKX / Bitget 还需复制 Passphrase" },
                  { step: "3", title: "绑定并测试", desc: "点击下方交易所图标进入绑定，填写后先「测试连接」验证成功，再保存" },
                ].map((item) => (
                  <div key={item.step} className="p-4 rounded-xl bg-secondary/40 border border-border/60">
                    <div className="w-7 h-7 rounded-full bg-primary/15 flex items-center justify-center text-xs font-bold text-primary mb-3">{item.step}</div>
                    <h4 className="text-sm font-semibold mb-1">{item.title}</h4>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">{item.desc}</p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-center text-muted-foreground mb-4">选择交易所开始绑定</p>
              <div className="flex justify-center gap-3">
                {SUPPORTED_EXCHANGES.map((ex) => {
                  const color = EXCHANGE_COLORS[ex.value] ?? "#f0b90b";
                  return (
                    <button key={ex.value} onClick={() => { setSelectedExchange(ex.value); setShowForm(true); }}
                      className="flex flex-col items-center gap-2 px-4 py-4 rounded-xl border border-border hover:border-primary/40 hover:bg-primary/5 transition-all group">
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold transition-all group-hover:scale-110"
                        style={{ backgroundColor: `${color}18`, color, border: `1px solid ${color}30` }}>
                        {ex.logo}
                      </div>
                      <span className="text-[11px] text-muted-foreground group-hover:text-foreground transition-colors">{ex.label.split(" ")[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Confirm Delete Dialog */}
        {confirmDeleteId && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setConfirmDeleteId(null)}>
            <div className="bg-card border border-border rounded-2xl w-full max-w-sm p-6" onClick={e => e.stopPropagation()}>
              <div className="text-center mb-5">
                <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-3">
                  <Trash2 className="w-6 h-6 text-red-400" />
                </div>
                <h3 className="text-base font-bold mb-1">确认解绑</h3>
                <p className="text-sm text-muted-foreground">解绑后将无法使用此交易所账户进行交易，确定要解绑吗？</p>
              </div>
              <div className="flex gap-3">
                <button onClick={() => setConfirmDeleteId(null)} className="flex-1 px-4 py-2.5 rounded-lg border border-border text-sm text-muted-foreground hover:text-foreground">取消</button>
                <button onClick={() => { const id = confirmDeleteId; setConfirmDeleteId(null); handleRemove(id); }}
                  className="flex-1 px-4 py-2.5 rounded-lg bg-red-500 text-white text-sm font-medium hover:bg-red-600">确认解绑</button>
              </div>
            </div>
          </div>
        )}
        </div>
      </div>
    </AppLayout>
  );
}
