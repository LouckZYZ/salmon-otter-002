"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard,
  CandlestickChart,
  Bot,
  Code2,
  ShoppingBag,
  Link2,
  Crown,
  User,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Zap,
  Flame,
  UserCircle,
  Shield,
  TrendingUp,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useSidebar } from "@/lib/sidebar-context";
import { useExchange, EXCHANGES } from "@/lib/exchange-context";
import { useSiteConfig } from "@/lib/site-config-context";
import type { ExchangeId } from "@/lib/exchange-context";

const navItems: { href: string; label: string; icon: typeof LayoutDashboard; badge?: string; adminOnly?: boolean }[] = [
  { href: "/dashboard",      label: "数据看板",  icon: LayoutDashboard },
  { href: "/trading",        label: "K线交易",   icon: CandlestickChart },
  { href: "/ai-trading",     label: "AI合约",    icon: Bot, badge: "AI" },
  { href: "/quant-trading",  label: "量化交易",  icon: Zap },
  { href: "/strategies",     label: "策略编辑",  icon: Code2 },
  { href: "/marketplace",    label: "策略市场",  icon: ShoppingBag },
  { href: "/news",           label: "热点信息",  icon: Flame },
  { href: "/exchanges",      label: "交易所API", icon: Link2 },
  { href: "/profile",        label: "个人中心",  icon: UserCircle },
  { href: "/membership",     label: "会员中心",  icon: Crown, badge: "VIP" },
  { href: "/admin",          label: "管理后台",  icon: Shield, adminOnly: true },
];

