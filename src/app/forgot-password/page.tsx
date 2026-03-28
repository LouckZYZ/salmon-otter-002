"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Zap, Mail, ArrowLeft, Eye, EyeOff, CheckCircle } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

export default function ForgotPasswordPage() {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const router = useRouter();

  useEffect(() => {
    if (countdown > 0) {
      const t = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(t);
    }
  }, [countdown]);

  const sendCode = async () => {
    if (!email) { toast.error("请输入邮箱"); return; }
    setSendingCode(true);
    try {
      const res = await fetch("/api/auth/send-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, type: "reset" }),
      });
      const data = await res.json();
      if (!res.ok) { toast.error(data.error); return; }
      toast.success("验证码已发送");
      if (data._dev_code) toast.info(`开发模式验证码: ${data._dev_code}`, { duration: 15000 });
      setCountdown(60);
      setStep(2);
    } catch { toast.error("发送失败"); }
    finally { setSendingCode(false); }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPw) { toast.error("两次密码不一致"); return; }
    if (newPassword.length < 6) { toast.error("密码至少6位"); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) { toast.error(data.error); return; }
      setStep(3);
    } catch { toast.error("网络错误"); }
    finally { setLoading(false); }
  };

  const inputCls = "w-full h-11 px-4 rounded-lg bg-secondary border border-border text-foreground text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors";

  return (
    <div className="min-h-screen flex items-center justify-center bg-background relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/5 via-transparent to-transparent" />
      <div className="relative w-full max-w-md mx-4">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 mb-4">
            <Zap className="w-8 h-8 text-primary" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">找回密码</h1>
        </div>

        <div className="glass-card rounded-2xl p-8">
          {step === 1 && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">请输入注册时的邮箱地址，我们将发送验证码。</p>
              <div>
                <label className="text-sm text-muted-foreground mb-1 block">邮箱地址</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                  className={inputCls} placeholder="your@email.com" />
              </div>
              <button onClick={sendCode} disabled={sendingCode}
                className="w-full h-11 rounded-lg bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 disabled:opacity-50 transition-colors flex items-center justify-center gap-2">
                <Mail className="w-4 h-4" />
                {sendingCode ? "发送中..." : "发送验证码"}
              </button>
            </div>
          )}

          {step === 2 && (
            <form onSubmit={handleReset} className="space-y-4">
              <p className="text-sm text-muted-foreground">验证码已发送至 <span className="text-primary">{email}</span></p>
              <div>
                <label className="text-sm text-muted-foreground mb-1 block">验证码</label>
                <div className="flex gap-2">
                  <input type="text" value={code} onChange={(e) => setCode(e.target.value)}
                    className={`flex-1 ${inputCls.replace("w-full ", "")}`} placeholder="6位验证码" maxLength={6} required />
                  <button type="button" onClick={sendCode} disabled={sendingCode || countdown > 0}
                    className="h-11 px-3 rounded-lg bg-primary/10 text-primary text-sm hover:bg-primary/20 disabled:opacity-50 whitespace-nowrap">
                    {countdown > 0 ? `${countdown}s` : "重新发送"}
                  </button>
                </div>
              </div>
              <div>
                <label className="text-sm text-muted-foreground mb-1 block">新密码</label>
                <div className="relative">
                  <input type={showPw ? "text" : "password"} value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
                    className={`${inputCls} pr-10`} placeholder="至少6位" required />
                  <button type="button" onClick={() => setShowPw(!showPw)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="text-sm text-muted-foreground mb-1 block">确认新密码</label>
                <input type="password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)}
                  className={inputCls} placeholder="再次输入新密码" required />
              </div>
              <button type="submit" disabled={loading}
                className="w-full h-11 rounded-lg bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 disabled:opacity-50 transition-colors">
                {loading ? "重置中..." : "重置密码"}
              </button>
            </form>
          )}

          {step === 3 && (
            <div className="text-center space-y-4 py-4">
              <CheckCircle className="w-16 h-16 text-green-500 mx-auto" />
              <h3 className="text-lg font-semibold">密码重置成功</h3>
              <p className="text-sm text-muted-foreground">请使用新密码登录。</p>
              <button onClick={() => router.push("/login")}
                className="w-full h-11 rounded-lg bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 transition-colors">
                去登录
              </button>
            </div>
          )}

          <div className="mt-6 text-center">
            <Link href="/login" className="text-sm text-muted-foreground hover:text-primary inline-flex items-center gap-1">
              <ArrowLeft className="w-3 h-3" /> 返回登录
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
