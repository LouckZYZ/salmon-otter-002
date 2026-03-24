"use client";

import AppLayout from "@/components/app-layout";
import { ShoppingBag, Star, Eye, Download, Search, Loader2, ArrowUpDown } from "lucide-react";
import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/lib/auth-context";
import { toast } from "sonner";

interface Strategy {
  id: string; name: string; description: string; author_id: string;
  is_public: boolean; is_for_sale: boolean; price: number;
  rating: number; total_reviews: number; total_purchases: number;
  strategy_type: string; symbol: string; timeframe: string;
  win_rate: number; monthly_return: number; max_drawdown: number;
  tags: string[]; language: string; use_count: number; created_at: string;
}

const SORT_OPTIONS = [
  { value: "rating_desc", label: "评分从高到低" },
  { value: "rating_asc", label: "评分从低到高" },
  { value: "purchases_desc", label: "最受欢迎" },
  { value: "price_asc", label: "价格从低到高" },
  { value: "price_desc", label: "价格从高到低" },
  { value: "newest", label: "最新上架" },
  { value: "winrate_desc", label: "胜率从高到低" },
  { value: "return_desc", label: "收益从高到低" },
];

const FILTER_TYPES = ["全部", "trend", "reversal", "breakout", "momentum", "grid"];
const typeLabels: Record<string, string> = { trend: "趋势", reversal: "反转", breakout: "突破", momentum: "动量", grid: "网格" };

