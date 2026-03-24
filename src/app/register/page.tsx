"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Zap, Eye, EyeOff, Mail } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { useSiteConfig } from "@/lib/site-config-context";

export default function RegisterPage() {
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [code, setCode] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [countdown, setCountdown] = useState(0);
    const router = useRouter();
    const siteConfig = useSiteConfig();

  useEffect(() => {
    if (countdown > 0) {
      const t = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(t);
    }
  }, [countdown]);

  const sendCode = async () => {
    if (!email) { toast.error("请先输入邮箱"); return; }
    setSendingCode(true);
    try {
      const res = await fetch("/api/auth/send-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, type: "register" }),
      });
      const data = await res.json();
      if (!res.ok) { toast.error(data.error); return; }
      toast.success("验证码已发送到邮箱");
      if (data._dev_code) toast.info(`开发模式验证码: ${data._dev_code}`, { duration: 15000 });
      setCountdown(60);
    } catch { toast.error("发送失败"); }
    finally { setSendingCode(false); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPw) { toast.error("两次密码输入不一致"); return; }
    if (password.length < 6) { toast.error("密码至少6位"); return; }
    if (!code) { toast.error("请输入验证码"); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, username, password, code }),
      });
      const data = await res.json();
      if (!res.ok) { toast.error(data.error || "注册失败"); setLoading(false); return; }
      localStorage.setItem("token", data.token);
      localStorage.setItem("userId", data.user.id);
      toast.success("注册成功");
      router.push("/dashboard");
    } catch { toast.error("网络错误"); }
    finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/5 via-transparent to-transparent" />
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/5 rounded-full blur-3xl" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-chart-5/5 rounded-full blur-3xl" />

      <div className="relative w-full max-w-md mx-4">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 mb-4">
            <Zap className="w-8 h-8 text-primary" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">{siteConfig.site_name}</h1>
            <p className="text-muted-foreground text-sm mt-1">创建您的量化交易账户</p>
        </div>

        <div className="glass-card rounded-2xl p-8">
          <h2 className="text-lg font-semibold mb-6">注册账户</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-sm text-muted-foreground mb-1 block">用户名</label>
              <input type="text" value={username} onChange={(e) => setUsername(e.target.value)}
                className="w-full h-11 px-4 rounded-lg bg-secondary border border-border text-foreground text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors"
                placeholder="请输入用户名" required />
            </div>
            <div>
              <label className="text-sm text-muted-foreground mb-1 block">邮箱地址</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                className="w-full h-11 px-4 rounded-lg bg-secondary border border-border text-foreground text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors"
                placeholder="your@email.com" required />
            </div>
            <div>
              <label className="text-sm text-muted-foreground mb-1 block">邮箱验证码</label>
              <div className="flex gap-2">
                <input type="text" value={code} onChange={(e) => setCode(e.target.value)}
                  className="flex-1 h-11 px-4 rounded-lg bg-secondary border border-border text-foreground text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors"
                  placeholder="6位验证码" maxLength={6} required />
                <button type="button" onClick={sendCode} disabled={sendingCode || countdown > 0}
                  className="h-11 px-4 rounded-lg bg-primary/10 text-primary text-sm font-medium hover:bg-primary/20 disabled:opacity-50 transition-colors whitespace-nowrap flex items-center gap-1">
                  <Mail className="w-4 h-4" />
                  {countdown > 0 ? `${countdown}s` : sendingCode ? "发送中..." : "获取验证码"}
                </button>
              </div>
            </div>
            <div>
              <label className="text-sm text-muted-foreground mb-1 block">密码</label>
              <div className="relative">
                <input type={showPw ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-11 px-4 pr-10 rounded-lg bg-secondary border border-border text-foreground text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors"
                  placeholder="至少6位密码" required />
                <button type="button" onClick={() => setShowPw(!showPw)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="text-sm text-muted-foreground mb-1 block">确认密码</label>
              <input type="password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)}
                className="w-full h-11 px-4 rounded-lg bg-secondary border border-border text-foreground text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors"
                placeholder="再次输入密码" required />
            </div>
            <button type="submit" disabled={loading}
              className="w-full h-11 rounded-lg bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 disabled:opacity-50 transition-colors">
              {loading ? "注册中..." : "创建账户"}
            </button>
          </form>
          <p className="text-center text-sm text-muted-foreground mt-6">
            已有账户？{" "}
            <Link href="/login" className="text-primary hover:underline">去登录</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