export default function AppSidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { collapsed, toggle } = useSidebar();
  const { exchangeId, exchangeMeta, setExchangeId } = useExchange();
  const siteConfig = useSiteConfig();
  const [showExchangeDropdown, setShowExchangeDropdown] = useState(false);

  const userInitial = user?.username?.[0]?.toUpperCase() ?? "U";

  return (
    <aside
      className={`fixed left-0 top-0 h-full bg-sidebar border-r border-sidebar-border flex flex-col z-50 transition-all duration-300 ${
        collapsed ? "w-[68px]" : "w-[240px]"
      }`}
    >
      {/* ── Logo ── */}
      <div className="flex items-center gap-3 px-4 h-16 border-b border-sidebar-border shrink-0">
        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center flex-shrink-0 shadow-lg shadow-primary/20">
          <Zap className="w-[18px] h-[18px] text-primary-foreground" />
        </div>
        {!collapsed && (
          <div className="overflow-hidden">
            <h1 className="text-sm font-bold text-sidebar-foreground whitespace-nowrap leading-tight">{siteConfig.site_name}</h1>
            <p className="text-[10px] text-muted-foreground whitespace-nowrap">AI智能量化交易平台</p>
          </div>
        )}
      </div>

      {/* ── Exchange Selector ── */}
      <div className="px-2 py-2 border-b border-sidebar-border relative shrink-0">
        <button
          onClick={() => setShowExchangeDropdown(!showExchangeDropdown)}
          className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl bg-sidebar-accent/60 hover:bg-sidebar-accent border border-sidebar-border/50 transition-all ${
            collapsed ? "justify-center" : ""
          }`}
          title={collapsed ? `${exchangeMeta.name}` : undefined}
        >
          <div
            className="w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-bold shrink-0"
            style={{ backgroundColor: `${exchangeMeta.color}25`, color: exchangeMeta.color }}
          >
            {exchangeMeta.name[0]}
          </div>
          {!collapsed && (
            <>
              <div className="flex-1 min-w-0 text-left">
                <p className="text-xs font-semibold text-sidebar-foreground">{exchangeMeta.name}</p>
                <p className="text-[10px] text-muted-foreground">{exchangeMeta.nameZh}</p>
              </div>
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" title="已连接" />
              <ChevronDown className={`w-3 h-3 text-muted-foreground transition-transform shrink-0 ${showExchangeDropdown ? "rotate-180" : ""}`} />
            </>
          )}
        </button>

        {showExchangeDropdown && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setShowExchangeDropdown(false)} />
            <div className={`absolute z-50 mt-1 bg-sidebar border border-sidebar-border rounded-xl shadow-2xl overflow-hidden ${
              collapsed ? "left-[68px] top-0 w-52" : "left-2 right-2"
            }`}>
              <div className="px-3 py-2.5 border-b border-sidebar-border">
                <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-semibold">切换交易所</p>
              </div>
              <div className="py-1">
                {EXCHANGES.map((ex) => (
                  <button
                    key={ex.id}
                    onClick={() => { setExchangeId(ex.id as ExchangeId); setShowExchangeDropdown(false); }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-left transition-colors ${
                      exchangeId === ex.id
                        ? "bg-primary/10 text-primary"
                        : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                    }`}
                  >
                    <div
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-bold shrink-0"
                      style={{ backgroundColor: `${ex.color}20`, color: ex.color }}
                    >
                      {ex.name[0]}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold">{ex.name}</p>
                      <p className="text-[10px] text-muted-foreground">{ex.nameZh}</p>
                    </div>
                    {exchangeId === ex.id && (
                      <div className="w-2 h-2 rounded-full bg-primary shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Navigation ── */}
      <nav className="flex-1 py-3 px-2 space-y-0.5 overflow-y-auto">
        {navItems
          .filter((item) => !item.adminOnly || user?.is_admin)
          .map((item) => {
            const isActive = pathname === item.href || pathname?.startsWith(item.href + "/");
            const isAdmin = item.adminOnly;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all group ${
                  isAdmin
                    ? isActive
                      ? "bg-red-500/10 text-red-400 font-medium"
                      : "text-red-400/50 hover:bg-red-500/5 hover:text-red-400"
                    : isActive
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-sidebar-foreground/65 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                }`}
                title={collapsed ? item.label : undefined}
              >
                {/* Active indicator bar */}
                {isActive && !isAdmin && (
                  <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-primary" />
                )}
                <item.icon className={`w-[18px] h-[18px] flex-shrink-0 transition-transform ${isActive ? "" : "group-hover:scale-105"}`} />
                {!collapsed && (
                  <>
                    <span className="flex-1 text-[13px]">{item.label}</span>
                    {item.badge && (
                      <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold shrink-0 ${
                        item.badge === "AI" ? "bg-purple-500/15 text-purple-400" :
                        item.badge === "VIP" ? "bg-amber-500/15 text-amber-400" :
                        "bg-primary/10 text-primary"
                      }`}>
                        {item.badge}
                      </span>
                    )}
                  </>
                )}
              </Link>
            );
          })}
      </nav>

      {/* ── Quick Stats (only expanded) ── */}
      {!collapsed && (
        <div className="mx-2 mb-2 p-3 rounded-xl bg-gradient-to-br from-primary/8 to-transparent border border-primary/12">
          <div className="flex items-center gap-1.5 mb-2">
            <TrendingUp className="w-3 h-3 text-primary" />
            <span className="text-[10px] font-semibold text-primary uppercase tracking-wide">平台实时</span>
          </div>
          <div className="flex justify-between text-center">
            <div>
              <p className="text-[9px] text-muted-foreground">用户</p>
              <p className="text-[11px] font-bold text-foreground">12,842</p>
            </div>
            <div>
              <p className="text-[9px] text-muted-foreground">运行策略</p>
              <p className="text-[11px] font-bold text-emerald-400">3,291</p>
            </div>
            <div>
              <p className="text-[9px] text-muted-foreground">今日成交</p>
              <p className="text-[11px] font-bold text-[#f0b90b]">$2.8M</p>
            </div>
          </div>
        </div>
      )}

      {/* ── User info ── */}
      {user && (
        <div className="border-t border-sidebar-border p-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary/30 to-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0 text-xs font-bold text-primary">
              {userInitial}
            </div>
            {!collapsed && (
              <>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-sidebar-foreground truncate">{user.username}</p>
                  <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-medium ${
                    user.membership_level === "premium" ? "bg-amber-500/15 text-amber-400" :
                    user.membership_level === "enterprise" ? "bg-purple-500/15 text-purple-400" :
                    "bg-secondary text-muted-foreground"
                  }`}>
                    {user.membership_level === "premium" ? "高级会员" :
                     user.membership_level === "enterprise" ? "企业版" : "免费版"}
                  </span>
                </div>
                <button
                  onClick={logout}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all"
                  title="退出登录"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Collapse toggle ── */}
      <button
        onClick={toggle}
        className="absolute -right-3 top-[72px] w-6 h-6 rounded-full bg-sidebar border border-sidebar-border shadow-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all"
      >
        {collapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
      </button>
    </aside>
  );
}