export default function MarketplacePage() {
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("rating_desc");
  const [filterType, setFilterType] = useState("全部");
  const { user } = useAuth();

  const fetchStrategies = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/strategies?scope=market&limit=50");
      const json = await res.json();
      setStrategies(json.strategies || []);
    } catch { /* silent */ }
    setLoading(false);
  }, []);

  useEffect(() => { fetchStrategies(); }, [fetchStrategies]);

  // Filter
  let filtered = strategies.filter((s) => {
    if (search) {
      const q = search.toLowerCase();
      if (!s.name.toLowerCase().includes(q) && !s.description.toLowerCase().includes(q)) return false;
    }
    if (filterType !== "全部" && s.strategy_type !== filterType) return false;
    return true;
  });

  // Sort
  filtered = [...filtered].sort((a, b) => {
    switch (sortBy) {
      case "rating_desc": return Number(b.rating) - Number(a.rating);
      case "rating_asc": return Number(a.rating) - Number(b.rating);
      case "purchases_desc": return b.total_purchases - a.total_purchases;
      case "price_asc": return Number(a.price) - Number(b.price);
      case "price_desc": return Number(b.price) - Number(a.price);
      case "newest": return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      case "winrate_desc": return Number(b.win_rate) - Number(a.win_rate);
      case "return_desc": return Number(b.monthly_return) - Number(a.monthly_return);
      default: return 0;
    }
  });

  const handlePurchase = async (s: Strategy) => {
    if (!user) { toast.error("请先登录"); return; }
    if (!s.is_for_sale || Number(s.price) === 0) {
      toast.success(`已添加策略: ${s.name}`);
      return;
    }
    if (Number(user.balance) < Number(s.price)) {
      toast.error("余额不足，请先充值");
      return;
    }
    toast.success(`已购买策略: ${s.name}`);
  };

  return (
    <AppLayout>
      <div className="h-full overflow-y-auto p-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold flex items-center gap-2"><ShoppingBag className="w-6 h-6 text-primary" /> 策略市场</h2>
              <p className="text-sm text-muted-foreground mt-1">发现和获取优质量化交易策略</p>
            </div>
          </div>

          {/* Search + Sort + Filter */}
          <div className="flex items-center gap-3 mb-4">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="搜索策略名称、描述..."
                className="w-full h-10 pl-10 pr-4 rounded-lg bg-secondary border border-border text-sm" />
            </div>
            <div className="flex items-center gap-1.5">
              <ArrowUpDown className="w-4 h-4 text-muted-foreground" />
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}
                className="h-10 px-3 rounded-lg bg-secondary border border-border text-sm">
                {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
          </div>

          {/* Type filter */}
          <div className="flex items-center gap-2 mb-6">
            {FILTER_TYPES.map((t) => (
              <button key={t} onClick={() => setFilterType(t)}
                className={`px-3 py-1.5 rounded-lg text-xs transition-colors ${filterType === t ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"}`}>
                {t === "全部" ? t : typeLabels[t] || t}
              </button>
            ))}
            <span className="text-xs text-muted-foreground ml-2">{filtered.length} 个策略</span>
          </div>

          {loading && <div className="text-center py-20"><Loader2 className="w-8 h-8 animate-spin opacity-30 mx-auto" /></div>}

          {/* Strategy cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((s) => (
              <div key={s.id} className="glass-card rounded-xl overflow-hidden hover:border-primary/30 transition-colors">
                <div className="p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <h3 className="font-medium text-sm text-foreground">{s.name}</h3>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{s.symbol} · {s.timeframe} · {typeLabels[s.strategy_type] || s.strategy_type}</p>
                    </div>
                    {s.is_for_sale && Number(s.price) > 0 && (
                      <span className="text-sm font-bold text-primary">${Number(s.price)}</span>
                    )}
                    {(!s.is_for_sale || Number(s.price) === 0) && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-medium">免费</span>
                    )}
                  </div>

                  <p className="text-xs text-muted-foreground mb-3 line-clamp-2">{s.description}</p>

                  {s.tags && s.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mb-3">
                      {s.tags.map((tag) => (
                        <span key={tag} className="text-[10px] px-2 py-0.5 rounded-full bg-secondary text-muted-foreground">{tag}</span>
                      ))}
                    </div>
                  )}

                  {/* Metrics */}
                  <div className="grid grid-cols-3 gap-2 mb-4">
                    <div className="bg-secondary/50 rounded p-2">
                      <p className="text-[10px] text-muted-foreground">胜率</p>
                      <p className="text-xs font-bold font-mono text-profit">{Number(s.win_rate).toFixed(1)}%</p>
                    </div>
                    <div className="bg-secondary/50 rounded p-2">
                      <p className="text-[10px] text-muted-foreground">月收益</p>
                      <p className="text-xs font-bold font-mono text-profit">+{Number(s.monthly_return).toFixed(1)}%</p>
                    </div>
                    <div className="bg-secondary/50 rounded p-2">
                      <p className="text-[10px] text-muted-foreground">回撤</p>
                      <p className="text-xs font-bold font-mono text-loss">{Number(s.max_drawdown).toFixed(1)}%</p>
                    </div>
                  </div>

                  {/* Rating and stats */}
                  <div className="flex items-center justify-between text-xs text-muted-foreground mb-4">
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((i) => (
                        <Star key={i} className={`w-3 h-3 ${i <= Math.round(Number(s.rating)) ? "text-yellow-400 fill-yellow-400" : "text-muted-foreground"}`} />
                      ))}
                      <span className="text-foreground font-medium ml-1">{Number(s.rating).toFixed(1)}</span>
                      <span>({s.total_reviews})</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> {s.use_count}</span>
                      <span className="flex items-center gap-1"><Download className="w-3 h-3" /> {s.total_purchases}</span>
                    </div>
                  </div>

                  <button onClick={() => handlePurchase(s)}
                    className={`w-full py-2.5 rounded-lg text-sm font-medium ${
                      !s.is_for_sale || Number(s.price) === 0
                        ? "bg-profit/10 text-profit hover:bg-profit/20"
                        : "bg-primary text-primary-foreground hover:bg-primary/90"
                    }`}>
                    {!s.is_for_sale || Number(s.price) === 0 ? "免费获取" : `$${Number(s.price)} 购买`}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {!loading && filtered.length === 0 && (
            <div className="text-center py-20 text-muted-foreground"><p>没有找到匹配的策略</p></div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
