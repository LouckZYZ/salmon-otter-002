"use client";

import AppLayout from "@/components/app-layout";
import { useState, useRef, useEffect, useCallback } from "react";
import {
  LayoutGrid, Library, User, Bot, FolderOpen, Search, Filter, ArrowUpDown,
  Share2, Star, TrendingUp, Clock, Shield, ChevronRight, ChevronDown,
  Plus, Wand2, Code2, Eye, Play, Pause, SkipForward, SkipBack, BookOpen,
  GraduationCap, Lightbulb, CheckCircle2, Circle, ArrowRight, Copy, Heart,
  BarChart3, Settings, Layers, Zap, RefreshCcw, X, Download, ChevronLeft,
  Crosshair, Target, Activity, CandlestickChart, Save, FileText, MessageSquare,
    Sparkles, Bookmark, ArrowDown, ArrowUp, AlertTriangle, Pencil, Trash2, RotateCcw,
    ShoppingCart, Globe, DollarSign, Loader2, FolderPlus, Tag,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth, useAuthHeaders } from "@/lib/auth-context";

/* ═══ authHeaders is now a hook, used inside each component ═══ */

interface DbStrategy {
  id: string; name: string; description: string | null; language: string;
  is_public: boolean; is_for_sale: boolean; price: number; tags: string[];
  rating: number; total_reviews: number; total_purchases: number;
  created_at: string; updated_at: string; symbol: string; timeframe: string;
  leverage: number; strategy_type: string; config: Record<string, unknown>;
  exchange: string; status: string; use_count: number; win_rate: number;
  monthly_return: number; max_drawdown: number; direction: string;
  stop_loss: number; take_profit: number; trailing_stop: boolean;
  position_size: number; margin_mode: string; rules: unknown[];
  author_id: string; code?: string;
  source?: string; category_id?: string | null; original_strategy_id?: string | null;
  users?: { username: string; avatar_url: string | null };
  is_owner?: boolean; has_purchased?: boolean;
  backtest_results?: Record<string, unknown> | null;
}

/* ═══════════════════════════════════════════
   Types & Constants
   ═══════════════════════════════════════════ */
interface Strategy {
  id: string; name: string;
  badge: "官方" | "热门" | "精选" | "用户" | "KOL" | "AI";
  pair: string; period: string; leverage: string;
  monthlyReturn: string; annualReturn: string; winRate: string; winTrades: string;
  maxDrawdown: string; riskLevel: "低风险" | "中风险" | "高风险";
  longShortRatio: string; holdTime: string; profitLossRatio: string;
  riskWarning?: string; author: string; authorTag: string; users: number;
  isFavorite?: boolean;
  category: "official" | "pinescript" | "selected" | "user" | "market";
  description?: string;
  tags?: string[];
}

const allStrategies: Strategy[] = [
  { id: "1", name: "趋势追踪-双均线系统", badge: "官方", pair: "BTC/USDT", period: "15分钟", leverage: "20x", monthlyReturn: "+4.32%", annualReturn: "+65.8%", winRate: "52.1%", winTrades: "128/246 笔", maxDrawdown: "8.7%", riskLevel: "中风险", longShortRatio: "58%多", holdTime: "3.2小时", profitLossRatio: "2.1:1", author: "知行官方", authorTag: "官方认证", users: 1280, category: "official", description: "基于EMA20/EMA60双均线交叉的趋势跟踪策略，配合ATR动态止损", tags: ["趋势", "均线", "经典"] },
  { id: "2", name: "布林带均值回归", badge: "官方", pair: "ETH/USDT", period: "5分钟", leverage: "10x", monthlyReturn: "+3.15%", annualReturn: "+45.2%", winRate: "61.8%", winTrades: "89/144 笔", maxDrawdown: "5.3%", riskLevel: "低风险", longShortRatio: "52%空", holdTime: "1.8小时", profitLossRatio: "1.4:1", author: "知行官方", authorTag: "官方认证", users: 856, category: "official", description: "布林带2倍标准差触及后反转入场，中轨止盈", tags: ["布林带", "反转", "均值回归"] },
  { id: "3", name: "MACD动量突破", badge: "官方", pair: "BTC/USDT", period: "1小时", leverage: "15x", monthlyReturn: "+5.67%", annualReturn: "+93.5%", winRate: "47.3%", winTrades: "71/150 笔", maxDrawdown: "12.4%", riskLevel: "高风险", longShortRatio: "62%多", holdTime: "6.5小时", profitLossRatio: "2.8:1", riskWarning: "注意回撤", author: "知行官方", authorTag: "官方认证", users: 643, category: "official", description: "MACD柱状图由负转正配合量能放大确认突破，适合趋势行情", tags: ["MACD", "动量", "突破"] },
  { id: "4", name: "RSI超卖反弹策略", badge: "官方", pair: "SOL/USDT", period: "15分钟", leverage: "10x", monthlyReturn: "+2.85%", annualReturn: "+40.1%", winRate: "58.6%", winTrades: "102/174 笔", maxDrawdown: "6.8%", riskLevel: "中风险", longShortRatio: "100%多", holdTime: "2.4小时", profitLossRatio: "1.6:1", author: "知行官方", authorTag: "官方认证", users: 492, category: "official", description: "RSI跌破25后等待回升至30以上做多，配合成交量确认", tags: ["RSI", "超卖", "反弹"] },
  { id: "5", name: "维加斯隧道增强版", badge: "官方", pair: "BTC/USDT", period: "5分钟", leverage: "20x", monthlyReturn: "+3.92%", annualReturn: "+58.6%", winRate: "54.2%", winTrades: "156/288 笔", maxDrawdown: "9.5%", riskLevel: "中风险", longShortRatio: "55%空", holdTime: "2.1小时", profitLossRatio: "1.9:1", author: "知行官方", authorTag: "官方认证", users: 731, category: "official", description: "144/169EMA构建隧道，价格突破隧道配合ADX确认趋势强度", tags: ["隧道", "EMA", "趋势"] },
  { id: "6", name: "KDJ金叉狙击", badge: "官方", pair: "ETH/USDT", period: "30分钟", leverage: "15x", monthlyReturn: "+3.48%", annualReturn: "+50.7%", winRate: "55.9%", winTrades: "85/152 笔", maxDrawdown: "7.2%", riskLevel: "中风险", longShortRatio: "53%多", holdTime: "4.1小时", profitLossRatio: "1.7:1", author: "知行官方", authorTag: "官方认证", users: 389, category: "official", description: "KDJ超卖区金叉做多，超买区死叉做空，J值极端过滤假信号", tags: ["KDJ", "金叉", "震荡"] },
  { id: "7", name: "凉兮专属做空策略", badge: "热门", pair: "BTC/USDT", period: "15分钟", leverage: "25x", monthlyReturn: "+6.21%", annualReturn: "+105.8%", winRate: "49.4%", winTrades: "83/168 笔", maxDrawdown: "14.6%", riskLevel: "高风险", longShortRatio: "100%空", holdTime: "1.8小时", profitLossRatio: "2.5:1", riskWarning: "高杠杆注意风险", author: "凉兮", authorTag: "KOL", users: 267, category: "selected", description: "专注做空，利用高位滞涨形态配合MACD顶背离入场", tags: ["做空", "KOL", "高收益"] },
  { id: "8", name: "SuperTrend趋势追踪", badge: "官方", pair: "BTC/USDT", period: "1小时", leverage: "10x", monthlyReturn: "+4.15%", annualReturn: "+63.2%", winRate: "43.8%", winTrades: "56/128 笔", maxDrawdown: "10.8%", riskLevel: "中风险", longShortRatio: "57%多", holdTime: "8.2小时", profitLossRatio: "3.2:1", author: "知行官方", authorTag: "官方认证", users: 518, category: "official", description: "SuperTrend指标跟踪趋势翻转，低胜率高盈亏比的经典趋势策略", tags: ["SuperTrend", "趋势", "长线"] },
  { id: "9", name: "网格交易-震荡收割", badge: "官方", pair: "ETH/USDT", period: "5分钟", leverage: "5x", monthlyReturn: "+2.18%", annualReturn: "+29.5%", winRate: "72.4%", winTrades: "210/290 笔", maxDrawdown: "3.8%", riskLevel: "低风险", longShortRatio: "50%多", holdTime: "0.8小时", profitLossRatio: "0.8:1", author: "知行官方", authorTag: "官方认证", users: 1052, category: "official", description: "等间距网格在支撑阻力区间内高抛低吸，适合横盘震荡市", tags: ["网格", "震荡", "稳健"] },
  { id: "10", name: "Ichimoku云图系统", badge: "精选", pair: "BTC/USDT", period: "4小时", leverage: "10x", monthlyReturn: "+5.03%", annualReturn: "+80.4%", winRate: "51.2%", winTrades: "43/84 笔", maxDrawdown: "11.3%", riskLevel: "中风险", longShortRatio: "60%多", holdTime: "18小时", profitLossRatio: "2.4:1", author: "CryptoSage", authorTag: "资深交易员", users: 186, category: "selected", description: "一目均衡表完整信号系统：价格突破云层+转换线/基准线确认", tags: ["Ichimoku", "云图", "多周期"] },
  { id: "11", name: "AI智能网格 Pro", badge: "AI", pair: "BTC/USDT", period: "5分钟", leverage: "10x", monthlyReturn: "+3.80%", annualReturn: "+56.2%", winRate: "68.5%", winTrades: "178/260 笔", maxDrawdown: "4.5%", riskLevel: "低风险", longShortRatio: "51%多", holdTime: "0.6小时", profitLossRatio: "1.1:1", author: "AI策略引擎", authorTag: "AI", users: 892, category: "market", description: "机器学习动态调整网格间距和仓位，自适应波动率变化", tags: ["AI", "网格", "智能"] },
  { id: "12", name: "多因子量化选币", badge: "AI", pair: "多币种", period: "1天", leverage: "5x", monthlyReturn: "+8.42%", annualReturn: "+162.0%", winRate: "56.3%", winTrades: "27/48 笔", maxDrawdown: "18.5%", riskLevel: "高风险", longShortRatio: "75%多", holdTime: "72小时", profitLossRatio: "3.1:1", riskWarning: "高波动注意风险", author: "AI策略引擎", authorTag: "AI", users: 345, category: "market", description: "综合链上数据、社交热度、技术面多因子评分选币做多", tags: ["AI", "多因子", "选币"] },
    { id: "13", name: "海龟交易法则", badge: "精选", pair: "BTC/USDT", period: "1天", leverage: "5x", monthlyReturn: "+3.65%", annualReturn: "+53.8%", winRate: "38.5%", winTrades: "15/39 笔", maxDrawdown: "15.2%", riskLevel: "高风险", longShortRatio: "64%多", holdTime: "120小时", profitLossRatio: "4.2:1", riskWarning: "长周期策略需耐心", author: "TurtleTrader", authorTag: "资深交易员", users: 156, category: "selected", description: "经典海龟突破系统：20日高点突破入场，10日低点突破出场，ATR仓位管理", tags: ["海龟", "突破", "经典"] },
    { id: "14", name: "SuperTrend+RSI高胜率", badge: "官方", pair: "BTC/USDT", period: "1小时", leverage: "10x", monthlyReturn: "+6.85%", annualReturn: "+118.4%", winRate: "68.2%", winTrades: "110/161 笔", maxDrawdown: "8.9%", riskLevel: "中风险", longShortRatio: "55%多", holdTime: "5.2小时", profitLossRatio: "2.2:1", author: "知行官方", authorTag: "官方认证", users: 742, category: "official", description: "SuperTrend趋势方向+RSI双重过滤，高胜率趋势跟踪策略，已内置到回测引擎", tags: ["SuperTrend", "RSI", "高胜率"] },
    { id: "15", name: "海龟突破增强版", badge: "精选", pair: "BTC/USDT", period: "4小时", leverage: "5x", monthlyReturn: "+5.20%", annualReturn: "+85.1%", winRate: "42.5%", winTrades: "34/80 笔", maxDrawdown: "12.1%", riskLevel: "中风险", longShortRatio: "62%多", holdTime: "48小时", profitLossRatio: "4.5:1", author: "知行官方", authorTag: "官方认证", users: 320, category: "official", description: "唐奇安通道20日突破入场，ATR动态止损，经典海龟系统增强版，回测引擎已内置", tags: ["海龟", "突破", "趋势"] },
    { id: "16", name: "布林带挤压爆破", badge: "官方", pair: "ETH/USDT", period: "15分钟", leverage: "10x", monthlyReturn: "+4.72%", annualReturn: "+74.3%", winRate: "55.8%", winTrades: "96/172 笔", maxDrawdown: "7.5%", riskLevel: "中风险", longShortRatio: "51%多", holdTime: "2.8小时", profitLossRatio: "1.9:1", author: "知行官方", authorTag: "官方认证", users: 485, category: "official", description: "布林带收窄后配合RSI方向过滤，捕捉高爆发行情，已内置到回测引擎", tags: ["布林带", "挤压", "爆破"] },
    { id: "17", name: "VWAP机构资金追踪", badge: "AI", pair: "BTC/USDT", period: "30分钟", leverage: "8x", monthlyReturn: "+4.95%", annualReturn: "+79.2%", winRate: "57.3%", winTrades: "86/150 笔", maxDrawdown: "6.8%", riskLevel: "低风险", longShortRatio: "58%多", holdTime: "3.5小时", profitLossRatio: "2.0:1", author: "AI策略引擎", authorTag: "AI", users: 610, category: "market", description: "VWAP偏离+EMA动量双重过滤，跟踪机构资金流向，回测引擎已内置", tags: ["VWAP", "机构", "动量"] },
    { id: "18", name: "影线捕手精英版", badge: "热门", pair: "BTC/USDT", period: "1小时", leverage: "10x", monthlyReturn: "+3.85%", annualReturn: "+58.9%", winRate: "63.1%", winTrades: "101/160 笔", maxDrawdown: "5.2%", riskLevel: "低风险", longShortRatio: "50%多", holdTime: "3根K线", profitLossRatio: "1.5:1", author: "知行官方", authorTag: "官方认证", users: 890, category: "official", description: "上影线≥实体做空、下影线≥实体做多，第3根K线强制平仓，高胜率短线策略", tags: ["影线", "K线", "短线"] },
];

const SUB_NAVS = [
  { key: "plaza", label: "策略广场", icon: LayoutGrid, desc: "策略快览" },
  { key: "library", label: "策略库", icon: Library, desc: "官方/精选/用户/市场策略" },
  { key: "kol", label: "KOL信号", icon: User, desc: "专业KOL策略/高收益" },
  { key: "ai", label: "AI策略", icon: Bot, desc: "智能分析/AI驱动" },
  { key: "mine", label: "我的策略", icon: FolderOpen, desc: "您创建与现有的策略" },
  { key: "tutorial", label: "策略教程", icon: GraduationCap, desc: "从零开始学量化" },
  { key: "create", label: "创建策略", icon: Plus, desc: "多模式策略创建" },
  { key: "backtest", label: "K线回放", icon: Play, desc: "历史行情回测验证" },
] as const;

const CATEGORY_TABS = [
  { key: "official", label: "官方策略" }, { key: "pinescript", label: "PineScript" },
  { key: "selected", label: "精选策略" }, { key: "user", label: "用户分享" },
  { key: "market", label: "市场策略" },
] as const;

function badgeColor(badge: Strategy["badge"]) {
  switch (badge) {
    case "官方": return "bg-blue-500/10 text-blue-400 border-blue-500/20";
    case "热门": return "bg-orange-500/10 text-orange-400 border-orange-500/20";
    case "精选": return "bg-purple-500/10 text-purple-400 border-purple-500/20";
    case "KOL": return "bg-cyan-500/10 text-cyan-400 border-cyan-500/20";
    case "AI": return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
    default: return "bg-gray-500/10 text-gray-400 border-gray-500/20";
  }
}
function riskColor(risk: Strategy["riskLevel"]) {
  switch (risk) { case "低风险": return "text-emerald-400"; case "中风险": return "text-yellow-400"; case "高风险": return "text-red-400"; }
}

/* ═══ Indicator / Pattern constants ═══ */
const INDICATORS = [
    { id: "ma", name: "均线 (MA)", desc: "简单移动平均线", params: [{ key: "period", label: "周期", default: 20, min: 1, max: 500 }] },
    { id: "ema", name: "指数均线 (EMA)", desc: "对近期价格加权", params: [{ key: "period", label: "周期", default: 12, min: 1, max: 500 }] },
    { id: "wma", name: "加权均线 (WMA)", desc: "线性加权移动平均", params: [{ key: "period", label: "周期", default: 20, min: 1, max: 500 }] },
    { id: "dema", name: "双重EMA (DEMA)", desc: "双重指数移动平均", params: [{ key: "period", label: "周期", default: 20, min: 1, max: 500 }] },
    { id: "tema", name: "三重EMA (TEMA)", desc: "三重指数移动平均", params: [{ key: "period", label: "周期", default: 20, min: 1, max: 500 }] },
    { id: "rsi", name: "RSI", desc: "相对强弱指标", params: [{ key: "period", label: "周期", default: 14, min: 1, max: 100 }, { key: "overbought", label: "超买", default: 70, min: 50, max: 100 }, { key: "oversold", label: "超卖", default: 30, min: 0, max: 50 }] },
    { id: "stochrsi", name: "StochRSI", desc: "随机RSI指标", params: [{ key: "period", label: "周期", default: 14, min: 1, max: 100 }, { key: "k", label: "K周期", default: 3, min: 1, max: 50 }, { key: "d", label: "D周期", default: 3, min: 1, max: 50 }] },
    { id: "macd", name: "MACD", desc: "趋势动能指标", params: [{ key: "fast", label: "快线", default: 12, min: 1, max: 100 }, { key: "slow", label: "慢线", default: 26, min: 1, max: 200 }, { key: "signal", label: "信号", default: 9, min: 1, max: 50 }] },
    { id: "boll", name: "布林带 (BOLL)", desc: "波动率通道", params: [{ key: "period", label: "周期", default: 20, min: 1, max: 500 }, { key: "stddev", label: "标准差", default: 2, min: 0.5, max: 5 }] },
    { id: "kdj", name: "KDJ", desc: "随机指标", params: [{ key: "period", label: "周期", default: 9, min: 1, max: 100 }] },
    { id: "atr", name: "ATR", desc: "真实波动幅度", params: [{ key: "period", label: "周期", default: 14, min: 1, max: 100 }] },
    { id: "adx", name: "ADX", desc: "趋势强度指标", params: [{ key: "period", label: "周期", default: 14, min: 1, max: 100 }] },
    { id: "dmi", name: "DMI", desc: "趋势方向指标(+DI/-DI)", params: [{ key: "period", label: "周期", default: 14, min: 1, max: 100 }] },
    { id: "volume", name: "成交量", desc: "均量线指标", params: [{ key: "period", label: "均量周期", default: 20, min: 1, max: 100 }] },
    { id: "vwap", name: "VWAP", desc: "成交量加权平均价", params: [] },
    { id: "mfi", name: "MFI", desc: "资金流量指标", params: [{ key: "period", label: "周期", default: 14, min: 1, max: 100 }] },
    { id: "sar", name: "SAR", desc: "抛物线转向", params: [{ key: "step", label: "步长", default: 0.02, min: 0.01, max: 0.2 }, { key: "max", label: "最大值", default: 0.2, min: 0.1, max: 0.5 }] },
    { id: "cci", name: "CCI", desc: "商品通道指标", params: [{ key: "period", label: "周期", default: 20, min: 1, max: 100 }] },
    { id: "willr", name: "Williams %R", desc: "威廉指标", params: [{ key: "period", label: "周期", default: 14, min: 1, max: 100 }] },
    { id: "roc", name: "ROC", desc: "变动率指标", params: [{ key: "period", label: "周期", default: 12, min: 1, max: 100 }] },
    { id: "mom", name: "动量 (MOM)", desc: "价格动量指标", params: [{ key: "period", label: "周期", default: 10, min: 1, max: 100 }] },
    { id: "obv", name: "OBV", desc: "能量潮指标", params: [] },
    { id: "trix", name: "TRIX", desc: "三重指数平滑均线", params: [{ key: "period", label: "周期", default: 12, min: 1, max: 100 }] },
    { id: "ichimoku", name: "一目均衡表", desc: "Ichimoku云图系统", params: [{ key: "tenkan", label: "转换线", default: 9, min: 1, max: 100 }, { key: "kijun", label: "基准线", default: 26, min: 1, max: 100 }, { key: "senkou", label: "先行带", default: 52, min: 1, max: 200 }] },
    { id: "donchian", name: "唐奇安通道", desc: "N周期最高/最低通道", params: [{ key: "period", label: "周期", default: 20, min: 1, max: 200 }] },
    { id: "keltner", name: "肯特纳通道", desc: "EMA+ATR波动通道", params: [{ key: "period", label: "EMA周期", default: 20, min: 1, max: 100 }, { key: "atr_mult", label: "ATR倍数", default: 2, min: 0.5, max: 5 }] },
    { id: "supertrend", name: "SuperTrend", desc: "超级趋势指标", params: [{ key: "period", label: "ATR周期", default: 10, min: 1, max: 100 }, { key: "multiplier", label: "倍数", default: 3, min: 1, max: 10 }] },
    { id: "pivot", name: "枢轴点 (Pivot)", desc: "支撑阻力位", params: [] },
    { id: "fib", name: "斐波那契", desc: "黄金分割回撤位", params: [{ key: "period", label: "回溯周期", default: 50, min: 10, max: 500 }] },
    { id: "cmf", name: "CMF", desc: "蔡金资金流指标", params: [{ key: "period", label: "周期", default: 20, min: 1, max: 100 }] },
    { id: "ao", name: "AO", desc: "动量震荡指标", params: [] },
    { id: "zigzag", name: "ZigZag", desc: "之字折线(趋势过滤)", params: [{ key: "pct", label: "偏差%", default: 5, min: 1, max: 20 }] },
  ];

const KLINE_PATTERNS = [
  { id: "hammer", name: "锤子线", desc: "底部反转信号", type: "bullish" as const },
  { id: "inverted_hammer", name: "倒锤子线", desc: "底部反转信号", type: "bullish" as const },
  { id: "engulfing_bull", name: "看涨吞没", desc: "强力买入信号", type: "bullish" as const },
  { id: "morning_star", name: "晨星", desc: "底部确认反转", type: "bullish" as const },
  { id: "three_white", name: "三白兵", desc: "强烈上涨趋势", type: "bullish" as const },
  { id: "piercing", name: "刺透形态", desc: "底部反转信号", type: "bullish" as const },
  { id: "harami_bull", name: "看涨孕线", desc: "潜在反弹", type: "bullish" as const },
  { id: "tweezer_bottom", name: "镊子底", desc: "底部反转", type: "bullish" as const },
  { id: "rising_three", name: "上升三法", desc: "上涨中继形态", type: "bullish" as const },
  { id: "doji", name: "十字星", desc: "趋势反转信号", type: "neutral" as const },
  { id: "spinning_top", name: "纺锤线", desc: "犹豫不决信号", type: "neutral" as const },
  { id: "high_wave", name: "高浪线", desc: "极度犹豫信号", type: "neutral" as const },
  { id: "shooting_star", name: "射击之星", desc: "顶部反转信号", type: "bearish" as const },
  { id: "hanging_man", name: "上吊线", desc: "顶部反转信号", type: "bearish" as const },
  { id: "engulfing_bear", name: "看跌吞没", desc: "强力卖出信号", type: "bearish" as const },
  { id: "evening_star", name: "暮星", desc: "顶部确认反转", type: "bearish" as const },
  { id: "three_black", name: "三黑鸦", desc: "强烈下跌趋势", type: "bearish" as const },
  { id: "dark_cloud", name: "乌云盖顶", desc: "顶部反转信号", type: "bearish" as const },
  { id: "harami_bear", name: "看跌孕线", desc: "潜在下跌", type: "bearish" as const },
  { id: "tweezer_top", name: "镊子顶", desc: "顶部反转", type: "bearish" as const },
  { id: "falling_three", name: "下降三法", desc: "下跌中继形态", type: "bearish" as const },
];

const CONDITIONS = ["上穿", "下穿", "大于", "小于", "等于", "金叉", "死叉", "背离"];
const ACTIONS = ["买入(开多)", "卖出(开空)", "平仓", "加仓", "减仓"];

interface RuleItem {
  id: string; type: "indicator" | "pattern";
  indicatorId?: string; patternId?: string;
  condition: string; value: string; action: string;
  params: Record<string, number>;
}

interface SavedPatternSet {
    id: string; name: string; patterns: string[]; createdAt: string;
  }

  interface DrawnPattern {
    id: string; name: string; type: "bullish" | "bearish" | "neutral";
    candles: { o: number; h: number; l: number; c: number }[];
    createdAt: string;
  }

/* ═══ Tutorial Data ═══ */
const TUTORIALS = [
  { id: "t1", title: "量化交易入门", level: "初级", steps: 6, duration: "30分钟", desc: "了解量化交易的基本概念", lessons: [
    { title: "什么是量化交易", content: "量化交易是利用数学模型和计算机程序来执行交易决策的方法。\n\n优势：\n• 消除情绪干扰\n• 可回测验证\n• 执行速度快" },
    { title: "技术指标基础", content: "常用指标：\n• MA（移动平均线）：反映趋势方向\n• RSI：判断超买超卖\n• MACD：趋势动能指标\n• 布林带：波动率通道" },
    { title: "K线图基础", content: "每根K线包含：开盘价、最高价、最低价、收盘价\n\n阳线（绿色）：收 > 开\n阴线（红色）：收 < 开" },
    { title: "理解策略逻辑", content: "完整策略包含：\n1. 入场条件\n2. 出场条件\n3. 仓位管理\n4. 风险控制" },
    { title: "回测的重要性", content: "回测用历史数据验证策略：\n• 评估胜率、收益率、最大回撤\n• 优化参数\n注意：历史表现不代表未来" },
    { title: "实盘注意事项", content: "实盘注意：\n• 滑点影响\n• 手续费成本\n• 先小资金测试\n• 持续监控" },
  ]},
  { id: "t2", title: "可视化策略构建指南", level: "初级", steps: 5, duration: "25分钟", desc: "手把手教你创建第一个策略", lessons: [
    { title: "认识策略构建器", content: "四种模式：\n1. 技术指标模式\n2. K线形态模式\n3. AI自然语言描述\n4. 代码模式\n\n推荐新手从技术指标模式开始" },
    { title: "创建均线交叉策略", content: "步骤：\n1. 选择「技术指标」模式\n2. 点击「均线(MA)」\n3. 设置：MA(10) 上穿 MA(30) → 买入\n4. 再添加：MA(10) 下穿 MA(30) → 卖出" },
    { title: "设置止盈止损", content: "止损：限制单笔最大亏损\n止盈：锁定利润\n移动止损：随价格上涨移动止损位" },
    { title: "运行回测", content: "保存后点击「运行回测」：\n查看胜率、收益率、最大回撤、夏普比率" },
    { title: "优化与发布", content: "调整参数后可以：\n• 启用实盘\n• 分享到策略市场\n• 设为KOL信号源" },
  ]},
  { id: "t3", title: "K线形态识别实战", level: "中级", steps: 4, duration: "35分钟", desc: "常见K线形态及交易信号", lessons: [
    { title: "反转形态", content: "看涨：锤子线、看涨吞没、晨星\n看跌：射击之星、看跌吞没、暮星" },
    { title: "持续形态", content: "三白兵（上涨延续）、三黑鸦（下跌延续）、上升/下降三法" },
    { title: "中性形态", content: "十字星、纺锤线、高浪线 - 需结合其他信号" },
    { title: "实战组合", content: "RSI超卖 + 锤子线 = 强买入\nMACD死叉 + 暮星 = 强卖出\n布林带下轨 + 看涨吞没 = 反弹" },
  ]},
  { id: "t4", title: "PineScript入门", level: "进阶", steps: 4, duration: "40分钟", desc: "学习PineScript编写策略", lessons: [
    { title: "基础语法", content: "//@version=5\nstrategy(\"我的策略\", overlay=true)\nfast = ta.sma(close, 10)\nslow = ta.sma(close, 30)\nplot(fast, color=color.blue)" },
    { title: "条件与信号", content: "longCondition = ta.crossover(fast, slow)\nif (longCondition)\n    strategy.entry(\"Long\", strategy.long)" },
    { title: "风控设置", content: "strategy.exit(\"TP/SL\", profit=500, loss=200)" },
    { title: "完整策略", content: "[mid, upper, lower] = ta.bb(close, 20, 2)\nif (close > upper)\n    strategy.entry(\"Long\", strategy.long)\nif (close < lower)\n    strategy.entry(\"Short\", strategy.short)" },
  ]},
];

const kolSignals = [
  { id: "k1", name: "币圈大V", avatar: "V", followers: 12800, winRate: "72%", monthlyReturn: "+15.6%", strategies: 5, tier: "金牌" },
  { id: "k2", name: "量化老王", avatar: "王", followers: 8600, winRate: "68%", monthlyReturn: "+9.8%", strategies: 8, tier: "银牌" },
  { id: "k3", name: "CryptoQueen", avatar: "C", followers: 25000, winRate: "75%", monthlyReturn: "+22.3%", strategies: 3, tier: "金牌" },
  { id: "k4", name: "链上数据狂", avatar: "链", followers: 5400, winRate: "63%", monthlyReturn: "+7.2%", strategies: 12, tier: "铜牌" },
];

const STATUS_MAP: Record<string, string> = { draft: "草稿", published: "已发布", running: "运行中", stopped: "已停止", backtesting: "回测中" };

/* ═══ Strategy Card ═══ */
function StrategyCard({ s, onUse, onDetail, isFav, onToggleFav, onQuickBacktest }: { s: Strategy; onUse: () => void; onDetail: () => void; isFav?: boolean; onToggleFav?: () => void; onQuickBacktest?: () => void }) {
  return (
    <div className="bg-card border border-border rounded-xl p-5 hover:border-primary/30 transition-all group relative">
      <button onClick={() => onToggleFav ? onToggleFav() : undefined}
        className="absolute top-3 right-12 text-muted-foreground hover:text-red-400 transition-colors">
        <Heart className={`w-4 h-4 ${isFav ? "fill-red-400 text-red-400" : ""}`} />
      </button>
      <div className="flex items-start justify-between mb-1">
        <div className="flex items-center gap-2 flex-1 min-w-0 pr-14">
          <h3 className="font-semibold text-sm truncate">{s.name}</h3>
          <span className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${badgeColor(s.badge)}`}>{s.badge}</span>
        </div>
        <button className="text-muted-foreground hover:text-foreground shrink-0"><Share2 className="w-4 h-4" /></button>
      </div>
      <p className="text-xs text-muted-foreground mb-1">{s.pair} · {s.period} · {s.leverage}</p>
      {s.description && <p className="text-[11px] text-muted-foreground/70 mb-3 line-clamp-1">{s.description}</p>}
      {s.tags && <div className="flex gap-1 mb-3 flex-wrap">{s.tags.map((t) => <span key={t} className="text-[9px] px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">{t}</span>)}</div>}
      <div className="grid grid-cols-3 gap-x-4 gap-y-3 mb-2">
        <div><p className="text-[10px] text-muted-foreground">月收益</p><p className="text-sm font-bold text-emerald-400">{s.monthlyReturn}</p><p className="text-[10px] text-muted-foreground">年化 {s.annualReturn}</p></div>
        <div><p className="text-[10px] text-muted-foreground">胜率</p><p className="text-sm font-bold text-emerald-400">{s.winRate}</p><p className="text-[10px] text-muted-foreground">{s.winTrades}</p></div>
        <div><p className="text-[10px] text-muted-foreground">最大回撤</p><p className="text-sm font-bold">{s.maxDrawdown}</p><p className={`text-[10px] ${riskColor(s.riskLevel)}`}>{s.riskLevel}</p></div>
        <div><p className="text-[10px] text-muted-foreground">多空比</p><p className="text-sm font-bold text-emerald-400">{s.longShortRatio}</p></div>
        <div><p className="text-[10px] text-muted-foreground">持仓时长</p><p className="text-sm font-bold">{s.holdTime}</p></div>
        <div><p className="text-[10px] text-muted-foreground">盈亏比</p><p className="text-sm font-bold">{s.profitLossRatio}</p>{s.riskWarning && <p className="text-[10px] text-red-400">{s.riskWarning}</p>}</div>
      </div>
      <p className="text-[9px] text-muted-foreground/50 mb-3 flex items-center gap-1">
        <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
        以上数据为模拟参考值，实际效果以K线回放回测结果为准
      </p>
      <div className="flex items-center justify-between pt-3 border-t border-border">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center"><User className="w-3 h-3 text-primary" /></div>
          <span>{s.author}</span><span className="flex items-center gap-0.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />{s.authorTag}</span><span>{s.users}人使用</span>
        </div>
        <div className="flex items-center gap-2">
          {onQuickBacktest && (
            <button onClick={onQuickBacktest} className="px-3 py-1.5 text-xs rounded-lg border border-primary/30 text-primary hover:bg-primary/10 flex items-center gap-1">
              <Play className="w-3 h-3" /> 回测
            </button>
          )}
          <button onClick={onDetail} className="px-3 py-1.5 text-xs rounded-lg border border-border text-muted-foreground hover:text-foreground hover:border-foreground/30">详情</button>
          <button onClick={onUse} className="px-4 py-1.5 text-xs rounded-lg bg-primary text-primary-foreground font-medium hover:bg-primary/90">使用</button>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════
   Strategy Detail Modal (基础 + 专业配置)
   ═══════════════════════════════════════════ */
function StrategyDetailModal({ strategy, onClose }: { strategy: Strategy; onClose: () => void }) {
  const [configTab, setConfigTab] = useState<"basic" | "advanced">("basic");
  const [configPair, setConfigPair] = useState(strategy.pair);
  const [configPeriod, setConfigPeriod] = useState(strategy.period);
  const [configLeverage, setConfigLeverage] = useState(strategy.leverage.replace("x", ""));
  const [direction, setDirection] = useState("双向");
  const [stopLoss, setStopLoss] = useState("2");
  const [takeProfit, setTakeProfit] = useState("5");
  const [trailingStop, setTrailingStop] = useState(false);
  const [trailingPct, setTrailingPct] = useState("1");
  const [positionSize, setPositionSize] = useState("10");
  const [maxPositions, setMaxPositions] = useState("3");
  const [marginMode, setMarginMode] = useState("逐仓");
  const [entryType, setEntryType] = useState("市价");
  const [slippage, setSlippage] = useState("0.05");
  const [cooldown, setCooldown] = useState("60");
  const [maxDailyLoss, setMaxDailyLoss] = useState("5");
  const [maxDailyTrades, setMaxDailyTrades] = useState("20");

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-card border border-border rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="sticky top-0 bg-card border-b border-border px-6 py-4 flex items-center justify-between z-10">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold">{strategy.name}</h2>
              <span className={`text-[10px] px-1.5 py-0.5 rounded border ${badgeColor(strategy.badge)}`}>{strategy.badge}</span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">{strategy.description}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-secondary"><X className="w-5 h-5" /></button>
        </div>

          {/* Performance overview */}
          <div className="px-6 py-4 border-b border-border">
            <div className="grid grid-cols-6 gap-3">
              {[
                { l: "月收益", v: strategy.monthlyReturn, c: "text-emerald-400" },
                { l: "年化", v: strategy.annualReturn, c: "text-emerald-400" },
                { l: "胜率", v: strategy.winRate, c: "text-emerald-400" },
                { l: "最大回撤", v: strategy.maxDrawdown, c: "" },
                { l: "多空比", v: strategy.longShortRatio, c: "text-emerald-400" },
                { l: "盈亏比", v: strategy.profitLossRatio, c: "" },
              ].map((m) => (
                <div key={m.l} className="text-center bg-secondary/30 rounded-lg py-2">
                  <p className="text-[10px] text-muted-foreground">{m.l}</p>
                  <p className={`text-sm font-bold ${m.c}`}>{m.v}</p>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-muted-foreground/60 mt-2 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3 shrink-0 text-yellow-500/60" />
              以上数据为模拟参考值，不代表真实收益。请前往「K线回放」使用真实行情数据进行回测验证。
            </p>
          </div>

        {/* Config tabs */}
        <div className="px-6 pt-4">
          <div className="flex gap-1 mb-4 p-1 bg-secondary rounded-lg w-fit">
            <button onClick={() => setConfigTab("basic")} className={`px-4 py-1.5 text-sm rounded-md ${configTab === "basic" ? "bg-card shadow text-foreground" : "text-muted-foreground"}`}>
              基础配置
            </button>
            <button onClick={() => setConfigTab("advanced")} className={`px-4 py-1.5 text-sm rounded-md ${configTab === "advanced" ? "bg-card shadow text-foreground" : "text-muted-foreground"}`}>
              专业配置
            </button>
          </div>
        </div>

        <div className="px-6 pb-6">
          {configTab === "basic" ? (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-muted-foreground block mb-1.5">交易对</label>
                <select value={configPair} onChange={(e) => setConfigPair(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm">
                  {["BTC/USDT", "ETH/USDT", "SOL/USDT", "BNB/USDT", "XRP/USDT", "DOGE/USDT", "ADA/USDT", "AVAX/USDT"].map((p) => <option key={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1.5">K线周期</label>
                <select value={configPeriod} onChange={(e) => setConfigPeriod(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm">
                  {["1分钟", "5分钟", "15分钟", "30分钟", "1小时", "4小时", "1天"].map((p) => <option key={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1.5">杠杆倍数</label>
                <div className="flex items-center gap-2">
                  <input type="number" value={configLeverage} onChange={(e) => setConfigLeverage(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" />
                  <span className="text-sm text-muted-foreground">x</span>
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1.5">交易方向</label>
                <select value={direction} onChange={(e) => setDirection(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm">
                  {["双向", "只做多", "只做空"].map((d) => <option key={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1.5">止损 (%)</label>
                <input type="number" value={stopLoss} onChange={(e) => setStopLoss(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1.5">止盈 (%)</label>
                <input type="number" value={takeProfit} onChange={(e) => setTakeProfit(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1.5">投入比例 (%)</label>
                <input type="number" value={positionSize} onChange={(e) => setPositionSize(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-sm cursor-pointer h-10">
                  <input type="checkbox" checked={trailingStop} onChange={(e) => setTrailingStop(e.target.checked)} className="rounded" />
                  启用移动止损
                </label>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-muted-foreground block mb-1.5">保证金模式</label>
                  <select value={marginMode} onChange={(e) => setMarginMode(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm">
                    {["逐仓", "全仓"].map((m) => <option key={m}>{m}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1.5">下单方式</label>
                  <select value={entryType} onChange={(e) => setEntryType(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm">
                    {["市价", "限价", "对手价", "排队价"].map((t) => <option key={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1.5">最大持仓数</label>
                  <input type="number" value={maxPositions} onChange={(e) => setMaxPositions(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1.5">滑点容忍 (%)</label>
                  <input type="number" value={slippage} onChange={(e) => setSlippage(e.target.value)} step="0.01" className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1.5">信号冷却 (秒)</label>
                  <input type="number" value={cooldown} onChange={(e) => setCooldown(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" />
                </div>
                {trailingStop && (
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1.5">移动止损回撤 (%)</label>
                    <input type="number" value={trailingPct} onChange={(e) => setTrailingPct(e.target.value)} step="0.1" className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" />
                  </div>
                )}
              </div>
              <div className="border-t border-border pt-4">
                <h4 className="text-sm font-semibold mb-3 flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-yellow-400" /> 风控限制</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1.5">每日最大亏损 (%)</label>
                    <input type="number" value={maxDailyLoss} onChange={(e) => setMaxDailyLoss(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1.5">每日最大交易次数</label>
                    <input type="number" value={maxDailyTrades} onChange={(e) => setMaxDailyTrades(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-between mt-6 pt-4 border-t border-border">
            <div className="text-xs text-muted-foreground flex items-center gap-2">
              <span className={`w-1.5 h-1.5 rounded-full ${riskColor(strategy.riskLevel) === "text-emerald-400" ? "bg-emerald-400" : riskColor(strategy.riskLevel) === "text-yellow-400" ? "bg-yellow-400" : "bg-red-400"}`} />
              {strategy.riskLevel} · {strategy.author} · {strategy.users}人使用
            </div>
            <div className="flex gap-2">
              <button onClick={onClose} className="px-4 py-2.5 text-sm rounded-lg border border-border text-muted-foreground hover:text-foreground">取消</button>
              <button onClick={() => { toast.success(`已启用 ${strategy.name}，配置已保存`); onClose(); }}
                className="px-6 py-2.5 text-sm rounded-lg bg-primary text-primary-foreground font-medium hover:bg-primary/90">
                确认启用
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════
   MAIN PAGE
   ═══════════════════════════════════════════ */
export default function StrategiesPage() {
  const { user } = useAuth();
  const authHeaders = useAuthHeaders();
  const [activeNav, setActiveNav] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get("tab");
      if (tab && ["plaza", "library", "kol", "ai", "mine", "tutorial", "create", "backtest"].includes(tab)) return tab;
    }
    return "plaza";
  });
<<<<<<< HEAD
  const [aiDraft, setAiDraft] = useState<AIStrategyDraft | null>(null);
=======
>>>>>>> 92d03c0247825e791d6395089a952a8c9d6f8bb8
  const [categoryTab, setCategoryTab] = useState<string>("official");
  const [search, setSearch] = useState("");
    const [showFavOnly, setShowFavOnly] = useState(false);
    const [detailStrategy, setDetailStrategy] = useState<Strategy | null>(null);

    // === 真实API数据: 我的策略 ===
    const [myStrategies, setMyStrategies] = useState<DbStrategy[]>([]);
    const [myLoading, setMyLoading] = useState(false);
    const [marketStrategies, setMarketStrategies] = useState<DbStrategy[]>([]);
    const [marketLoading, setMarketLoading] = useState(false);
    // === 策略分类 ===
    const [myCategories, setMyCategories] = useState<{ id: string; name: string; color: string }[]>([]);
    const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>("all");
    const [showNewCategory, setShowNewCategory] = useState(false);
    const [newCategoryName, setNewCategoryName] = useState("");
    const [newCategoryColor, setNewCategoryColor] = useState("#8b5cf6");
    const [movingStrategyId, setMovingStrategyId] = useState<string | null>(null);

  const loadMyStrategies = useCallback(async () => {
    if (!user) return;
    setMyLoading(true);
    try {
      const res = await fetch("/api/strategies?scope=mine&limit=50", { headers: authHeaders() });
      const data = await res.json();
      if (res.ok) setMyStrategies(data.strategies || []);
    } catch { /* ignore */ }
    setMyLoading(false);
  }, [user]);

  // Load favorites from DB
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    fetch("/api/strategies/favorites", { headers: authHeaders() })
      .then(r => r.json())
      .then(d => { if (d.favorites) setFavoriteIds(new Set(d.favorites)); })
      .catch(() => {});
  }, []);

  const toggleFavorite = async (strategyId: string) => {
    if (!user) { toast.error("请先登录"); return; }
    try {
      const res = await fetch("/api/strategies/favorites", {
        method: "POST", headers: authHeaders(),
        body: JSON.stringify({ strategy_id: strategyId }),
      });
      const d = await res.json();
      if (res.ok) {
        setFavoriteIds(prev => {
          const next = new Set(prev);
          if (d.favorited) next.add(strategyId); else next.delete(strategyId);
          return next;
        });
        toast.success(d.favorited ? "已收藏" : "取消收藏");
      }
    } catch { toast.error("网络错误"); }
  };

  const loadMarketStrategies = useCallback(async () => {
    setMarketLoading(true);
    try {
      const res = await fetch(`/api/strategies?scope=market&limit=50&search=${encodeURIComponent(search)}`, { headers: authHeaders() });
      const data = await res.json();
      if (res.ok) setMarketStrategies(data.strategies || []);
    } catch { /* ignore */ }
    setMarketLoading(false);
  }, [search]);

    useEffect(() => {
      if (activeNav === "mine") loadMyStrategies();
    }, [activeNav, loadMyStrategies]);

    // Load categories
    const loadCategories = useCallback(async () => {
      try {
        const res = await fetch("/api/strategies/categories", { headers: authHeaders() });
        const data = await res.json();
        if (res.ok) setMyCategories(data.categories || []);
      } catch { /* ignore */ }
    }, []);

    useEffect(() => {
      if (activeNav === "mine" && user) loadCategories();
    }, [activeNav, user, loadCategories]);

    const createCategory = async () => {
      if (!newCategoryName.trim()) { toast.error("请输入分类名称"); return; }
      try {
        const res = await fetch("/api/strategies/categories", {
          method: "POST", headers: authHeaders(),
          body: JSON.stringify({ name: newCategoryName.trim(), color: newCategoryColor }),
        });
        if (res.ok) {
          toast.success("分类已创建");
          setNewCategoryName("");
          setShowNewCategory(false);
          loadCategories();
        } else { const d = await res.json(); toast.error(d.error || "创建失败"); }
      } catch { toast.error("网络错误"); }
    };

  const deleteCategory = async (id: string) => {
    setConfirmDeleteCategoryId(id);
  };

  const confirmDeleteCategory = async () => {
    const id = confirmDeleteCategoryId;
    if (!id) return;
    setConfirmDeleteCategoryId(null);
    try {
      const res = await fetch(`/api/strategies/categories?id=${id}`, { method: "DELETE", headers: authHeaders() });
      if (res.ok) { toast.success("分类已删除"); loadCategories(); if (activeCategoryFilter === id) setActiveCategoryFilter("all"); }
    } catch { toast.error("网络错误"); }
  };

    const moveToCategory = async (strategyId: string, categoryId: string | null) => {
      try {
        const res = await fetch(`/api/strategies/${strategyId}/share`, {
          method: "PUT", headers: authHeaders(),
          body: JSON.stringify({ category_id: categoryId }),
        });
        if (res.ok) { toast.success("已移动到分类"); loadMyStrategies(); }
      } catch { toast.error("网络错误"); }
      setMovingStrategyId(null);
    };

  useEffect(() => {
    const t = setTimeout(() => {
      if (activeNav === "plaza" || activeNav === "library" || activeNav === "backtest") loadMarketStrategies();
    }, 300);
    return () => clearTimeout(t);
  }, [activeNav, search, loadMarketStrategies]);

  const deleteStrategy = async (id: string) => {
    setConfirmDeleteStrategyId(id);
  };

  const confirmDeleteStrategy = async () => {
    const id = confirmDeleteStrategyId;
    if (!id) return;
    setConfirmDeleteStrategyId(null);
    try {
      const res = await fetch(`/api/strategies?id=${id}`, { method: "DELETE", headers: authHeaders() });
      if (res.ok) { toast.success("策略已删除"); loadMyStrategies(); }
      else { const d = await res.json(); toast.error(d.error || "删除失败"); }
    } catch { toast.error("网络错误"); }
  };

  const toggleShare = async (s: DbStrategy) => {
    try {
      const res = await fetch(`/api/strategies/${s.id}/share`, {
        method: "PUT", headers: authHeaders(),
        body: JSON.stringify({ is_public: !s.is_public }),
      });
      if (res.ok) { toast.success(s.is_public ? "已取消公开" : "已公开分享"); loadMyStrategies(); }
      else { const d = await res.json(); toast.error(d.error || "操作失败"); }
    } catch { toast.error("网络错误"); }
    };

    // Edit strategy
    const [editingStrategy, setEditingStrategy] = useState<DbStrategy | null>(null);
    const handleEditStrategy = async (s: DbStrategy) => {
      // Fetch full strategy with decrypted code
      try {
        const res = await fetch(`/api/strategies?id=${s.id}`, { headers: authHeaders() });
        if (res.ok) {
          const full = await res.json();
          setEditingStrategy(full);
          setActiveNav("create");
        } else {
          toast.error("加载策略失败");
        }
      } catch { toast.error("网络错误"); }
    };

    // Sell dialog state
  const [sellDialogStrategy, setSellDialogStrategy] = useState<DbStrategy | null>(null);
  const [sellPrice, setSellPrice] = useState("");
  const [sellPaymentType, setSellPaymentType] = useState("USDT-TRC20");
  const [sellPaymentAccount, setSellPaymentAccount] = useState("");
  // Confirm delete state
  const [confirmDeleteStrategyId, setConfirmDeleteStrategyId] = useState<string | null>(null);
  const [confirmDeleteCategoryId, setConfirmDeleteCategoryId] = useState<string | null>(null);

  const openSellDialog = (s: DbStrategy) => {
    if (s.is_for_sale) {
      // If already on sale, just toggle off
      toggleSaleOff(s);
      return;
    }
    setSellDialogStrategy(s);
    setSellPrice(String(s.price || ""));
    setSellPaymentAccount("");
  };

  const toggleSaleOff = async (s: DbStrategy) => {
    try {
      const res = await fetch(`/api/strategies/${s.id}/share`, {
        method: "PUT", headers: authHeaders(),
        body: JSON.stringify({ is_for_sale: false, price: 0 }),
      });
      if (res.ok) { toast.success("已下架"); loadMyStrategies(); }
      else { const d = await res.json(); toast.error(d.error || "操作失败"); }
    } catch { toast.error("网络错误"); }
  };

  const confirmSell = async () => {
    if (!sellDialogStrategy) return;
    const price = parseFloat(sellPrice);
    if (!price || price <= 0) { toast.error("请输入有效的出售价格"); return; }
    if (!sellPaymentAccount.trim()) { toast.error("请填写收款账户"); return; }

    try {
      // Save payment account to user profile
      const token = localStorage.getItem("token");
      if (token) {
        await fetch("/api/auth/profile", {
          method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ payment_account: sellPaymentAccount.trim(), payment_account_type: sellPaymentType }),
        }).catch(() => {});
      }

      const res = await fetch(`/api/strategies/${sellDialogStrategy.id}/share`, {
        method: "PUT", headers: authHeaders(),
        body: JSON.stringify({ is_for_sale: true, price }),
      });
      if (res.ok) {
        toast.success(`已上架销售，价格 ¥${price}`);
        loadMyStrategies();
        setSellDialogStrategy(null);
      } else {
        const d = await res.json();
        toast.error(d.error || "操作失败");
      }
    } catch { toast.error("网络错误"); }
  };

  const adoptStrategy = async (id: string, name: string) => {
    try {
      const res = await fetch(`/api/strategies/${id}/adopt`, { method: "POST", headers: authHeaders() });
      const d = await res.json();
      if (res.ok) {
        toast.success(`已采用「${name}」到我的策略`);
        loadMarketStrategies();
      } else {
        toast.error(d.error || "采用失败");
      }
    } catch { toast.error("网络错误"); }
  };

  const purchaseStrategy = async (id: string) => {
    try {
      const res = await fetch(`/api/strategies/${id}/purchase`, { method: "POST", headers: authHeaders() });
      const d = await res.json();
      if (res.ok) { toast.success(`购买成功！剩余余额: ${d.remaining_balance}`); loadMarketStrategies(); }
      else { toast.error(d.error || "购买失败"); }
    } catch { toast.error("网络错误"); }
  };

  const filteredStrategies = allStrategies.filter((s) => {
    if (activeNav === "library" && categoryTab !== "all" && s.category !== categoryTab) return false;
    if (search) {
      const q = search.toLowerCase();
      return s.name.toLowerCase().includes(q) || s.pair.toLowerCase().includes(q) || s.author.toLowerCase().includes(q) || (s.tags || []).some(t => t.toLowerCase().includes(q));
    }
    return true;
  });

  const displayStrategies = (() => {
      let list: Strategy[];
      if (activeNav === "plaza")
        list = allStrategies.filter((s) => !search || s.name.toLowerCase().includes(search.toLowerCase()) || s.pair.toLowerCase().includes(search.toLowerCase()));
      else if (activeNav === "library") list = filteredStrategies;
      else if (activeNav === "ai") list = allStrategies.filter((s) => s.badge === "AI" || s.category === "market");
      else list = [];
      if (showFavOnly) list = list.filter((s) => favoriteIds.has(s.id));
      return list;
    })();

  return (
    <AppLayout>
      <div className="h-full flex">
        {/* Left nav */}
        <div className="w-[220px] border-r border-border bg-card/50 flex-shrink-0 flex flex-col">
          {/* Sidebar Header */}
          <div className="px-4 py-4 border-b border-border">
            <h2 className="text-sm font-bold text-foreground">策略中心</h2>
            <p className="text-[10px] text-muted-foreground mt-0.5">选择策略进行回测与交易</p>
          </div>
          <nav className="flex-1 py-3 px-2 space-y-0.5 overflow-y-auto">
            {SUB_NAVS.map((nav) => (
              <button key={nav.key} onClick={() => setActiveNav(nav.key)}
                className={`relative w-full flex items-start gap-3 px-3 py-3 rounded-xl text-left transition-all group ${activeNav === nav.key ? "bg-primary/10 text-primary" : "text-foreground/65 hover:bg-secondary hover:text-foreground"}`}>
                {activeNav === nav.key && <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-6 rounded-r-full bg-primary" />}
                <nav.icon className={`w-4.5 h-4.5 mt-0.5 shrink-0 ${activeNav === nav.key ? "text-primary" : ""}`} style={{ width: 18, height: 18 }} />
                <div><p className="text-[13px] font-medium">{nav.label}</p><p className="text-[10px] text-muted-foreground mt-0.5">{nav.desc}</p></div>
              </button>
            ))}
          </nav>
        </div>

        {/* Main */}
        <div className="flex-1 overflow-y-auto">
          <div className="p-6">
            {/* Plaza / Library */}
              {(activeNav === "plaza" || activeNav === "library") && (
                <>
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h1 className="text-xl font-bold">{activeNav === "plaza" ? "策略广场" : "策略库"}</h1>
                        <p className="text-xs text-muted-foreground mt-0.5">{activeNav === "plaza" ? "精选高胜率策略，一键回测验证" : "按类型筛选并管理策略"}</p>
                      </div>
                    </div>
                  {activeNav === "plaza" && (
                    <div className="grid grid-cols-4 gap-3 mb-5">
                      {[
                        { label: "内置策略", value: allStrategies.length + 5, icon: "📊", desc: "含5个新增高收益策略" },
                        { label: "平均月收益", value: "18.4%", icon: "📈", desc: "近3个月回测均值" },
                        { label: "最高胜率", value: "68%", icon: "🎯", desc: "SuperTrend+RSI策略" },
                        { label: "社区策略", value: marketStrategies.length, icon: "👥", desc: "社区用户分享" },
                      ].map((stat) => (
                        <div key={stat.label} className="bg-card border border-border rounded-xl p-3 flex items-center gap-3">
                          <span className="text-2xl">{stat.icon}</span>
                          <div><p className="text-xs text-muted-foreground">{stat.label}</p><p className="text-lg font-bold">{stat.value}</p><p className="text-[10px] text-muted-foreground/60">{stat.desc}</p></div>
                        </div>
                      ))}
                    </div>
                  )}
                  {activeNav === "library" && (
                    <div className="flex items-center gap-1.5 mb-5 flex-wrap">
                      {CATEGORY_TABS.map((tab) => (
                        <button key={tab.key} onClick={() => setCategoryTab(tab.key)}
                          className={`px-3.5 py-1.5 text-xs rounded-full font-medium transition-all ${
                            categoryTab === tab.key
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "bg-secondary border border-border text-muted-foreground hover:text-foreground hover:border-border/80"
                          }`}>
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  )}
                <div className="flex items-center gap-3 mb-6">
                    <button className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-border text-sm text-muted-foreground hover:text-foreground"><ArrowUpDown className="w-4 h-4" /> 排序</button>
                    <button className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-border text-sm text-muted-foreground hover:text-foreground"><Filter className="w-4 h-4" /> 筛选</button>
                    <button onClick={() => setShowFavOnly(!showFavOnly)}
                      className={`flex items-center gap-1.5 px-4 py-2 rounded-lg border text-sm transition-colors ${showFavOnly ? "bg-red-500/10 text-red-400 border-red-500/30" : "border-border text-muted-foreground hover:text-foreground"}`}>
                      <Heart className={`w-4 h-4 ${showFavOnly ? "fill-red-400" : ""}`} /> 收藏
                      {favoriteIds.size > 0 && <span className="text-[10px] ml-0.5">({favoriteIds.size})</span>}
                    </button>
                  <div className="relative flex-1 max-w-md">
                    <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="搜索策略..." className="w-full h-10 pl-4 pr-10 rounded-lg bg-secondary border border-border text-sm" />
                    <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  </div>
                </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
                    {displayStrategies.map((s) => (
                      <StrategyCard key={s.id} s={s}
                        onUse={() => setDetailStrategy(s)}
                        onDetail={() => setDetailStrategy(s)}
                        isFav={favoriteIds.has(s.id)}
                        onToggleFav={() => toggleFavorite(s.id)}
                        onQuickBacktest={activeNav === "plaza" ? () => setActiveNav("backtest") : undefined} />
                    ))}
                  </div>
                  {displayStrategies.length === 0 && (showFavOnly
                    ? <div className="text-center py-20 text-muted-foreground"><Heart className="w-12 h-12 mx-auto mb-3 opacity-30" /><p>暂无收藏的策略</p><p className="text-xs mt-1">点击策略卡片上的 &hearts; 按钮来收藏</p></div>
                    : (marketStrategies.length === 0 && <div className="text-center py-20 text-muted-foreground"><Search className="w-12 h-12 mx-auto mb-3 opacity-30" /><p>未找到匹配的策略</p></div>))}

                {/* Strategy leaderboard (plaza only) */}
                {activeNav === "plaza" && !showFavOnly && (
                  <div className="mt-8">
                    <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
                      <BarChart3 className="w-5 h-5 text-primary" /> 策略排行榜
                      <span className="text-xs text-muted-foreground font-normal ml-1">按月收益率排序</span>
                    </h2>
                    <div className="bg-card border border-border rounded-xl overflow-hidden">
                      <table className="w-full">
                        <thead><tr className="border-b border-border bg-secondary/30">
                          <th className="text-left px-4 py-3 text-xs text-muted-foreground font-medium">排名</th>
                          <th className="text-left px-4 py-3 text-xs text-muted-foreground font-medium">策略名称</th>
                          <th className="text-right px-4 py-3 text-xs text-muted-foreground font-medium">月收益</th>
                          <th className="text-right px-4 py-3 text-xs text-muted-foreground font-medium">年化</th>
                          <th className="text-right px-4 py-3 text-xs text-muted-foreground font-medium">胜率</th>
                          <th className="text-right px-4 py-3 text-xs text-muted-foreground font-medium">最大回撤</th>
                          <th className="text-right px-4 py-3 text-xs text-muted-foreground font-medium">盈亏比</th>
                          <th className="text-right px-4 py-3 text-xs text-muted-foreground font-medium">使用人数</th>
                        </tr></thead>
                        <tbody>
                          {[...allStrategies].sort((a, b) => parseFloat(b.monthlyReturn) - parseFloat(a.monthlyReturn)).slice(0, 8).map((s, idx) => (
                            <tr key={s.id} className="border-b border-border/40 hover:bg-secondary/20 transition-colors cursor-pointer" onClick={() => setDetailStrategy(s)}>
                              <td className="px-4 py-3">
                                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${idx === 0 ? "bg-yellow-500/20 text-yellow-400" : idx === 1 ? "bg-gray-400/20 text-gray-300" : idx === 2 ? "bg-orange-500/20 text-orange-400" : "bg-secondary text-muted-foreground"}`}>{idx + 1}</span>
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-medium">{s.name}</span>
                                  <span className={`text-[9px] px-1 py-0.5 rounded border ${badgeColor(s.badge)}`}>{s.badge}</span>
                                </div>
                                <p className="text-[10px] text-muted-foreground">{s.pair} · {s.period}</p>
                              </td>
                              <td className="px-4 py-3 text-right font-bold text-emerald-400 text-sm">{s.monthlyReturn}</td>
                              <td className="px-4 py-3 text-right text-sm text-emerald-400/80">{s.annualReturn}</td>
                              <td className="px-4 py-3 text-right text-sm">{s.winRate}</td>
                              <td className="px-4 py-3 text-right text-sm">{s.maxDrawdown}</td>
                              <td className="px-4 py-3 text-right text-sm">{s.profitLossRatio}</td>
                              <td className="px-4 py-3 text-right text-xs text-muted-foreground">{s.users.toLocaleString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 数据库中的策略(市场) */}
                  {marketStrategies.length > 0 && !showFavOnly && (
                  <>
                    <h2 className="text-lg font-bold mt-8 mb-4">社区策略</h2>
                    {marketLoading ? (
                      <div className="text-center py-10"><Loader2 className="w-6 h-6 mx-auto animate-spin opacity-30" /></div>
                    ) : (
                      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
                        {marketStrategies.map((ms) => (
                          <div key={ms.id} className="bg-card border border-border rounded-xl p-5 hover:border-primary/30 transition-all">
                            <div className="flex items-start justify-between mb-2">
                              <div className="flex items-center gap-2">
                                <h3 className="font-semibold text-sm">{ms.name}</h3>
                                {ms.is_for_sale && <span className="text-[10px] px-1.5 py-0.5 rounded border bg-yellow-500/10 text-yellow-400 border-yellow-500/20">¥{ms.price}</span>}
                                {ms.is_public && !ms.is_for_sale && <span className="text-[10px] px-1.5 py-0.5 rounded border bg-blue-500/10 text-blue-400 border-blue-500/20">免费</span>}
                              </div>
                            </div>
                            {ms.description && <p className="text-[11px] text-muted-foreground/70 mb-2 line-clamp-2">{ms.description}</p>}
                            <p className="text-xs text-muted-foreground mb-3">{ms.symbol} · {ms.timeframe} · {ms.exchange}</p>
                            {ms.tags && ms.tags.length > 0 && <div className="flex gap-1 mb-3 flex-wrap">{ms.tags.map((t) => <span key={t} className="text-[9px] px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">{t}</span>)}</div>}
                            <div className="grid grid-cols-3 gap-3 mb-4">
                              <div><p className="text-[10px] text-muted-foreground">胜率</p><p className="text-sm font-bold text-emerald-400">{ms.win_rate ? `${ms.win_rate}%` : "-"}</p></div>
                              <div><p className="text-[10px] text-muted-foreground">月收益</p><p className="text-sm font-bold text-emerald-400">{ms.monthly_return ? `${ms.monthly_return}%` : "-"}</p></div>
                              <div><p className="text-[10px] text-muted-foreground">最大回撤</p><p className="text-sm font-bold">{ms.max_drawdown ? `${ms.max_drawdown}%` : "-"}</p></div>
                            </div>
                            <div className="flex items-center justify-between pt-3 border-t border-border">
                              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center"><User className="w-3 h-3 text-primary" /></div>
                                <span>{ms.users?.username || "匿名"}</span>
                                <span>{ms.total_purchases || 0}人购买</span>
                              </div>
                              {ms.is_for_sale && (
                                <button onClick={() => purchaseStrategy(ms.id)} className="flex items-center gap-1.5 px-4 py-1.5 text-xs rounded-lg bg-primary text-primary-foreground font-medium hover:bg-primary/90">
                                  <ShoppingCart className="w-3.5 h-3.5" /> 购买 ¥{ms.price}
                                </button>
                              )}
                              {ms.is_public && !ms.is_for_sale && (
                                  <button onClick={() => adoptStrategy(ms.id, ms.name)} className="px-4 py-1.5 text-xs rounded-lg bg-primary text-primary-foreground font-medium hover:bg-primary/90">
                                    使用
                                  </button>
                                )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </>
            )}

            {/* KOL */}
            {activeNav === "kol" && (
              <>
                <h1 className="text-2xl font-bold mb-2">KOL信号</h1>
                <p className="text-sm text-muted-foreground mb-6">跟随专业KOL交易策略</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {kolSignals.map((kol) => (
                    <div key={kol.id} className="bg-card border border-border rounded-xl p-5 hover:border-primary/30 transition-colors">
                      <div className="flex items-center gap-4 mb-4">
                        <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center text-lg font-bold text-primary">{kol.avatar}</div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2"><h3 className="font-semibold">{kol.name}</h3><span className={`text-[10px] px-1.5 py-0.5 rounded ${kol.tier === "金牌" ? "bg-yellow-500/10 text-yellow-400" : kol.tier === "银牌" ? "bg-gray-400/10 text-gray-300" : "bg-orange-500/10 text-orange-400"}`}>{kol.tier}</span></div>
                          <p className="text-xs text-muted-foreground">{kol.followers.toLocaleString()} 关注 · {kol.strategies} 策略</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-3 mb-4">
                        {[{ l: "胜率", v: kol.winRate }, { l: "月收益", v: kol.monthlyReturn }, { l: "策略数", v: String(kol.strategies) }].map((m) => (
                          <div key={m.l} className="bg-secondary/50 rounded-lg p-2.5 text-center"><p className="text-[10px] text-muted-foreground">{m.l}</p><p className="text-sm font-bold text-emerald-400">{m.v}</p></div>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => toast.success(`已关注 ${kol.name}`)} className="flex-1 py-2 text-xs rounded-lg bg-primary text-primary-foreground font-medium">关注</button>
                        <button className="flex-1 py-2 text-xs rounded-lg border border-border text-muted-foreground">查看策略</button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

              {/* AI */}
              {activeNav === "ai" && (
                <SmartAnalysisSection
                  onGoBacktest={() => setActiveNav("backtest")}
<<<<<<< HEAD
                  onGoCreate={(draft) => {
                    setAiDraft(draft);
                    setEditingStrategy(null);
                    setActiveNav("create");
                  }}
=======
                  onGoCreate={() => setActiveNav("create")}
>>>>>>> 92d03c0247825e791d6395089a952a8c9d6f8bb8
                  onGoQuant={() => {
                    // Navigate to quant-trading page
                    window.location.href = "/quant-trading";
                  }}
                  allStrategies={allStrategies}
                />
              )}

            {/* Mine */}
            {activeNav === "mine" && (
              <>
                <div className="flex items-center justify-between mb-6">
                  <div><h1 className="text-2xl font-bold">我的策略</h1><p className="text-sm text-muted-foreground mt-1">管理您的策略</p></div>
                  <button onClick={() => setActiveNav("create")} className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium"><Plus className="w-4 h-4" /> 创建策略</button>
                </div>
                <div className="grid grid-cols-4 gap-4 mb-6">
                  {[
                    { label: "策略总数", value: myStrategies.length, icon: FolderOpen },
                    { label: "自创策略", value: myStrategies.filter(s => !s.source || s.source === "created").length, icon: Pencil },
                    { label: "采用策略", value: myStrategies.filter(s => s.source === "adopted").length, icon: Download },
                    { label: "总购买数", value: myStrategies.reduce((a, b) => a + (b.total_purchases || 0), 0), icon: Star },
                  ].map((s) => (
                    <div key={s.label} className="bg-card border border-border rounded-xl p-4"><div className="flex items-center gap-2 text-muted-foreground mb-2"><s.icon className="w-4 h-4" /><span className="text-xs">{s.label}</span></div><p className="text-xl font-bold">{s.value}</p></div>
                  ))}
                </div>

                {/* 分类标签栏 */}
                <div className="flex items-center gap-2 mb-4 flex-wrap">
                  <button onClick={() => setActiveCategoryFilter("all")}
                    className={`px-3 py-1.5 text-xs rounded-lg border transition-colors ${activeCategoryFilter === "all" ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:text-foreground"}`}>
                    全部 ({myStrategies.length})
                  </button>
                  <button onClick={() => setActiveCategoryFilter("created")}
                    className={`px-3 py-1.5 text-xs rounded-lg border transition-colors ${activeCategoryFilter === "created" ? "bg-blue-500 text-white border-blue-500" : "border-border text-muted-foreground hover:text-foreground"}`}>
                    <Pencil className="w-3 h-3 inline -mt-0.5 mr-1" />自创 ({myStrategies.filter(s => !s.source || s.source === "created").length})
                  </button>
                  <button onClick={() => setActiveCategoryFilter("adopted")}
                    className={`px-3 py-1.5 text-xs rounded-lg border transition-colors ${activeCategoryFilter === "adopted" ? "bg-emerald-500 text-white border-emerald-500" : "border-border text-muted-foreground hover:text-foreground"}`}>
                    <Download className="w-3 h-3 inline -mt-0.5 mr-1" />采用 ({myStrategies.filter(s => s.source === "adopted").length})
                  </button>
                  {myCategories.map((cat) => (
                    <div key={cat.id} className="flex items-center gap-0.5">
                      <button onClick={() => setActiveCategoryFilter(cat.id)}
                        className={`px-3 py-1.5 text-xs rounded-l-lg border transition-colors ${activeCategoryFilter === cat.id ? "text-white border-transparent" : "border-border text-muted-foreground hover:text-foreground"}`}
                        style={activeCategoryFilter === cat.id ? { backgroundColor: cat.color, borderColor: cat.color } : {}}>
                        <Tag className="w-3 h-3 inline -mt-0.5 mr-1" />{cat.name} ({myStrategies.filter(s => s.category_id === cat.id).length})
                      </button>
                      <button onClick={() => deleteCategory(cat.id)}
                        className="px-1 py-1.5 text-xs rounded-r-lg border border-l-0 border-border text-muted-foreground hover:text-red-400">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {showNewCategory ? (
                    <div className="flex items-center gap-1.5">
                      <input type="color" value={newCategoryColor} onChange={e => setNewCategoryColor(e.target.value)} className="w-6 h-6 rounded cursor-pointer border-0 p-0" />
                      <input type="text" value={newCategoryName} onChange={e => setNewCategoryName(e.target.value)} placeholder="分类名称"
                        className="h-7 w-24 px-2 text-xs rounded-lg bg-secondary border border-border" onKeyDown={e => e.key === "Enter" && createCategory()} />
                      <button onClick={createCategory} className="px-2 py-1 text-xs rounded-lg bg-primary text-primary-foreground">确定</button>
                      <button onClick={() => setShowNewCategory(false)} className="text-muted-foreground"><X className="w-3.5 h-3.5" /></button>
                    </div>
                  ) : (
                    <button onClick={() => setShowNewCategory(true)} className="px-3 py-1.5 text-xs rounded-lg border border-dashed border-border text-muted-foreground hover:text-foreground hover:border-primary">
                      <FolderPlus className="w-3 h-3 inline -mt-0.5 mr-1" /> 新建分类
                    </button>
                  )}
                </div>

                {myLoading ? (
                  <div className="text-center py-20 text-muted-foreground"><Loader2 className="w-8 h-8 mx-auto mb-3 animate-spin opacity-30" /><p>加载中...</p></div>
                ) : myStrategies.length === 0 ? (
                  <div className="text-center py-20 text-muted-foreground"><FolderOpen className="w-12 h-12 mx-auto mb-3 opacity-30" /><p>还没有策略，点击上方创建或去策略广场采用</p></div>
                ) : (
                  <div className="space-y-3">
                    {myStrategies
                      .filter(s => {
                        if (activeCategoryFilter === "all") return true;
                        if (activeCategoryFilter === "created") return !s.source || s.source === "created";
                        if (activeCategoryFilter === "adopted") return s.source === "adopted";
                        return s.category_id === activeCategoryFilter;
                      })
                      .map((s) => (
                      <div key={s.id} className="bg-card border border-border rounded-xl p-5 flex items-center gap-4 hover:border-primary/30">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="font-semibold truncate">{s.name}</h3>
                            {s.source === "adopted" && <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 shrink-0"><Download className="w-3 h-3 inline -mt-0.5" /> 采用</span>}
                            <span className={`text-[10px] px-1.5 py-0.5 rounded shrink-0 ${s.status === "published" ? "bg-emerald-500/10 text-emerald-400" : s.status === "running" ? "bg-blue-500/10 text-blue-400" : "bg-gray-500/10 text-gray-400"}`}>{STATUS_MAP[s.status] || s.status}</span>
                            {s.is_public && <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 shrink-0"><Globe className="w-3 h-3 inline -mt-0.5" /> 公开</span>}
                            {s.is_for_sale && <span className="text-[10px] px-1.5 py-0.5 rounded bg-yellow-500/10 text-yellow-400 shrink-0"><DollarSign className="w-3 h-3 inline -mt-0.5" /> ¥{s.price}</span>}
                            {s.category_id && myCategories.find(c => c.id === s.category_id) && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded shrink-0 text-white"
                                style={{ backgroundColor: myCategories.find(c => c.id === s.category_id)?.color || "#8b5cf6" }}>
                                {myCategories.find(c => c.id === s.category_id)?.name}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">{s.symbol} · {s.timeframe} · {s.exchange} · 创建于 {new Date(s.created_at).toLocaleDateString()}</p>
                        </div>
                        <div className="text-center px-3"><p className="text-[10px] text-muted-foreground">月收益</p><p className="text-sm font-bold text-emerald-400">{s.monthly_return ? `${s.monthly_return}%` : "-"}</p></div>
                        <div className="text-center px-3"><p className="text-[10px] text-muted-foreground">购买</p><p className="text-sm font-bold">{s.total_purchases || 0}</p></div>
                        <div className="flex gap-1.5 relative">
                            <button onClick={() => handleEditStrategy(s)} title="编辑"
                              className="p-1.5 text-xs rounded-lg border border-border text-muted-foreground hover:text-primary"><Pencil className="w-3.5 h-3.5" /></button>
                            <button onClick={() => setMovingStrategyId(movingStrategyId === s.id ? null : s.id)} title="移动到分类"
                            className="p-1.5 text-xs rounded-lg border border-border text-muted-foreground hover:text-primary"><Tag className="w-3.5 h-3.5" /></button>
                          {movingStrategyId === s.id && (
                            <div className="absolute top-full right-0 mt-1 bg-card border border-border rounded-lg shadow-lg p-2 z-50 min-w-[140px]">
                              <button onClick={() => moveToCategory(s.id, null)} className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-secondary text-muted-foreground">未分类</button>
                              {myCategories.map(cat => (
                                <button key={cat.id} onClick={() => moveToCategory(s.id, cat.id)}
                                  className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-secondary flex items-center gap-2">
                                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                                  {cat.name}
                                </button>
                              ))}
                            </div>
                          )}
                          <button onClick={() => toggleShare(s)} title={s.is_public ? "取消公开" : "公开分享"} className={`p-1.5 text-xs rounded-lg border border-border hover:text-foreground ${s.is_public ? "text-blue-400" : "text-muted-foreground"} ${s.source === "adopted" ? "opacity-30 pointer-events-none" : ""}`}><Globe className="w-3.5 h-3.5" /></button>
                          <button onClick={() => openSellDialog(s)} title={s.source === "adopted" ? "采用的策略不可出售" : s.is_for_sale ? "下架" : "上架销售"} className={`p-1.5 text-xs rounded-lg border border-border hover:text-foreground ${s.is_for_sale ? "text-yellow-400" : "text-muted-foreground"} ${s.source === "adopted" ? "opacity-30 pointer-events-none" : ""}`}><DollarSign className="w-3.5 h-3.5" /></button>
                          <button onClick={() => deleteStrategy(s.id)} title="删除" className="p-1.5 text-xs rounded-lg border border-border text-muted-foreground hover:text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    ))}
                    {myStrategies.filter(s => {
                      if (activeCategoryFilter === "all") return true;
                      if (activeCategoryFilter === "created") return !s.source || s.source === "created";
                      if (activeCategoryFilter === "adopted") return s.source === "adopted";
                      return s.category_id === activeCategoryFilter;
                    }).length === 0 && (
                      <div className="text-center py-10 text-muted-foreground text-sm">该分类下暂无策略</div>
                    )}
                  </div>
                )}
              </>
            )}

            {activeNav === "tutorial" && <TutorialSection />}
<<<<<<< HEAD
            {activeNav === "create" && <CreateStrategySection initialDraft={aiDraft} editingStrategy={editingStrategy} onSaved={() => { setEditingStrategy(null); setAiDraft(null); loadMyStrategies(); }} onCancelEdit={() => { setEditingStrategy(null); setAiDraft(null); }} />}
=======
            {activeNav === "create" && <CreateStrategySection editingStrategy={editingStrategy} onSaved={() => { setEditingStrategy(null); loadMyStrategies(); }} onCancelEdit={() => setEditingStrategy(null)} />}
>>>>>>> 92d03c0247825e791d6395089a952a8c9d6f8bb8
            {activeNav === "backtest" && <BacktestReplaySection extraStrategies={allStrategies} favoriteIds={favoriteIds} dbStrategies={myStrategies} marketDbStrategies={marketStrategies} />}
          </div>
        </div>
      </div>

      {/* Detail modal */}
      {detailStrategy && <StrategyDetailModal strategy={detailStrategy} onClose={() => setDetailStrategy(null)} />}

      {/* Sell dialog */}
      {sellDialogStrategy && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setSellDialogStrategy(null)}>
          <div className="bg-card border border-border rounded-xl p-6 w-full max-w-md" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-yellow-400" /> 上架销售
            </h3>
            <p className="text-sm text-muted-foreground mb-4">策略: {sellDialogStrategy.name}</p>

            <div className="space-y-4">
              <div>
                <label className="text-xs text-muted-foreground block mb-1.5">出售价格 (USDT)</label>
                <input type="number" value={sellPrice} onChange={e => setSellPrice(e.target.value)}
                  placeholder="请输入价格" min="0.01" step="0.01"
                  className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" />
              </div>

              <div>
                <label className="text-xs text-muted-foreground block mb-1.5">收款方式</label>
                <select value={sellPaymentType} onChange={e => setSellPaymentType(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm">
                  <option value="USDT-TRC20">USDT (TRC20)</option>
                  <option value="USDT-ERC20">USDT (ERC20)</option>
                  <option value="BTC">BTC</option>
                  <option value="ETH">ETH</option>
                  <option value="alipay">支付宝</option>
                  <option value="wechat">微信支付</option>
                  <option value="bank">银行卡</option>
                </select>
              </div>

              <div>
                <label className="text-xs text-muted-foreground block mb-1.5">收款账户/地址</label>
                <input type="text" value={sellPaymentAccount} onChange={e => setSellPaymentAccount(e.target.value)}
                  placeholder={sellPaymentType.includes("USDT") || sellPaymentType === "BTC" || sellPaymentType === "ETH" ? "请输入钱包地址" : "请输入账号"}
                  className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" />
                <p className="text-[10px] text-muted-foreground mt-1">买家购买后将通过此账户向您支付</p>
              </div>
            </div>

            <div className="flex gap-2 mt-6">
              <button onClick={() => setSellDialogStrategy(null)} className="flex-1 py-2.5 text-sm rounded-lg border border-border text-muted-foreground hover:text-foreground">取消</button>
              <button onClick={confirmSell} className="flex-1 py-2.5 text-sm rounded-lg bg-primary text-primary-foreground font-medium hover:bg-primary/90">确认上架</button>
            </div>
          </div>
        </div>
        )}

        {/* Confirm Delete Strategy Dialog */}
        {confirmDeleteStrategyId && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setConfirmDeleteStrategyId(null)}>
            <div className="bg-card border border-border rounded-2xl w-full max-w-sm p-6" onClick={e => e.stopPropagation()}>
              <div className="text-center mb-5">
                <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-3">
                  <Trash2 className="w-6 h-6 text-red-400" />
                </div>
                <h3 className="text-base font-bold mb-1">确认删除策略</h3>
                <p className="text-sm text-muted-foreground">此操作不可恢复，确定要删除此策略吗？</p>
              </div>
              <div className="flex gap-3">
                <button onClick={() => setConfirmDeleteStrategyId(null)} className="flex-1 px-4 py-2.5 rounded-lg border border-border text-sm text-muted-foreground hover:text-foreground">取消</button>
                <button onClick={confirmDeleteStrategy} className="flex-1 px-4 py-2.5 rounded-lg bg-red-500 text-white text-sm font-medium hover:bg-red-600">确认删除</button>
              </div>
            </div>
          </div>
        )}

        {/* Confirm Delete Category Dialog */}
        {confirmDeleteCategoryId && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setConfirmDeleteCategoryId(null)}>
            <div className="bg-card border border-border rounded-2xl w-full max-w-sm p-6" onClick={e => e.stopPropagation()}>
              <div className="text-center mb-5">
                <div className="w-12 h-12 rounded-full bg-orange-500/10 flex items-center justify-center mx-auto mb-3">
                  <Trash2 className="w-6 h-6 text-orange-400" />
                </div>
                <h3 className="text-base font-bold mb-1">确认删除分类</h3>
                <p className="text-sm text-muted-foreground">该分类下的策略不会被删除，只是变为未分类。</p>
              </div>
              <div className="flex gap-3">
                <button onClick={() => setConfirmDeleteCategoryId(null)} className="flex-1 px-4 py-2.5 rounded-lg border border-border text-sm text-muted-foreground hover:text-foreground">取消</button>
                <button onClick={confirmDeleteCategory} className="flex-1 px-4 py-2.5 rounded-lg bg-orange-500 text-white text-sm font-medium hover:bg-orange-600">确认删除</button>
              </div>
            </div>
          </div>
        )}
      </AppLayout>
    );
}

/* ═══════════════════════════════════════════
   Smart Analysis Section (AI智能分析策略)
   ═══════════════════════════════════════════ */

interface AnalysisResult {
  symbol: string;
  timeframe: string;
  trend: "strong_up" | "up" | "sideways" | "down" | "strong_down";
  volatility: "low" | "medium" | "high";
  momentum: "positive" | "neutral" | "negative";
  rsi: number;
  macdSignal: "bullish" | "neutral" | "bearish";
  bbPosition: "above_upper" | "near_upper" | "middle" | "near_lower" | "below_lower";
  volume: "above_avg" | "average" | "below_avg";
  recommendedStrategy: string;
  recommendedStrategyName: string;
  strategyReason: string;
  keyLevels: { support: number; resistance: number };
  currentPrice: number;
  priceChange24h: number;
  suggestedLeverage: number;
  suggestedDirection: "long" | "short" | "both";
  riskLevel: "low" | "medium" | "high";
  summary: string;
}

<<<<<<< HEAD
interface AIStrategyDraft {
  name: string;
  description: string;
  code: string;
  aiPrompt: string;
  timeframeLabel: string;
  symbol: string;
}

=======
>>>>>>> 92d03c0247825e791d6395089a952a8c9d6f8bb8
const SMART_ANALYSIS_STRATEGIES = [
  { id: "supertrend_rsi", name: "SuperTrend+RSI共振", conditions: { trend: ["strong_up", "up", "strong_down", "down"], volatility: ["medium", "high"], momentum: ["positive", "negative"] } },
  { id: "boll_break", name: "布林带均值回归", conditions: { trend: ["sideways"], volatility: ["medium"], momentum: ["neutral"] } },
  { id: "macd_signal", name: "MACD金叉死叉", conditions: { trend: ["up", "down"], momentum: ["positive", "negative"] } },
  { id: "rsi_reversal", name: "RSI超买超卖", conditions: { trend: ["sideways", "up", "down"], volatility: ["low", "medium"] } },
  { id: "dual_ma_vol", name: "量价共振", conditions: { volume: ["above_avg"], trend: ["up", "down"] } },
  { id: "turtle_breakout", name: "海龟突破系统", conditions: { trend: ["strong_up", "strong_down"], volatility: ["high"] } },
  { id: "ema_pullback", name: "EMA回踩顺势", conditions: { trend: ["up", "down"], momentum: ["positive", "negative"] } },
  { id: "stoch_rsi_swing", name: "随机RSI波段", conditions: { trend: ["sideways", "up", "down"], volatility: ["medium"] } },
  { id: "vol_breakout", name: "放量突破", conditions: { volume: ["above_avg"], volatility: ["high"] } },
];

function selectBestStrategy(analysis: Omit<AnalysisResult, "recommendedStrategy" | "recommendedStrategyName" | "strategyReason" | "summary">): { id: string; name: string; reason: string } {
  // Score each strategy based on how well it matches current conditions
  const scores = SMART_ANALYSIS_STRATEGIES.map(s => {
    let score = 0;
<<<<<<< HEAD
    const c = s.conditions;
    if (c.trend?.includes(analysis.trend)) score += 3;
    if (c.volatility?.includes(analysis.volatility)) score += 2;
    if (c.momentum?.includes(analysis.momentum)) score += 2;
    if (c.volume?.includes(analysis.volume)) score += 2;
=======
    const c = s.conditions as Record<string, string[]>;
    if (c.trend && c.trend.includes(analysis.trend)) score += 3;
    if (c.volatility && c.volatility.includes(analysis.volatility)) score += 2;
    if (c.momentum && c.momentum.includes(analysis.momentum)) score += 2;
    if (c.volume && c.volume.includes(analysis.volume)) score += 2;
>>>>>>> 92d03c0247825e791d6395089a952a8c9d6f8bb8
    return { ...s, score };
  });
  scores.sort((a, b) => b.score - a.score);
  const best = scores[0];

  // Generate reason
  const trendText = { strong_up: "强上涨趋势", up: "上涨趋势", sideways: "横盘震荡", down: "下跌趋势", strong_down: "强下跌趋势" }[analysis.trend];
  const volText = { low: "低波动", medium: "中等波动", high: "高波动" }[analysis.volatility];
  const reason = `当前${trendText}+${volText}环境，${best.name}在该市场状态下历史表现最优，胜率和盈亏比匹配度最高`;
  return { id: best.id, name: best.name, reason };
}

// ── Generated strategy config (specific parameters for the chosen contract) ──
interface GeneratedStrategyConfig {
  entryCondition: string;
  exitCondition: string;
  stopLoss: number;        // % from entry
  takeProfit: number;      // % from entry
  trailingStop: boolean;
  trailingPct: number;
  leverage: number;
  positionSize: number;    // % of capital per trade
  marginMode: string;
  maxDailyTrades: number;
  notes: string;
}

function buildStrategyConfig(result: AnalysisResult): GeneratedStrategyConfig {
  const atr = (result.keyLevels.resistance - result.keyLevels.support) / result.currentPrice * 100;
  const stopLoss = Math.max(1.5, Math.min(atr * 0.6, 5));
  const tpRatio = result.riskLevel === "high" ? 2.5 : result.riskLevel === "medium" ? 2.0 : 1.5;
  const takeProfit = +(stopLoss * tpRatio).toFixed(1);
  const leverage = result.suggestedLeverage;
  const positionSize = result.riskLevel === "high" ? 5 : result.riskLevel === "medium" ? 10 : 15;
  const trailing = result.trend === "strong_up" || result.trend === "strong_down";

  const entryMap: Record<string, string> = {
    supertrend_rsi: `SuperTrend(${leverage > 10 ? 10 : 14}, 3.0) 方向翻转 + RSI(14) ${result.suggestedDirection === "long" ? "< 55" : "> 45"} 确认`,
    boll_break: `布林带(20, 2.0) ${result.suggestedDirection === "short" ? "上轨触及后收阴线" : "下轨触及后收阳线"} + 价格回归中轨`,
    macd_signal: `MACD(12,26,9) ${result.macdSignal === "bullish" ? "金叉且柱线由负转正" : "死叉且柱线由正转负"}`,
    rsi_reversal: `RSI(14) ${result.suggestedDirection === "long" ? "跌破30后回升至35以上" : "升破70后回落至65以下"}`,
    dual_ma_vol: `EMA(7) ${result.suggestedDirection === "long" ? "上穿" : "下穿"} EMA(25) + 成交量放大1.3倍以上`,
    turtle_breakout: `价格突破近${timeframeToPeriod(result.timeframe)}周期最${result.suggestedDirection === "long" ? "高" : "低"}点 + ATR(14) 确认有效突破`,
    ema_pullback: `EMA(25) 方向明确后，价格回踩EMA(7)附近 ${result.suggestedDirection === "long" ? "出现阳线" : "出现阴线"} 入场`,
    stoch_rsi_swing: `StochRSI(14) ${result.suggestedDirection === "long" ? "K线<20区域金叉" : "K线>80区域死叉"}`,
    vol_breakout: `成交量放大2倍以上 + 价格突破布林带${result.suggestedDirection === "long" ? "上" : "下"}轨`,
  };
  const exitMap: Record<string, string> = {
    supertrend_rsi: `SuperTrend 方向反转 或 RSI ${result.suggestedDirection === "long" ? "> 70" : "< 30"} 极端超买超卖`,
    boll_break: `价格触及中轨止盈，或反向突破${result.suggestedDirection === "short" ? "上" : "下"}轨止损`,
    macd_signal: `MACD 发生反向交叉信号`,
    rsi_reversal: `RSI 回归到 ${result.suggestedDirection === "long" ? "50-60" : "40-50"} 中性区间`,
    dual_ma_vol: `EMA(7) 反向穿越 EMA(25)`,
    turtle_breakout: `价格跌破近${Math.floor(parseInt(timeframeToPeriod(result.timeframe)) / 2)}周期最${result.suggestedDirection === "long" ? "低" : "高"}点`,
    ema_pullback: `价格跌破 EMA(25) 或超过止盈目标`,
    stoch_rsi_swing: `StochRSI 进入 ${result.suggestedDirection === "long" ? "超买(>80)" : "超卖(<20)"} 区域`,
    vol_breakout: `成交量萎缩至均量1倍以下，或价格回落至布林中轨`,
  };

  return {
    entryCondition: entryMap[result.recommendedStrategy] || "满足策略入场条件",
    exitCondition: exitMap[result.recommendedStrategy] || "满足策略出场条件",
    stopLoss: +stopLoss.toFixed(2),
    takeProfit,
    trailingStop: trailing,
    trailingPct: trailing ? +(stopLoss * 0.4).toFixed(2) : 0,
    leverage,
    positionSize,
    marginMode: leverage > 15 ? "逐仓" : "全仓",
    maxDailyTrades: result.riskLevel === "high" ? 3 : result.riskLevel === "medium" ? 5 : 8,
    notes: `基于${result.symbol}近期${result.trend === "sideways" ? "震荡" : "趋势"}行情定制，适用${result.timeframe}周期。波动率${result.volatility === "high" ? "较高" : result.volatility === "medium" ? "适中" : "较低"}，请严格执行止损。`,
  };
}

function timeframeToPeriod(tf: string): string {
  const m: Record<string, string> = { "15m": "15", "30m": "30", "1h": "24", "4h": "10", "1d": "20", "1w": "4" };
  return m[tf] || "20";
}

<<<<<<< HEAD
function timeframeLabel(tf: string): string {
  return ({ "15m": "15分钟", "30m": "30分钟", "1h": "1小时", "4h": "4小时", "1d": "1天", "1w": "1周" } as Record<string, string>)[tf] || tf;
}

function buildAIDraft(result: AnalysisResult, strategyConfig: GeneratedStrategyConfig): AIStrategyDraft {
  const name = `${result.symbol} AI策略`;
  const description = [
    `${result.symbol} 专属 AI 策略草案`,
    `周期：${timeframeLabel(result.timeframe)}`,
    `行情判断：${result.summary}`,
    `推荐策略：${result.recommendedStrategyName}`,
    `推荐方向：${result.suggestedDirection === "long" ? "做多" : result.suggestedDirection === "short" ? "做空" : "多空均可"}`,
    `关键位：支撑 ${result.keyLevels.support.toFixed(result.keyLevels.support > 100 ? 2 : 4)} / 阻力 ${result.keyLevels.resistance.toFixed(result.keyLevels.resistance > 100 ? 2 : 4)}`,
    `入场逻辑：${strategyConfig.entryCondition}`,
    `出场逻辑：${strategyConfig.exitCondition}`,
    `风控建议：止损 ${strategyConfig.stopLoss}% / 止盈 ${strategyConfig.takeProfit}% / 杠杆 ${strategyConfig.leverage}x / 仓位 ${strategyConfig.positionSize}%`,
    `备注：${strategyConfig.notes}`,
  ].join("\n");

  const code = `# ${name}\n# 分析周期: ${timeframeLabel(result.timeframe)}\n# AI分析摘要: ${result.summary}\n# 推荐策略: ${result.recommendedStrategyName}\n# 入场条件: ${strategyConfig.entryCondition}\n# 出场条件: ${strategyConfig.exitCondition}\n\ndef initialize(context):\n    context.symbol = "${result.symbol}"\n    context.timeframe = "${result.timeframe}"\n    set_leverage(${strategyConfig.leverage})\n    set_max_position(${strategyConfig.positionSize})\n    set_stop_loss(${strategyConfig.stopLoss})\n    set_take_profit(${strategyConfig.takeProfit})\n${strategyConfig.trailingStop ? `    set_trailing_stop(${strategyConfig.trailingPct})\n` : ""}\n\ndef handle_data(context, data):\n    # AI专属策略草案：请根据需要继续修改指标参数与入场条件\n    price = data.close\n    ema_fast = data.ema(9)\n    ema_slow = data.ema(21)\n    rsi = data.rsi(14)\n    dif, dea, hist = data.macd(12, 26, 9)\n\n    long_signal = ema_fast > ema_slow and rsi > 55 and dif > dea\n    short_signal = ema_fast < ema_slow and rsi < 45 and dif < dea\n\n    if ${result.suggestedDirection !== "short" ? `long_signal and not has_position("long"):\n        order_long(context.symbol)\n        log("${result.symbol} AI策略触发做多")\n\n    if has_position("long") and (rsi > 70 or dif < dea):\n        close_position("long")\n\n    ` : ""}${result.suggestedDirection !== "long" ? `if short_signal and not has_position("short"):\n        order_short(context.symbol)\n        log("${result.symbol} AI策略触发做空")\n\n    if has_position("short") and (rsi < 30 or dif > dea):\n        close_position("short")\n` : ""}`;

  return {
    name,
    description,
    code,
    aiPrompt: `${result.symbol}，${timeframeLabel(result.timeframe)}，基于${result.recommendedStrategyName}生成专属交易策略，方向${result.suggestedDirection === "long" ? "做多" : result.suggestedDirection === "short" ? "做空" : "多空双向"}，结合支撑阻力与RSI/MACD/趋势分析优化代码。`,
    timeframeLabel: timeframeLabel(result.timeframe),
    symbol: result.symbol,
  };
}

function SmartAnalysisSection({ onGoBacktest, onGoCreate, onGoQuant }: {
  onGoBacktest: () => void;
  onGoCreate: (draft: AIStrategyDraft) => void;
=======
function SmartAnalysisSection({ onGoBacktest, onGoCreate, onGoQuant }: {
  onGoBacktest: () => void;
  onGoCreate: () => void;
>>>>>>> 92d03c0247825e791d6395089a952a8c9d6f8bb8
  onGoQuant: () => void;
  allStrategies: Strategy[];
}) {
  const [symbol, setSymbol] = useState("BTC/USDT");
  const [symbolInput, setSymbolInput] = useState("BTC/USDT");
  const [timeframe, setTimeframe] = useState("1h");
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [strategyConfig, setStrategyConfig] = useState<GeneratedStrategyConfig | null>(null);
  const [symbolList, setSymbolList] = useState<{ symbol: string; baseAsset?: string }[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [symbolLoading, setSymbolLoading] = useState(false);
<<<<<<< HEAD
  const [symbolOffset, setSymbolOffset] = useState(0);
  const [symbolHasMore, setSymbolHasMore] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const fetchSymbols = useCallback(async (keyword: string, offset = 0, append = false) => {
    setSymbolLoading(true);
    try {
      const params = new URLSearchParams({
        exchange: "binance",
        marketType: "linear",
        limit: keyword ? "100" : "120",
        offset: String(offset),
      });
      if (keyword.trim()) params.set("query", keyword.trim());
      const res = await fetch(`/api/exchange/market/symbols?${params.toString()}`);
      const data = await res.json();
      const next = (data.data || []).map((s: { symbol: string; baseAsset?: string }) => ({ symbol: s.symbol, baseAsset: s.baseAsset }));
      setSymbolList(prev => append ? [...prev, ...next.filter((item: { symbol: string }) => !prev.some(p => p.symbol === item.symbol))] : next);
      setSymbolOffset(offset);
      setSymbolHasMore(Boolean(data.pagination?.hasMore));
    } catch {
      if (!append) setSymbolList([]);
    } finally {
      setSymbolLoading(false);
    }
  }, []);

  useEffect(() => {
    const query = symbolInput.trim();
    const timer = setTimeout(() => {
      fetchSymbols(query === symbol ? "" : query, 0, false);
    }, query ? 250 : 0);
    return () => clearTimeout(timer);
  }, [symbolInput, symbol, fetchSymbols]);
=======
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Load symbols
  useEffect(() => {
    setSymbolLoading(true);
    fetch("/api/exchange/market/symbols?exchange=binance&marketType=linear")
      .then(r => r.json())
      .then(d => { if (d.data) setSymbolList(d.data.map((s: { symbol: string; baseAsset?: string }) => ({ symbol: s.symbol, baseAsset: s.baseAsset }))); })
      .catch(() => {})
      .finally(() => setSymbolLoading(false));
  }, []);
>>>>>>> 92d03c0247825e791d6395089a952a8c9d6f8bb8

  // Click outside closes dropdown
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setShowDropdown(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

<<<<<<< HEAD
  const query = symbolInput.toUpperCase().replace("/USDT", "").replace("/", "").trim();
  const filteredSymbols = symbolList;
=======
  // Filter: search query against symbol list (no artificial limit when typing)
  const query = symbolInput.toUpperCase().replace("/USDT", "").replace("/", "").trim();
  const filteredSymbols = query.length > 0
    ? symbolList.filter(s => s.symbol.toUpperCase().replace("USDT", "").includes(query)).slice(0, 80)
    : symbolList.slice(0, 60);
>>>>>>> 92d03c0247825e791d6395089a952a8c9d6f8bb8

  // Convert stored symbol (e.g. BTCUSDT) to display format (BTC/USDT)
  const toDisplay = (s: string) => s.endsWith("USDT") ? s.replace("USDT", "/USDT") : s;

    const selectSymbol = (raw: string) => {
    const display = toDisplay(raw);
    setSymbol(display);
    setSymbolInput(display);
    setShowDropdown(false);
    setResult(null);
    setStrategyConfig(null);
  };

  const analyze = async () => {
    setAnalyzing(true);
    setResult(null);
    setStrategyConfig(null);
    try {
      // Fetch klines (300 bars)
      const res = await fetch(`/api/exchange/market/klines?exchange=binance&symbol=${encodeURIComponent(symbol)}&interval=${timeframe}&limit=300`);
      const json = await res.json();
      const klines: { timestamp: number; open: number; high: number; low: number; close: number; volume: number }[] = json.data || [];

      if (klines.length < 50) {
        toast.error("数据不足，请选择其他合约或时间段");
        setAnalyzing(false);
        return;
      }

      const closes = klines.map(k => k.close);
      const highs = klines.map(k => k.high);
      const lows = klines.map(k => k.low);
      const volumes = klines.map(k => k.volume);
      const n = closes.length;
      const currentPrice = closes[n - 1];
      const price24hAgo = closes[Math.max(0, n - 24)];
      const priceChange24h = price24hAgo ? ((currentPrice - price24hAgo) / price24hAgo) * 100 : 0;

      // ── Trend: compare EMA20 vs EMA50 ──
      const ema = (data: number[], period: number) => {
        const k = 2 / (period + 1);
        let e = data[0];
        for (let i = 1; i < data.length; i++) e = data[i] * k + e * (1 - k);
        return e;
      };
      const ema20 = ema(closes, 20);
      const ema50 = ema(closes, 50);
      const pctDiff = (ema20 - ema50) / ema50 * 100;
      let trend: AnalysisResult["trend"];
      if (pctDiff > 1.5) trend = "strong_up";
      else if (pctDiff > 0.3) trend = "up";
      else if (pctDiff < -1.5) trend = "strong_down";
      else if (pctDiff < -0.3) trend = "down";
      else trend = "sideways";

      // ── Volatility: ATR / price ──
      let atrSum = 0;
      const atrPeriod = 14;
      for (let i = n - atrPeriod; i < n; i++) {
        atrSum += Math.max(highs[i] - lows[i], Math.abs(highs[i] - closes[i - 1] || 0), Math.abs(lows[i] - closes[i - 1] || 0));
      }
      const atr = atrSum / atrPeriod;
      const atrPct = (atr / currentPrice) * 100;
      let volatility: AnalysisResult["volatility"];
      if (atrPct < 1.5) volatility = "low";
      else if (atrPct < 4) volatility = "medium";
      else volatility = "high";

      // ── RSI ──
      let gain = 0, loss = 0;
      const rsiPeriod = 14;
      for (let i = n - rsiPeriod; i < n; i++) {
        const ch = closes[i] - closes[i - 1];
        if (ch > 0) gain += ch; else loss -= ch;
      }
      const rsi = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);

      // ── Momentum ──
      let momentum: AnalysisResult["momentum"];
      if (rsi > 55) momentum = "positive";
      else if (rsi < 45) momentum = "negative";
      else momentum = "neutral";

      // ── MACD ──
      const emaArr = (data: number[], p: number) => {
        const k = 2 / (p + 1); const r = [data[0]];
        for (let i = 1; i < data.length; i++) r.push(data[i] * k + r[i - 1] * (1 - k));
        return r;
      };
      const emaFast = emaArr(closes, 12);
      const emaSlow = emaArr(closes, 26);
      const macdLine = emaFast.map((v, i) => v - emaSlow[i]);
      const signalLine = emaArr(macdLine, 9);
      const macdCur = macdLine[n - 1] - signalLine[n - 1];
      const macdPrev = macdLine[n - 2] - signalLine[n - 2];
      let macdSignal: AnalysisResult["macdSignal"];
      if (macdCur > 0 && macdPrev <= 0) macdSignal = "bullish";
      else if (macdCur < 0 && macdPrev >= 0) macdSignal = "bearish";
      else if (macdCur > 0) macdSignal = "bullish";
      else if (macdCur < 0) macdSignal = "bearish";
      else macdSignal = "neutral";

      // ── Bollinger Bands ──
      const bollPeriod = 20;
      const bollSlice = closes.slice(-bollPeriod);
      const mid = bollSlice.reduce((a, b) => a + b, 0) / bollPeriod;
      const variance = bollSlice.reduce((s, v) => s + (v - mid) ** 2, 0) / bollPeriod;
      const std = Math.sqrt(variance) * 2;
      const upper = mid + std, lower = mid - std;
      let bbPosition: AnalysisResult["bbPosition"];
      if (currentPrice > upper) bbPosition = "above_upper";
      else if (currentPrice > mid + std * 0.5) bbPosition = "near_upper";
      else if (currentPrice < lower) bbPosition = "below_lower";
      else if (currentPrice < mid - std * 0.5) bbPosition = "near_lower";
      else bbPosition = "middle";

      // ── Volume ──
      const avgVol = volumes.slice(-20).reduce((a, b) => a + b, 0) / 20;
      const curVol = volumes[n - 1];
      let volume: AnalysisResult["volume"];
      if (curVol > avgVol * 1.5) volume = "above_avg";
      else if (curVol < avgVol * 0.7) volume = "below_avg";
      else volume = "average";

      // ── Support / Resistance ──
      const recent50Lows = lows.slice(-50);
      const recent50Highs = highs.slice(-50);
      const support = Math.min(...recent50Lows);
      const resistance = Math.max(...recent50Highs);

      // ── Select best strategy ──
      const base = { trend, volatility, momentum, rsi, macdSignal, bbPosition, volume };
      const best = selectBestStrategy({ ...base, symbol, timeframe, keyLevels: { support, resistance }, currentPrice, priceChange24h, suggestedLeverage: 10, suggestedDirection: "both", riskLevel: "medium" });

      // ── Suggested direction & leverage ──
      let suggestedDirection: AnalysisResult["suggestedDirection"];
      if (trend === "strong_up" || (trend === "up" && macdSignal === "bullish")) suggestedDirection = "long";
      else if (trend === "strong_down" || (trend === "down" && macdSignal === "bearish")) suggestedDirection = "short";
      else suggestedDirection = "both";

      const suggestedLeverage = volatility === "high" ? 5 : volatility === "medium" ? 10 : 20;
      const riskLevel: AnalysisResult["riskLevel"] = volatility === "high" ? "high" : volatility === "medium" ? "medium" : "low";

       // ── Generate summary ──
       const trendText = { strong_up: "强势上涨", up: "温和上涨", sideways: "横盘震荡", down: "温和下跌", strong_down: "强势下跌" }[trend];
       const volText = { low: "低", medium: "中等", high: "高" }[volatility];
       const dirText = { long: "建议做多", short: "建议做空", both: "多空均可" }[suggestedDirection];
       const summary = `${symbol} 当前处于${trendText}状态，波动性${volText}，RSI=${rsi.toFixed(1)}，MACD${macdSignal === "bullish" ? "金叉看涨" : macdSignal === "bearish" ? "死叉看跌" : "中性"}。${dirText}，推荐使用「${best.name}」策略，建议杠杆${suggestedLeverage}x。`;

       const finalResult: AnalysisResult = {
         symbol, timeframe, trend, volatility, momentum, rsi, macdSignal, bbPosition, volume,
         recommendedStrategy: best.id, recommendedStrategyName: best.name, strategyReason: best.reason,
         keyLevels: { support, resistance }, currentPrice, priceChange24h,
         suggestedLeverage, suggestedDirection, riskLevel, summary,
       };
       setResult(finalResult);
       setStrategyConfig(buildStrategyConfig(finalResult));
     } catch {
       toast.error("分析失败，请检查网络后重试");
     }
     setAnalyzing(false);
   };

  const trendLabel = (t: AnalysisResult["trend"]) => ({
    strong_up: { text: "强势上涨", color: "text-emerald-400 bg-emerald-500/10" },
    up: { text: "温和上涨", color: "text-emerald-300 bg-emerald-500/8" },
    sideways: { text: "横盘震荡", color: "text-yellow-400 bg-yellow-500/10" },
    down: { text: "温和下跌", color: "text-red-300 bg-red-500/8" },
    strong_down: { text: "强势下跌", color: "text-red-400 bg-red-500/10" },
  }[t]);

  return (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/20 to-blue-500/20 flex items-center justify-center">
          <Sparkles className="w-5 h-5 text-primary" />
        </div>
        <div>
          <h1 className="text-xl font-bold">智能策略分析</h1>
          <p className="text-xs text-muted-foreground mt-0.5">选择合约后自动分析行情走势，智能推荐最优策略并支持一键回测</p>
        </div>
      </div>

      {/* Input Panel */}
      <div className="bg-card border border-border rounded-2xl p-6 mb-6">
        <h3 className="text-sm font-semibold mb-4 flex items-center gap-2"><Target className="w-4 h-4 text-primary" /> 选择分析目标</h3>
        <div className="grid grid-cols-3 gap-4 mb-5">
          {/* Symbol Search */}
          <div className="col-span-2">
            <label className="text-xs text-muted-foreground block mb-1.5">交易合约</label>
              <div className="relative" ref={dropdownRef}>
                <div className="relative">
                  <input
                    type="text"
                    value={symbolInput}
                    onChange={e => { setSymbolInput(e.target.value); setShowDropdown(true); setResult(null); setStrategyConfig(null); }}
                    onFocus={() => setShowDropdown(true)}
                    placeholder="搜索合约，如 BTC、ETH、SOL..."
                    className={`w-full h-10 px-3 pr-10 rounded-lg bg-secondary border text-sm transition-colors ${symbol && symbolInput === symbol ? "border-primary/50 bg-primary/5" : "border-border"}`}
                  />
                  {symbol && symbolInput === symbol && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-emerald-400" />
                  )}
                </div>
                {showDropdown && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-card border border-border rounded-xl shadow-2xl z-50 max-h-[280px] overflow-y-auto">
                    {symbolLoading ? (
                      <div className="text-center py-4"><Loader2 className="w-4 h-4 mx-auto animate-spin text-muted-foreground" /></div>
                    ) : filteredSymbols.length === 0 ? (
                      <div className="text-center py-4 text-xs text-muted-foreground">无匹配合约</div>
                    ) : (
                      <>
<<<<<<< HEAD
                        <div className="px-3 pt-2 pb-1 text-[10px] text-muted-foreground border-b border-border/50 flex items-center justify-between gap-2">
                          <span>当前加载 {filteredSymbols.length} 个合约 {query ? `· 搜索 "${query}"` : "· 合约列表"}</span>
                          {symbolHasMore && <span className="text-primary">可继续加载更多</span>}
=======
                        <div className="px-3 pt-2 pb-1 text-[10px] text-muted-foreground border-b border-border/50">
                          共 {filteredSymbols.length} 个合约 {query ? `· 搜索 "${query}"` : "· 显示前60个"}
>>>>>>> 92d03c0247825e791d6395089a952a8c9d6f8bb8
                        </div>
                        <div className="grid grid-cols-4 p-2 gap-1">
                          {filteredSymbols.map(s => {
                            const display = toDisplay(s.symbol);
                            const isSelected = symbol === display;
                            return (
                              <button key={s.symbol} onClick={() => selectSymbol(s.symbol)}
                                className={`px-2 py-1.5 rounded-lg text-xs text-left transition-all flex items-center gap-1 ${
                                  isSelected
                                    ? "bg-primary text-primary-foreground font-semibold"
                                    : "hover:bg-secondary text-foreground"
                                }`}>
                                {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />}
                                <span className="truncate">
                                  {s.symbol.replace("USDT", "")}
                                  <span className={isSelected ? "text-primary-foreground/70" : "text-muted-foreground/60"}>/U</span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
<<<<<<< HEAD
                        {symbolHasMore && (
                          <div className="p-2 border-t border-border/50">
                            <button
                              onClick={() => fetchSymbols(query === symbol ? "" : symbolInput.trim(), symbolOffset + filteredSymbols.length, true)}
                              disabled={symbolLoading}
                              className="w-full h-8 rounded-lg bg-secondary border border-border text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
                            >
                              {symbolLoading ? "加载中..." : "加载更多合约"}
                            </button>
                          </div>
                        )}
=======
>>>>>>> 92d03c0247825e791d6395089a952a8c9d6f8bb8
                      </>
                    )}
                  </div>
                )}
              </div>
              {/* Selected indicator */}
              {symbol && (
                <div className="mt-1.5 flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span className="text-[11px] text-emerald-400 font-medium">已选: {symbol}</span>
                  <button onClick={() => { setSymbol(""); setSymbolInput(""); setResult(null); setStrategyConfig(null); }}
                    className="text-[10px] text-muted-foreground hover:text-foreground ml-1">×清除</button>
                </div>
              )}
              {/* Hot symbols */}
              <div className="flex gap-1.5 mt-2 flex-wrap">
                {["BTC/USDT", "ETH/USDT", "SOL/USDT", "BNB/USDT", "XRP/USDT", "DOGE/USDT", "AVAX/USDT", "LINK/USDT"].map(s => (
                  <button key={s} onClick={() => selectSymbol(s.replace("/USDT", "USDT"))}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-all ${symbol === s ? "bg-primary text-primary-foreground ring-1 ring-primary" : "bg-orange-500/8 text-orange-400 border border-orange-500/20 hover:bg-orange-500/15"}`}>
                    {symbol === s && "✓ "}{s.replace("/USDT", "")}
                  </button>
                ))}
                <span className="text-[10px] text-muted-foreground self-center">热门</span>
              </div>
          </div>
          {/* Timeframe */}
          <div>
            <label className="text-xs text-muted-foreground block mb-1.5">K线周期</label>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { v: "15m", l: "15分" }, { v: "30m", l: "30分" },
                { v: "1h", l: "1小时" }, { v: "4h", l: "4小时" },
                { v: "1d", l: "日线" }, { v: "1w", l: "周线" },
              ].map(tf => (
                <button key={tf.v} onClick={() => setTimeframe(tf.v)}
                  className={`py-1.5 rounded-lg text-xs font-medium transition-all ${timeframe === tf.v ? "bg-primary text-primary-foreground" : "bg-secondary border border-border text-muted-foreground hover:text-foreground"}`}>
                  {tf.l}
                </button>
              ))}
            </div>
          </div>
        </div>
        <button onClick={analyze} disabled={analyzing}
          className="w-full h-11 rounded-xl bg-gradient-to-r from-primary to-blue-600 text-primary-foreground font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 disabled:opacity-60">
          {analyzing ? <><Loader2 className="w-4 h-4 animate-spin" /> 正在分析行情...</> : <><Sparkles className="w-4 h-4" /> 开始智能分析</>}
        </button>
      </div>

      {/* Analysis Result */}
      {result && (
        <div className="space-y-4">
          {/* Summary Card */}
          <div className="bg-gradient-to-br from-primary/5 to-blue-500/5 border border-primary/20 rounded-2xl p-6">
            <div className="flex items-start justify-between mb-4">
              <div>
                <div className="flex items-center gap-3 mb-1">
                  <h2 className="text-lg font-bold">{result.symbol}</h2>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${trendLabel(result.trend)?.color}`}>{trendLabel(result.trend)?.text}</span>
                  <span className={`text-xs font-bold ${result.priceChange24h >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                    {result.priceChange24h >= 0 ? "+" : ""}{result.priceChange24h.toFixed(2)}%
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{result.timeframe} K线 · 当前价格: <span className="text-foreground font-mono">{result.currentPrice.toFixed(result.currentPrice > 100 ? 2 : 4)}</span></p>
              </div>
              <div className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                result.riskLevel === "high" ? "bg-red-500/10 text-red-400 border-red-500/20" :
                result.riskLevel === "medium" ? "bg-yellow-500/10 text-yellow-400 border-yellow-500/20" :
                "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
              }`}>
                {result.riskLevel === "high" ? "高风险" : result.riskLevel === "medium" ? "中风险" : "低风险"}
              </div>
            </div>
            <p className="text-sm text-foreground/80 leading-relaxed bg-secondary/40 rounded-xl px-4 py-3">{result.summary}</p>
          </div>

          {/* Indicators Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              {
                label: "RSI(14)", value: result.rsi.toFixed(1),
                sub: result.rsi > 70 ? "超买区域" : result.rsi < 30 ? "超卖区域" : "中性区域",
                color: result.rsi > 70 ? "text-red-400" : result.rsi < 30 ? "text-emerald-400" : "text-yellow-400",
              },
              {
                label: "MACD信号", value: result.macdSignal === "bullish" ? "看涨" : result.macdSignal === "bearish" ? "看跌" : "中性",
                sub: result.macdSignal === "bullish" ? "金叉/MACD>0" : result.macdSignal === "bearish" ? "死叉/MACD<0" : "信号不明确",
                color: result.macdSignal === "bullish" ? "text-emerald-400" : result.macdSignal === "bearish" ? "text-red-400" : "text-yellow-400",
              },
              {
                label: "布林位置", value: { above_upper: "上轨上方", near_upper: "上轨附近", middle: "中轨附近", near_lower: "下轨附近", below_lower: "下轨下方" }[result.bbPosition],
                sub: { above_upper: "超买", near_upper: "偏强", middle: "中性", near_lower: "偏弱", below_lower: "超卖" }[result.bbPosition],
                color: result.bbPosition === "above_upper" ? "text-red-400" : result.bbPosition === "below_lower" ? "text-emerald-400" : "text-yellow-400",
              },
              {
                label: "成交量", value: { above_avg: "放量", average: "正常量", below_avg: "缩量" }[result.volume],
                sub: { above_avg: "市场活跃", average: "量能平稳", below_avg: "市场冷清" }[result.volume],
                color: result.volume === "above_avg" ? "text-emerald-400" : result.volume === "below_avg" ? "text-muted-foreground" : "text-yellow-400",
              },
            ].map(m => (
              <div key={m.label} className="bg-card border border-border rounded-xl p-4 text-center">
                <p className="text-[10px] text-muted-foreground mb-1">{m.label}</p>
                <p className={`text-base font-bold ${m.color}`}>{m.value}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">{m.sub}</p>
              </div>
            ))}
          </div>

          {/* Key Levels */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-card border border-emerald-500/20 rounded-xl p-4 text-center">
              <p className="text-[10px] text-muted-foreground mb-1">支撑位</p>
              <p className="text-sm font-bold text-emerald-400 font-mono">{result.keyLevels.support.toFixed(result.keyLevels.support > 100 ? 2 : 4)}</p>
            </div>
            <div className="bg-card border border-primary/20 rounded-xl p-4 text-center">
              <p className="text-[10px] text-muted-foreground mb-1">建议方向</p>
              <p className={`text-sm font-bold ${result.suggestedDirection === "long" ? "text-emerald-400" : result.suggestedDirection === "short" ? "text-red-400" : "text-yellow-400"}`}>
                {result.suggestedDirection === "long" ? "建议做多" : result.suggestedDirection === "short" ? "建议做空" : "多空均可"}
              </p>
              <p className="text-[10px] text-muted-foreground">建议杠杆 {result.suggestedLeverage}x</p>
            </div>
            <div className="bg-card border border-red-500/20 rounded-xl p-4 text-center">
              <p className="text-[10px] text-muted-foreground mb-1">阻力位</p>
              <p className="text-sm font-bold text-red-400 font-mono">{result.keyLevels.resistance.toFixed(result.keyLevels.resistance > 100 ? 2 : 4)}</p>
            </div>
          </div>

          {/* Recommended Strategy Card */}
          <div className="bg-gradient-to-br from-emerald-500/5 to-blue-500/5 border border-emerald-500/20 rounded-2xl p-6">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="w-5 h-5 text-emerald-400" />
              <h3 className="font-bold">AI推荐策略</h3>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">最优匹配</span>
            </div>
            <div className="bg-card/60 rounded-xl p-4 mb-4">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-8 h-8 rounded-lg bg-primary/15 flex items-center justify-center">
                  <BarChart3 className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <p className="font-semibold text-sm">{result.recommendedStrategyName}</p>
                  <p className="text-[10px] text-muted-foreground">内置量化策略 · 已支持回测验证</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground/80 leading-relaxed">{result.strategyReason}</p>
            </div>
            <div className="flex gap-3">
              <button onClick={onGoBacktest}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-all">
                <Play className="w-4 h-4" /> 一键回测验证
              </button>
              <button onClick={onGoQuant}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border border-primary/30 text-primary text-sm font-medium hover:bg-primary/5 transition-all">
                <Zap className="w-4 h-4" /> 量化自动交易
              </button>
<<<<<<< HEAD
                <button onClick={() => {
                  if (!result || !strategyConfig) return;
                  onGoCreate(buildAIDraft(result, strategyConfig));
                }}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border border-border text-muted-foreground text-sm font-medium hover:text-foreground hover:border-foreground/30 transition-all">
                  <Settings className="w-4 h-4" /> 生成专属策略草案
=======
                <button onClick={onGoCreate}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border border-border text-muted-foreground text-sm font-medium hover:text-foreground hover:border-foreground/30 transition-all">
                  <Settings className="w-4 h-4" /> 定制策略参数
>>>>>>> 92d03c0247825e791d6395089a952a8c9d6f8bb8
                </button>
              </div>
            </div>

            {/* ── Generated Strategy Config (专属该合约的策略配置) ── */}
            {strategyConfig && (
              <div className="bg-card border border-primary/20 rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-primary/15 flex items-center justify-center">
                      <Zap className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm">专属策略配置 · {result.symbol}</h3>
                      <p className="text-[10px] text-muted-foreground">基于历史行情智能生成，可直接用于量化</p>
                    </div>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">AI定制</span>
                </div>

                {/* Entry / Exit */}
                <div className="space-y-2 mb-4">
                  <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-xl px-4 py-2.5">
                    <p className="text-[10px] text-emerald-400 mb-0.5 font-medium">入场条件</p>
                    <p className="text-xs text-foreground/90">{strategyConfig.entryCondition}</p>
                  </div>
                  <div className="bg-red-500/5 border border-red-500/20 rounded-xl px-4 py-2.5">
                    <p className="text-[10px] text-red-400 mb-0.5 font-medium">出场条件</p>
                    <p className="text-xs text-foreground/90">{strategyConfig.exitCondition}</p>
                  </div>
                </div>

                {/* Risk / Position params grid */}
                <div className="grid grid-cols-3 md:grid-cols-6 gap-2 mb-4">
                  {[
                    { l: "止损", v: `${strategyConfig.stopLoss}%`, c: "text-red-400" },
                    { l: "止盈", v: `${strategyConfig.takeProfit}%`, c: "text-emerald-400" },
                    { l: "杠杆", v: `${strategyConfig.leverage}x`, c: "text-primary" },
                    { l: "仓位比例", v: `${strategyConfig.positionSize}%`, c: "text-yellow-400" },
                    { l: "保证金模式", v: strategyConfig.marginMode, c: "text-foreground" },
                    { l: "每日最多交易", v: `${strategyConfig.maxDailyTrades}次`, c: "text-foreground" },
                  ].map(m => (
                    <div key={m.l} className="bg-secondary/50 rounded-lg p-2.5 text-center">
                      <p className="text-[10px] text-muted-foreground mb-0.5">{m.l}</p>
                      <p className={`text-sm font-bold ${m.c}`}>{m.v}</p>
                    </div>
                  ))}
                </div>

                {/* Trailing stop */}
                {strategyConfig.trailingStop && (
                  <div className="flex items-center gap-2 mb-4 bg-blue-500/5 border border-blue-500/20 rounded-lg px-3 py-2">
                    <Activity className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    <p className="text-xs text-blue-300">建议启用移动止损 · 回撤幅度: {strategyConfig.trailingPct}%（适合当前趋势型行情）</p>
                  </div>
                )}

                {/* Notes */}
                <p className="text-[11px] text-muted-foreground/70 leading-relaxed border-t border-border pt-3">{strategyConfig.notes}</p>
              </div>
            )}
          </div>
        )}

      {/* Initial empty state */}
      {!result && !analyzing && (
        <div className="grid grid-cols-3 gap-4">
          {[
            { icon: Activity, title: "多维指标分析", desc: "自动计算RSI、MACD、布林带、成交量等8+指标，全面判断市场状态", color: "from-blue-500/10 to-cyan-500/10 border-blue-500/20" },
            { icon: Target, title: "智能策略匹配", desc: "根据趋势、波动率、动量等维度，从10+内置策略中选出历史胜率最优组合", color: "from-emerald-500/10 to-teal-500/10 border-emerald-500/20" },
            { icon: Zap, title: "一键回测量化", desc: "分析完成后可立即进入回测验证历史胜率，满意后直接启动量化自动交易", color: "from-purple-500/10 to-pink-500/10 border-purple-500/20" },
          ].map(f => (
            <div key={f.title} className={`bg-gradient-to-br ${f.color} border rounded-2xl p-6`}>
              <f.icon className="w-8 h-8 text-primary mb-3" />
              <h3 className="font-semibold mb-2">{f.title}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ═══ Tutorial Section ═══ */
function TutorialSection() {
  const [activeTutorial, setActiveTutorial] = useState<string | null>(null);
  const [activeLesson, setActiveLesson] = useState(0);
  const tutorial = TUTORIALS.find((t) => t.id === activeTutorial);

  if (tutorial) {
    const lesson = tutorial.lessons[activeLesson];
    return (
      <div>
        <button onClick={() => { setActiveTutorial(null); setActiveLesson(0); }} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-4"><ChevronLeft className="w-4 h-4" /> 返回教程列表</button>
        <div className="flex gap-6">
          <div className="w-[240px] shrink-0">
            <h2 className="font-bold text-lg mb-1">{tutorial.title}</h2>
            <p className="text-xs text-muted-foreground mb-4">{tutorial.level} · {tutorial.duration}</p>
            <div className="space-y-1">
              {tutorial.lessons.map((l, i) => (
                <button key={i} onClick={() => setActiveLesson(i)} className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-left text-sm ${activeLesson === i ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-secondary"}`}>
                  {i < activeLesson ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> : <Circle className={`w-4 h-4 shrink-0 ${i === activeLesson ? "text-primary" : "opacity-30"}`} />}
                  <span className="truncate">{l.title}</span>
                </button>
              ))}
            </div>
            <div className="mt-4 bg-secondary/50 rounded-lg p-3">
              <div className="h-2 bg-secondary rounded-full overflow-hidden"><div className="h-full bg-primary rounded-full transition-all" style={{ width: `${((activeLesson + 1) / tutorial.lessons.length) * 100}%` }} /></div>
              <p className="text-xs text-muted-foreground mt-1">{activeLesson + 1} / {tutorial.lessons.length}</p>
            </div>
          </div>
          <div className="flex-1 bg-card border border-border rounded-xl p-8">
            <div className="text-xs text-muted-foreground mb-2">第 {activeLesson + 1} 课 · {tutorial.level}</div>
            <h3 className="text-xl font-bold mb-6">{lesson.title}</h3>
            <div className="space-y-2">{lesson.content.split("\n").map((line, i) => <p key={i} className={`text-sm leading-relaxed text-foreground/80 ${line.startsWith("•") ? "pl-4" : ""} ${line === "" ? "h-3" : ""}`}>{line}</p>)}</div>
            <div className="flex justify-between mt-10 pt-6 border-t border-border">
              <button disabled={activeLesson === 0} onClick={() => setActiveLesson(activeLesson - 1)} className="flex items-center gap-2 px-4 py-2 text-sm rounded-lg border border-border disabled:opacity-30"><ChevronLeft className="w-4 h-4" /> 上一课</button>
              {activeLesson < tutorial.lessons.length - 1 ? (
                <button onClick={() => setActiveLesson(activeLesson + 1)} className="flex items-center gap-2 px-4 py-2 text-sm rounded-lg bg-primary text-primary-foreground font-medium">下一课 <ChevronRight className="w-4 h-4" /></button>
              ) : (
                <button onClick={() => { setActiveTutorial(null); setActiveLesson(0); toast.success("恭喜完成教程!"); }} className="flex items-center gap-2 px-4 py-2 text-sm rounded-lg bg-emerald-600 text-white font-medium"><CheckCircle2 className="w-4 h-4" /> 完成教程</button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-2">策略教程</h1>
      <p className="text-sm text-muted-foreground mb-8">从零开始学习量化交易</p>
      <div className="bg-gradient-to-r from-primary/10 to-blue-500/10 border border-primary/20 rounded-xl p-6 mb-8">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary/20 flex items-center justify-center shrink-0"><Lightbulb className="w-6 h-6 text-primary" /></div>
          <div>
            <h3 className="font-bold text-lg mb-2">快速上手指南</h3>
            <div className="grid grid-cols-4 gap-4 mt-4">
              {[{ s: "1", t: "学习基础", d: "量化交易基本概念" }, { s: "2", t: "选择模式", d: "指标/形态/AI/代码" }, { s: "3", t: "创建策略", d: "选指标→设条件→指定动作" }, { s: "4", t: "回测验证", d: "历史数据验证效果" }].map((s) => (
                <div key={s.s} className="flex items-start gap-3"><div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-sm shrink-0">{s.s}</div><div><p className="text-sm font-medium">{s.t}</p><p className="text-[11px] text-muted-foreground">{s.d}</p></div></div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {TUTORIALS.map((t) => (
          <button key={t.id} onClick={() => setActiveTutorial(t.id)} className="bg-card border border-border rounded-xl p-6 text-left hover:border-primary/30 transition-all group">
            <div className="flex items-center justify-between mb-3">
              <span className={`text-[10px] px-2 py-0.5 rounded ${t.level === "初级" ? "bg-emerald-500/10 text-emerald-400" : t.level === "中级" ? "bg-yellow-500/10 text-yellow-400" : "bg-red-500/10 text-red-400"}`}>{t.level}</span>
              <div className="flex items-center gap-2 text-xs text-muted-foreground"><Clock className="w-3 h-3" /> {t.duration}</div>
            </div>
            <h3 className="font-semibold text-lg mb-2 group-hover:text-primary transition-colors">{t.title}</h3>
            <p className="text-sm text-muted-foreground mb-4">{t.desc}</p>
            <div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">{t.steps} 课时</span><span className="flex items-center gap-1 text-sm text-primary font-medium">开始学习 <ArrowRight className="w-4 h-4" /></span></div>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════
   Create Strategy Section (4 modes)
   ═══════════════════════════════════════════ */
<<<<<<< HEAD
function CreateStrategySection({ initialDraft, editingStrategy, onSaved, onCancelEdit }: { initialDraft?: AIStrategyDraft | null; editingStrategy?: DbStrategy | null; onSaved?: () => void; onCancelEdit?: () => void }) {
  const authHeaders = useAuthHeaders();
  const isEditing = !!editingStrategy;
  const [saving, setSaving] = useState(false);
  const [createMode, setCreateMode] = useState<"indicator" | "pattern" | "ai" | "code">(
    (editingStrategy?.strategy_type as "indicator" | "pattern" | "ai" | "code") || (initialDraft ? "code" : "indicator")
  );
  const [name, setName] = useState(editingStrategy?.name || initialDraft?.name || "");
  const [description, setDescription] = useState(editingStrategy?.description || initialDraft?.description || "");
  const [pair, setPair] = useState(editingStrategy?.symbol || initialDraft?.symbol || "BTC/USDT");
=======
function CreateStrategySection({ editingStrategy, onSaved, onCancelEdit }: { editingStrategy?: DbStrategy | null; onSaved?: () => void; onCancelEdit?: () => void }) {
  const isEditing = !!editingStrategy;
  const [saving, setSaving] = useState(false);
  const [createMode, setCreateMode] = useState<"indicator" | "pattern" | "ai" | "code">(
    (editingStrategy?.strategy_type as "indicator" | "pattern" | "ai" | "code") || "indicator"
  );
  const [name, setName] = useState(editingStrategy?.name || "");
  const [pair, setPair] = useState(editingStrategy?.symbol || "BTC/USDT");
>>>>>>> 92d03c0247825e791d6395089a952a8c9d6f8bb8
  const [period, setPeriod] = useState(() => {
    // Reverse map timeframe to display name
    const tfMap: Record<string, string> = { "1m": "1分钟", "5m": "5分钟", "15m": "15分钟", "30m": "30分钟", "1h": "1小时", "4h": "4小时", "1d": "1天" };
    return tfMap[editingStrategy?.timeframe || ""] || "15分钟";
  });
  const [rules, setRules] = useState<RuleItem[]>(() => {
    if (!editingStrategy?.rules?.length) return [];
    return (editingStrategy.rules as { indicatorId?: string; patternId?: string; condition?: string; value?: string; action?: string; params?: Record<string, number> }[]).map((r, i) => ({
      id: `r${i}_${Date.now()}`,
      type: r.indicatorId ? "indicator" as const : "pattern" as const,
      indicatorId: r.indicatorId,
      patternId: r.patternId,
      condition: r.condition || "上穿",
      value: r.value || "",
      action: r.action || "买入(开多)",
      params: r.params || {},
    }));
  });
  const [selectedPatterns, setSelectedPatterns] = useState<string[]>([]);
  const [savedPatternSets, setSavedPatternSets] = useState<SavedPatternSet[]>([
    { id: "ps1", name: "底部反转组合", patterns: ["hammer", "engulfing_bull", "morning_star"], createdAt: "2026-02-01" },
    { id: "ps2", name: "顶部信号集", patterns: ["shooting_star", "engulfing_bear", "evening_star"], createdAt: "2026-02-05" },
  ]);
  const [patternSetName, setPatternSetName] = useState("");
  const [stopLoss, setStopLoss] = useState(editingStrategy?.stop_loss?.toString() || "2");
  const [takeProfit, setTakeProfit] = useState(editingStrategy?.take_profit?.toString() || "5");
  const [trailingStop, setTrailingStop] = useState(editingStrategy?.trailing_stop || false);
    const [positionSize, setPositionSize] = useState(editingStrategy?.position_size?.toString() || "10");
      const [enablePricing, setEnablePricing] = useState(editingStrategy?.is_for_sale || false);
      const [strategyPrice, setStrategyPrice] = useState(editingStrategy?.price?.toString() || "10");
      const [paymentAccount, setPaymentAccount] = useState("");
<<<<<<< HEAD
      const [aiPrompt, setAiPrompt] = useState(initialDraft?.aiPrompt || "");
    const [aiGenerating, setAiGenerating] = useState(false);
    const [aiResult, setAiResult] = useState(initialDraft?.description || "");
=======
      const [aiPrompt, setAiPrompt] = useState("");
    const [aiGenerating, setAiGenerating] = useState(false);
    const [aiResult, setAiResult] = useState("");
>>>>>>> 92d03c0247825e791d6395089a952a8c9d6f8bb8
    const [showDrawCanvas, setShowDrawCanvas] = useState(false);
    const [drawnPatterns, setDrawnPatterns] = useState<DrawnPattern[]>([
      { id: "dp1", name: "我的双底形态", type: "bullish", candles: [{ o: 100, h: 105, l: 90, c: 92 }, { o: 92, h: 96, l: 88, c: 95 }, { o: 95, h: 102, l: 93, c: 101 }], createdAt: "2026-02-08" },
    ]);
<<<<<<< HEAD
  const [codeContent, setCodeContent] = useState(editingStrategy?.code || initialDraft?.code || `# 在此编写您的策略代码\n# 支持 Python / PineScript / JavaScript\n\ndef initialize(context):\n    context.symbol = "BTC/USDT"\n    context.fast_period = 10\n    context.slow_period = 30\n\ndef handle_data(context, data):\n    fast_ma = data.ma(context.fast_period)\n    slow_ma = data.ma(context.slow_period)\n    \n    if fast_ma > slow_ma:\n        order_long(context.symbol)\n    elif fast_ma < slow_ma:\n        order_short(context.symbol)\n`);

  useEffect(() => {
    if (!initialDraft || isEditing) return;
    setCreateMode("code");
    setName(initialDraft.name);
    setDescription(initialDraft.description);
    setPair(initialDraft.symbol);
    setPeriod(initialDraft.timeframeLabel);
    setAiPrompt(initialDraft.aiPrompt);
    setAiResult(initialDraft.description);
    setCodeContent(initialDraft.code);
  }, [initialDraft, isEditing]);
=======
  const [codeContent, setCodeContent] = useState(editingStrategy?.code || `# 在此编写您的策略代码\n# 支持 Python / PineScript / JavaScript\n\ndef initialize(context):\n    context.symbol = "BTC/USDT"\n    context.fast_period = 10\n    context.slow_period = 30\n\ndef handle_data(context, data):\n    fast_ma = data.ma(context.fast_period)\n    slow_ma = data.ma(context.slow_period)\n    \n    if fast_ma > slow_ma:\n        order_long(context.symbol)\n    elif fast_ma < slow_ma:\n        order_short(context.symbol)\n`);
>>>>>>> 92d03c0247825e791d6395089a952a8c9d6f8bb8

  const addIndicatorRule = (indId: string) => {
    const ind = INDICATORS.find((i) => i.id === indId);
    if (!ind) return;
    const params: Record<string, number> = {};
    ind.params.forEach((p) => { params[p.key] = p.default; });
    setRules([...rules, { id: Date.now().toString(), type: "indicator", indicatorId: indId, condition: "上穿", value: "", action: "买入(开多)", params }]);
  };
  const removeRule = (id: string) => setRules(rules.filter((r) => r.id !== id));
  const updateRule = (id: string, field: string, value: string | number) => setRules(rules.map((r) => r.id === id ? { ...r, [field]: value } : r));
  const updateParam = (ruleId: string, paramKey: string, val: number) => setRules(rules.map((r) => r.id === ruleId ? { ...r, params: { ...r.params, [paramKey]: val } } : r));
  const togglePattern = (id: string) => setSelectedPatterns((prev) => prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]);

  const savePatternSet = () => {
    if (!patternSetName.trim()) { toast.error("请输入形态组合名称"); return; }
    if (selectedPatterns.length === 0) { toast.error("请至少选择一个形态"); return; }
    setSavedPatternSets([...savedPatternSets, { id: `ps${Date.now()}`, name: patternSetName, patterns: [...selectedPatterns], createdAt: new Date().toISOString().split("T")[0] }]);
    setPatternSetName("");
    toast.success(`已保存形态组合: ${patternSetName}`);
  };

  const loadPatternSet = (ps: SavedPatternSet) => {
    setSelectedPatterns([...ps.patterns]);
    toast.success(`已加载: ${ps.name}`);
  };

    const handleAiGenerate = () => {
      if (!aiPrompt.trim()) { toast.error("请输入策略描述"); return; }
      setAiGenerating(true);
      setTimeout(() => {
        const p = aiPrompt;
        const pl = p.toLowerCase();

        // ───── 1. 全面解析用户意图 ─────
        // K线形态关键词
        const hasUpperShadow = /上影线|上影|长上影/.test(p);
        const hasLowerShadow = /下影线|下影|长下影/.test(p);
        const hasHammer = /锤子|锤头/.test(p);
        const hasShootingStar = /射击之星|流星/.test(p);
        const hasEngulfBull = /看涨吞没|阳包阴/.test(p);
        const hasEngulfBear = /看跌吞没|阴包阳/.test(p);
        const hasMorningStar = /晨星|启明星/.test(p);
        const hasEveningStar = /暮星|黄昏星/.test(p);
        const hasDoji = /十字星|十字/.test(p);
        const hasThreeWhite = /三白兵|三阳/.test(p);
        const hasThreeBlack = /三黑鸦|三阴/.test(p);
        const hasBullCandle = /阳线|红色k线|红k/.test(pl);
        const hasBearCandle = /阴线|绿色k线|绿k/.test(pl);
        const hasBigCandle = /大阳|大阴|长阳|长阴/.test(p);
        const hasPinBar = /pin.?bar|针/.test(pl);
        // 价格关键词
        const usesClose = /收盘价|收盘/.test(p);
        const usesOpen = /开盘价|开盘/.test(p);
        const usesHigh = /最高价|最高/.test(p);
        const usesLow = /最低价|最低/.test(p);
        // 技术指标
        const usesMA = /均线|ma(?:\d+)?|移动平均|ema|sma/i.test(p);
        const usesRSI = /rsi|超买|超卖|相对强弱/i.test(p);
        const usesBoll = /布林|boll|上轨|下轨|中轨/i.test(p);
        const usesMACD = /macd|dif|dea|金叉|死叉/i.test(p);
        const usesKDJ = /kdj/i.test(p);
        const usesVol = /成交量|量能|放量|缩量|vol/i.test(p);
        const usesATR = /atr|真实波动/i.test(p);
        const usesSAR = /sar|抛物线/i.test(p);
        const usesCCI = /cci|商品通道/i.test(p);
        const usesADX = /adx|趋势强度/i.test(p);
        const usesVWAP = /vwap/i.test(p);
        const usesSuperTrend = /supertrend|超级趋势/i.test(p);
        const usesDonchian = /唐奇安|donchian/i.test(p);
        const usesIchimoku = /一目|ichimoku|云图/i.test(p);
        // 交易方向
        const wantShort = /做空|开空|卖出|空单/.test(p);
        const wantLong = /做多|开多|买入|多单|抄底/.test(p);
        const wantBreak = /突破|破位|新高|新低/.test(p);
        const wantGrid = /网格|区间|震荡/.test(p);
        // 计数/计时条件 (e.g. "第三根K线平仓")
        const barCountMatch = p.match(/第([一二三四五六七八九十\d]+)[根条](?:k线|K线|蜡烛)?.*?(?:平仓|止盈|止损|买入|卖出|做多|做空|开多|开空)/);
        const barCountActionMatch = p.match(/第([一二三四五六七八九十\d]+)[根条](?:k线|K线|蜡烛)?.*?(收盘价|开盘价|最高价|最低价)?.*?(平仓|止盈|止损|买入|卖出|做多|做空|开多|开空)/);
        const cnNumMap: Record<string, number> = { "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10 };
        let exitBarCount = 0;
        let exitBarAction = "平仓";
        let exitBarPrice = "收盘价";
        if (barCountMatch) {
          const numStr = barCountMatch[1];
          exitBarCount = cnNumMap[numStr] || parseInt(numStr) || 3;
        }
        if (barCountActionMatch) {
          exitBarPrice = barCountActionMatch[2] || "收盘价";
          exitBarAction = barCountActionMatch[3] || "平仓";
        }
        // 数字提取
        const nums = pl.match(/\d+(\.\d+)?/g)?.map(Number) || [];
        const slPct = nums.find(n => n >= 1 && n <= 10) || Number(stopLoss);
        const tpPct = nums.find(n => n >= 3 && n <= 50) || Number(takeProfit);
        const maPeriod1 = nums.find(n => n >= 5 && n <= 20) || 10;
        const maPeriod2 = nums.find(n => n > 20 && n <= 120) || 30;
        const rsiOB = nums.find(n => n >= 65 && n <= 90) || 70;
        const rsiOS = nums.find(n => n >= 10 && n <= 40) || 30;

        // ───── 2. 判断是否为K线形态策略 ─────
        const isKlineStrategy = hasUpperShadow || hasLowerShadow || hasHammer || hasShootingStar ||
          hasEngulfBull || hasEngulfBear || hasMorningStar || hasEveningStar || hasDoji ||
          hasThreeWhite || hasThreeBlack || hasBullCandle || hasBearCandle || hasBigCandle ||
          hasPinBar || (exitBarCount > 0);

        // ───── 3. 生成代码 ─────
        const lines: string[] = [];
        const ln = (s: string) => lines.push(s);

        ln("# ══════════════════════════════════════════════════");
        ln("# AI 智能生成策略");
        ln(`# 用户描述: ${p}`);
        ln(`# 交易对: ${pair}  |  K线周期: ${period}`);
        ln(`# 生成时间: ${new Date().toLocaleString()}`);
        ln("# ══════════════════════════════════════════════════");
        ln("");

        if (isKlineStrategy) {
          // ──── K线形态策略 ────
          ln("# ──── 初始化函数: 设置策略的基本参数 ────");
          ln("def initialize(context):");
          ln(`    # 设置交易的币种/交易对`);
          ln(`    context.symbol = "${pair}"`);
          ln("    # 设置杠杆倍数为10倍");
          ln("    set_leverage(10)");
          ln(`    # 设置止损百分比: ${slPct}%`);
          ln(`    context.stop_loss_pct = ${slPct}`);
          ln(`    # 设置止盈百分比: ${tpPct}%`);
          ln(`    context.take_profit_pct = ${tpPct}`);
          if (exitBarCount > 0) {
            ln(`    # 开仓后经过 ${exitBarCount} 根K线后执行${exitBarAction}`);
            ln(`    context.exit_bar_count = ${exitBarCount}`);
            ln("    # 记录开仓时的K线编号(初始为0表示无持仓)");
            ln("    context.entry_bar_index = 0");
          }
          ln("    # 设置每日最大亏损限制: 5%");
          ln("    set_max_daily_loss(5)");
          ln("");

          ln("# ──── K线形态判断辅助函数 ────");
          // Generate specific helper functions based on what patterns are mentioned
          if (hasUpperShadow) {
            ln("def is_upper_shadow(data):");
            ln('    """判断当前K线是否有明显的上影线"""');
            ln("    # 获取当前K线的 开盘价/收盘价/最高价/最低价");
            ln("    o = data.open    # 开盘价");
            ln("    c = data.close   # 收盘价");
            ln("    h = data.high    # 最高价");
            ln("    l = data.low     # 最低价");
            ln("    # 计算实体部分的长度(取开盘和收盘的绝对差值)");
            ln("    body = abs(c - o)");
            ln("    # 计算上影线长度 = 最高价 - 实体上沿");
            ln("    upper_shadow = h - max(o, c)");
            ln("    # 计算整根K线的总长度");
            ln("    total = h - l");
            ln("    # 如果K线总长度太小(几乎是十字),不判定");
            ln("    if total < 0.0001:");
            ln("        return False");
            ln("    # 判定条件: 上影线长度 >= 实体长度, 说明有明显上影线（影线/实体 >= 1）");
            ln("    # 可调整阈值：>= body * 1.5 更严格，>= body * 0.5 更宽松");
            ln("    return upper_shadow >= body and upper_shadow / total > 0.4");
            ln("");
          }
          if (hasLowerShadow) {
            ln("def is_lower_shadow(data):");
            ln('    """判断当前K线是否有明显的下影线"""');
            ln("    o = data.open    # 开盘价");
            ln("    c = data.close   # 收盘价");
            ln("    h = data.high    # 最高价");
            ln("    l = data.low     # 最低价");
            ln("    body = abs(c - o)              # 实体长度");
            ln("    lower_shadow = min(o, c) - l   # 下影线 = 实体下沿 - 最低价");
            ln("    total = h - l                  # K线总长度");
            ln("    if total < 0.0001:");
            ln("        return False");
            ln("    # 判定条件: 下影线长度 >= 实体长度（影线/实体 >= 1）且下影线占比 > 40%");
            ln("    return lower_shadow >= body and lower_shadow / total > 0.4");
            ln("");
          }
          if (hasHammer || hasPinBar) {
            ln("def is_hammer(data):");
            ln('    """判断是否为锤子线(底部反转信号)"""');
            ln("    o, c, h, l = data.open, data.close, data.high, data.low");
            ln("    body = abs(c - o)");
            ln("    lower_shadow = min(o, c) - l");
            ln("    upper_shadow = h - max(o, c)");
            ln("    # 锤子线: 下影线很长(>实体2倍), 上影线很短");
            ln("    return lower_shadow > body * 2 and upper_shadow < body * 0.3");
            ln("");
          }
          if (hasShootingStar) {
            ln("def is_shooting_star(data):");
            ln('    """判断是否为射击之星(顶部反转信号)"""');
            ln("    o, c, h, l = data.open, data.close, data.high, data.low");
            ln("    body = abs(c - o)");
            ln("    upper_shadow = h - max(o, c)");
            ln("    lower_shadow = min(o, c) - l");
            ln("    # 射击之星: 上影线很长(>实体2倍), 下影线很短");
            ln("    return upper_shadow > body * 2 and lower_shadow < body * 0.3");
            ln("");
          }
          if (hasEngulfBull) {
            ln("def is_bullish_engulfing(data):");
            ln('    """判断是否为看涨吞没形态"""');
            ln("    # 前一根是阴线, 当前是阳线, 且当前实体完全包住前一根");
            ln("    prev_o, prev_c = data.open[1], data.close[1]  # 前一根");
            ln("    curr_o, curr_c = data.open, data.close        # 当前");
            ln("    return prev_c < prev_o and curr_c > curr_o and curr_c > prev_o and curr_o < prev_c");
            ln("");
          }
          if (hasEngulfBear) {
            ln("def is_bearish_engulfing(data):");
            ln('    """判断是否为看跌吞没形态"""');
            ln("    prev_o, prev_c = data.open[1], data.close[1]");
            ln("    curr_o, curr_c = data.open, data.close");
            ln("    return prev_c > prev_o and curr_c < curr_o and curr_o > prev_c and curr_c < prev_o");
            ln("");
          }
          if (hasMorningStar) {
            ln("def is_morning_star(data):");
            ln('    """判断是否为晨星(三根K线底部反转)"""');
            ln("    # 第1根大阴线, 第2根小实体(星), 第3根大阳线");
            ln("    c2, o2 = data.close[2], data.open[2]  # 前2根(大阴线)");
            ln("    c1, o1 = data.close[1], data.open[1]  # 前1根(星线)");
            ln("    c0, o0 = data.close, data.open        # 当前(大阳线)");
            ln("    return (c2 < o2) and (abs(c1-o1) < abs(c2-o2)*0.3) and (c0 > o0) and (c0 > (o2+c2)/2)");
            ln("");
          }
          if (hasEveningStar) {
            ln("def is_evening_star(data):");
            ln('    """判断是否为暮星(三根K线顶部反转)"""');
            ln("    c2, o2 = data.close[2], data.open[2]");
            ln("    c1, o1 = data.close[1], data.open[1]");
            ln("    c0, o0 = data.close, data.open");
            ln("    return (c2 > o2) and (abs(c1-o1) < abs(c2-o2)*0.3) and (c0 < o0) and (c0 < (o2+c2)/2)");
            ln("");
          }
          if (hasDoji) {
            ln("def is_doji(data):");
            ln('    """判断是否为十字星"""');
            ln("    body = abs(data.close - data.open)");
            ln("    total = data.high - data.low");
            ln("    # 实体占比极小 (< 总长度10%) 即为十字星");
            ln("    return total > 0 and body / total < 0.1");
            ln("");
          }
          if (hasThreeWhite) {
            ln("def is_three_white_soldiers(data):");
            ln('    """判断是否为三白兵(连续三根阳线递增)"""');
            ln("    for i in range(3):");
            ln("        if data.close[i] <= data.open[i]: return False");
            ln("    return data.close > data.close[1] > data.close[2]");
            ln("");
          }
          if (hasThreeBlack) {
            ln("def is_three_black_crows(data):");
            ln('    """判断是否为三黑鸦(连续三根阴线递减)"""');
            ln("    for i in range(3):");
            ln("        if data.close[i] >= data.open[i]: return False");
            ln("    return data.close < data.close[1] < data.close[2]");
            ln("");
          }
          if (hasBullCandle && !hasEngulfBull) {
            ln("def is_bull_candle(data):");
            ln('    """判断当前是否为阳线(收盘价 > 开盘价)"""');
            ln("    return data.close > data.open");
            ln("");
          }
          if (hasBearCandle && !hasEngulfBear) {
            ln("def is_bear_candle(data):");
            ln('    """判断当前是否为阴线(收盘价 < 开盘价)"""');
            ln("    return data.close < data.open");
            ln("");
          }
          if (hasBigCandle) {
            ln("def is_big_candle(data, threshold=0.02):");
            ln('    """判断是否为大实体K线(涨跌幅超过阈值)"""');
            ln("    change = abs(data.close - data.open) / data.open");
            ln("    return change > threshold");
            ln("");
          }

          // Main handle_data
          ln("# ──── 主逻辑函数: 每根K线收盘时自动调用 ────");
          ln("def handle_data(context, data):");
          ln("    # 获取当前K线的关键价格数据");
          ln("    open_price = data.open     # 当前K线开盘价");
          ln("    close_price = data.close   # 当前K线收盘价");
          ln("    high_price = data.high     # 当前K线最高价");
          ln("    low_price = data.low       # 当前K线最低价");
          ln("    bar_index = data.bar_index # 当前K线的序号(从0开始)");
          ln("");

          // Build conditions based on the patterns detected
          const entryConditions: string[] = [];
          const entryDescs: string[] = [];
          if (hasUpperShadow) { entryConditions.push("is_upper_shadow(data)"); entryDescs.push("出现上影线"); }
          if (hasLowerShadow) { entryConditions.push("is_lower_shadow(data)"); entryDescs.push("出现下影线"); }
          if (hasHammer || hasPinBar) { entryConditions.push("is_hammer(data)"); entryDescs.push("出现锤子线"); }
          if (hasShootingStar) { entryConditions.push("is_shooting_star(data)"); entryDescs.push("出现射击之星"); }
          if (hasEngulfBull) { entryConditions.push("is_bullish_engulfing(data)"); entryDescs.push("出现看涨吞没"); }
          if (hasEngulfBear) { entryConditions.push("is_bearish_engulfing(data)"); entryDescs.push("出现看跌吞没"); }
          if (hasMorningStar) { entryConditions.push("is_morning_star(data)"); entryDescs.push("出现晨星"); }
          if (hasEveningStar) { entryConditions.push("is_evening_star(data)"); entryDescs.push("出现暮星"); }
          if (hasDoji) { entryConditions.push("is_doji(data)"); entryDescs.push("出现十字星"); }
          if (hasThreeWhite) { entryConditions.push("is_three_white_soldiers(data)"); entryDescs.push("出现三白兵"); }
          if (hasThreeBlack) { entryConditions.push("is_three_black_crows(data)"); entryDescs.push("出现三黑鸦"); }
          if (hasBullCandle && !hasEngulfBull) { entryConditions.push("is_bull_candle(data)"); entryDescs.push("出现阳线"); }
          if (hasBearCandle && !hasEngulfBear) { entryConditions.push("is_bear_candle(data)"); entryDescs.push("出现阴线"); }
          if (hasBigCandle) { entryConditions.push("is_big_candle(data)"); entryDescs.push("出现大实体K线"); }

          // If no K-line pattern was detected but exitBarCount > 0, add a generic entry
          if (entryConditions.length === 0) {
            entryConditions.push("True");
            entryDescs.push("条件满足");
          }

          const condStr = entryConditions.join(" and ");
          const descStr = entryDescs.join(" + ");
          // Determine entry action
          const entryAction = wantShort ? "short" : wantLong ? "long" : (hasUpperShadow || hasShootingStar || hasEngulfBear || hasEveningStar || hasThreeBlack || hasBearCandle ? "short" : "long");
          const entryActionCn = entryAction === "short" ? "做空" : "做多";
          const entryFn = entryAction === "short" ? "order_short" : "order_long";

          // Price to use for entry
          let entryPriceExpr = "close_price";
          let entryPriceCn = "收盘价";
          if (usesOpen) { entryPriceExpr = "open_price"; entryPriceCn = "开盘价"; }
          if (usesHigh) { entryPriceExpr = "high_price"; entryPriceCn = "最高价"; }
          if (usesLow) { entryPriceExpr = "low_price"; entryPriceCn = "最低价"; }

          if (exitBarCount > 0) {
            ln(`    # ──── 平仓逻辑: 开仓后第${exitBarCount}根K线${exitBarPrice}${exitBarAction} ────`);
            ln(`    # 检查是否有持仓, 且已经过了${exitBarCount}根K线`);
            ln(`    if context.entry_bar_index > 0 and has_position("${entryAction}"):`);
            ln(`        # 计算从开仓到现在经过了几根K线`);
            ln(`        bars_held = bar_index - context.entry_bar_index`);
            ln(`        # 如果经过的K线数量 >= ${exitBarCount - 1}, 执行${exitBarAction}（入场K线=第1根，bars_held=0起算）`);
            ln(`        if bars_held >= ${exitBarCount - 1}:`);
            ln(`            # 以当前${exitBarPrice}执行${exitBarAction}操作`);
            ln(`            close_position("${entryAction}")`);
            ln(`            # 重置开仓K线记录`);
            ln(`            context.entry_bar_index = 0`);
            ln(`            # 记录日志: 打印${exitBarAction}信息`);
            ln(`            log(f"第{bars_held}根K线到达, ${exitBarPrice}=${entryPriceExpr}, 执行${exitBarAction}")`);
            ln(`            # ${exitBarAction}后直接返回, 本根K线不再开新仓`);
            ln(`            return`);
            ln("");
          }

          ln(`    # ──── 入场逻辑: ${descStr} → 以${entryPriceCn}${entryActionCn} ────`);
          ln(`    if ${condStr}:`);
          ln(`        # 检查当前是否已有${entryActionCn}持仓(避免重复开仓)`);
          ln(`        if not has_position("${entryAction}"):`);
          ln(`            # 以当前${entryPriceCn}(${entryPriceExpr})执行${entryActionCn}`);
          ln(`            ${entryFn}(context.symbol, price=${entryPriceExpr})`);
          ln(`            # 设置止损: 亏损达到${slPct}%时自动平仓`);
          ln(`            set_stop_loss(context.stop_loss_pct)`);
          ln(`            # 设置止盈: 盈利达到${tpPct}%时自动平仓`);
          ln(`            set_take_profit(context.take_profit_pct)`);
          if (exitBarCount > 0) {
            ln(`            # 记录开仓时的K线序号, 用于计算持仓K线数`);
            ln(`            context.entry_bar_index = bar_index`);
          }
          ln(`            # 记录日志: 方便回测时追踪信号`);
          ln(`            log(f"${descStr} → ${entryActionCn} | 价格={${entryPriceExpr}} | K线序号={bar_index}")`);

          // If no exit bar count, add normal exit logic
          if (exitBarCount === 0) {
            const exitConditions: string[] = [];
            const exitDescs: string[] = [];
            if (hasUpperShadow && entryAction === "short") { exitConditions.push("not is_upper_shadow(data)"); exitDescs.push("上影线消失"); }
            if (hasLowerShadow && entryAction === "long") { exitConditions.push("not is_lower_shadow(data)"); exitDescs.push("下影线消失"); }
            // Generic exit: opposite signal
            if (exitConditions.length === 0) {
              if (entryAction === "short") {
                exitConditions.push("close_price > open_price");
                exitDescs.push("出现阳线(反向信号)");
              } else {
                exitConditions.push("close_price < open_price");
                exitDescs.push("出现阴线(反向信号)");
              }
            }
            ln("");
            ln(`    # ──── 平仓逻辑: ${exitDescs.join(" + ")} → 平仓 ────`);
            ln(`    if has_position("${entryAction}") and ${exitConditions.join(" and ")}:`);
            ln(`        # 执行平仓操作`);
            ln(`        close_position("${entryAction}")`);
            ln(`        log(f"平仓信号 | 价格={close_price}")`);
          }
        } else {
          // ──── 技术指标策略 ────
          ln("# ──── 初始化函数: 设置策略基本参数和指标参数 ────");
          ln("def initialize(context):");
          ln(`    # 设置交易的币种/交易对`);
          ln(`    context.symbol = "${pair}"`);
          ln("    # 设置杠杆倍数");
          ln("    set_leverage(10)");

          const indInits: string[] = [];
          const indCalcs: string[] = [];
          const buyC: string[] = [];
          const sellC: string[] = [];
          const buyD: string[] = [];
          const sellD: string[] = [];

          if (usesMA || (!usesRSI && !usesBoll && !usesMACD && !usesKDJ && !usesSAR && !usesCCI && !usesVWAP && !usesSuperTrend && !usesDonchian && !usesIchimoku)) {
            indInits.push(`    # 快速均线周期: ${maPeriod1}根K线的平均值`);
            indInits.push(`    context.fast_period = ${maPeriod1}`);
            indInits.push(`    # 慢速均线周期: ${maPeriod2}根K线的平均值`);
            indInits.push(`    context.slow_period = ${maPeriod2}`);
            indCalcs.push("    # 计算快速移动平均线(短周期, 反应快)");
            indCalcs.push("    fast_ma = data.ma(context.fast_period)");
            indCalcs.push("    # 计算慢速移动平均线(长周期, 反应慢)");
            indCalcs.push("    slow_ma = data.ma(context.slow_period)");
            if (wantBreak) {
              buyC.push("crossover(fast_ma, slow_ma) and data.close > data.high[1]");
              buyD.push("快线上穿慢线 + 突破前高");
              sellC.push("crossunder(fast_ma, slow_ma)");
              sellD.push("快线下穿慢线");
            } else {
              buyC.push("crossover(fast_ma, slow_ma)");
              buyD.push("快速均线上穿慢速均线(金叉)");
              sellC.push("crossunder(fast_ma, slow_ma)");
              sellD.push("快速均线下穿慢速均线(死叉)");
            }
          }
          if (usesRSI) {
            indInits.push("    # RSI指标周期: 14根K线计算相对强弱");
            indInits.push("    context.rsi_period = 14");
            indInits.push(`    # RSI超买阈值: 超过${rsiOB}视为超买(可能要跌)`);
            indInits.push(`    context.rsi_overbought = ${rsiOB}`);
            indInits.push(`    # RSI超卖阈值: 低于${rsiOS}视为超卖(可能要涨)`);
            indInits.push(`    context.rsi_oversold = ${rsiOS}`);
            indCalcs.push("    # 计算RSI指标值(0-100), 越高越超买, 越低越超卖");
            indCalcs.push("    rsi = data.rsi(context.rsi_period)");
            buyC.push("rsi < context.rsi_oversold"); buyD.push(`RSI低于${rsiOS}(超卖区)`);
            sellC.push("rsi > context.rsi_overbought"); sellD.push(`RSI高于${rsiOB}(超买区)`);
          }
          if (usesBoll) {
            indInits.push("    # 布林带周期和标准差倍数");
            indInits.push("    context.boll_period = 20");
            indInits.push("    context.boll_std = 2");
            indCalcs.push("    # 计算布林带: mid=中轨, upper=上轨(压力), lower=下轨(支撑)");
            indCalcs.push("    mid, upper, lower = data.boll(context.boll_period, context.boll_std)");
            if (wantBreak) {
              buyC.push("data.close > upper"); buyD.push("价格突破布林带上轨");
              sellC.push("data.close < lower"); sellD.push("价格跌破布林带下轨");
            } else {
              buyC.push("data.close < lower"); buyD.push("价格触及布林带下轨(支撑位)");
              sellC.push("data.close > upper"); sellD.push("价格触及布林带上轨(压力位)");
            }
          }
          if (usesMACD) {
            indInits.push("    # MACD参数: 快线12, 慢线26, 信号线9");
            indInits.push("    context.macd_fast = 12");
            indInits.push("    context.macd_slow = 26");
            indInits.push("    context.macd_signal = 9");
            indCalcs.push("    # 计算MACD: dif=快慢线差, dea=信号线, hist=柱状图");
            indCalcs.push("    dif, dea, hist = data.macd(context.macd_fast, context.macd_slow, context.macd_signal)");
            buyC.push("crossover(dif, dea)"); buyD.push("MACD金叉(DIF上穿DEA)");
            sellC.push("crossunder(dif, dea)"); sellD.push("MACD死叉(DIF下穿DEA)");
          }
          if (usesKDJ) {
            indInits.push("    # KDJ周期");
            indInits.push("    context.kdj_period = 9");
            indCalcs.push("    # 计算KDJ: k/d/j三线");
            indCalcs.push("    k, d, j = data.kdj(context.kdj_period)");
            buyC.push("k < 20 and crossover(k, d)"); buyD.push("KDJ低位金叉(K<20且K上穿D)");
            sellC.push("k > 80 and crossunder(k, d)"); sellD.push("KDJ高位死叉(K>80且K下穿D)");
          }
          if (usesSAR) {
            indCalcs.push("    # 计算SAR抛物线转向指标");
            indCalcs.push("    sar_val = data.sar(0.02, 0.2)");
            buyC.push("data.close > sar_val"); buyD.push("价格在SAR上方(多头趋势)");
            sellC.push("data.close < sar_val"); sellD.push("价格在SAR下方(空头趋势)");
          }
          if (usesCCI) {
            indCalcs.push("    # 计算CCI商品通道指标(-100到+100为正常区间)");
            indCalcs.push("    cci = data.cci(20)");
            buyC.push("cci < -100"); buyD.push("CCI低于-100(超卖)");
            sellC.push("cci > 100"); sellD.push("CCI高于100(超买)");
          }
          if (usesADX) {
            indCalcs.push("    # 计算ADX趋势强度(>25为强趋势)");
            indCalcs.push("    adx = data.adx(14)");
            buyC.push("adx > 25"); buyD.push("ADX>25(趋势明确)");
          }
          if (usesVol) {
            indCalcs.push("    # 计算20周期成交量均线");
            indCalcs.push("    vol_ma = data.volume_ma(20)");
            indCalcs.push("    # 当前成交量");
            indCalcs.push("    cur_vol = data.volume");
            buyC.push("cur_vol > vol_ma * 1.5"); buyD.push("成交量放大(>均量1.5倍)");
          }
          if (usesATR) {
            indInits.push("    # ATR波动率倍数");
            indInits.push("    context.atr_multiplier = 2");
            indCalcs.push("    # 计算ATR真实波动幅度(用于动态止损)");
            indCalcs.push("    atr = data.atr(14)");
          }
          if (usesVWAP) {
            indCalcs.push("    # 计算VWAP成交量加权平均价");
            indCalcs.push("    vwap = data.vwap()");
            buyC.push("data.close > vwap"); buyD.push("价格在VWAP上方");
            sellC.push("data.close < vwap"); sellD.push("价格在VWAP下方");
          }
          if (usesSuperTrend) {
            indCalcs.push("    # 计算SuperTrend超级趋势线");
            indCalcs.push("    st_val, st_dir = data.supertrend(10, 3)");
            buyC.push("st_dir == 1"); buyD.push("SuperTrend转为多头");
            sellC.push("st_dir == -1"); sellD.push("SuperTrend转为空头");
          }
          if (usesDonchian) {
            indCalcs.push("    # 计算唐奇安通道(20周期最高/最低)");
            indCalcs.push("    dc_upper, dc_lower = data.donchian(20)");
            buyC.push("data.close > dc_upper"); buyD.push("突破唐奇安上轨");
            sellC.push("data.close < dc_lower"); sellD.push("跌破唐奇安下轨");
          }
          if (usesIchimoku) {
            indCalcs.push("    # 计算一目均衡表(云图)");
            indCalcs.push("    tenkan, kijun, senkou_a, senkou_b = data.ichimoku(9, 26, 52)");
            buyC.push("tenkan > kijun and data.close > senkou_a"); buyD.push("转换线>基准线且价格在云上");
            sellC.push("tenkan < kijun and data.close < senkou_b"); sellD.push("转换线<基准线且价格在云下");
          }

          if (indInits.length > 0) { indInits.forEach(l => ln(l)); }
          ln(`    # 止损百分比: ${slPct}%`);
          ln(`    context.stop_loss_pct = ${slPct}`);
          ln(`    # 止盈百分比: ${tpPct}%`);
          ln(`    context.take_profit_pct = ${tpPct}`);
          ln("    # 每日最大亏损限制");
          ln("    set_max_daily_loss(5)");
          ln("");

          ln("# ──── 主逻辑函数: 每根K线收盘时自动执行 ────");
          ln("def handle_data(context, data):");
          ln("    # ── 计算所有需要的技术指标 ──");
          if (indCalcs.length > 0) { indCalcs.forEach(l => ln(l)); ln(""); }

          const buyCond = buyC.length > 0 ? buyC.join(" and ") : "data.close > data.ma(20)";
          const sellCond = sellC.length > 0 ? sellC.join(" and ") : "data.close < data.ma(20)";
          const buyDesc = buyD.length > 0 ? buyD.join(" 且 ") : "价格在均线上方";
          const sellDesc = sellD.length > 0 ? sellD.join(" 且 ") : "价格在均线下方";

          if (wantGrid) {
            ln("    # ──── 网格交易策略 ────");
            ln("    # 获取当前价格");
            ln("    price = data.close");
            ln("    # 定义网格上下界");
            ln("    grid_upper = 100000  # 网格上边界价格");
            ln("    grid_lower = 90000   # 网格下边界价格");
            ln("    grid_count = 10      # 网格数量");
            ln("    # 计算每格的价格宽度");
            ln("    grid_size = (grid_upper - grid_lower) / grid_count");
            ln("    # 判断当前价格在哪一格");
            ln("    grid_level = int((price - grid_lower) / grid_size)");
            ln("");
            ln("    # 在网格下部买入");
            ln('    if price < grid_lower + grid_size and not has_position("long"):');
            ln("        order_long(context.symbol)");
            ln('        log(f"网格买入 | 价格={price} | 格数={grid_level}")');
            ln("    # 在网格上部卖出");
            ln('    elif price > grid_upper - grid_size and has_position("long"):');
            ln('        close_position("long")');
            ln('        log(f"网格卖出 | 价格={price} | 格数={grid_level}")');
          } else if (wantShort && !wantLong) {
            ln(`    # ──── 做空条件: ${sellDesc} ────`);
            ln(`    if ${sellCond}:`);
            ln('        # 检查是否已有空单(避免重复开仓)');
            ln('        if not has_position("short"):');
            ln("            # 执行做空操作");
            ln("            order_short(context.symbol)");
            ln("            # 设置止损保护");
            ln("            set_stop_loss(context.stop_loss_pct)");
            ln("            # 设置止盈目标");
            ln("            set_take_profit(context.take_profit_pct)");
            ln('            log(f"做空信号 | 价格={data.close}")');
            ln("");
            ln(`    # ──── 平仓条件: ${buyDesc} ────`);
            ln(`    if ${buyCond}:`);
            ln('        if has_position("short"):');
            ln("            # 空单平仓");
            ln('            close_position("short")');
            ln('            log(f"空单平仓 | 价格={data.close}")');
          } else if (wantLong && !wantShort) {
            ln(`    # ──── 做多条件: ${buyDesc} ────`);
            ln(`    if ${buyCond}:`);
            ln('        if not has_position("long"):');
            ln("            order_long(context.symbol)");
            ln("            set_stop_loss(context.stop_loss_pct)");
            ln("            set_take_profit(context.take_profit_pct)");
            ln('            log(f"做多信号 | 价格={data.close}")');
            ln("");
            ln(`    # ──── 平仓条件: ${sellDesc} ────`);
            ln(`    if ${sellCond}:`);
            ln('        if has_position("long"):');
            ln('            close_position("long")');
            ln('            log(f"多单平仓 | 价格={data.close}")');
          } else {
            ln(`    # ──── 做多条件: ${buyDesc} ────`);
            ln(`    if ${buyCond}:`);
            ln('        if not has_position("long"):');
            ln("            # 如果有空单先平掉");
            ln('            if has_position("short"):');
            ln('                close_position("short")');
            ln('                log("平空单, 准备翻多")');
            ln("            # 执行做多");
            ln("            order_long(context.symbol)");
            ln("            set_stop_loss(context.stop_loss_pct)");
            ln("            set_take_profit(context.take_profit_pct)");
            ln('            log(f"做多信号 | 价格={data.close}")');
            ln("");
            ln(`    # ──── 做空条件: ${sellDesc} ────`);
            ln(`    if ${sellCond}:`);
            ln('        if not has_position("short"):');
            ln("            # 如果有多单先平掉");
            ln('            if has_position("long"):');
            ln('                close_position("long")');
            ln('                log("平多单, 准备翻空")');
            ln("            # 执行做空");
            ln("            order_short(context.symbol)");
            ln("            set_stop_loss(context.stop_loss_pct)");
            ln("            set_take_profit(context.take_profit_pct)");
            ln('            log(f"做空信号 | 价格={data.close}")');
          }
        }

        ln("");
        ln("# ══════════════════════════════════════════════════");
        ln("# 策略说明:");
        ln(`# 本策略基于用户描述「${p}」自动生成`);
        if (isKlineStrategy) {
          ln("# 类型: K线形态识别策略");
          if (exitBarCount > 0) ln(`# 平仓规则: 开仓后第${exitBarCount}根K线以${exitBarPrice}${exitBarAction}`);
        } else {
          ln("# 类型: 技术指标策略");
        }
        ln(`# 风控: 止损${slPct}% | 止盈${tpPct}% | 每日最大亏损5%`);
        ln("# 注意: 请先用回测功能验证策略效果, 再考虑实盘使用");
        ln("# ══════════════════════════════════════════════════");

        setAiResult(lines.join("\n"));
        setAiGenerating(false);
        toast.success("AI 策略生成完成 — 已根据您的描述精确生成");
      }, 2000);
    };

  const generateCode = () => {
    let code = `# 策略: ${name || "未命名"}\n# 交易对: ${pair}  周期: ${period}\n# 止损: ${stopLoss}%  止盈: ${takeProfit}%\n\n`;
    if (rules.length > 0) {
      code += `def initialize(context):\n    context.symbol = "${pair}"\n`;
      rules.forEach((r) => {
        const ind = INDICATORS.find((i) => i.id === r.indicatorId);
        if (ind) Object.entries(r.params).forEach(([k, v]) => { code += `    context.${r.indicatorId}_${k} = ${v}\n`; });
      });
      code += `\ndef handle_data(context, data):\n`;
      rules.forEach((r, i) => {
        const ind = INDICATORS.find((ii) => ii.id === r.indicatorId);
        if (ind) {
          code += `    # 规则${i + 1}: ${ind.name} ${r.condition} ${r.value} → ${r.action}\n`;
          code += `    if ${r.indicatorId}_check("${r.condition}", ${r.value || "None"}):\n`;
          code += `        ${r.action === "买入(开多)" ? "order_long" : r.action === "卖出(开空)" ? "order_short" : "close_position"}("${pair}")\n\n`;
        }
      });
    }
    if (selectedPatterns.length > 0) {
      code += `\n    # K线形态:\n`;
      selectedPatterns.forEach((pid) => {
        const p = KLINE_PATTERNS.find((k) => k.id === pid);
        if (p) code += `    # ${p.name} → ${p.type === "bullish" ? "买入" : p.type === "bearish" ? "卖出" : "观望"}\n`;
      });
    }
    return code;
  };

  const MODES = [
    { key: "indicator" as const, label: "技术指标", icon: Activity, desc: "选择指标设置条件" },
    { key: "pattern" as const, label: "K线形态", icon: CandlestickChart, desc: "选择形态自动生成" },
    { key: "ai" as const, label: "AI描述", icon: Sparkles, desc: "大白话描述策略" },
    { key: "code" as const, label: "代码编写", icon: Code2, desc: "直接编写代码" },
  ];

  const TIMEFRAME_MAP: Record<string, string> = { "1分钟": "1m", "5分钟": "5m", "15分钟": "15m", "30分钟": "30m", "1小时": "1h", "4小时": "4h", "1天": "1d" };

    const handleSave = async () => {
      if (!name.trim()) { toast.error("请输入策略名称"); return; }
      const code = createMode === "code" ? codeContent : createMode === "ai" ? aiResult : generateCode();
      if (!code.trim()) { toast.error("策略代码为空，请先生成或编写代码"); return; }
      if (enablePricing && !paymentAccount.trim()) { toast.error("请填写收款账户地址"); return; }
      setSaving(true);
      try {
        const payload = {
          name: name.trim(),
<<<<<<< HEAD
          description: description.trim(),
          code,
          language: "python",
          symbol: pair,
=======
          code,
          language: "python",
          symbol: "",
>>>>>>> 92d03c0247825e791d6395089a952a8c9d6f8bb8
          timeframe: TIMEFRAME_MAP[period] || "15m",
          strategy_type: createMode,
          is_public: true,
          is_for_sale: enablePricing,
          price: enablePricing ? Number(strategyPrice) : 0,
          stop_loss: Number(stopLoss),
          take_profit: Number(takeProfit),
          trailing_stop: trailingStop,
          position_size: Number(positionSize),
          rules: rules.map(r => ({ indicatorId: r.indicatorId, patternId: r.patternId, condition: r.condition, value: r.value, action: r.action, params: r.params })),
          tags: selectedPatterns.length > 0 ? ["K线形态"] : rules.length > 0 ? ["技术指标"] : ["自定义"],
          config: enablePricing ? { payment_account: paymentAccount, admin_fee_pct: 10 } : {},
        };

        if (isEditing && editingStrategy) {
          // Update existing strategy
          const res = await fetch("/api/strategies", {
            method: "PUT", headers: authHeaders(),
            body: JSON.stringify({ id: editingStrategy.id, ...payload }),
          });
          const data = await res.json();
          if (res.ok) {
            toast.success(`策略 "${name}" 已更新`);
            onSaved?.();
          } else {
            toast.error(data.error || "更新失败");
          }
        } else {
          // Create new strategy
          const res = await fetch("/api/strategies", {
            method: "POST", headers: authHeaders(),
            body: JSON.stringify(payload),
          });
          const data = await res.json();
          if (res.ok) {
            toast.success(`策略 "${name}" 已保存${enablePricing ? `，售价 ¥${strategyPrice}（管理员收取10%手续费）` : ""}`);
            onSaved?.();
          } else {
            toast.error(data.error || "保存失败");
          }
        }
      } catch { toast.error("网络错误"); }
      setSaving(false);
    };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">{isEditing ? "编辑策略" : "创建策略"}</h1>
            <p className="text-sm text-muted-foreground mt-1">{isEditing ? `正在编辑: ${editingStrategy?.name}` : "支持多种模式，无需编程基础也能创建"}</p>
          </div>
          <div className="flex gap-2">
            {isEditing && (
              <button onClick={onCancelEdit} className="flex items-center gap-2 px-4 py-2 text-sm rounded-lg border border-border text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" /> 取消编辑
              </button>
            )}
            <button onClick={handleSave} disabled={saving} className="flex items-center gap-2 px-4 py-2 text-sm rounded-lg bg-primary text-primary-foreground font-medium disabled:opacity-50">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} {saving ? "保存中..." : isEditing ? "更新策略" : "保存"}
            </button>
          </div>
        </div>

      {/* Mode selector */}
      <div className="grid grid-cols-4 gap-3 mb-6">
        {MODES.map((m) => (
          <button key={m.key} onClick={() => setCreateMode(m.key)}
            className={`flex items-center gap-3 p-4 rounded-xl border transition-all ${createMode === m.key ? "border-primary bg-primary/5" : "border-border bg-card hover:border-primary/30"}`}>
            <m.icon className={`w-5 h-5 ${createMode === m.key ? "text-primary" : "text-muted-foreground"}`} />
            <div className="text-left"><p className="text-sm font-medium">{m.label}</p><p className="text-[10px] text-muted-foreground">{m.desc}</p></div>
          </button>
        ))}
      </div>

        {/* Basic info - 合约在运行/回测时选择 */}
<<<<<<< HEAD
        <div className="grid grid-cols-3 gap-4 mb-4">
=======
        <div className="grid grid-cols-3 gap-4 mb-6">
>>>>>>> 92d03c0247825e791d6395089a952a8c9d6f8bb8
          <div><label className="text-xs text-muted-foreground block mb-1.5">策略名称</label><input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="例: 我的均线策略" className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" /></div>
          <div><label className="text-xs text-muted-foreground block mb-1.5">K线周期</label><select value={period} onChange={(e) => setPeriod(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm">{["1分钟", "5分钟", "15分钟", "30分钟", "1小时", "4小时", "1天"].map((p) => <option key={p}>{p}</option>)}</select></div>
          <div><label className="text-xs text-muted-foreground block mb-1.5">投入比例 (%)</label><input type="number" value={positionSize} onChange={(e) => setPositionSize(e.target.value)} className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" /></div>
        </div>
<<<<<<< HEAD
        <div className="mb-4">
          <label className="text-xs text-muted-foreground block mb-1.5">策略描述</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="补充该策略适用合约、逻辑说明、风险控制与使用建议"
            className="w-full min-h-[96px] p-3 rounded-lg bg-secondary border border-border text-sm resize-y"
          />
        </div>
          <p className="text-[11px] text-muted-foreground/60 -mt-2 mb-4 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> 合约选择将在运行策略或回测时进行配置，当前草案默认绑定 {pair}</p>
=======
          <p className="text-[11px] text-muted-foreground/60 -mt-4 mb-4 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> 合约选择将在运行策略或回测时进行配置</p>
>>>>>>> 92d03c0247825e791d6395089a952a8c9d6f8bb8

          {/* 发布与定价 */}
          <div className="mb-6 p-4 rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold flex items-center gap-2"><DollarSign className="w-4 h-4 text-yellow-400" /> 发布与定价</h3>
              <button onClick={() => setEnablePricing(!enablePricing)}
                className={`w-10 h-5 rounded-full transition-colors relative ${enablePricing ? "bg-yellow-500" : "bg-secondary border border-border"}`}>
                <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${enablePricing ? "left-5" : "left-0.5"}`} />
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground mb-3">
              {enablePricing ? "策略将上架到策略市场进行销售，管理员收取10%手续费" : "开启收费后可设置策略价格，其他用户购买后您将获得90%收入"}
            </p>
            {enablePricing && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1.5">策略售价 (USDT)</label>
                    <input type="number" min={1} value={strategyPrice} onChange={(e) => setStrategyPrice(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm" placeholder="输入售价" />
                    <div className="flex gap-1.5 mt-1.5">
                      {[5, 10, 20, 50, 100].map(v => (
                        <button key={v} onClick={() => setStrategyPrice(String(v))}
                          className={`flex-1 py-1 rounded text-[10px] font-medium ${Number(strategyPrice) === v ? "bg-yellow-500/15 text-yellow-400" : "bg-secondary border border-border text-muted-foreground"}`}>
                          {v}U
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1.5">收款账户 (USDT地址/账号)</label>
                    <input type="text" value={paymentAccount} onChange={(e) => setPaymentAccount(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg bg-secondary border border-border text-sm font-mono" placeholder="TRC20/ERC20地址或平台账号" />
                  </div>
                </div>
                <div className="bg-yellow-500/5 border border-yellow-500/20 rounded-lg p-3">
                  <div className="flex items-center gap-2 text-xs text-yellow-400 mb-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> 收益分成说明
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                    <div className="text-center">
                      <p className="text-muted-foreground">售价</p>
                      <p className="font-bold text-foreground">{strategyPrice} USDT</p>
                    </div>
                    <div className="text-center">
                      <p className="text-muted-foreground">管理员手续费 (10%)</p>
                      <p className="font-bold text-red-400">-{(Number(strategyPrice) * 0.1).toFixed(2)} USDT</p>
                    </div>
                    <div className="text-center">
                      <p className="text-muted-foreground">您的收入 (90%)</p>
                      <p className="font-bold text-emerald-400">{(Number(strategyPrice) * 0.9).toFixed(2)} USDT</p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

      {/* ═══ Indicator Mode ═══ */}
      {createMode === "indicator" && (
        <div className="flex gap-6">
          <div className="flex-1">
            <p className="text-xs text-muted-foreground mb-3">点击指标添加交易规则</p>
            <div className="grid grid-cols-3 gap-2 mb-6">
              {INDICATORS.map((ind) => (
                <button key={ind.id} onClick={() => addIndicatorRule(ind.id)} className="flex items-start gap-2 p-3 rounded-lg bg-secondary/50 border border-border text-left hover:border-primary/40 transition-all">
                  <Plus className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" /><div><p className="text-xs font-medium">{ind.name}</p><p className="text-[10px] text-muted-foreground">{ind.desc}</p></div>
                </button>
              ))}
            </div>
            {rules.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground border border-dashed border-border rounded-xl"><Wand2 className="w-10 h-10 mx-auto mb-3 opacity-30" /><p className="text-sm">点击上方指标添加交易规则</p><p className="text-xs mt-1 text-muted-foreground/60">例如: 当 RSI 下穿 30 时 买入(开多)</p></div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-muted-foreground font-medium">交易规则 ({rules.length}条)</p>
                {rules.map((rule, idx) => {
                  const ind = INDICATORS.find((i) => i.id === rule.indicatorId);
                  return (
                    <div key={rule.id} className="bg-secondary/50 border border-border rounded-xl p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2"><span className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs flex items-center justify-center font-bold">{idx + 1}</span><span className="text-sm font-medium">{ind?.name}</span></div>
                        <button onClick={() => removeRule(rule.id)} className="text-muted-foreground hover:text-red-400 text-xs">删除</button>
                      </div>
                      {ind && <div className="flex flex-wrap gap-3 mb-3">{ind.params.map((p) => (<div key={p.key} className="flex items-center gap-2"><span className="text-xs text-muted-foreground">{p.label}:</span><input type="number" value={rule.params[p.key] ?? p.default} onChange={(e) => updateParam(rule.id, p.key, Number(e.target.value))} className="w-16 h-7 px-2 rounded bg-card border border-border text-xs text-center" /></div>))}</div>}
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs text-muted-foreground">当</span>
                        <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-1 rounded">{ind?.name}</span>
                        <select value={rule.condition} onChange={(e) => updateRule(rule.id, "condition", e.target.value)} className="h-7 px-2 rounded bg-card border border-border text-xs">{CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select>
                        <input type="text" value={rule.value} onChange={(e) => updateRule(rule.id, "value", e.target.value)} placeholder="值/指标" className="w-24 h-7 px-2 rounded bg-card border border-border text-xs" />
                        <span className="text-xs text-muted-foreground">时</span>
                        <select value={rule.action} onChange={(e) => updateRule(rule.id, "action", e.target.value)} className="h-7 px-2 rounded bg-card border border-border text-xs">{ACTIONS.map((a) => <option key={a}>{a}</option>)}</select>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <div className="w-[280px] shrink-0 space-y-4">
            <div className="bg-card border border-border rounded-xl p-4"><h3 className="text-sm font-semibold mb-3 flex items-center gap-2"><Shield className="w-4 h-4 text-primary" /> 风险管理</h3><div className="space-y-3"><div><label className="text-xs text-muted-foreground block mb-1">止损 (%)</label><input type="number" value={stopLoss} onChange={(e) => setStopLoss(e.target.value)} className="w-full h-8 px-2 rounded bg-secondary border border-border text-xs" /></div><div><label className="text-xs text-muted-foreground block mb-1">止盈 (%)</label><input type="number" value={takeProfit} onChange={(e) => setTakeProfit(e.target.value)} className="w-full h-8 px-2 rounded bg-secondary border border-border text-xs" /></div><label className="flex items-center gap-2 text-xs cursor-pointer"><input type="checkbox" checked={trailingStop} onChange={(e) => setTrailingStop(e.target.checked)} className="rounded" />启用移动止损</label></div></div>
            <div className="bg-card border border-border rounded-xl p-4"><h3 className="text-sm font-semibold mb-3 flex items-center gap-2"><Code2 className="w-4 h-4 text-primary" /> 代码预览</h3><pre className="text-[11px] leading-5 text-muted-foreground bg-[#1e1e1e] rounded-lg p-3 overflow-auto max-h-48 font-mono">{generateCode()}</pre></div>
            <div className="bg-card border border-border rounded-xl p-4"><h3 className="text-sm font-semibold mb-3">策略摘要</h3><div className="space-y-2 text-xs">{[["交易对", pair], ["周期", period], ["指标规则", `${rules.length} 条`], ["止损", `${stopLoss}%`], ["止盈", `${takeProfit}%`]].map(([l, v]) => <div key={l} className="flex justify-between"><span className="text-muted-foreground">{l}</span><span>{v}</span></div>)}</div></div>
          </div>
        </div>
      )}

        {/* ═══ Pattern Mode ═══ */}
        {createMode === "pattern" && (
          <div className="flex gap-6">
            <div className="flex-1">
              <div className="flex items-center justify-between mb-4">
                <p className="text-xs text-muted-foreground">选择K线形态作为交易信号，可保存为自定义组合</p>
                <button onClick={() => setShowDrawCanvas(!showDrawCanvas)}
                  className={`flex items-center gap-1.5 px-3 py-2 text-xs rounded-lg border transition-all ${showDrawCanvas ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground hover:border-primary/30"}`}>
                  <Pencil className="w-3.5 h-3.5" /> {showDrawCanvas ? "关闭绘制" : "自定义绘制K线"}
                </button>
              </div>

              {/* K-Line Drawing Canvas */}
              {showDrawCanvas && (
                <KlineDrawCanvas
                  onSave={(pattern) => {
                    setDrawnPatterns([...drawnPatterns, pattern]);
                    setShowDrawCanvas(false);
                    toast.success(`已保存自定义形态: ${pattern.name}`);
                  }}
                />
              )}

              {/* Drawn custom patterns */}
              {drawnPatterns.length > 0 && (
                <div className="mb-6">
                  <h4 className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1.5"><Pencil className="w-3 h-3" /> 自定义绘制的形态</h4>
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
                    {drawnPatterns.map((dp) => {
                      const selected = selectedPatterns.includes(dp.id);
                      return (
                        <button key={dp.id} onClick={() => togglePattern(dp.id)}
                          className={`text-left p-3 rounded-xl border transition-all ${selected ? "border-primary bg-primary/10" : "border-border bg-secondary/30 hover:border-primary/30"}`}>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-sm font-medium">{dp.name}</span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded ${dp.type === "bullish" ? "bg-emerald-500/10 text-emerald-400" : dp.type === "bearish" ? "bg-red-500/10 text-red-400" : "bg-yellow-500/10 text-yellow-400"}`}>
                              {dp.type === "bullish" ? "看涨" : dp.type === "bearish" ? "看跌" : "中性"}
                            </span>
                          </div>
                          <div className="flex gap-0.5 mt-1">
                            {dp.candles.map((c, i) => {
                              const isUp = c.c >= c.o;
                              const h = 24;
                              const range = Math.max(...dp.candles.map(cc => cc.h)) - Math.min(...dp.candles.map(cc => cc.l));
                              const minL = Math.min(...dp.candles.map(cc => cc.l));
                              const bodyTop = ((Math.max(c.o, c.c) - minL) / range) * h;
                              const bodyBot = ((Math.min(c.o, c.c) - minL) / range) * h;
                              return (
                                <div key={i} className="flex flex-col items-center" style={{ width: 8 }}>
                                  <div style={{ height: h, position: "relative", width: 8 }}>
                                    <div style={{ position: "absolute", left: 3, width: 2, bottom: ((c.l - minL) / range) * h, height: ((c.h - c.l) / range) * h, background: isUp ? "#22c55e" : "#ef4444" }} />
                                    <div style={{ position: "absolute", left: 1, width: 6, bottom: bodyBot, height: Math.max(bodyTop - bodyBot, 1), background: isUp ? "#22c55e" : "#ef4444", borderRadius: 1 }} />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          <p className="text-[9px] text-muted-foreground mt-1">{dp.candles.length} 根K线 · {dp.createdAt}</p>
                          {selected && <div className="mt-1 flex items-center gap-1 text-primary text-[10px]"><CheckCircle2 className="w-3 h-3" /> 已选用</div>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            {/* Saved pattern sets */}
            {savedPatternSets.length > 0 && (
              <div className="mb-6">
                <h4 className="text-xs font-semibold text-muted-foreground mb-2">已保存的形态组合</h4>
                <div className="flex flex-wrap gap-2">
                  {savedPatternSets.map((ps) => (
                    <button key={ps.id} onClick={() => loadPatternSet(ps)}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg bg-secondary/50 border border-border hover:border-primary/30 text-xs">
                      <Bookmark className="w-3 h-3 text-primary" />
                      <span className="font-medium">{ps.name}</span>
                      <span className="text-muted-foreground">({ps.patterns.length}个形态)</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Pattern grid */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
              {KLINE_PATTERNS.map((p) => {
                const selected = selectedPatterns.includes(p.id);
                return (
                  <button key={p.id} onClick={() => togglePattern(p.id)}
                    className={`text-left p-3 rounded-xl border transition-all ${selected ? "border-primary bg-primary/10" : "border-border bg-secondary/30 hover:border-primary/30"}`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium">{p.name}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded ${p.type === "bullish" ? "bg-emerald-500/10 text-emerald-400" : p.type === "bearish" ? "bg-red-500/10 text-red-400" : "bg-yellow-500/10 text-yellow-400"}`}>
                        {p.type === "bullish" ? "看涨" : p.type === "bearish" ? "看跌" : "中性"}
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground">{p.desc}</p>
                    {selected && <div className="mt-2 flex items-center gap-1 text-primary text-[10px]"><CheckCircle2 className="w-3 h-3" />{p.type === "bullish" ? "买入(开多)" : p.type === "bearish" ? "卖出(开空)" : "平仓观望"}</div>}
                  </button>
                );
              })}
            </div>

            {/* Save pattern set */}
            {selectedPatterns.length > 0 && (
              <div className="bg-secondary/50 rounded-xl p-4">
                <h4 className="text-xs font-medium mb-3">已选形态 ({selectedPatterns.length})</h4>
                <div className="space-y-1 mb-4">
                  {selectedPatterns.map((pid) => {
                    const p = KLINE_PATTERNS.find((k) => k.id === pid);
                    if (!p) return null;
                    return (
                      <div key={pid} className="flex items-center gap-2 text-xs">
                        <span className={`w-1.5 h-1.5 rounded-full ${p.type === "bullish" ? "bg-emerald-400" : p.type === "bearish" ? "bg-red-400" : "bg-yellow-400"}`} />
                        <span>{p.name}</span> <ChevronRight className="w-3 h-3 text-muted-foreground" />
                        <span className={p.type === "bullish" ? "text-emerald-400" : p.type === "bearish" ? "text-red-400" : "text-yellow-400"}>
                          {p.type === "bullish" ? "买入(开多)" : p.type === "bearish" ? "卖出(开空)" : "平仓"}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <input type="text" value={patternSetName} onChange={(e) => setPatternSetName(e.target.value)} placeholder="输入组合名称保存..." className="flex-1 h-8 px-3 rounded-lg bg-card border border-border text-xs" />
                  <button onClick={savePatternSet} className="px-4 h-8 text-xs rounded-lg bg-primary text-primary-foreground font-medium">保存组合</button>
                </div>
              </div>
            )}
          </div>
          <div className="w-[280px] shrink-0 space-y-4">
            <div className="bg-card border border-border rounded-xl p-4"><h3 className="text-sm font-semibold mb-3">风险管理</h3><div className="space-y-3"><div><label className="text-xs text-muted-foreground block mb-1">止损 (%)</label><input type="number" value={stopLoss} onChange={(e) => setStopLoss(e.target.value)} className="w-full h-8 px-2 rounded bg-secondary border border-border text-xs" /></div><div><label className="text-xs text-muted-foreground block mb-1">止盈 (%)</label><input type="number" value={takeProfit} onChange={(e) => setTakeProfit(e.target.value)} className="w-full h-8 px-2 rounded bg-secondary border border-border text-xs" /></div></div></div>
            <div className="bg-card border border-border rounded-xl p-4"><h3 className="text-sm font-semibold mb-3">代码预览</h3><pre className="text-[11px] leading-5 text-muted-foreground bg-[#1e1e1e] rounded-lg p-3 overflow-auto max-h-48 font-mono">{generateCode()}</pre></div>
          </div>
        </div>
      )}

      {/* ═══ AI Mode ═══ */}
      {createMode === "ai" && (
        <div className="max-w-3xl">
          <div className="bg-gradient-to-r from-purple-500/10 to-blue-500/10 border border-purple-500/20 rounded-xl p-6 mb-6">
            <div className="flex items-center gap-3 mb-3"><Sparkles className="w-6 h-6 text-purple-400" /><h3 className="font-bold text-lg">AI 智能策略生成</h3></div>
            <p className="text-sm text-muted-foreground mb-1">用自然语言描述你的交易想法，AI 会自动生成完整的策略代码</p>
          </div>

          <div className="mb-4">
            <label className="text-xs text-muted-foreground block mb-2">描述你的策略想法（大白话即可）</label>
            <textarea value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} placeholder="例如：当价格跌破布林带下轨并且RSI低于30的时候买入，当RSI超过70的时候卖出，止损2%，止盈5%"
              className="w-full h-32 p-4 rounded-xl bg-secondary border border-border text-sm resize-none" />
          </div>

            <div className="flex gap-2 mb-4">
              <p className="text-xs text-muted-foreground">示例：</p>
              {[
                "当均线金叉时买入，死叉时卖出",
                "RSI超卖买入、超买卖出，用布林带止盈",
                "价格突破前高时追多，跌破前低时做空",
                "上影线长度大于等于实体长度时做空，下影线大于等于实体时做多，开仓后第3根K线收盘价平仓",
                "MACD金叉做多死叉做空，止损2%止盈5%",
              ].map((eg) => (
                <button key={eg} onClick={() => setAiPrompt(eg)} className="text-[10px] px-2 py-1 rounded bg-secondary border border-border text-muted-foreground hover:text-foreground hover:border-primary/30">{eg.length > 12 ? eg.slice(0,12)+"..." : eg}</button>
              ))}
            </div>

          <button onClick={handleAiGenerate} disabled={aiGenerating}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-purple-600 to-blue-600 text-white font-medium hover:opacity-90 disabled:opacity-50 mb-6">
            {aiGenerating ? <RefreshCcw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {aiGenerating ? "生成中..." : "生成策略"}
          </button>

          {aiResult && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-semibold">生成结果</h4>
                <button onClick={() => { navigator.clipboard.writeText(aiResult); toast.success("已复制"); }} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"><Copy className="w-3 h-3" /> 复制</button>
              </div>
              <div className="relative rounded-xl overflow-hidden border border-border">
                <div className="flex">
                  <div className="bg-[#1e1e1e] text-muted-foreground/40 text-[12px] leading-6 font-mono px-3 py-4 text-right select-none border-r border-border/20">
                    {aiResult.split("\n").map((_, i) => <div key={i}>{i + 1}</div>)}
                  </div>
                  <pre className="flex-1 bg-[#1e1e1e] text-[#d4d4d4] font-mono text-[13px] leading-6 p-4 overflow-auto">{aiResult}</pre>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

        {/* ═══ Code Mode (Enhanced) ═══ */}
        {createMode === "code" && (
          <CodeEditorSection
            codeContent={codeContent}
            setCodeContent={setCodeContent}
            generateCode={generateCode}
          />
        )}
    </div>
  );
}

/* ═══════════════════════════════════════════
   Enhanced Code Editor Section
   ═══════════════════════════════════════════ */

const FUNC_CATEGORIES = [
  {
    name: "数据获取", icon: "📊", fns: [
      { name: "data.close", sig: "data.close -> float", desc: "当前收盘价", example: "price = data.close" },
      { name: "data.open", sig: "data.open -> float", desc: "当前开盘价", example: "o = data.open" },
      { name: "data.high", sig: "data.high -> float", desc: "当前最高价", example: "h = data.high" },
      { name: "data.low", sig: "data.low -> float", desc: "当前最低价", example: "l = data.low" },
      { name: "data.volume", sig: "data.volume -> float", desc: "当前成交量", example: "vol = data.volume" },
      { name: "data.history", sig: "data.history(field, n) -> list", desc: "获取最近n条历史数据", example: "closes = data.history('close', 20)" },
    ]
  },
  {
    name: "技术指标", icon: "📈", fns: [
      { name: "data.ma", sig: "data.ma(period: int) -> float", desc: "简单移动平均线", example: "ma20 = data.ma(20)" },
      { name: "data.ema", sig: "data.ema(period: int) -> float", desc: "指数移动平均线", example: "ema12 = data.ema(12)" },
      { name: "data.rsi", sig: "data.rsi(period: int) -> float", desc: "RSI相对强弱指标 (0-100)", example: "rsi = data.rsi(14)\nif rsi < 30:  # 超卖" },
      { name: "data.macd", sig: "data.macd(fast, slow, signal) -> (dif, dea, hist)", desc: "MACD指标，返回三个值", example: "dif, dea, hist = data.macd(12, 26, 9)" },
      { name: "data.boll", sig: "data.boll(period, std) -> (mid, upper, lower)", desc: "布林带指标", example: "mid, upper, lower = data.boll(20, 2)" },
      { name: "data.kdj", sig: "data.kdj(period) -> (k, d, j)", desc: "KDJ随机指标", example: "k, d, j = data.kdj(9)" },
      { name: "data.atr", sig: "data.atr(period: int) -> float", desc: "真实波动幅度均值", example: "atr = data.atr(14)" },
      { name: "data.sar", sig: "data.sar(step, max) -> float", desc: "抛物线转向指标", example: "sar = data.sar(0.02, 0.2)" },
      { name: "data.cci", sig: "data.cci(period: int) -> float", desc: "商品通道指标", example: "cci = data.cci(20)" },
      { name: "data.obv", sig: "data.obv() -> float", desc: "能量潮指标", example: "obv_val = data.obv()" },
    ]
  },
  {
    name: "交易操作", icon: "💰", fns: [
      { name: "order_long", sig: "order_long(symbol, amount=None, price=None)", desc: "开多仓 / 买入", example: 'order_long("BTC/USDT")\n# 指定数量和价格\norder_long("BTC/USDT", amount=0.1, price=95000)' },
      { name: "order_short", sig: "order_short(symbol, amount=None, price=None)", desc: "开空仓 / 做空", example: 'order_short("BTC/USDT")' },
      { name: "close_position", sig: 'close_position(direction="all")', desc: "平仓，可指定方向", example: 'close_position("long")  # 平多\nclose_position("short") # 平空\nclose_position("all")   # 全平' },
      { name: "cancel_order", sig: "cancel_order(order_id=None)", desc: "撤销挂单", example: 'cancel_order()  # 撤所有\ncancel_order("order123")' },
      { name: "set_leverage", sig: "set_leverage(multiplier: int)", desc: "设置杠杆倍数", example: "set_leverage(10)" },
    ]
  },
  {
    name: "风控管理", icon: "🛡️", fns: [
      { name: "set_stop_loss", sig: "set_stop_loss(pct: float)", desc: "设置止损百分比", example: "set_stop_loss(2)  # 亏损2%止损" },
      { name: "set_take_profit", sig: "set_take_profit(pct: float)", desc: "设置止盈百分比", example: "set_take_profit(5)  # 盈利5%止盈" },
      { name: "set_trailing_stop", sig: "set_trailing_stop(pct: float)", desc: "移动止损（回撤百分比）", example: "set_trailing_stop(1.5)" },
      { name: "set_max_position", sig: "set_max_position(pct: float)", desc: "最大仓位比例", example: "set_max_position(50)  # 最多用50%资金" },
      { name: "set_max_daily_loss", sig: "set_max_daily_loss(pct: float)", desc: "每日最大亏损限制", example: "set_max_daily_loss(5)" },
    ]
  },
  {
    name: "仓位查询", icon: "📋", fns: [
      { name: "has_position", sig: 'has_position(direction="any") -> bool', desc: "是否有持仓", example: 'if has_position("long"):\n    close_position("long")' },
      { name: "get_position", sig: "get_position() -> dict", desc: "获取当前仓位信息", example: 'pos = get_position()\nprint(pos["amount"], pos["pnl"])' },
      { name: "get_balance", sig: "get_balance() -> float", desc: "获取可用余额", example: "balance = get_balance()" },
      { name: "get_unrealized_pnl", sig: "get_unrealized_pnl() -> float", desc: "未实现盈亏", example: "pnl = get_unrealized_pnl()" },
    ]
  },
  {
    name: "工具函数", icon: "🔧", fns: [
      { name: "crossover", sig: "crossover(a, b) -> bool", desc: "a上穿b（金叉）", example: "if crossover(data.ma(10), data.ma(30)):\n    order_long('BTC/USDT')" },
      { name: "crossunder", sig: "crossunder(a, b) -> bool", desc: "a下穿b（死叉）", example: "if crossunder(data.ma(10), data.ma(30)):\n    order_short('BTC/USDT')" },
      { name: "log", sig: 'log(msg: str, level="info")', desc: "输出日志", example: 'log("买入信号触发")\nlog("异常!", level="error")' },
      { name: "alert", sig: "alert(msg: str)", desc: "发送告警通知", example: 'alert("价格突破95000!")' },
    ]
  },
];

const CODE_ERRORS_MAP: { pattern: RegExp; msg: string; severity: "error" | "warning" | "info" }[] = [
  { pattern: /order_long\(\s*\)/, msg: "order_long() 缺少交易对参数，例: order_long(\"BTC/USDT\")", severity: "error" },
  { pattern: /order_short\(\s*\)/, msg: "order_short() 缺少交易对参数，例: order_short(\"BTC/USDT\")", severity: "error" },
  { pattern: /close_position\(\s*\)/, msg: "close_position() 建议指定方向: \"long\"/\"short\"/\"all\"", severity: "warning" },
  { pattern: /data\.ma\(\s*\)/, msg: "data.ma() 缺少周期参数，例: data.ma(20)", severity: "error" },
  { pattern: /data\.ema\(\s*\)/, msg: "data.ema() 缺少周期参数，例: data.ema(12)", severity: "error" },
  { pattern: /data\.rsi\(\s*\)/, msg: "data.rsi() 缺少周期参数，例: data.rsi(14)", severity: "error" },
  { pattern: /set_leverage\(\s*0\s*\)/, msg: "杠杆倍数不能为0", severity: "error" },
  { pattern: /set_stop_loss\(\s*0\s*\)/, msg: "止损百分比设为0将无效", severity: "warning" },
  { pattern: /def\s+handle_data.*\n(?!.*(?:order_long|order_short|close_position))/, msg: "handle_data 中未包含任何交易操作", severity: "info" },
  { pattern: /print\(/, msg: "建议使用 log() 替代 print() 以便记录日志", severity: "info" },
  { pattern: /while\s+True/, msg: "请勿在策略中使用无限循环，handle_data会被自动循环调用", severity: "error" },
  { pattern: /import\s+os|import\s+sys|import\s+subprocess/, msg: "禁止导入系统模块，存在安全风险", severity: "error" },
];

const CODE_TEMPLATES = [
  { name: "均线交叉", code: `# 均线交叉策略\ndef initialize(context):\n    context.symbol = "BTC/USDT"\n    context.fast = 10\n    context.slow = 30\n    set_leverage(10)\n\ndef handle_data(context, data):\n    fast_ma = data.ma(context.fast)\n    slow_ma = data.ma(context.slow)\n    \n    if crossover(fast_ma, slow_ma):\n        order_long(context.symbol)\n        set_stop_loss(2)\n        set_take_profit(5)\n    \n    if crossunder(fast_ma, slow_ma):\n        close_position("long")\n` },
  { name: "RSI超买超卖", code: `# RSI超买超卖策略\ndef initialize(context):\n    context.symbol = "BTC/USDT"\n    set_leverage(5)\n\ndef handle_data(context, data):\n    rsi = data.rsi(14)\n    \n    if rsi < 30 and not has_position("long"):\n        order_long(context.symbol)\n        set_stop_loss(2)\n        set_take_profit(4)\n        log("RSI超卖买入")\n    \n    if rsi > 70 and has_position("long"):\n        close_position("long")\n        log("RSI超买平仓")\n` },
  { name: "布林带突破", code: `# 布林带突破策略\ndef initialize(context):\n    context.symbol = "BTC/USDT"\n    set_leverage(10)\n\ndef handle_data(context, data):\n    mid, upper, lower = data.boll(20, 2)\n    price = data.close\n    \n    if price < lower and not has_position("long"):\n        order_long(context.symbol)\n        set_stop_loss(2)\n        set_take_profit(5)\n    \n    if price > upper and has_position("long"):\n        close_position("long")\n    \n    if price > upper and not has_position("short"):\n        order_short(context.symbol)\n        set_stop_loss(2)\n        set_take_profit(5)\n    \n    if price < lower and has_position("short"):\n        close_position("short")\n` },
  { name: "MACD信号", code: `# MACD策略\ndef initialize(context):\n    context.symbol = "BTC/USDT"\n    set_leverage(10)\n\ndef handle_data(context, data):\n    dif, dea, hist = data.macd(12, 26, 9)\n    \n    if crossover(dif, dea):\n        order_long(context.symbol)\n        set_stop_loss(2)\n        log("MACD金叉 → 开多")\n    \n    if crossunder(dif, dea):\n        if has_position("long"):\n            close_position("long")\n        order_short(context.symbol)\n        set_stop_loss(2)\n        log("MACD死叉 → 开空")\n` },
  { name: "KDJ策略", code: `# KDJ策略\ndef initialize(context):\n    context.symbol = "ETH/USDT"\n    set_leverage(5)\n\ndef handle_data(context, data):\n    k, d, j = data.kdj(9)\n    \n    if k < 20 and crossover(k, d):\n        order_long(context.symbol)\n        set_stop_loss(3)\n        set_take_profit(6)\n    \n    if k > 80 and crossunder(k, d):\n        close_position("all")\n` },
];

interface CodeError {
  line: number;
  msg: string;
  severity: "error" | "warning" | "info";
}

function detectErrors(code: string): CodeError[] {
  const errors: CodeError[] = [];
  const lines = code.split("\n");

  // Line-level checks
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;

    CODE_ERRORS_MAP.forEach((rule) => {
      if (rule.pattern.test(trimmed)) {
        errors.push({ line: idx + 1, msg: rule.msg, severity: rule.severity });
      }
    });

    // Indentation check
    if ((trimmed.startsWith("if ") || trimmed.startsWith("elif ") || trimmed.startsWith("else:") || trimmed.startsWith("def ") || trimmed.startsWith("for ") || trimmed.startsWith("while ")) && !trimmed.endsWith(":")) {
      if (!trimmed.includes(":") || trimmed.endsWith(")")) {
        errors.push({ line: idx + 1, msg: `"${trimmed.split(" ")[0]}" 语句末尾缺少冒号 ":"`, severity: "error" });
      }
    }

    // Unclosed strings
    const singleQuotes = (trimmed.match(/'/g) || []).length;
    const doubleQuotes = (trimmed.match(/"/g) || []).length;
    if (singleQuotes % 2 !== 0 && !trimmed.startsWith("#")) {
      errors.push({ line: idx + 1, msg: "可能存在未关闭的单引号 '", severity: "warning" });
    }
    if (doubleQuotes % 2 !== 0 && !trimmed.startsWith("#")) {
      errors.push({ line: idx + 1, msg: "可能存在未关闭的双引号 \"", severity: "warning" });
    }
  });

  // Global checks
  if (!code.includes("def initialize")) {
    errors.push({ line: 1, msg: "缺少 initialize(context) 函数定义", severity: "warning" });
  }
  if (!code.includes("def handle_data")) {
    errors.push({ line: 1, msg: "缺少 handle_data(context, data) 函数定义", severity: "error" });
  }

  return errors;
}

function CodeEditorSection({ codeContent, setCodeContent, generateCode }: {
  codeContent: string;
  setCodeContent: (s: string) => void;
  generateCode: () => string;
}) {
  const [lang, setLang] = useState("Python");
  const [rightPanel, setRightPanel] = useState<"library" | "errors" | "tutorial">("library");
  const [expandedCat, setExpandedCat] = useState<string>(FUNC_CATEGORIES[0].name);
  const [selectedFn, setSelectedFn] = useState<typeof FUNC_CATEGORIES[0]["fns"][0] | null>(null);
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [autocompleteItems, setAutocompleteItems] = useState<typeof FUNC_CATEGORIES[0]["fns"]>([]);
  const [acPosition, setAcPosition] = useState({ top: 0, left: 0 });
  const [acIndex, setAcIndex] = useState(0);
  const [tutorialStep, setTutorialStep] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const errors = detectErrors(codeContent);
  const errorCount = errors.filter(e => e.severity === "error").length;
  const warnCount = errors.filter(e => e.severity === "warning").length;
  const infoCount = errors.filter(e => e.severity === "info").length;
  const errorLines = new Set(errors.map(e => e.line));

  const handleCodeChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setCodeContent(val);

    // Autocomplete detection
    const pos = e.target.selectionStart;
    const textBefore = val.substring(0, pos);
    const lastLine = textBefore.split("\n").pop() || "";
    const wordMatch = lastLine.match(/([\w.]+)$/);

    if (wordMatch && wordMatch[1].length >= 2) {
      const query = wordMatch[1].toLowerCase();
      const matches = FUNC_CATEGORIES.flatMap(c => c.fns).filter(f =>
        f.name.toLowerCase().includes(query) || f.desc.includes(query)
      );
      if (matches.length > 0) {
        setAutocompleteItems(matches);
        setAcIndex(0);
        // Calculate approximate position
        const lineNum = textBefore.split("\n").length;
        setAcPosition({ top: lineNum * 24 + 16, left: (lastLine.length) * 7.8 + 50 });
        setShowAutocomplete(true);
      } else {
        setShowAutocomplete(false);
      }
    } else {
      setShowAutocomplete(false);
    }
  };

  const insertFunction = (fn: typeof FUNC_CATEGORIES[0]["fns"][0]) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const pos = ta.selectionStart;
    const text = codeContent;
    // Find the start of current word
    const before = text.substring(0, pos);
    const wordStart = before.search(/([\w.]+)$/);
    const newText = text.substring(0, wordStart === -1 ? pos : wordStart) + fn.name + text.substring(pos);
    setCodeContent(newText);
    setShowAutocomplete(false);
    setSelectedFn(fn);
    ta.focus();
  };

  const insertSnippet = (snippet: string) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const pos = ta.selectionStart;
    const newText = codeContent.substring(0, pos) + snippet + codeContent.substring(pos);
    setCodeContent(newText);
    ta.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (showAutocomplete) {
      if (e.key === "ArrowDown") { e.preventDefault(); setAcIndex(i => Math.min(i + 1, autocompleteItems.length - 1)); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setAcIndex(i => Math.max(i - 1, 0)); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); insertFunction(autocompleteItems[acIndex]); return; }
      if (e.key === "Escape") { setShowAutocomplete(false); return; }
    }
    // Tab indent
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = e.target as HTMLTextAreaElement;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const newVal = codeContent.substring(0, start) + "    " + codeContent.substring(end);
      setCodeContent(newVal);
      setTimeout(() => { ta.selectionStart = ta.selectionEnd = start + 4; }, 0);
    }
  };

  const TUTORIAL_STEPS = [
    { title: "1. 初始化函数", desc: "每个策略必须包含 initialize 函数，用来设置交易对、杠杆等参数。", code: 'def initialize(context):\n    context.symbol = "BTC/USDT"\n    set_leverage(10)' },
    { title: "2. 数据处理函数", desc: "handle_data 会在每根K线上被调用，在这里编写交易逻辑。", code: "def handle_data(context, data):\n    price = data.close\n    rsi = data.rsi(14)" },
    { title: "3. 条件判断", desc: "使用 if 语句判断买卖条件，结合技术指标做决策。", code: "    if rsi < 30:\n        order_long(context.symbol)\n    if rsi > 70:\n        close_position('long')" },
    { title: "4. 风险控制", desc: "设置止损止盈保护资金安全。", code: "    set_stop_loss(2)    # 亏损2%止损\n    set_take_profit(5)  # 盈利5%止盈\n    set_trailing_stop(1)# 移动止损" },
    { title: "5. 日志与调试", desc: "使用 log() 输出日志，方便调试和回测分析。", code: '    log(f"RSI={rsi}, 价格={price}")\n    alert("买入信号触发!")' },
  ];

  const lines = codeContent.split("\n");

  return (
    <div className="flex gap-4" style={{ minHeight: 600 }}>
      {/* Main Editor */}
      <div className="flex-1 flex flex-col">
        {/* Toolbar */}
        <div className="flex items-center gap-2 mb-3">
          <select value={lang} onChange={(e) => setLang(e.target.value)} className="h-8 px-3 rounded bg-secondary border border-border text-xs font-medium">
            <option>Python</option><option>PineScript</option><option>JavaScript</option>
          </select>
          <div className="h-6 w-px bg-border" />
          {CODE_TEMPLATES.map((t) => (
            <button key={t.name} onClick={() => setCodeContent(t.code)}
              className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] rounded-lg bg-secondary/70 border border-border text-muted-foreground hover:text-foreground hover:border-primary/30 transition-colors">
              <FileText className="w-3 h-3" /> {t.name}
            </button>
          ))}
          <div className="flex-1" />
          <button onClick={() => setCodeContent(generateCode())} className="flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg bg-secondary border border-border text-muted-foreground hover:text-foreground">
            <Layers className="w-3 h-3" /> 从可视化导入
          </button>
          <button onClick={() => { navigator.clipboard.writeText(codeContent); toast.success("已复制"); }}
            className="flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg bg-secondary border border-border text-muted-foreground hover:text-foreground">
            <Copy className="w-3 h-3" /> 复制
          </button>
        </div>

        {/* Editor */}
        <div className="relative flex-1 rounded-xl overflow-hidden border border-border">
          <div className="flex h-full">
            {/* Line numbers */}
            <div className="bg-[#1e1e1e] text-[12px] leading-6 font-mono px-2 py-4 text-right select-none border-r border-[#333] overflow-hidden shrink-0" style={{ minWidth: 44 }}>
              {lines.map((_, i) => (
                <div key={i} className={`pr-1 ${errorLines.has(i + 1) ? "text-red-400 font-bold" : "text-[#555]"}`}>
                  {errorLines.has(i + 1) && <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-400 mr-0.5 mb-0.5" />}
                  {i + 1}
                </div>
              ))}
            </div>

            {/* Textarea */}
            <div className="relative flex-1">
              <textarea
                ref={textareaRef}
                value={codeContent}
                onChange={handleCodeChange}
                onKeyDown={handleKeyDown}
                onBlur={() => setTimeout(() => setShowAutocomplete(false), 200)}
                spellCheck={false}
                className="w-full h-full bg-[#1e1e1e] text-[#d4d4d4] font-mono text-[13px] leading-6 p-4 resize-none outline-none"
                style={{ tabSize: 4 }}
              />

              {/* Autocomplete dropdown */}
              {showAutocomplete && autocompleteItems.length > 0 && (
                <div
                  className="absolute z-50 w-80 max-h-64 overflow-y-auto bg-[#252526] border border-[#454545] rounded-lg shadow-2xl"
                  style={{ top: acPosition.top, left: Math.min(acPosition.left, 400) }}
                >
                  {autocompleteItems.slice(0, 10).map((fn, i) => (
                    <button
                      key={fn.name}
                      onMouseDown={(e) => { e.preventDefault(); insertFunction(fn); }}
                      className={`w-full flex items-start gap-2 px-3 py-2 text-left text-xs transition-colors ${i === acIndex ? "bg-[#094771] text-white" : "text-[#ccc] hover:bg-[#2a2d2e]"}`}
                    >
                      <span className="text-[10px] mt-0.5 px-1 py-0.5 rounded bg-blue-500/20 text-blue-400 font-mono shrink-0">fn</span>
                      <div className="min-w-0">
                        <p className="font-mono text-[12px] truncate">{fn.name}</p>
                        <p className="text-[10px] text-[#888] truncate">{fn.desc}</p>
                      </div>
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>
        </div>

        {/* Status bar */}
        <div className="flex items-center gap-4 mt-2 px-2 text-[11px]">
          <span className="text-muted-foreground">{lang}</span>
          <span className="text-muted-foreground">{lines.length} 行</span>
          <div className="flex-1" />
          {errorCount > 0 && <span className="flex items-center gap-1 text-red-400"><X className="w-3 h-3" /> {errorCount} 错误</span>}
          {warnCount > 0 && <span className="flex items-center gap-1 text-yellow-400"><AlertTriangle className="w-3 h-3" /> {warnCount} 警告</span>}
          {infoCount > 0 && <span className="flex items-center gap-1 text-blue-400"><Lightbulb className="w-3 h-3" /> {infoCount} 提示</span>}
          {errorCount === 0 && warnCount === 0 && <span className="flex items-center gap-1 text-emerald-400"><CheckCircle2 className="w-3 h-3" /> 无问题</span>}
        </div>
      </div>

      {/* Right Panel: Function Library / Errors / Tutorial */}
      <div className="w-[300px] shrink-0 flex flex-col border border-border rounded-xl overflow-hidden bg-card">
        {/* Tabs */}
        <div className="flex border-b border-border shrink-0">
          {(
            [
              { key: "library" as const, label: "函数库", icon: BookOpen, badge: "" },
              { key: "errors" as const, label: "问题", icon: AlertTriangle, badge: errors.length > 0 ? String(errors.length) : "" },
              { key: "tutorial" as const, label: "教程", icon: GraduationCap, badge: "" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              onClick={() => setRightPanel(tab.key)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs transition-colors ${rightPanel === tab.key ? "text-primary border-b-2 border-primary bg-primary/5" : "text-muted-foreground hover:text-foreground"}`}
            >
              <tab.icon className="w-3.5 h-3.5" />
              {tab.label}
              {tab.badge && <span className="ml-0.5 px-1.5 py-0 rounded-full text-[9px] bg-red-500/20 text-red-400 font-bold">{tab.badge}</span>}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Function Library */}
          {rightPanel === "library" && (
            <div className="p-3">
              {selectedFn && (
                <div className="mb-4 bg-[#1e1e1e] rounded-lg p-3 border border-[#333]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-mono text-blue-400 font-bold">{selectedFn.name}</span>
                    <button onClick={() => setSelectedFn(null)} className="text-[#666] hover:text-white"><X className="w-3 h-3" /></button>
                  </div>
                  <p className="text-[10px] text-[#ccc] font-mono mb-1">{selectedFn.sig}</p>
                  <p className="text-[10px] text-[#888] mb-2">{selectedFn.desc}</p>
                  <div className="bg-[#0d0d0d] rounded p-2 mb-2">
                    <pre className="text-[10px] text-[#d4d4d4] font-mono whitespace-pre-wrap">{selectedFn.example}</pre>
                  </div>
                  <button
                    onClick={() => insertSnippet("\n" + selectedFn.example + "\n")}
                    className="w-full py-1.5 text-[10px] rounded bg-primary/20 text-primary hover:bg-primary/30 font-medium"
                  >
                    插入到编辑器
                  </button>
                </div>
              )}
              {FUNC_CATEGORIES.map((cat) => (
                <div key={cat.name} className="mb-2">
                  <button
                    onClick={() => setExpandedCat(expandedCat === cat.name ? "" : cat.name)}
                    className="w-full flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-secondary text-xs font-medium"
                  >
                    <span>{cat.icon}</span>
                    <span className="flex-1 text-left">{cat.name}</span>
                    <span className="text-[10px] text-muted-foreground">{cat.fns.length}</span>
                    <ChevronDown className={`w-3 h-3 text-muted-foreground transition-transform ${expandedCat === cat.name ? "rotate-180" : ""}`} />
                  </button>
                  {expandedCat === cat.name && (
                    <div className="ml-2 space-y-0.5 mt-1">
                      {cat.fns.map((fn) => (
                        <button
                          key={fn.name}
                          onClick={() => setSelectedFn(fn)}
                          className={`w-full flex items-start gap-2 px-2 py-1.5 rounded text-left hover:bg-secondary/80 transition-colors ${selectedFn?.name === fn.name ? "bg-primary/10 border border-primary/20" : ""}`}
                        >
                          <Code2 className="w-3 h-3 text-blue-400 mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[11px] font-mono truncate">{fn.name}</p>
                            <p className="text-[9px] text-muted-foreground truncate">{fn.desc}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Errors Panel */}
          {rightPanel === "errors" && (
            <div className="p-3">
              {errors.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <CheckCircle2 className="w-10 h-10 mx-auto mb-3 text-emerald-400 opacity-50" />
                  <p className="text-sm font-medium text-emerald-400">代码检查通过</p>
                  <p className="text-xs text-muted-foreground mt-1">未发现问题</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex gap-2 mb-3">
                    {errorCount > 0 && <span className="text-[10px] px-2 py-0.5 rounded bg-red-500/10 text-red-400">{errorCount} 错误</span>}
                    {warnCount > 0 && <span className="text-[10px] px-2 py-0.5 rounded bg-yellow-500/10 text-yellow-400">{warnCount} 警告</span>}
                    {infoCount > 0 && <span className="text-[10px] px-2 py-0.5 rounded bg-blue-500/10 text-blue-400">{infoCount} 提示</span>}
                  </div>
                  {errors.map((err, i) => (
                    <button
                      key={i}
                      onClick={() => {
                        const ta = textareaRef.current;
                        if (ta) {
                          const lineStart = codeContent.split("\n").slice(0, err.line - 1).join("\n").length + (err.line > 1 ? 1 : 0);
                          ta.focus();
                          ta.setSelectionRange(lineStart, lineStart);
                        }
                      }}
                      className="w-full flex items-start gap-2 p-2.5 rounded-lg bg-secondary/50 hover:bg-secondary text-left transition-colors"
                    >
                      <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${err.severity === "error" ? "bg-red-500/20" : err.severity === "warning" ? "bg-yellow-500/20" : "bg-blue-500/20"}`}>
                        {err.severity === "error" ? <X className="w-2.5 h-2.5 text-red-400" /> : err.severity === "warning" ? <AlertTriangle className="w-2.5 h-2.5 text-yellow-400" /> : <Lightbulb className="w-2.5 h-2.5 text-blue-400" />}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] leading-snug">{err.msg}</p>
                        <p className="text-[9px] text-muted-foreground mt-0.5">第 {err.line} 行</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tutorial Panel */}
          {rightPanel === "tutorial" && (
            <div className="p-3">
              <div className="mb-4">
                <h4 className="text-xs font-semibold mb-2">代码编写 5 步教程</h4>
                <div className="h-1.5 bg-secondary rounded-full overflow-hidden mb-1">
                  <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${((tutorialStep + 1) / TUTORIAL_STEPS.length) * 100}%` }} />
                </div>
                <p className="text-[9px] text-muted-foreground">{tutorialStep + 1} / {TUTORIAL_STEPS.length}</p>
              </div>

              <div className="space-y-2 mb-4">
                {TUTORIAL_STEPS.map((step, i) => (
                  <button
                    key={i}
                    onClick={() => setTutorialStep(i)}
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left text-xs transition-colors ${tutorialStep === i ? "bg-primary/10 text-primary border border-primary/20" : "hover:bg-secondary text-muted-foreground"}`}
                  >
                    {i < tutorialStep ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> : <Circle className={`w-3.5 h-3.5 shrink-0 ${i === tutorialStep ? "text-primary" : "opacity-30"}`} />}
                    <span className="truncate">{step.title}</span>
                  </button>
                ))}
              </div>

              <div className="bg-secondary/50 rounded-xl p-4">
                <h5 className="text-sm font-semibold mb-2">{TUTORIAL_STEPS[tutorialStep].title}</h5>
                <p className="text-xs text-muted-foreground mb-3 leading-relaxed">{TUTORIAL_STEPS[tutorialStep].desc}</p>
                <div className="bg-[#1e1e1e] rounded-lg p-3 mb-3">
                  <pre className="text-[11px] text-[#d4d4d4] font-mono whitespace-pre-wrap leading-5">{TUTORIAL_STEPS[tutorialStep].code}</pre>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => insertSnippet("\n" + TUTORIAL_STEPS[tutorialStep].code + "\n")}
                    className="flex-1 py-2 text-[10px] rounded-lg bg-primary/20 text-primary hover:bg-primary/30 font-medium"
                  >
                    插入代码
                  </button>
                  {tutorialStep < TUTORIAL_STEPS.length - 1 && (
                    <button
                      onClick={() => setTutorialStep(tutorialStep + 1)}
                      className="flex-1 py-2 text-[10px] rounded-lg bg-secondary border border-border text-muted-foreground hover:text-foreground"
                    >
                      下一步 →
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 p-3 bg-blue-500/5 border border-blue-500/10 rounded-lg">
                <h5 className="text-xs font-semibold text-blue-400 mb-1.5">💡 小贴士</h5>
                <ul className="text-[10px] text-muted-foreground space-y-1 leading-relaxed">
                  <li>• 输入函数名时会自动弹出补全提示</li>
                  <li>• Tab/Enter 选择补全项</li>
                  <li>• 点击「函数库」中的函数查看详细用法</li>
                  <li>• 右侧「问题」面板会实时检查代码错误</li>
                  <li>• 点击问题可跳转到对应行</li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════
   K-Line Drawing Canvas
   ═══════════════════════════════════════════ */
function KlineDrawCanvas({ onSave }: { onSave: (pattern: DrawnPattern) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [candles, setCandles] = useState<{ o: number; h: number; l: number; c: number }[]>([]);
  const [patternName, setPatternName] = useState("");
  const [patternType, setPatternType] = useState<"bullish" | "bearish" | "neutral">("bullish");
  const [isDrawing, setIsDrawing] = useState(false);
  const [dragPoint, setDragPoint] = useState<{ candleIdx: number; part: "high" | "low" | "open" | "close" } | null>(null);
  const W = 600, H = 200, PAD = 30;
  const chartH = H - PAD * 2;

  const addCandle = () => {
    const last = candles.length > 0 ? candles[candles.length - 1] : null;
    const base = last ? last.c : 100;
    const isUp = Math.random() > 0.5;
    const body = 2 + Math.random() * 6;
    const o = base;
    const c = isUp ? base + body : base - body;
    const h = Math.max(o, c) + Math.random() * 3;
    const l = Math.min(o, c) - Math.random() * 3;
    setCandles([...candles, { o: Math.round(o * 10) / 10, h: Math.round(h * 10) / 10, l: Math.round(l * 10) / 10, c: Math.round(c * 10) / 10 }]);
  };

  const removeLastCandle = () => {
    setCandles(candles.slice(0, -1));
  };

  const clearCandles = () => setCandles([]);

  const drawChart = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, W, H);

    // Grid
    ctx.strokeStyle = "#222"; ctx.lineWidth = 0.5;
    for (let i = 0; i <= 4; i++) {
      const y = PAD + (chartH / 4) * i;
      ctx.beginPath(); ctx.moveTo(PAD, y); ctx.lineTo(W - 10, y); ctx.stroke();
    }

    if (candles.length === 0) {
      ctx.fillStyle = "#555"; ctx.font = "13px sans-serif"; ctx.textAlign = "center";
      ctx.fillText("点击「添加K线」开始绘制形态", W / 2, H / 2);
      ctx.fillText("可拖拽调整每根K线的开高低收", W / 2, H / 2 + 20);
      ctx.textAlign = "start";
      return;
    }

    const allPrices = candles.flatMap(c => [c.h, c.l]);
    const minP = Math.min(...allPrices) - 2;
    const maxP = Math.max(...allPrices) + 2;
    const range = maxP - minP || 1;
    const barW = Math.min(40, (W - PAD * 2) / candles.length);
    const toY = (p: number) => PAD + chartH - ((p - minP) / range) * chartH;

    // Price labels
    ctx.fillStyle = "#666"; ctx.font = "9px monospace";
    for (let i = 0; i <= 4; i++) {
      const p = minP + (range / 4) * (4 - i);
      ctx.fillText(p.toFixed(1), 2, PAD + (chartH / 4) * i + 3);
    }

    candles.forEach((c, i) => {
      const x = PAD + 10 + i * barW + barW / 2;
      const isUp = c.c >= c.o;
      const color = isUp ? "#22c55e" : "#ef4444";

      // Wick
      ctx.strokeStyle = color; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x, toY(c.h)); ctx.lineTo(x, toY(c.l)); ctx.stroke();

      // Body
      ctx.fillStyle = color;
      const bodyTop = toY(Math.max(c.o, c.c));
      const bodyBot = toY(Math.min(c.o, c.c));
      const bodyH = Math.max(bodyBot - bodyTop, 2);
      ctx.fillRect(x - barW * 0.3, bodyTop, barW * 0.6, bodyH);

      // Drag handles
      ctx.fillStyle = "#fff";
      [c.h, c.l, c.o, c.c].forEach((p) => {
        ctx.beginPath(); ctx.arc(x, toY(p), 3, 0, Math.PI * 2); ctx.fill();
      });

      // Labels
      ctx.fillStyle = "#888"; ctx.font = "8px monospace"; ctx.textAlign = "center";
      ctx.fillText(`${i + 1}`, x, H - 5);
      ctx.textAlign = "start";
    });
  }, [candles]);

  useEffect(() => { drawChart(); }, [drawChart]);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || candles.length === 0) return;
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (W / rect.width);
    const my = (e.clientY - rect.top) * (H / rect.height);

    const allPrices = candles.flatMap(c => [c.h, c.l]);
    const minP = Math.min(...allPrices) - 2;
    const maxP = Math.max(...allPrices) + 2;
    const range = maxP - minP || 1;
    const barW = Math.min(40, (W - PAD * 2) / candles.length);
    const toY = (p: number) => PAD + chartH - ((p - minP) / range) * chartH;

    // Find closest drag point
    let closest: { candleIdx: number; part: "high" | "low" | "open" | "close"; dist: number } | null = null;
    candles.forEach((c, i) => {
      const x = PAD + 10 + i * barW + barW / 2;
      const parts: { part: "high" | "low" | "open" | "close"; price: number }[] = [
        { part: "high", price: c.h }, { part: "low", price: c.l },
        { part: "open", price: c.o }, { part: "close", price: c.c },
      ];
      parts.forEach(({ part, price }) => {
        const dist = Math.sqrt((mx - x) ** 2 + (my - toY(price)) ** 2);
        if (dist < 15 && (!closest || dist < closest.dist)) {
          closest = { candleIdx: i, part, dist };
        }
      });
    });

    if (closest) {
      setDragPoint(closest);
      setIsDrawing(true);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !dragPoint) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const my = (e.clientY - rect.top) * (H / rect.height);

    const allPrices = candles.flatMap(c => [c.h, c.l]);
    const minP = Math.min(...allPrices) - 2;
    const maxP = Math.max(...allPrices) + 2;
    const range = maxP - minP || 1;
    const price = Math.round((minP + ((chartH - (my - PAD)) / chartH) * range) * 10) / 10;

    setCandles(prev => prev.map((c, i) => {
      if (i !== dragPoint.candleIdx) return c;
      const updated = { ...c };
      updated[dragPoint.part === "high" ? "h" : dragPoint.part === "low" ? "l" : dragPoint.part === "open" ? "o" : "c"] = price;
      // Keep h >= max(o,c) and l <= min(o,c)
      updated.h = Math.max(updated.h, updated.o, updated.c);
      updated.l = Math.min(updated.l, updated.o, updated.c);
      return updated;
    }));
  };

  const handleMouseUp = () => {
    setIsDrawing(false);
    setDragPoint(null);
  };

  const handleSave = () => {
    if (!patternName.trim()) { toast.error("请输入形态名称"); return; }
    if (candles.length < 2) { toast.error("请至少绘制2根K线"); return; }
    onSave({
      id: `drawn_${Date.now()}`,
      name: patternName,
      type: patternType,
      candles: [...candles],
      createdAt: new Date().toISOString().split("T")[0],
    });
    setCandles([]);
    setPatternName("");
  };

  return (
    <div className="mb-6 bg-card border border-primary/20 rounded-xl p-4">
      <h4 className="text-sm font-semibold mb-3 flex items-center gap-2"><Pencil className="w-4 h-4 text-primary" /> 绘制自定义K线形态</h4>
      <p className="text-[10px] text-muted-foreground mb-3">添加K线后，拖拽白色圆点调整每根K线的开盘价、收盘价、最高价、最低价</p>

      <div className="flex gap-2 mb-3">
        <button onClick={addCandle} className="flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg bg-primary/20 text-primary hover:bg-primary/30"><Plus className="w-3 h-3" /> 添加K线</button>
        <button onClick={removeLastCandle} disabled={candles.length === 0} className="flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg bg-secondary border border-border text-muted-foreground hover:text-foreground disabled:opacity-30"><Trash2 className="w-3 h-3" /> 撤销</button>
        <button onClick={clearCandles} disabled={candles.length === 0} className="flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg bg-secondary border border-border text-muted-foreground hover:text-foreground disabled:opacity-30"><RotateCcw className="w-3 h-3" /> 清空</button>
        <div className="flex-1" />
        <span className="text-[10px] text-muted-foreground self-center">{candles.length} 根K线</span>
      </div>

      <canvas
        ref={canvasRef}
        style={{ width: W, height: H, cursor: isDrawing ? "grabbing" : "grab" }}
        className="rounded-lg border border-border mb-3"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      />

      {candles.length > 0 && (
        <div className="flex items-center gap-3 text-[10px] text-muted-foreground mb-3 bg-secondary/50 rounded-lg p-2">
          {candles.map((c, i) => (
            <div key={i} className="flex items-center gap-1">
              <span className="font-medium text-foreground">K{i + 1}:</span>
              <span>开{c.o}</span> <span className="text-emerald-400">高{c.h}</span> <span className="text-red-400">低{c.l}</span> <span>收{c.c}</span>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-3">
        <input type="text" value={patternName} onChange={(e) => setPatternName(e.target.value)} placeholder="形态名称，例: 我的W底" className="flex-1 h-8 px-3 rounded-lg bg-secondary border border-border text-xs" />
        <select value={patternType} onChange={(e) => setPatternType(e.target.value as "bullish" | "bearish" | "neutral")} className="h-8 px-3 rounded-lg bg-secondary border border-border text-xs">
          <option value="bullish">看涨</option>
          <option value="bearish">看跌</option>
          <option value="neutral">中性</option>
        </select>
        <button onClick={handleSave} disabled={candles.length < 2}
          className="flex items-center gap-1 px-4 h-8 text-xs rounded-lg bg-primary text-primary-foreground font-medium disabled:opacity-30">
          <Save className="w-3 h-3" /> 保存形态
        </button>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════
     Backtest Replay Section (支持策略选择+参数修改)
     ═══════════════════════════════════════════ */

const BUILTIN_STRATEGIES = [
  {
    id: "supertrend_rsi", name: "SuperTrend+RSI共振", desc: "SuperTrend趋势方向 + RSI过滤虚假信号，高胜率趋势策略",
    params: [
      { key: "atrPeriod", label: "ATR周期", default: 10, min: 5, max: 50 },
      { key: "multiplier", label: "ATR倍数", default: 3, min: 1, max: 6 },
      { key: "rsiPeriod", label: "RSI周期", default: 14, min: 5, max: 30 },
      { key: "rsiMid", label: "RSI中线", default: 50, min: 40, max: 60 },
    ],
    code: (p: Record<string, number>) => `
function onBar(klines, idx, pos, { closes, highs, lows }) {
  const aP = ${p.atrPeriod||10}, mult = ${p.multiplier||3}, rP = ${p.rsiPeriod||14}, rMid = ${p.rsiMid||50};
  const minIdx = Math.max(aP, rP) + 5;
  if (idx < minIdx) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  const curClose = klines[idx].close;
  // ATR (simple average of True Range over aP periods)
  let atrSum = 0;
  for (let i = idx - aP + 1; i <= idx; i++) {
    atrSum += Math.max(
      klines[i].high - klines[i].low,
      Math.abs(klines[i].high - klines[i-1].close),
      Math.abs(klines[i].low - klines[i-1].close)
    );
  }
  const atr = atrSum / aP;
  // SuperTrend: compute bands for current and previous bar, track trend direction
  function getBands(i) {
    const mid = (klines[i].high + klines[i].low) / 2;
    return { upper: mid + mult * atr, lower: mid - mult * atr };
  }
  const cb = getBands(idx), pb = getBands(idx - 1);
  const prevClose = klines[idx - 1].close;
  // Upper band: only tightens, lower band: only widens
  const finalUpper = (cb.upper < pb.upper || prevClose > pb.upper) ? cb.upper : pb.upper;
  const finalLower = (cb.lower > pb.lower || prevClose < pb.lower) ? cb.lower : pb.lower;
  const stBull = curClose > finalUpper;  // price broke above upper → bullish trend
  const stBear = curClose < finalLower;  // price broke below lower → bearish trend
  // RSI (Wilder's smoothed approximation via simple loop)
  let g = 0, l2 = 0;
  for (let i = idx - rP + 1; i <= idx; i++) { const ch = klines[i].close - klines[i-1].close; if (ch > 0) g += ch; else l2 -= ch; }
  const rsi = 100 - 100 / (1 + (l2 === 0 ? 100 : g / l2));
  // Entry: SuperTrend bullish + RSI > mid → Long; SuperTrend bearish + RSI < mid → Short
  if (stBull && rsi > rMid && pos.side !== 'long') return { action: 'long', price: curClose, timestamp: klines[idx].timestamp };
  if (stBear && rsi < rMid && pos.side !== 'short') return { action: 'short', price: curClose, timestamp: klines[idx].timestamp };
  // Exit: trend reversal or RSI crosses mid
  if (pos.side === 'long' && (stBear || rsi < rMid - 5)) return { action: 'close', price: curClose, timestamp: klines[idx].timestamp };
  if (pos.side === 'short' && (stBull || rsi > rMid + 5)) return { action: 'close', price: curClose, timestamp: klines[idx].timestamp };
  return { action: 'none', price: curClose, timestamp: klines[idx].timestamp };
}`,
  },
  {
    id: "turtle_breakout", name: "海龟突破系统", desc: "唐奇安通道N日突破入场，M日突破止损出场，经典趋势跟踪",
    params: [
      { key: "entryPeriod", label: "入场周期(N日)", default: 20, min: 10, max: 60 },
      { key: "exitPeriod", label: "出场周期(M日)", default: 10, min: 5, max: 30 },
      { key: "atrStop", label: "ATR止损倍数", default: 2, min: 1, max: 4 },
    ],
    code: (p: Record<string, number>) => `
function onBar(klines, idx, pos, { closes, highs, lows }) {
  const N = ${p.entryPeriod||20}, M = ${p.exitPeriod||10}, atrMult = ${p.atrStop||2};
  if (idx < N + 1) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  const entryHigh = Math.max(...highs.slice(-N - 1, -1));
  const entryLow = Math.min(...lows.slice(-N - 1, -1));
  const exitHigh = Math.max(...highs.slice(-M - 1, -1));
  const exitLow = Math.min(...lows.slice(-M - 1, -1));
  let atr = 0;
  for (let i = idx - 14 + 1; i <= idx; i++) {
    atr += Math.max(klines[i].high - klines[i].low, Math.abs(klines[i].high - klines[i-1].close), Math.abs(klines[i].low - klines[i-1].close)) / 14;
  }
  const price = klines[idx].close;
  if (pos.side === 'flat') {
    if (price > entryHigh) return { action: 'long', price, timestamp: klines[idx].timestamp };
    if (price < entryLow) return { action: 'short', price, timestamp: klines[idx].timestamp };
  }
  if (pos.side === 'long' && (price < exitLow || price < pos.entryPrice - atrMult * atr)) return { action: 'close', price, timestamp: klines[idx].timestamp };
  if (pos.side === 'short' && (price > exitHigh || price > pos.entryPrice + atrMult * atr)) return { action: 'close', price, timestamp: klines[idx].timestamp };
  return { action: 'none', price, timestamp: klines[idx].timestamp };
}`,
  },
  {
    id: "boll_bb_reversal", name: "布林带挤压爆发", desc: "布林带收窄（挤压）后价格突破上/下轨+RSI方向确认开仓，中轨止盈",
    params: [
      { key: "period", label: "布林周期", default: 20, min: 10, max: 50 },
      { key: "stddev", label: "标准差", default: 2, min: 1, max: 3 },
      { key: "squeezeRatio", label: "挤压阈值(越小越严格)", default: 0.85, min: 0.5, max: 0.99 },
    ],
    code: (p: Record<string, number>) => `
function onBar(klines, idx, pos, { closes }) {
  const per = ${p.period||20}, std = ${p.stddev||2}, sqRatio = ${p.squeezeRatio||0.85};
  if (closes.length < per + 20) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  function boll(arr, n, s) {
    const sl = arr.slice(-n), m = sl.reduce((a,b)=>a+b,0)/n;
    const sd = Math.sqrt(sl.reduce((sum,v)=>sum+(v-m)**2,0)/(n-1))*s;
    return { upper: m+sd, lower: m-sd, mid: m, bw: (sd*2)/(m||1) };
  }
  const cur = boll(closes, per, std);
  // 计算过去20根K线的平均布林带宽度（衡量"正常"波动水平）
  const prev20Bw = [];
  for (let i = 20; i > 0; i--) {
    if (closes.length - i < per) continue;
    const b = boll(closes.slice(0, closes.length - i), per, std);
    prev20Bw.push(b.bw);
  }
  if (prev20Bw.length === 0) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  const avgBw = prev20Bw.reduce((a,b)=>a+b,0)/prev20Bw.length;
  // 挤压状态：当前带宽 < 历史平均带宽 * squeezeRatio（带宽收窄到历史水平的sqRatio倍以下）
  const wasSqueezing = cur.bw < avgBw * sqRatio;
  const price = klines[idx].close;
  // RSI方向过滤
  let g=0,l2=0;
  const rsiLen = Math.min(14, closes.length - 1);
  for(let i=closes.length-rsiLen;i<closes.length;i++){const ch=closes[i]-closes[i-1];if(ch>0)g+=ch;else l2-=ch;}
  const rsi = 100-100/(1+(l2===0?100:g/l2));
  // 挤压后突破入场：带宽处于挤压状态 AND 价格突破上/下轨
  if (wasSqueezing && pos.side === 'flat') {
    if (price > cur.upper && rsi > 52) return { action: 'long', price, timestamp: klines[idx].timestamp };
    if (price < cur.lower && rsi < 48) return { action: 'short', price, timestamp: klines[idx].timestamp };
  }
  // 中轨止盈 / 反向轨道止损
  if (pos.side === 'long' && (price < cur.mid || price < cur.lower)) return { action: 'close', price, timestamp: klines[idx].timestamp };
  if (pos.side === 'short' && (price > cur.mid || price > cur.upper)) return { action: 'close', price, timestamp: klines[idx].timestamp };
  return { action: 'none', price, timestamp: klines[idx].timestamp };
}`,
  },
  {
    id: "vwap_momentum", name: "VWAP动量策略", desc: "价格相对VWAP位置+EMA动量过滤，机构资金跟踪策略",
    params: [
      { key: "emaPeriod", label: "EMA动量周期", default: 21, min: 5, max: 50 },
      { key: "vwapBias", label: "VWAP偏离阈值%", default: 0.3, min: 0.1, max: 1.5 },
    ],
    code: (p: Record<string, number>) => `
function onBar(klines, idx, pos, { closes, volumes }) {
  const emaP = ${p.emaPeriod||21}, vwapBias = ${p.vwapBias||0.3} / 100;
  if (idx < emaP + 5) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  // VWAP (rolling 100-bar session)
  const sessLen = Math.min(idx + 1, 100);
  let cumPV = 0, cumV = 0;
  for (let i = idx - sessLen + 1; i <= idx; i++) {
    const tp = (klines[i].high + klines[i].low + klines[i].close) / 3;
    cumPV += tp * klines[i].volume; cumV += klines[i].volume;
  }
  const vwap = cumV > 0 ? cumPV / cumV : klines[idx].close;
  // EMA of close (current and previous bar)
  const k2 = 2 / (emaP + 1);
  let ema = closes[0];
  for (let i = 1; i < closes.length; i++) ema = closes[i] * k2 + ema * (1 - k2);
  let prevEma = closes[0];
  for (let i = 1; i < closes.length - 1; i++) prevEma = closes[i] * k2 + prevEma * (1 - k2);
  const price = klines[idx].close;
  const aboveVwap = price > vwap * (1 + vwapBias);
  const belowVwap = price < vwap * (1 - vwapBias);
  const emaUp = ema > prevEma;
  const emaDown = ema < prevEma;
  if (aboveVwap && emaUp && pos.side === 'flat') return { action: 'long', price, timestamp: klines[idx].timestamp };
  if (belowVwap && emaDown && pos.side === 'flat') return { action: 'short', price, timestamp: klines[idx].timestamp };
  if (pos.side === 'long' && price < vwap) return { action: 'close', price, timestamp: klines[idx].timestamp };
  if (pos.side === 'short' && price > vwap) return { action: 'close', price, timestamp: klines[idx].timestamp };
  return { action: 'none', price, timestamp: klines[idx].timestamp };
}`,
  },
  {
    id: "shadow_candle", name: "影线捕手策略", desc: "上影线≥实体→做空，下影线≥实体→做多，N根K线后平仓",
    params: [
      { key: "shadowRatio", label: "影线/实体最小比", default: 1.0, min: 0.5, max: 3.0 },
      { key: "holdBars", label: "持仓根数", default: 3, min: 1, max: 20 },
      { key: "minBodyPct", label: "最小实体%", default: 0.1, min: 0.05, max: 0.5 },
    ],
    code: (p: Record<string, number>) => `
function onBar(klines, idx, pos, { closes }) {
  const ratio = ${p.shadowRatio||1.0}, holdBars = ${p.holdBars||3}, minBody = ${p.minBodyPct||0.1}/100;
  if (idx < 2) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  // Time-based close: force exit after holdBars candles
  const barsSince = (pos.side !== 'flat' && pos.entryIdx !== undefined) ? (idx - pos.entryIdx) : 0;
  if (pos.side !== 'flat' && barsSince >= holdBars) return { action: 'close', price: klines[idx].close, timestamp: klines[idx].timestamp };
  const prev = klines[idx - 1];
  const body = Math.abs(prev.close - prev.open);
  const total = prev.high - prev.low || 0.0001;
  const upSh = prev.high - Math.max(prev.open, prev.close);
  const dnSh = Math.min(prev.open, prev.close) - prev.low;
  // Skip doji / near-doji candles
  if (body / prev.close < minBody) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  if (pos.side === 'flat') {
    // Upper shadow >= ratio * body → bearish → short
    if (upSh >= body * ratio && upSh > dnSh) return { action: 'short', price: klines[idx].open, timestamp: klines[idx].timestamp };
    // Lower shadow >= ratio * body → bullish → long
    if (dnSh >= body * ratio && dnSh > upSh) return { action: 'long', price: klines[idx].open, timestamp: klines[idx].timestamp };
  }
  return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
}`,
  },
  {
    id: "ma_cross", name: "均线交叉策略", desc: "快慢均线交叉开平仓",
    params: [
      { key: "fastPeriod", label: "快线周期", default: 10, min: 2, max: 100 },
      { key: "slowPeriod", label: "慢线周期", default: 30, min: 5, max: 200 },
    ],
    code: (p: Record<string, number>) => `
function onBar(klines, idx, pos, { closes }) {
  if (closes.length < ${p.slowPeriod || 30}) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  const fast = closes.slice(-${p.fastPeriod || 10}).reduce((a,b)=>a+b,0)/${p.fastPeriod || 10};
  const slow = closes.slice(-${p.slowPeriod || 30}).reduce((a,b)=>a+b,0)/${p.slowPeriod || 30};
  const prevCloses = closes.slice(0, -1);
  const prevFast = prevCloses.slice(-${p.fastPeriod || 10}).reduce((a,b)=>a+b,0)/${p.fastPeriod || 10};
  const prevSlow = prevCloses.slice(-${p.slowPeriod || 30}).reduce((a,b)=>a+b,0)/${p.slowPeriod || 30};
  if (prevFast <= prevSlow && fast > slow && pos.side !== 'long') return { action: 'long', price: klines[idx].close, timestamp: klines[idx].timestamp };
  if (prevFast >= prevSlow && fast < slow && pos.side !== 'short') return { action: 'short', price: klines[idx].close, timestamp: klines[idx].timestamp };
  return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
}`,
  },
  {
    id: "rsi_reversal", name: "RSI超买超卖策略", desc: "RSI进入超买超卖区域时反转交易",
    params: [
      { key: "period", label: "RSI周期", default: 14, min: 2, max: 50 },
      { key: "overbought", label: "超买阈值", default: 70, min: 55, max: 95 },
      { key: "oversold", label: "超卖阈值", default: 30, min: 5, max: 45 },
    ],
    code: (p: Record<string, number>) => `
function onBar(klines, idx, pos, { closes }) {
  const period = ${p.period || 14};
  if (closes.length < period + 1) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  let gainSum = 0, lossSum = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const ch = closes[i] - closes[i-1];
    if (ch > 0) gainSum += ch; else lossSum -= ch;
  }
  const rs = lossSum === 0 ? 100 : gainSum / lossSum;
  const rsiVal = 100 - 100 / (1 + rs);
  if (rsiVal < ${p.oversold || 30} && pos.side !== 'long') return { action: 'long', price: klines[idx].close, timestamp: klines[idx].timestamp };
  if (rsiVal > ${p.overbought || 70} && pos.side !== 'short') return { action: 'short', price: klines[idx].close, timestamp: klines[idx].timestamp };
  return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
}`,
  },
  {
    id: "boll_break", name: "布林带均值回归策略", desc: "价格触及布林下轨做多（超卖反弹），触及上轨做空（超买回落），中轨止盈",
    params: [
      { key: "period", label: "布林周期", default: 20, min: 5, max: 100 },
      { key: "stddev", label: "标准差倍数", default: 2, min: 1, max: 4 },
    ],
    code: (p: Record<string, number>) => `
function onBar(klines, idx, pos, { closes }) {
  const period = ${p.period || 20};
  if (closes.length < period + 2) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  const slice = closes.slice(-period);
  const mid = slice.reduce((a,b)=>a+b,0)/period;
  const variance = slice.reduce((s,v)=>s+(v-mid)**2,0)/(period-1);
  const std = Math.sqrt(variance) * ${p.stddev || 2};
  const upper = mid + std, lower = mid - std;
  const price = klines[idx].close;
  const prevPrice = closes[closes.length - 2];
  // 均值回归：价格从外部刺穿下轨回升→做多；从外部刺穿上轨回落→做空
  if (prevPrice < lower && price >= lower && pos.side === 'flat') return { action: 'long', price, timestamp: klines[idx].timestamp };
  if (prevPrice > upper && price <= upper && pos.side === 'flat') return { action: 'short', price, timestamp: klines[idx].timestamp };
  // 中轨止盈
  if (pos.side === 'long' && price > mid) return { action: 'close', price, timestamp: klines[idx].timestamp };
  if (pos.side === 'short' && price < mid) return { action: 'close', price, timestamp: klines[idx].timestamp };
  // 极端突破止损（价格继续恶化）
  if (pos.side === 'long' && price < lower * 0.998) return { action: 'close', price, timestamp: klines[idx].timestamp };
  if (pos.side === 'short' && price > upper * 1.002) return { action: 'close', price, timestamp: klines[idx].timestamp };
  return { action: 'none', price, timestamp: klines[idx].timestamp };
}`,
  },
  {
    id: "macd_signal", name: "MACD金叉死叉策略", desc: "MACD线与信号线交叉时开平仓",
    params: [
      { key: "fast", label: "快线EMA", default: 12, min: 2, max: 50 },
      { key: "slow", label: "慢线EMA", default: 26, min: 5, max: 100 },
      { key: "signal", label: "信号线", default: 9, min: 2, max: 30 },
    ],
    code: (p: Record<string, number>) => `
function onBar(klines, idx, pos, { closes }) {
  const fast = ${p.fast || 12}, slow = ${p.slow || 26}, sig = ${p.signal || 9};
  if (closes.length < slow + sig) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  function emaArr(data, period) { const k=2/(period+1); const r=[data[0]]; for(let i=1;i<data.length;i++) r.push(data[i]*k+r[i-1]*(1-k)); return r; }
  const emaF = emaArr(closes, fast), emaS = emaArr(closes, slow);
  const macdLine = emaF.map((v,i)=>v-emaS[i]);
  const signalLine = emaArr(macdLine, sig);
  const cur = macdLine[macdLine.length-1] - signalLine[signalLine.length-1];
  const prev = macdLine[macdLine.length-2] - signalLine[signalLine.length-2];
  if (prev <= 0 && cur > 0 && pos.side !== 'long') return { action: 'long', price: klines[idx].close, timestamp: klines[idx].timestamp };
  if (prev >= 0 && cur < 0 && pos.side !== 'short') return { action: 'short', price: klines[idx].close, timestamp: klines[idx].timestamp };
  return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
}`,
  },
  {
    id: "dual_ma_vol", name: "量价共振策略", desc: "均线趋势+成交量放大确认",
    params: [
      { key: "maPeriod", label: "MA周期", default: 20, min: 5, max: 100 },
      { key: "volMult", label: "量能倍数", default: 1.5, min: 1.1, max: 3 },
    ],
    code: (p: Record<string, number>) => `
function onBar(klines, idx, pos, { closes, volumes }) {
  const period = ${p.maPeriod || 20};
  if (closes.length < period) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  const ma = closes.slice(-period).reduce((a,b)=>a+b,0)/period;
  const avgVol = volumes.slice(-period).reduce((a,b)=>a+b,0)/period;
  const curVol = volumes[volumes.length-1];
  const price = klines[idx].close;
  const prevPrice = closes[closes.length-2];
  if (price > ma && prevPrice <= ma && curVol > avgVol * ${p.volMult || 1.5} && pos.side !== 'long') return { action: 'long', price, timestamp: klines[idx].timestamp };
  if (price < ma && prevPrice >= ma && curVol > avgVol * ${p.volMult || 1.5} && pos.side !== 'short') return { action: 'short', price, timestamp: klines[idx].timestamp };
  return { action: 'none', price, timestamp: klines[idx].timestamp };
}`,
  },
  {
    id: "ema_pullback", name: "EMA回踩顺势策略", desc: "价格沿EMA趋势方向运行，回踩EMA时顺势入场，ATR动态止损+趋势反转止盈",
    params: [
      { key: "emaPeriod", label: "EMA周期", default: 21, min: 8, max: 55 },
      { key: "atrPeriod", label: "ATR周期", default: 14, min: 5, max: 30 },
      { key: "atrSlMult", label: "ATR止损倍数", default: 1.5, min: 0.5, max: 3 },
      { key: "trendLen", label: "趋势判断周期", default: 50, min: 20, max: 100 },
    ],
    code: (p: Record<string, number>) => `
function onBar(klines, idx, pos, { closes, highs, lows }) {
  const eP = ${p.emaPeriod||21}, aP = ${p.atrPeriod||14}, slMult = ${p.atrSlMult||1.5}, tLen = ${p.trendLen||50};
  if (idx < tLen + 5) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  // EMA
  const k2 = 2 / (eP + 1);
  let ema = closes[0];
  for (let i = 1; i < closes.length; i++) ema = closes[i] * k2 + ema * (1 - k2);
  // Trend direction: is EMA rising over tLen bars?
  const start = Math.max(0, closes.length - tLen);
  const emaStart = closes.slice(start, start + eP).reduce((a,b)=>a+b,0)/eP;
  const isUptrend = ema > emaStart * 1.002;
  const isDowntrend = ema < emaStart * 0.998;
  // ATR
  let atr = 0;
  for (let i = idx - aP + 1; i <= idx; i++) {
    atr += Math.max(klines[i].high - klines[i].low, Math.abs(klines[i].high - klines[i-1].close), Math.abs(klines[i].low - klines[i-1].close)) / aP;
  }
  const price = klines[idx].close;
  const prevPrice = closes[closes.length - 2];
  const low = klines[idx].low;
  const high = klines[idx].high;
  if (pos.side === 'flat') {
    // Pullback long: uptrend + price touched EMA from above and closed back above
    if (isUptrend && prevPrice <= ema && price > ema) return { action: 'long', price, timestamp: klines[idx].timestamp };
    // Pullback short: downtrend + price touched EMA from below and closed back below
    if (isDowntrend && prevPrice >= ema && price < ema) return { action: 'short', price, timestamp: klines[idx].timestamp };
  }
  // ATR-based stop loss
  if (pos.side === 'long' && price < pos.entryPrice - atr * slMult) return { action: 'close', price, timestamp: klines[idx].timestamp };
  if (pos.side === 'short' && price > pos.entryPrice + atr * slMult) return { action: 'close', price, timestamp: klines[idx].timestamp };
  // Trend reversal exit
  if (pos.side === 'long' && isDowntrend && price < ema) return { action: 'close', price, timestamp: klines[idx].timestamp };
  if (pos.side === 'short' && isUptrend && price > ema) return { action: 'close', price, timestamp: klines[idx].timestamp };
  return { action: 'none', price, timestamp: klines[idx].timestamp };
}`,
  },
  {
    id: "stoch_rsi_swing", name: "随机RSI波段策略", desc: "StochRSI超卖/超买区域反转入场，配合ATR止损+固定持仓根数止盈出场，高胜率短线策略",
    params: [
      { key: "rsiPeriod", label: "RSI周期", default: 14, min: 5, max: 30 },
      { key: "stochPeriod", label: "Stoch周期", default: 14, min: 5, max: 30 },
      { key: "oversold", label: "超卖阈值", default: 20, min: 5, max: 35 },
      { key: "overbought", label: "超买阈值", default: 80, min: 65, max: 95 },
      { key: "holdBars", label: "最大持仓根数", default: 8, min: 3, max: 30 },
      { key: "atrSlMult", label: "ATR止损倍数", default: 1.2, min: 0.5, max: 2.5 },
    ],
    code: (p: Record<string, number>) => `
function onBar(klines, idx, pos, { closes, highs, lows }) {
  const rP = ${p.rsiPeriod||14}, sP = ${p.stochPeriod||14}, os = ${p.oversold||20}, ob = ${p.overbought||80};
  const hB = ${p.holdBars||8}, slM = ${p.atrSlMult||1.2};
  const minLen = rP + sP + 5;
  if (closes.length < minLen) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  // Force time-based exit
  if (pos.side !== 'flat' && pos.entryIdx !== undefined && (idx - pos.entryIdx) >= hB) return { action: 'close', price: klines[idx].close, timestamp: klines[idx].timestamp };
  // ATR
  let atr = 0;
  for (let i = idx - 14 + 1; i <= idx; i++) {
    atr += Math.max(klines[i].high - klines[i].low, Math.abs(klines[i].high - klines[i-1].close), Math.abs(klines[i].low - klines[i-1].close)) / 14;
  }
  // ATR stop loss
  if (pos.side === 'long' && klines[idx].close < pos.entryPrice - atr * slM) return { action: 'close', price: klines[idx].close, timestamp: klines[idx].timestamp };
  if (pos.side === 'short' && klines[idx].close > pos.entryPrice + atr * slM) return { action: 'close', price: klines[idx].close, timestamp: klines[idx].timestamp };
  // RSI
  let g = 0, l = 0;
  const rsiSlice = closes.slice(-rP - 1);
  for (let i = 1; i < rsiSlice.length; i++) { const d = rsiSlice[i]-rsiSlice[i-1]; if(d>0)g+=d; else l-=d; }
  const rsi = 100 - 100 / (1 + (l===0?100:g/l));
  // Stochastic of RSI
  const rsiArr = [];
  for (let i = closes.length - sP - rP; i < closes.length - 1; i++) {
    let gg=0,ll=0;
    const s2 = closes.slice(i, i+rP+1);
    for(let j=1;j<s2.length;j++){const d=s2[j]-s2[j-1];if(d>0)gg+=d;else ll-=d;}
    rsiArr.push(100-100/(1+(ll===0?100:gg/ll)));
  }
  if(rsiArr.length < sP) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  const rsiWindow = rsiArr.slice(-sP);
  const rsiHigh = Math.max(...rsiWindow), rsiLow = Math.min(...rsiWindow);
  const stochRsi = rsiHigh === rsiLow ? 50 : ((rsi - rsiLow) / (rsiHigh - rsiLow)) * 100;
  const price = klines[idx].close;
  if (pos.side === 'flat') {
    if (stochRsi < os) return { action: 'long', price, timestamp: klines[idx].timestamp };
    if (stochRsi > ob) return { action: 'short', price, timestamp: klines[idx].timestamp };
  }
  return { action: 'none', price, timestamp: klines[idx].timestamp };
}`,
  },
  {
    id: "vol_breakout", name: "放量突破策略", desc: "价格突破N根K线最高/最低价，同时成交量放大，顺势入场，ATR追踪止损",
    params: [
      { key: "lookback", label: "突破周期(根)", default: 20, min: 5, max: 60 },
      { key: "volMult", label: "量能倍数要求", default: 1.8, min: 1.2, max: 4 },
      { key: "atrMult", label: "ATR追踪止损倍数", default: 2, min: 1, max: 4 },
    ],
    code: (p: Record<string, number>) => `
function onBar(klines, idx, pos, { closes, highs, lows, volumes }) {
  const lb = ${p.lookback||20}, vM = ${p.volMult||1.8}, aM = ${p.atrMult||2};
  if (idx < lb + 15) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  const prevHighs = highs.slice(-lb - 1, -1);
  const prevLows = lows.slice(-lb - 1, -1);
  const breakoutHigh = Math.max(...prevHighs);
  const breakoutLow = Math.min(...prevLows);
  const avgVol = volumes.slice(-lb - 1, -1).reduce((a,b)=>a+b,0)/lb;
  const curVol = volumes[volumes.length - 1];
  // ATR
  let atr = 0;
  for (let i = idx - 14 + 1; i <= idx; i++) {
    atr += Math.max(klines[i].high - klines[i].low, Math.abs(klines[i].high-klines[i-1].close), Math.abs(klines[i].low-klines[i-1].close)) / 14;
  }
  const price = klines[idx].close;
  // ATR trailing stop
  if (pos.side === 'long') {
    const stopPrice = pos.entryPrice - atr * aM;
    if (price < stopPrice) return { action: 'close', price, timestamp: klines[idx].timestamp };
  }
  if (pos.side === 'short') {
    const stopPrice = pos.entryPrice + atr * aM;
    if (price > stopPrice) return { action: 'close', price, timestamp: klines[idx].timestamp };
  }
  if (pos.side === 'flat') {
    if (price > breakoutHigh && curVol > avgVol * vM) return { action: 'long', price, timestamp: klines[idx].timestamp };
    if (price < breakoutLow && curVol > avgVol * vM) return { action: 'short', price, timestamp: klines[idx].timestamp };
  }
  return { action: 'none', price, timestamp: klines[idx].timestamp };
}`,
  },
  {
    id: "three_bar_momentum", name: "三连K动量策略", desc: "连续3根同向阳/阴线+均线过滤入场，ATR止损，短线强动量捕捉",
    params: [
      { key: "maPeriod", label: "趋势过滤MA周期", default: 50, min: 10, max: 200 },
      { key: "atrMult", label: "ATR止损倍数", default: 1.5, min: 0.5, max: 3 },
      { key: "holdBars", label: "最大持仓根数", default: 5, min: 2, max: 20 },
    ],
    code: (p: Record<string, number>) => `
function onBar(klines, idx, pos, { closes, highs, lows }) {
  const maP = ${p.maPeriod||50}, aM = ${p.atrMult||1.5}, hB = ${p.holdBars||5};
  if (idx < maP + 5) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  // Time-based exit
  if (pos.side !== 'flat' && pos.entryIdx !== undefined && (idx - pos.entryIdx) >= hB) return { action: 'close', price: klines[idx].close, timestamp: klines[idx].timestamp };
  // ATR
  let atr = 0;
  for (let i = idx - 14 + 1; i <= idx; i++) {
    atr += Math.max(klines[i].high - klines[i].low, Math.abs(klines[i].high-klines[i-1].close), Math.abs(klines[i].low-klines[i-1].close)) / 14;
  }
  // ATR stop
  if (pos.side === 'long' && klines[idx].close < pos.entryPrice - atr * aM) return { action: 'close', price: klines[idx].close, timestamp: klines[idx].timestamp };
  if (pos.side === 'short' && klines[idx].close > pos.entryPrice + atr * aM) return { action: 'close', price: klines[idx].close, timestamp: klines[idx].timestamp };
  // MA trend filter
  const ma = closes.slice(-maP).reduce((a,b)=>a+b,0)/maP;
  // Check 3 consecutive bullish bars (close > open each) before current
  const b1 = klines[idx-1], b2 = klines[idx-2], b3 = klines[idx-3];
  const threeBull = b1.close > b1.open && b2.close > b2.open && b3.close > b3.open;
  const threeBear = b1.close < b1.open && b2.close < b2.open && b3.close < b3.open;
  const price = klines[idx].close;
  if (pos.side === 'flat') {
    // 3 consecutive bull bars + price above MA = long momentum
    if (threeBull && price > ma) return { action: 'long', price, timestamp: klines[idx].timestamp };
    // 3 consecutive bear bars + price below MA = short momentum
    if (threeBear && price < ma) return { action: 'short', price, timestamp: klines[idx].timestamp };
  }
  return { action: 'none', price, timestamp: klines[idx].timestamp };
}`,
  },
];

// Map external strategy name/desc/tags to the closest builtin template
function mapToBuiltinTemplate(name: string, desc: string, tags?: string[]) {
  const text = `${name} ${desc} ${(tags || []).join(' ')}`.toLowerCase();
  if (text.includes('supertrend') || text.includes('super trend')) return BUILTIN_STRATEGIES.find(s => s.id === 'supertrend_rsi')!;
  if (text.includes('海龟') || text.includes('turtle') || text.includes('唐奇安') || text.includes('突破') && text.includes('通道')) return BUILTIN_STRATEGIES.find(s => s.id === 'turtle_breakout')!;
  if (text.includes('vwap') || text.includes('机构')) return BUILTIN_STRATEGIES.find(s => s.id === 'vwap_momentum')!;
  if (text.includes('影线') || text.includes('shadow') || text.includes('wick')) return BUILTIN_STRATEGIES.find(s => s.id === 'shadow_candle')!;
    if (text.includes('随机rsi') || text.includes('stochrsi') || text.includes('stoch') || text.includes('波段')) return BUILTIN_STRATEGIES.find(s => s.id === 'stoch_rsi_swing')!;
    if (text.includes('rsi') || text.includes('超买') || text.includes('超卖') || text.includes('反弹')) return BUILTIN_STRATEGIES.find(s => s.id === 'rsi_reversal')!;
    if (text.includes('macd') || text.includes('金叉') || text.includes('死叉')) return BUILTIN_STRATEGIES.find(s => s.id === 'macd_signal')!;
    if (text.includes('布林') || text.includes('boll') || text.includes('均值回归') || text.includes('网格') || text.includes('挤压')) return BUILTIN_STRATEGIES.find(s => s.id === 'boll_bb_reversal')!;
    if (text.includes('放量') || text.includes('量价') || text.includes('成交量') || text.includes('vol') || text.includes('量能')) return BUILTIN_STRATEGIES.find(s => s.id === 'vol_breakout')!;
    if (text.includes('三连') || text.includes('动量') || text.includes('三白兵') || text.includes('三黑鸦')) return BUILTIN_STRATEGIES.find(s => s.id === 'three_bar_momentum')!;
    if (text.includes('回踩') || text.includes('ema') || text.includes('顺势') || text.includes('趋势跟踪') || text.includes('均线')) return BUILTIN_STRATEGIES.find(s => s.id === 'ema_pullback')!;
    return BUILTIN_STRATEGIES.find(s => s.id === 'ema_pullback')!; // Default: EMA Pullback (most reliable)
}

// Build backtest-compatible strategy from DB strategy's rules array
function buildFromDbRules(dbStrat: DbStrategy) {
  const rules = (dbStrat.rules || []) as { indicatorId?: string; condition?: string; value?: string; action?: string; params?: Record<string, number> }[];
  if (!rules.length) return null;

  // Collect all unique indicators used in rules
  const usedIndicators = rules.filter(r => r.indicatorId).map(r => {
    const ind = INDICATORS.find(i => i.id === r.indicatorId);
    return { rule: r, indicator: ind };
  }).filter(r => r.indicator);

  if (!usedIndicators.length) return null;

  // Build params list from indicator params in rules
  const params: { key: string; label: string; default: number; min: number; max: number }[] = [];
  const seenKeys = new Set<string>();

  usedIndicators.forEach(({ rule, indicator }) => {
    if (!indicator) return;
    indicator.params.forEach(p => {
      const k = `${rule.indicatorId}_${p.key}`;
      if (seenKeys.has(k)) return;
      seenKeys.add(k);
      const val = rule.params?.[p.key] ?? p.default;
      params.push({ key: k, label: `${indicator.name} ${p.label}`, default: val, min: p.min, max: p.max });
    });
  });

  // Also add stop_loss / take_profit as params
  if (dbStrat.stop_loss) params.push({ key: 'stop_loss', label: '止损 (%)', default: dbStrat.stop_loss, min: 0.5, max: 20 });
  if (dbStrat.take_profit) params.push({ key: 'take_profit', label: '止盈 (%)', default: dbStrat.take_profit, min: 1, max: 50 });

  // Build code generator
  const code = (p: Record<string, number>) => {
    // Build individual signal checks based on rules
    const checks = usedIndicators.map(({ rule, indicator }) => {
      if (!indicator) return '';
      const id = rule.indicatorId!;
      const cond = rule.condition || '上穿';
      const action = (rule.action || '').includes('多') || (rule.action || '').includes('买') ? 'long' : (rule.action || '').includes('空') || (rule.action || '').includes('卖') ? 'short' : 'close';

      // RSI-type
      if (id === 'rsi' || id === 'stochrsi' || id === 'mfi' || id === 'willr' || id === 'cci') {
        const period = p[`${id}_period`] || 14;
        const ob = p[`${id}_overbought`] || 70;
        const os = p[`${id}_oversold`] || 30;
        return `
    // ${indicator.name}: ${cond}
    if (closes.length >= ${period} + 1) {
      let g=0,l=0; for(let i=closes.length-${period};i<closes.length;i++){const ch=closes[i]-closes[i-1];if(ch>0)g+=ch;else l-=ch;}
      const rsiV=100-100/(1+(l===0?100:g/l));
      if(rsiV<${os}&&pos.side!=='long') return{action:'${action}',price:klines[idx].close,timestamp:klines[idx].timestamp};
      if(rsiV>${ob}&&pos.side!=='short') return{action:'${action === 'long' ? 'short' : 'long'}',price:klines[idx].close,timestamp:klines[idx].timestamp};
    }`;
      }

      // MACD-type
      if (id === 'macd') {
        const fast = p[`${id}_fast`] || 12, slow = p[`${id}_slow`] || 26, sig = p[`${id}_signal`] || 9;
        return `
    // ${indicator.name}: ${cond}
    if(closes.length>=${slow}+${sig}){
      function emaA(d,p){const k=2/(p+1);const r=[d[0]];for(let i=1;i<d.length;i++)r.push(d[i]*k+r[i-1]*(1-k));return r;}
      const eF=emaA(closes,${fast}),eS=emaA(closes,${slow}),ml=eF.map((v,i)=>v-eS[i]),sl2=emaA(ml,${sig});
      const cur=ml[ml.length-1]-sl2[sl2.length-1],prev=ml[ml.length-2]-sl2[sl2.length-2];
      if(prev<=0&&cur>0&&pos.side!=='long') return{action:'long',price:klines[idx].close,timestamp:klines[idx].timestamp};
      if(prev>=0&&cur<0&&pos.side!=='short') return{action:'short',price:klines[idx].close,timestamp:klines[idx].timestamp};
    }`;
      }

      // Bollinger-type
      if (id === 'boll') {
        const period = p[`${id}_period`] || 20, std = p[`${id}_stddev`] || 2;
        return `
    // ${indicator.name}: ${cond}
    if(closes.length>=${period}){
      const sl=closes.slice(-${period}),mid=sl.reduce((a,b)=>a+b,0)/${period};
      const vr=sl.reduce((s,v)=>s+(v-mid)**2,0)/(${period}-1),sd=Math.sqrt(vr)*${std};
      const up=mid+sd,lo=mid-sd,pr=klines[idx].close;
      if(pr>up&&pos.side!=='long') return{action:'long',price:pr,timestamp:klines[idx].timestamp};
      if(pr<lo&&pos.side!=='short') return{action:'short',price:pr,timestamp:klines[idx].timestamp};
      if(pos.side==='long'&&pr<mid) return{action:'close',price:pr,timestamp:klines[idx].timestamp};
      if(pos.side==='short'&&pr>mid) return{action:'close',price:pr,timestamp:klines[idx].timestamp};
    }`;
      }

      // KDJ-type
      if (id === 'kdj') {
        const period = p[`${id}_period`] || 9;
        return `
    // ${indicator.name}: ${cond}
    if(closes.length>=${period}){
      const hi=Math.max(...closes.slice(-${period}).map((_,i)=>klines[idx-${period}+1+i]?.high||0));
      const lo=Math.min(...closes.slice(-${period}).map((_,i)=>klines[idx-${period}+1+i]?.low||Infinity));
      const rsv=(klines[idx].close-lo)/(hi-lo||1)*100;
      if(rsv<20&&pos.side!=='long') return{action:'long',price:klines[idx].close,timestamp:klines[idx].timestamp};
      if(rsv>80&&pos.side!=='short') return{action:'short',price:klines[idx].close,timestamp:klines[idx].timestamp};
    }`;
      }

      // Default: MA-based logic
      const period = p[`${id}_period`] || 20;
      return `
    // ${indicator.name}: ${cond}
    if(closes.length>=${period}){
      const maVal=closes.slice(-${period}).reduce((a,b)=>a+b,0)/${period};
      const pr=klines[idx].close;
      const prevPr=closes[closes.length-2];
      if(prevPr<=maVal&&pr>maVal&&pos.side!=='long') return{action:'long',price:pr,timestamp:klines[idx].timestamp};
      if(prevPr>=maVal&&pr<maVal&&pos.side!=='short') return{action:'short',price:pr,timestamp:klines[idx].timestamp};
    }`;
    }).join('\n');

    return `
function onBar(klines, idx, pos, { closes, highs, lows, volumes }) {
  if (idx < 2) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  ${checks}
  return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
}`;
  };

  return { params, code };
}

const BT_TIMEFRAMES: Record<string, string> = { "1分钟": "1m", "5分钟": "5m", "15分钟": "15m", "30分钟": "30m", "1小时": "1h", "4小时": "4h", "1天": "1d" };
const BT_PERIODS: Record<string, number> = { "1周": 7, "2周": 14, "1个月": 30, "3个月": 90, "6个月": 180, "1年": 365 };

/**
 * Extract metadata from Python strategy code for auto-populating replay config
 */
function extractPythonStrategyMeta(pyCode: string): { maxHoldBars: number; stopLoss: number; takeProfit: number } {
  let slPct = 2, tpPct = 5, maxHoldBars = 0;
  const slMatch = pyCode.match(/stop_loss_pct\s*=\s*([\d.]+)/);
  const tpMatch = pyCode.match(/take_profit_pct\s*=\s*([\d.]+)/);
  if (slMatch) slPct = parseFloat(slMatch[1]);
  if (tpMatch) tpPct = parseFloat(tpMatch[1]);
  const holdPatterns = [
    /(?:max_hold_count|max_hold_bars|max_hold|hold_bars|hold_count|n_bars|n_hold|max_bars|hold_n|持仓.*?根)\s*=\s*(\d+)/i,
    /(?:hold_count|bar_count|bars_held|持仓根数|持仓K线|barsSinceEntry|持仓数)\s*>=\s*(\d+)/i,
    /(?:hold_count|bar_count|bars_held|barsSinceEntry)\s*>\s*(\d+)/i,
    /第\s*(\d+)\s*根.*?[K线|平仓|收盘]/,
    /开仓后.*?(\d+).*?根/,
    /\bN\s*=\s*(\d+)\b/,
    /\bn\s*=\s*(\d+)\b/,
  ];
  for (const pat of holdPatterns) {
    const m = pyCode.match(pat);
    if (m) { maxHoldBars = parseInt(m[1]); break; }
  }
  return { maxHoldBars, stopLoss: slPct, takeProfit: tpPct };
}

/**
 * Convert Python strategy code (def initialize / def handle_data) to a JS onBar function
 * that the backtest engine can execute via new Function().
 * This parses the Python code to extract indicator logic and trading signals,
 * then generates equivalent JavaScript.
 */
function pythonCodeToJsBacktest(pyCode: string): string {
    // Extract stop_loss / take_profit / max_hold from initialize
    let slPct = 2, tpPct = 5, maxHoldBars = 0;
    const slMatch = pyCode.match(/stop_loss_pct\s*=\s*([\d.]+)/);
    const tpMatch = pyCode.match(/take_profit_pct\s*=\s*([\d.]+)/);
    if (slMatch) slPct = parseFloat(slMatch[1]);
    if (tpMatch) tpPct = parseFloat(tpMatch[1]);
      // Extract max hold bars - try multiple patterns, take the first match
      // Pattern 1: explicit variable assignment  max_hold_count = 3 / max_hold_bars = 3 / N = 3 (near "hold" context)
        const holdPatterns = [
          /(?:max_hold_count|max_hold_bars|max_hold|hold_bars|hold_count|n_bars|n_hold|max_bars|hold_n|exit_bar_count|持仓.*?根)\s*=\s*(\d+)/i,
          /(?:hold_count|bar_count|bars_held|持仓根数|持仓K线|barsSinceEntry|持仓数)\s*>=\s*(\d+)/i,
          /(?:hold_count|bar_count|bars_held|barsSinceEntry)\s*>\s*(\d+)/i,
          // "开仓后第N根" / "第N根K线平仓"
          /第\s*(\d+)\s*根.*?[K线|平仓|收盘]/,
          /开仓后.*?(\d+).*?根/,
          // bars_held >= N-1  (corrected AI-generated code)
          /bars_held\s*>=\s*(\d+)/,
          // N = 3 standalone when the code also mentions "hold" or "平仓" nearby
          /\bN\s*=\s*(\d+)\b/,
          /\bn\s*=\s*(\d+)\b/,
        ];
        for (const pat of holdPatterns) {
          const m = pyCode.match(pat);
          if (m) {
            const parsed = parseInt(m[1]);
            // bars_held >= N means "after N more bars" → holdBars = N + 1 (entry counts as bar 1)
            // But we generate barsSinceEntry >= holdBars - 1, so if matched "bars_held >= 2", holdBars = 3
            maxHoldBars = /bars_held\s*>=/.test(pat.source) ? parsed + 1 : parsed;
            break;
          }
        }

  // Detect which indicators are used
  const usesRSI = /\.rsi\s*\(|rsi_value|rsi\s*[<>=]/i.test(pyCode);
  const usesMACD = /\.macd\s*\(|macd_line|macd|signal_line/i.test(pyCode);
  const usesBoll = /\.boll\s*\(|bollinger|upper_band|lower_band|middle_band/i.test(pyCode);
  const usesMA = /\.sma\s*\(|\.ema\s*\(|ma_short|ma_long|ma_fast|ma_slow|short_ma|long_ma|fast_ma|slow_ma|sma|ema/i.test(pyCode);
  const usesKDJ = /\.kdj\s*\(|kdj|rsv/i.test(pyCode);
  const usesVolume = /volume|成交量|vol_ma|avg_vol/i.test(pyCode);

  // Detect K-line pattern functions
  const usesHammer = /is_hammer|锤子/i.test(pyCode);
  const usesShootingStar = /is_shooting_star|射击之星/i.test(pyCode);
  const usesEngulfBull = /is_bullish_engulfing|看涨吞没/i.test(pyCode);
  const usesEngulfBear = /is_bearish_engulfing|看跌吞没/i.test(pyCode);
  const usesMorningStar = /is_morning_star|晨星/i.test(pyCode);
  const usesEveningStar = /is_evening_star|暮星/i.test(pyCode);
  const usesDoji = /is_doji|十字星/i.test(pyCode);
  const usesUpperShadow = /is_upper_shadow|上影线|upper_shadow|upper_wick/i.test(pyCode);
  const usesLowerShadow = /is_lower_shadow|下影线|lower_shadow|lower_wick/i.test(pyCode);

  // 解析用户的影线策略方向：
  // 模式A（标准）：upper_shadow > body 或 upper_shadow/body > 1 → 上影线长 → 做空
  //   Python代码里通常是：is_upper_shadow 函数内判断 upper_shadow/body > 1，然后在handle_data里 order_short
  // 模式B（反向）：body > upper_shadow 或 body/upper_shadow > 1 → 实体大于上影线 → 做多
  //   Python代码里通常写：body / upper_shadow > 1 → order_long
  // 检测模式B：代码里有 body.*upper_shadow.*>.*1 或 body.*>.*upper_shadow 且附近有做多信号
  // 注意：如果是标准AI生成代码（is_upper_shadow函数+order_short），走模式A
  // 如果用户手改成 body/upper_shadow > 1 + order_long，走模式B
  const upperShadowLongMode = (
    /body\s*\/\s*(?:upper_shadow|上影线|upShadow)\s*>\s*1/i.test(pyCode) ||
    /body\s*>\s*(?:upper_shadow|上影线|upper_wick|upShadow)/i.test(pyCode)
  );
  const lowerShadowShortMode = (
    /body\s*\/\s*(?:lower_shadow|下影线|dnShadow)\s*<\s*1/i.test(pyCode) ||
    /(?:lower_shadow|下影线|lower_wick|dnShadow)\s*>\s*body/i.test(pyCode) ||
    /body\s*\/\s*(?:lower_shadow|下影线|dnShadow)\s*>\s*1.*order_short/is.test(pyCode)
  );

  // Extract RSI period
  let rsiPeriod = 14;
  const rsiPMatch = pyCode.match(/rsi\s*\(\s*(\d+)/);
  if (rsiPMatch) rsiPeriod = parseInt(rsiPMatch[1]);
  // Extract RSI thresholds
  let rsiOB = 70, rsiOS = 30;
  const rsiObMatch = pyCode.match(/rsi.*[>]\s*(\d+)/);
  const rsiOsMatch = pyCode.match(/rsi.*[<]\s*(\d+)/);
  if (rsiObMatch) rsiOB = parseInt(rsiObMatch[1]);
  if (rsiOsMatch) rsiOS = parseInt(rsiOsMatch[1]);

  // Extract MA periods
  let maShort = 5, maLong = 20;
  const maShortMatch = pyCode.match(/(?:ma_short|short_ma|fast_ma|ma_fast|sma|ema)\s*.*?(\d+)/i);
  const maLongMatch = pyCode.match(/(?:ma_long|long_ma|slow_ma|ma_slow)\s*.*?(\d+)/i);
  if (maShortMatch) maShort = parseInt(maShortMatch[1]);
  if (maLongMatch) maLong = parseInt(maLongMatch[1]);

  // Extract MACD params
  let macdFast = 12, macdSlow = 26, macdSignal = 9;
  const macdMatch = pyCode.match(/macd\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (macdMatch) { macdFast = parseInt(macdMatch[1]); macdSlow = parseInt(macdMatch[2]); macdSignal = parseInt(macdMatch[3]); }

  // Extract Bollinger params
  let bollPeriod = 20, bollStd = 2;
  const bollMatch = pyCode.match(/boll\s*\(\s*(\d+)\s*(?:,\s*([\d.]+))?/);
  if (bollMatch) { bollPeriod = parseInt(bollMatch[1]); if (bollMatch[2]) bollStd = parseFloat(bollMatch[2]); }

  // Build JS onBar function
  const parts: string[] = [];
  parts.push(`function onBar(klines, idx, pos, { closes, highs, lows, volumes, current }) {`);
  parts.push(`  if (idx < 30) return { action: 'none', price: current.close, timestamp: current.timestamp };`);
  parts.push(`  const price = current.close;`);
  parts.push(`  const ts = current.timestamp;`);
  // 暴露 barsSinceEntry：从入场到当前已经过了几根K线（持仓中时有意义）
  // 用法示例：if (barsSinceEntry >= 3) return { action: 'close', ... }  // 第3根K线平仓
  parts.push(`  // barsSinceEntry: 入场后经过的K线数（flat时为0），可直接用来判断"第几根K线平仓"`);
  parts.push(`  const barsSinceEntry = (pos.side !== 'flat' && pos.entryIdx !== undefined) ? (idx - pos.entryIdx) : 0;`);
  parts.push('');

    // Max hold bars (close position after N bars regardless of signal)
    // barsSinceEntry 计数：入场K线=0, 下一根=1, ...
    // 用户说"持仓N根K线"意思是：入场K线算第1根，持仓N根后平仓
    // 即 barsSinceEntry >= N-1 时在第N根K线平仓（因为入场那根是第1根，barsSinceEntry=0）
    // 例：持仓3根 → barsSinceEntry >= 2（入场K线=1，+1=2，+2=3→平仓）
    if (maxHoldBars > 0) {
      const closeAt = maxHoldBars - 1; // barsSinceEntry阈值
      parts.push(`  // Max hold bars: 持仓 ${maxHoldBars} 根K线后平仓（入场K线算第1根）`);
      parts.push(`  if (pos.side !== 'flat' && barsSinceEntry >= ${closeAt}) {`);
      parts.push(`    return { action: 'close', price: current.close, timestamp: ts };`);
      parts.push(`  }`);
      parts.push('');
    }

  // Stop loss / take profit
  parts.push(`  // Stop loss / Take profit`);
  parts.push(`  if (pos.side === 'long') {`);
  parts.push(`    const pnlPct = (price - pos.entryPrice) / pos.entryPrice * 100;`);
  parts.push(`    if (pnlPct <= -${slPct}) return { action: 'close', price, timestamp: ts };`);
  parts.push(`    if (pnlPct >= ${tpPct}) return { action: 'close', price, timestamp: ts };`);
  parts.push(`  } else if (pos.side === 'short') {`);
  parts.push(`    const pnlPct = (pos.entryPrice - price) / pos.entryPrice * 100;`);
  parts.push(`    if (pnlPct <= -${slPct}) return { action: 'close', price, timestamp: ts };`);
  parts.push(`    if (pnlPct >= ${tpPct}) return { action: 'close', price, timestamp: ts };`);
  parts.push(`  }`);
  parts.push('');

  // K-line pattern helpers (inline)
  const isKlinePattern = usesHammer || usesShootingStar || usesEngulfBull || usesEngulfBear ||
    usesMorningStar || usesEveningStar || usesDoji || usesUpperShadow || usesLowerShadow;

  if (isKlinePattern) {
      // 影子策略正确逻辑：用【前一根已收盘K线】判断形态，当前K线开盘价入场
      // prev = 前一根已完成K线（信号K线），current = 当前K线（入场K线，用开盘价）
      parts.push(`  if (idx < 1) return { action: 'none', price: current.open, timestamp: ts };`);
      parts.push(`  const prev = klines[idx - 1]; // 前一根已完成K线，用于判断形态`);
      parts.push(`  const entryPx = current.open; // 当前K线开盘价入场`);
      parts.push(`  const o = prev.open, c = prev.close, h = prev.high, l = prev.low;`);
      parts.push(`  const body = Math.abs(c - o) || 0.0001; // 实体长度（防止除0）`);
      parts.push(`  const total = h - l || 0.0001;`);
      parts.push(`  const upSh = h - Math.max(o, c);   // 上影线长度`);
      parts.push(`  const dnSh = Math.min(o, c) - l;   // 下影线长度`);
      parts.push('');

      // 影线条件生成（支持两种模式）
      if (usesUpperShadow) {
        if (upperShadowLongMode) {
          // 模式B：实体/上影线 > 1 → 实体大于上影线 → 做多（K线上涨动能强）
          parts.push(`  // 上影线策略（模式B）: 实体 > 上影线 → 做多信号`);
          parts.push(`  const upperShadowBull = total > 0.0001 && upSh > 0.0001 && body > upSh;`);
          // 实体/上影线 < 1 → 上影线大于实体 → 做空
          parts.push(`  const upperShadowBear = total > 0.0001 && upSh > 0.0001 && upSh > body;`);
        } else {
          // 模式A（标准）：上影线 > 实体 → 看跌做空信号（只需上影线大于实体即可，不限下影线）
          parts.push(`  // 上影线策略（标准）: 上影线 > 实体 → 看跌做空信号`);
          parts.push(`  const upperShadow = total > 0.0001 && upSh > 0.0001 && upSh > body;`);
        }
      }
      if (usesLowerShadow) {
        if (lowerShadowShortMode) {
          // 模式B：下影线 > 实体 → 做空
          parts.push(`  // 下影线策略（模式B）: 下影线 > 实体 → 做空信号`);
          parts.push(`  const lowerShadowBear = total > 0.0001 && dnSh > 0.0001 && dnSh > body;`);
          parts.push(`  const lowerShadowBull = total > 0.0001 && dnSh > 0.0001 && body > dnSh;`);
        } else {
          // 模式A（标准）：下影线 > 实体 → 看涨做多信号（只需下影线大于实体即可）
          parts.push(`  // 下影线策略（标准）: 下影线 > 实体 → 看涨做多信号`);
          parts.push(`  const lowerShadow = total > 0.0001 && dnSh > 0.0001 && dnSh > body;`);
        }
      }
      if (usesHammer) parts.push(`  const hammer = total > 0.0001 && dnSh > body * 1.5 && upSh < body * 0.5;`);
      if (usesShootingStar) parts.push(`  const shootingStar = total > 0.0001 && upSh > body * 1.5 && dnSh < body * 0.5;`);
      if (usesDoji) parts.push(`  const doji = total > 0.0001 && body / total < 0.05;`);
      if (usesEngulfBull) parts.push(`  const prevK = idx>1?klines[idx-2]:prev; const engulfBull = idx>1 && prevK.close < prevK.open && prev.close > prev.open && prev.close > prevK.open && prev.open < prevK.close;`);
      if (usesEngulfBear) parts.push(`  const prevK2 = idx>1?klines[idx-2]:prev; const engulfBear = idx>1 && prevK2.close > prevK2.open && prev.close < prev.open && prev.open > prevK2.close && prev.close < prevK2.open;`);
      if (usesMorningStar) parts.push(`  const ms2=idx>2?klines[idx-3]:prev,ms1=idx>1?klines[idx-2]:prev; const morningStar=idx>2&&(ms2.close<ms2.open)&&(Math.abs(ms1.close-ms1.open)<Math.abs(ms2.close-ms2.open)*0.3)&&(prev.close>prev.open)&&(prev.close>(ms2.open+ms2.close)/2);`);
      if (usesEveningStar) parts.push(`  const es2=idx>2?klines[idx-3]:prev,es1=idx>1?klines[idx-2]:prev; const eveningStar=idx>2&&(es2.close>es2.open)&&(Math.abs(es1.close-es1.open)<Math.abs(es2.close-es2.open)*0.3)&&(prev.close<prev.open)&&(prev.close<(es2.open+es2.close)/2);`);
      parts.push('');

      // 入场条件：根据检测到的模式决定多空方向
      const longConds: string[] = [];
      const shortConds: string[] = [];

      if (usesUpperShadow) {
        if (upperShadowLongMode) {
          longConds.push('upperShadowBull');   // 实体>上影线 → 做多
          shortConds.push('upperShadowBear');  // 上影线>实体 → 做空
        } else {
          shortConds.push('upperShadow');      // 标准：上影线显著 → 做空
        }
      }
      if (usesLowerShadow) {
        if (lowerShadowShortMode) {
          shortConds.push('lowerShadowBear');  // 下影线>实体 → 做空
          longConds.push('lowerShadowBull');   // 实体>下影线 → 做多
        } else {
          longConds.push('lowerShadow');       // 标准：下影线显著 → 做多
        }
      }
      if (usesHammer) longConds.push('hammer');
      if (usesMorningStar) longConds.push('morningStar');
      if (usesEngulfBull) longConds.push('engulfBull');
      if (usesShootingStar) shortConds.push('shootingStar');
      if (usesEveningStar) shortConds.push('eveningStar');
      if (usesEngulfBear) shortConds.push('engulfBear');
      if (usesDoji) { longConds.push('doji'); shortConds.push('doji'); }

      if (longConds.length > 0) {
        parts.push(`  if ((${longConds.join(' || ')}) && pos.side === 'flat') return { action: 'long', price: entryPx, timestamp: ts };`);
      }
      if (shortConds.length > 0) {
        parts.push(`  if ((${shortConds.join(' || ')}) && pos.side === 'flat') return { action: 'short', price: entryPx, timestamp: ts };`);
      }
      parts.push('');
    }

  // Indicator-based signals
  if (usesRSI) {
    parts.push(`  // RSI`);
    parts.push(`  if (closes.length >= ${rsiPeriod + 1}) {`);
    parts.push(`    let g=0,lo2=0; for(let i=closes.length-${rsiPeriod};i<closes.length;i++){const ch=closes[i]-closes[i-1];if(ch>0)g+=ch;else lo2-=ch;}`);
    parts.push(`    const rsiV = 100 - 100/(1+(lo2===0?100:g/lo2));`);
    parts.push(`    if (rsiV < ${rsiOS} && pos.side !== 'long') return { action: 'long', price, timestamp: ts };`);
    parts.push(`    if (rsiV > ${rsiOB} && pos.side !== 'short') return { action: 'short', price, timestamp: ts };`);
    parts.push(`  }`);
    parts.push('');
  }

  if (usesMACD) {
    parts.push(`  // MACD`);
    parts.push(`  if (closes.length >= ${macdSlow + macdSignal}) {`);
    parts.push(`    function emaA(d,p){const k=2/(p+1);const r=[d[0]];for(let i=1;i<d.length;i++)r.push(d[i]*k+r[i-1]*(1-k));return r;}`);
    parts.push(`    const eF=emaA(closes,${macdFast}),eS=emaA(closes,${macdSlow}),ml=eF.map((v,i)=>v-eS[i]),sl=emaA(ml,${macdSignal});`);
    parts.push(`    const cur=ml[ml.length-1]-sl[sl.length-1],prev=ml[ml.length-2]-sl[sl.length-2];`);
    parts.push(`    if(prev<=0&&cur>0&&pos.side!=='long') return{action:'long',price,timestamp:ts};`);
    parts.push(`    if(prev>=0&&cur<0&&pos.side!=='short') return{action:'short',price,timestamp:ts};`);
    parts.push(`  }`);
    parts.push('');
  }

  if (usesBoll) {
    parts.push(`  // Bollinger Bands`);
    parts.push(`  if (closes.length >= ${bollPeriod}) {`);
    parts.push(`    const sl=closes.slice(-${bollPeriod}),mid=sl.reduce((a,b)=>a+b,0)/${bollPeriod};`);
    parts.push(`    const vr=sl.reduce((s,v)=>s+(v-mid)**2,0)/(${bollPeriod}-1),sd=Math.sqrt(vr)*${bollStd};`);
    parts.push(`    const up=mid+sd,lo3=mid-sd;`);
      parts.push(`    if(price<lo3&&pos.side!=='long') return{action:'long',price,timestamp:ts};`);
      parts.push(`    if(price>up&&pos.side!=='short') return{action:'short',price,timestamp:ts};`);
    parts.push(`    if(pos.side==='long'&&price>mid) return{action:'close',price,timestamp:ts};`);
    parts.push(`    if(pos.side==='short'&&price<mid) return{action:'close',price,timestamp:ts};`);
    parts.push(`  }`);
    parts.push('');
  }

  if (usesMA && !usesMACD && !usesBoll) {
    parts.push(`  // Moving Averages`);
    parts.push(`  if (closes.length >= ${maLong}) {`);
    parts.push(`    const maS=closes.slice(-${maShort}).reduce((a,b)=>a+b,0)/${maShort};`);
    parts.push(`    const maL=closes.slice(-${maLong}).reduce((a,b)=>a+b,0)/${maLong};`);
    parts.push(`    const prev2=closes.slice(-${maShort}-1,closes.length-1);`);
    parts.push(`    const prevS=prev2.reduce((a,b)=>a+b,0)/${maShort};`);
    parts.push(`    if(prevS<=maL&&maS>maL&&pos.side!=='long') return{action:'long',price,timestamp:ts};`);
    parts.push(`    if(prevS>=maL&&maS<maL&&pos.side!=='short') return{action:'short',price,timestamp:ts};`);
    parts.push(`  }`);
    parts.push('');
  }

  if (usesKDJ) {
    parts.push(`  // KDJ`);
    parts.push(`  if (closes.length >= 9) {`);
    parts.push(`    const hi=Math.max(...highs.slice(-9)),lo4=Math.min(...lows.slice(-9));`);
    parts.push(`    const rsv=(price-lo4)/(hi-lo4||1)*100;`);
    parts.push(`    if(rsv<20&&pos.side!=='long') return{action:'long',price,timestamp:ts};`);
    parts.push(`    if(rsv>80&&pos.side!=='short') return{action:'short',price,timestamp:ts};`);
    parts.push(`  }`);
    parts.push('');
  }

  if (usesVolume && !usesMA && !usesMACD && !usesBoll && !usesRSI && !usesKDJ && !isKlinePattern) {
    parts.push(`  // Volume`);
    parts.push(`  if (volumes.length >= 20) {`);
    parts.push(`    const avgVol=volumes.slice(-20).reduce((a,b)=>a+b,0)/20;`);
    parts.push(`    const curVol=volumes[volumes.length-1];`);
    parts.push(`    const ma20=closes.slice(-20).reduce((a,b)=>a+b,0)/20;`);
    parts.push(`    if(price>ma20&&curVol>avgVol*1.5&&pos.side!=='long') return{action:'long',price,timestamp:ts};`);
    parts.push(`    if(price<ma20&&curVol>avgVol*1.5&&pos.side!=='short') return{action:'short',price,timestamp:ts};`);
    parts.push(`  }`);
    parts.push('');
  }

  // If no indicators detected at all, fallback to simple MA cross
  if (!usesRSI && !usesMACD && !usesBoll && !usesMA && !usesKDJ && !usesVolume && !isKlinePattern) {
    parts.push(`  // Fallback: Simple MA cross (no indicators detected in Python code)`);
    parts.push(`  if (closes.length >= 20) {`);
    parts.push(`    const ma5=closes.slice(-5).reduce((a,b)=>a+b,0)/5;`);
    parts.push(`    const ma20=closes.slice(-20).reduce((a,b)=>a+b,0)/20;`);
    parts.push(`    const prev5=closes.slice(-6,-1).reduce((a,b)=>a+b,0)/5;`);
    parts.push(`    if(prev5<=ma20&&ma5>ma20&&pos.side!=='long') return{action:'long',price,timestamp:ts};`);
    parts.push(`    if(prev5>=ma20&&ma5<ma20&&pos.side!=='short') return{action:'short',price,timestamp:ts};`);
    parts.push(`  }`);
    parts.push('');
  }

  parts.push(`  return { action: 'none', price, timestamp: ts };`);
  parts.push(`}`);

  return parts.join('\n');
}

function BacktestReplaySection({ extraStrategies, favoriteIds, dbStrategies, marketDbStrategies }: { extraStrategies?: Strategy[]; favoriteIds?: Set<string>; dbStrategies?: DbStrategy[]; marketDbStrategies?: DbStrategy[] }) {
    const [selectedStrategy, setSelectedStrategy] = useState(BUILTIN_STRATEGIES[0].id);
    const [strategyParams, setStrategyParams] = useState<Record<string, number>>(() => {
      const p: Record<string, number> = {};
      BUILTIN_STRATEGIES[0].params.forEach((pp) => { p[pp.key] = pp.default; });
      return p;
    });
    const [btSymbol, setBtSymbol] = useState("BTC/USDT");
    const [symbolSearch, setSymbolSearch] = useState("");
    const [symbolList, setSymbolList] = useState<{ symbol: string; baseAsset: string }[]>([]);
    const [symbolLoading, setSymbolLoading] = useState(false);
    const [showSymbolDropdown, setShowSymbolDropdown] = useState(false);
    const symbolDropdownRef = useRef<HTMLDivElement>(null);

    // Fetch symbols from API with search
    const fetchSymbols = useCallback(async (query: string) => {
      setSymbolLoading(true);
      try {
        const params = new URLSearchParams({ exchange: 'binance', marketType: 'linear' });
        if (query) params.set('query', query);
        const res = await fetch(`/api/exchange/market/symbols?${params}`);
        if (res.ok) {
          const json = await res.json();
          setSymbolList((json.data || []).map((s: { symbol: string; baseAsset: string }) => ({ symbol: s.symbol, baseAsset: s.baseAsset })));
        }
      } catch { /* ignore */ } finally { setSymbolLoading(false); }
    }, []);

    // Load popular symbols on mount
    useEffect(() => { fetchSymbols(''); }, [fetchSymbols]);

    // Debounced search
    useEffect(() => {
      const t = setTimeout(() => { if (symbolSearch) fetchSymbols(symbolSearch); }, 300);
      return () => clearTimeout(t);
    }, [symbolSearch, fetchSymbols]);

    // Close dropdown on outside click
    useEffect(() => {
      const handler = (e: MouseEvent) => {
        if (symbolDropdownRef.current && !symbolDropdownRef.current.contains(e.target as Node)) setShowSymbolDropdown(false);
      };
      document.addEventListener('mousedown', handler);
      return () => document.removeEventListener('mousedown', handler);
    }, []);

    const [btTimeframe, setBtTimeframe] = useState("15分钟");
  const [btPeriod, setBtPeriod] = useState("1个月");
  const [btLeverage, setBtLeverage] = useState("10");
  const [btCapital, setBtCapital] = useState("10000");
  const [showParams, setShowParams] = useState(true);
  const [running, setRunning] = useState(false);
  const [btResult, setBtResult] = useState<{
    totalReturn: number; winRate: number; maxDrawdown: number; totalTrades: number;
    sharpeRatio: number; profitFactor: number; avgWin: number; avgLoss: number;
    maxConsecWins: number; maxConsecLosses: number; annualizedReturn: number;
    strengths: string[]; weaknesses: string[];
    trades: { side: string; entryPrice: number; exitPrice: number; pnl: number; pnlPercent: number; holdBars: number }[];
    equityCurve: { time: number; equity: number }[];
  } | null>(null);
  const [btError, setBtError] = useState<string | null>(null);

  // Monte Carlo
  const [btMode, setBtMode] = useState<"normal" | "montecarlo">("normal");
  const [mcRuns, setMcRuns] = useState(100);
  const [mcResult, setMcResult] = useState<{
    runs: { totalReturn: number; maxDrawdown: number; winRate: number; sharpe: number }[];
    mean: number; median: number; best: number; worst: number;
    p5: number; p25: number; p75: number; p95: number;
    meanDD: number; meanWR: number;
  } | null>(null);

  // Custom date range
  const [useCustomDate, setUseCustomDate] = useState(false);
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");

  // Strategy search (filter builtin list)
    const [strategyFilter, setStrategyFilter] = useState("");
    const [showFavOnlyBt, setShowFavOnlyBt] = useState(false);
    const [strategySource, setStrategySource] = useState<"builtin" | "all" | "favorites" | "mine" | "community">("all");

      // Replay state
    const [isPlaying, setIsPlaying] = useState(false);
    const [speed, setSpeed] = useState(1);
    const [currentIdx, setCurrentIdx] = useState(30);
    const [replayCandles, setReplayCandles] = useState<{ time: string; o: number; h: number; l: number; c: number; v: number; signal?: string }[]>([]);
    const [replayLoading, setReplayLoading] = useState(false);
    const [visibleCount] = useState(50);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const isDraggingRef = useRef(false);
    const dragStartXRef = useRef(0);
    const dragStartIdxRef = useRef(0);

        // Backtest trading config (shared between backtest engine and replay signals)
        const [btDirection, setBtDirection] = useState<"both" | "long" | "short">("both");
        const [btOrderType, setBtOrderType] = useState<"market" | "limit">("market");
        const [btStopLoss, setBtStopLoss] = useState("2");
        const [btTakeProfit, setBtTakeProfit] = useState("5");
        const [btTrailingStop, setBtTrailingStop] = useState(false);
        const [btPositionSize, setBtPositionSize] = useState("10");
        const [btMarginMode, setBtMarginMode] = useState("逐仓");
        const [replaySignalsComputed, setReplaySignalsComputed] = useState(false);
        // Auto-extracted from code strategy (read-only display)
        const [codeExtractedMeta, setCodeExtractedMeta] = useState<{ maxHoldBars: number; stopLoss: number; takeProfit: number } | null>(null);
        // 配置来源切换：code=以代码内置配置为准，ui=以界面配置为准
        // 仅对代码策略有效；内置/规则策略始终使用界面配置
        const [configSource, setConfigSource] = useState<"code" | "ui">("code");

      // Ref 保存最新的信号计算所需状态，避免 useCallback 过时闭包
      const signalStateRef = useRef<{
        strategy: typeof BUILTIN_STRATEGIES[0] | null;
        fetchedCode: string | null;
        strategyParams: Record<string, number>;
        btDirection: string;
        btStopLoss: string;
        btTakeProfit: string;
        configSource: "code" | "ui";
      }>({ strategy: null, fetchedCode: null, strategyParams: {}, btDirection: "both", btStopLoss: "2", btTakeProfit: "5", configSource: "code" });

      // Fetch real kline data for replay based on selected period
      const loadReplayKlines = useCallback(async () => {
        setReplayLoading(true);
        try {
          const interval = BT_TIMEFRAMES[btTimeframe] || '15m';
          // Calculate how many candles to load based on btPeriod
          const days = useCustomDate && customStartDate && customEndDate
            ? Math.ceil((new Date(customEndDate).getTime() - new Date(customStartDate).getTime()) / 86_400_000)
            : BT_PERIODS[btPeriod] || 30;
          const intervalMinutes: Record<string, number> = { '1m': 1, '5m': 5, '15m': 15, '30m': 30, '1h': 60, '4h': 240, '1d': 1440 };
          const mins = intervalMinutes[interval] || 15;
            const candleCount = Math.ceil((days * 24 * 60) / mins); // no cap - fetch all candles for the period

          let startTime: number;
          if (useCustomDate && customStartDate) {
            startTime = new Date(customStartDate).getTime();
          } else {
            startTime = Date.now() - days * 86_400_000;
          }

          // Fetch in batches of 1000 if needed
          const allKlines: { timestamp: number; open: number; high: number; low: number; close: number; volume: number }[] = [];
          let remaining = candleCount;
          let fetchStart = startTime;

          while (remaining > 0) {
            const batchLimit = Math.min(remaining, 1000);
            const params = new URLSearchParams({ exchange: 'binance', symbol: btSymbol, interval, limit: String(batchLimit), startTime: String(fetchStart) });
            const res = await fetch(`/api/exchange/market/klines?${params}`);
            if (!res.ok) break;
            const json = await res.json();
            const batch = (json.data || []) as typeof allKlines;
            if (batch.length === 0) break;
            allKlines.push(...batch);
            remaining -= batch.length;
            fetchStart = batch[batch.length - 1].timestamp + 1;
            if (batch.length < batchLimit) break; // no more data
          }

            const candles = allKlines.map(k => {
              const t = new Date(k.timestamp);
              return {
                time: `${t.getMonth()+1}/${t.getDate()} ${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')}`,
                o: k.open, h: k.high, l: k.low, c: k.close, v: Math.round(k.volume),
              };
            });

            // 自动用当前策略重新计算信号（切换时间周期/品种时生效）
            const ss = signalStateRef.current;
            if (ss.strategy && allKlines.length >= 50) {
              try {
                let sigCode: string;
                const strat = ss.strategy as typeof BUILTIN_STRATEGIES[0] & { isCodeStrategy?: boolean };
                if ('isCodeStrategy' in strat && strat.isCodeStrategy && ss.fetchedCode) {
                  sigCode = pythonCodeToJsBacktest(ss.fetchedCode);
                } else {
                  sigCode = ss.strategy.code(ss.strategyParams);
                }
                const isCodeStrat2 = 'isCodeStrategy' in strat && strat.isCodeStrategy;
                const useUiSlTp2 = !isCodeStrat2 || ss.configSource === "ui";
                const slPctUI2 = useUiSlTp2 ? (parseFloat(ss.btStopLoss) || 0) : 0;
                const tpPctUI2 = useUiSlTp2 ? (parseFloat(ss.btTakeProfit) || 0) : 0;
                const autoSigFn = new Function("klines", "idx", "pos", "extras", `
                  "use strict";
                  const closes = klines.slice(0, idx + 1).map(k => k.close);
                  const highs = klines.slice(0, idx + 1).map(k => k.high);
                  const lows = klines.slice(0, idx + 1).map(k => k.low);
                  const volumes = klines.slice(0, idx + 1).map(k => k.volume);
                  const current = klines[idx];
                  ${sigCode}
                  if (typeof onBar === 'function') return onBar(klines, idx, pos, { closes, highs, lows, volumes, current });
                  return { action: 'none', price: current.close, timestamp: current.timestamp };
                `);
                let pS: "long"|"short"|"flat" = "flat", eP = 0, eI = 0;
                const candlesWithSig = allKlines.map((k, i) => {
                  const t2 = new Date(k.timestamp);
                  const lbl = `${t2.getMonth()+1}/${t2.getDate()} ${t2.getHours()}:${String(t2.getMinutes()).padStart(2,'0')}`;
                  if (pS !== 'flat' && (slPctUI2 > 0 || tpPctUI2 > 0)) {
                    const pp = pS === 'long' ? (k.close - eP)/eP*100 : (eP - k.close)/eP*100;
                    if ((slPctUI2 > 0 && pp <= -slPctUI2)||(tpPctUI2 > 0 && pp >= tpPctUI2)) { pS='flat'; eP=0; eI=0; }
                  }
                  let sg; try { sg = autoSigFn(allKlines, i, { side: pS, entryPrice: eP, entryIdx: eI }, {}); } catch { sg = {action:'none'}; }
                  let signal: string|undefined;
                  if (sg && sg.action !== 'none') {
                    if (ss.btDirection === 'long' && sg.action === 'short') { /* skip */ }
                    else if (ss.btDirection === 'short' && sg.action === 'long') { /* skip */ }
                    else if (sg.action === 'close' && pS !== 'flat') { signal='CLOSE'; pS='flat'; eP=0; eI=0; }
                    else if (sg.action === 'long' && pS === 'flat') { const ep=(sg.price&&sg.price>0)?sg.price:k.open; signal='BUY'; pS='long'; eP=ep; eI=i; }
                    else if (sg.action === 'short' && pS === 'flat') { const ep=(sg.price&&sg.price>0)?sg.price:k.open; signal='SELL'; pS='short'; eP=ep; eI=i; }
                    else if (sg.action === 'long' && pS === 'short') { signal='CLOSE'; pS='flat'; eP=0; eI=0; }
                    else if (sg.action === 'short' && pS === 'long') { signal='CLOSE'; pS='flat'; eP=0; eI=0; }
                  }
                  return { time: lbl, o: k.open, h: k.high, l: k.low, c: k.close, v: Math.round(k.volume), signal };
                });
                setReplayCandles(candlesWithSig);
                setCurrentIdx(Math.min(30, candlesWithSig.length - 1));
                setReplaySignalsComputed(true);
                setIsPlaying(false);
                return; // skip plain candles below
              } catch { /* fallback to plain candles */ }
            }

            setReplayCandles(candles);
            setCurrentIdx(Math.min(30, candles.length - 1));
            setIsPlaying(false);
        } catch { /* ignore */ } finally { setReplayLoading(false); }
      }, [btSymbol, btTimeframe, btPeriod, useCustomDate, customStartDate, customEndDate]);

    // Load replay klines on mount and when symbol/timeframe changes
    useEffect(() => { loadReplayKlines(); }, [loadReplayKlines]);

    // Reset signals when candles reload
    useEffect(() => { setReplaySignalsComputed(false); }, [replayCandles.length]);

  const filteredBuiltinStrategies = BUILTIN_STRATEGIES.filter(s =>
      s.name.toLowerCase().includes(strategyFilter.toLowerCase()) || s.desc.toLowerCase().includes(strategyFilter.toLowerCase())
    );

    // Convert extra strategies to BUILTIN_STRATEGIES format using matched template
      const extraAsBuiltin = (extraStrategies || []).map(s => {
        const tmpl = mapToBuiltinTemplate(s.name, s.description || '', s.tags);
        return {
          id: `extra_${s.id}`,
          name: `${s.name} (${s.badge})`,
          desc: s.description || `${s.pair} · ${s.period}`,
          isFav: favoriteIds?.has(s.id) || false,
          params: tmpl.params.map(p => ({ ...p })),
          code: tmpl.code,
        };
      });

      const dbAsBuiltin = (dbStrategies || []).map(s => {
            const fromRules = buildFromDbRules(s);
            if (fromRules) {
              return {
                id: `db_${s.id}`,
                name: `${s.name} (我的)`,
                desc: s.description || `${s.symbol} · ${s.timeframe}`,
                isFav: false,
                params: fromRules.params,
                code: fromRules.code,
                dbId: s.id, // real DB id for fetching code
                isCodeStrategy: false,
              };
            }
            // Code-based strategy (shadow strategy) - no rules, use actual code
            return {
              id: `db_${s.id}`,
              name: `${s.name} (我的)`,
              desc: s.description || `${s.symbol} · ${s.timeframe}`,
              isFav: false,
              params: [] as { key: string; label: string; default: number; min: number; max: number }[],
              code: () => '', // placeholder - will be replaced with actual fetched code
              dbId: s.id,
              isCodeStrategy: true,
            };
          });

      // Market/public strategies from other users
      const marketAsBuiltin = (marketDbStrategies || []).filter(ms => !(dbStrategies || []).some(ds => ds.id === ms.id)).map(s => {
          const fromRules = buildFromDbRules(s);
          if (fromRules) {
            return {
              id: `market_${s.id}`,
              name: `${s.name} (社区)`,
              desc: s.description || `${s.symbol} · ${s.timeframe}`,
              isFav: favoriteIds?.has(s.id) || false,
              params: fromRules.params,
              code: fromRules.code,
              dbId: s.id,
              isCodeStrategy: false,
            };
          }
          return {
            id: `market_${s.id}`,
            name: `${s.name} (社区)`,
            desc: s.description || `${s.symbol} · ${s.timeframe}`,
            isFav: favoriteIds?.has(s.id) || false,
            params: [] as { key: string; label: string; default: number; min: number; max: number }[],
            code: () => '',
            dbId: s.id,
            isCodeStrategy: true,
          };
        });

    // Combine all strategies based on source filter
    const allBtStrategies = (() => {
      const builtin = BUILTIN_STRATEGIES.map(s => ({ ...s, isFav: false }));
      let combined = [...builtin, ...extraAsBuiltin, ...dbAsBuiltin, ...marketAsBuiltin];
      if (strategySource === "builtin") combined = builtin;
      else if (strategySource === "favorites") combined = [...extraAsBuiltin.filter(s => s.isFav), ...marketAsBuiltin.filter(s => s.isFav), ...dbAsBuiltin];
      else if (strategySource === "mine") combined = dbAsBuiltin;
      else if (strategySource === "community") combined = [...marketAsBuiltin, ...extraAsBuiltin];
      if (strategyFilter) {
        const q = strategyFilter.toLowerCase();
        combined = combined.filter(s => s.name.toLowerCase().includes(q) || s.desc.toLowerCase().includes(q));
      }
      return combined;
    })();

      const strategy = allBtStrategies.find((s) => s.id === selectedStrategy) || BUILTIN_STRATEGIES[0];

      // State for fetched code from DB code-based strategies
    const [fetchedCode, setFetchedCode] = useState<string | null>(null);
    const [codeLoading, setCodeLoading] = useState(false);

      // 同步最新状态到 ref，供 loadReplayKlines 的自动信号计算使用（避免 useCallback 过时闭包）
      signalStateRef.current = {
        strategy: strategy as typeof BUILTIN_STRATEGIES[0],
        fetchedCode,
        strategyParams,
        btDirection,
        btStopLoss,
        btTakeProfit,
        configSource,
      };

      const handleStrategyChange = async (id: string) => {
        setSelectedStrategy(id);
        setFetchedCode(null);
        const s = allBtStrategies.find((ss) => ss.id === id);
        if (s) {
          const p: Record<string, number> = {};
          s.params.forEach((pp) => { p[pp.key] = pp.default; });
          setStrategyParams(p);

          // If it's a code-based strategy, fetch its actual code
            if ('isCodeStrategy' in s && s.isCodeStrategy && 'dbId' in s) {
              setCodeLoading(true);
              try {
<<<<<<< HEAD
                const res = await fetch(`/api/strategies?id=${s.dbId}`);
=======
                const res = await fetch(`/api/strategies?id=${s.dbId}`, { headers: authHeaders() });
>>>>>>> 92d03c0247825e791d6395089a952a8c9d6f8bb8
                if (res.ok) {
                  const data = await res.json();
                    if (data.code) {
                      setFetchedCode(data.code);
                        // Auto-extract and display code strategy metadata
                        const meta = extractPythonStrategyMeta(data.code);
                        setCodeExtractedMeta(meta);
                        // 仅在"代码配置"模式下自动同步止损止盈到界面（方便参考）
                        // "界面配置"模式下保留用户手动设置的值
                        if (configSource === "code") {
                          if (meta.stopLoss) setBtStopLoss(String(meta.stopLoss));
                          if (meta.takeProfit) setBtTakeProfit(String(meta.takeProfit));
                        }
                    }
                }
              } catch { /* ignore */ } finally { setCodeLoading(false); }
            }
        }
      setBtResult(null);
      setBtError(null);
      setReplaySignalsComputed(false);
    };

  const handleParamChange = (key: string, val: number) => {
    setStrategyParams((prev) => ({ ...prev, [key]: val }));
  };

  const runBacktest = async () => {
    setRunning(true);
    setBtError(null);
    setBtResult(null);
    setMcResult(null);
    try {
      const interval = BT_TIMEFRAMES[btTimeframe] || "15m";
      let startTime: number, endTime: number;
      if (useCustomDate && customStartDate && customEndDate) {
        startTime = new Date(customStartDate).getTime();
        endTime = new Date(customEndDate).getTime();
      } else {
        const days = BT_PERIODS[btPeriod] || 30;
        endTime = Date.now();
        startTime = endTime - days * 86_400_000;
      }

        // Fetch klines in batches (Binance max 1000 per request)
        const allKlines: { timestamp: number; open: number; high: number; low: number; close: number; volume: number }[] = [];
        let fetchStart = startTime;
        while (true) {
          const params = new URLSearchParams({ exchange: "binance", symbol: btSymbol, interval, limit: "1000" });
          params.set("startTime", String(fetchStart));
          if (endTime) params.set("endTime", String(endTime));
          const res = await fetch(`/api/exchange/market/klines?${params}`);
          if (!res.ok) throw new Error("获取K线数据失败");
          const json = await res.json();
          const batch = (json.data || []) as typeof allKlines;
          if (batch.length === 0) break;
          allKlines.push(...batch);
          fetchStart = batch[batch.length - 1].timestamp + 1;
          if (batch.length < 1000 || fetchStart >= endTime) break;
        }
        const klines = allKlines;
        if (klines.length < 50) throw new Error("K线数据不足，请增大回测周期");

        // Single backtest runner with optional block bootstrap resampling
        const runSingleBacktest = (klinesData: typeof klines, resample = false) => {
          let data = klinesData;
          if (resample) {
            // Block bootstrap: randomly sample contiguous blocks to preserve local autocorrelation
            const blockSize = Math.max(10, Math.floor(Math.sqrt(klinesData.length)));
            const resampled: typeof klinesData = [];
            while (resampled.length < klinesData.length) {
              const start = Math.floor(Math.random() * (klinesData.length - blockSize));
              resampled.push(...klinesData.slice(start, start + blockSize));
            }
            // Reconstruct timestamps so they're sequential
            const baseTs = klinesData[0].timestamp;
            const step = klinesData.length > 1 ? klinesData[1].timestamp - klinesData[0].timestamp : 60000;
            data = resampled.slice(0, klinesData.length).map((k, i) => ({ ...k, timestamp: baseTs + i * step }));
          }
          let code: string;
          if ('isCodeStrategy' in strategy && strategy.isCodeStrategy && fetchedCode) {
            // Python code strategy - convert to JS for backtest engine
            code = pythonCodeToJsBacktest(fetchedCode);
          } else {
            code = strategy.code(strategyParams);
          }
          const leverage = parseInt(btLeverage) || 10;
          const capital = parseFloat(btCapital) || 10000;
          const feeRate = 0.0004;
          const slippage = 0.0001;
          // configSource="code"：代码策略用代码内置止损止盈（由 onBar 函数负责）
          // configSource="ui"：无论何种策略，都叠加界面止损止盈
          const isCodeStrat = 'isCodeStrategy' in strategy && strategy.isCodeStrategy;
          const useUiSlTp = !isCodeStrat || configSource === "ui";
          const slPctUI = useUiSlTp ? (parseFloat(btStopLoss) || 0) : 0;
          const tpPctUI = useUiSlTp ? (parseFloat(btTakeProfit) || 0) : 0;

        let equity = capital;
        let peakEquity = capital;
        let posSide: "long" | "short" | "flat" = "flat";
        let entryPrice = 0;
        let entryIdx = 0;
        const trades: { side: string; entryPrice: number; exitPrice: number; pnl: number; pnlPercent: number; holdBars: number }[] = [];
        const equityCurve: { time: number; equity: number }[] = [];

        const signalFn = new Function("klines", "idx", "pos", "extras", `
          "use strict";
          const closes = klines.slice(0, idx + 1).map(k => k.close);
          const highs = klines.slice(0, idx + 1).map(k => k.high);
          const lows = klines.slice(0, idx + 1).map(k => k.low);
          const volumes = klines.slice(0, idx + 1).map(k => k.volume);
          const current = klines[idx];
          ${code}
          if (typeof onBar === 'function') {
            return onBar(klines, idx, pos, { closes, highs, lows, volumes, current });
          }
          return { action: 'none', price: current.close, timestamp: current.timestamp };
        `);

          for (let i = 0; i < data.length; i++) {
            const k = data[i];
            let unrealizedPnl = 0;
            if (posSide === "long") unrealizedPnl = equity * leverage * ((k.close - entryPrice) / entryPrice);
            else if (posSide === "short") unrealizedPnl = equity * leverage * ((entryPrice - k.close) / entryPrice);
            equityCurve.push({ time: k.timestamp, equity: equity + unrealizedPnl });

            // Apply UI stop-loss / take-profit for non-code strategies
            if (posSide !== "flat" && (slPctUI > 0 || tpPctUI > 0)) {
              const pricePct = posSide === "long"
                ? (k.close - entryPrice) / entryPrice * 100
                : (entryPrice - k.close) / entryPrice * 100;
              if ((slPctUI > 0 && pricePct <= -slPctUI) || (tpPctUI > 0 && pricePct >= tpPctUI)) {
                const dir = posSide === "long" ? 1 : -1;
                const grossPnl = equity * leverage * dir * ((k.close - entryPrice) / entryPrice);
                const fee = equity * leverage * feeRate;
                const pnl = grossPnl - fee;
                equity += pnl;
                if (equity > peakEquity) peakEquity = equity;
                trades.push({ side: posSide, entryPrice, exitPrice: k.close, pnl, pnlPercent: (pnl / capital) * 100, holdBars: i - entryIdx });
                posSide = "flat";
                continue;
              }
            }

              let signal;
            try { signal = signalFn(data, i, { side: posSide, entryPrice, entryIdx }, {}); } catch { signal = { action: "none" }; }
            if (!signal || signal.action === "none") continue;

            // Direction filter
            if (btDirection === "long" && signal.action === "short") continue;
            if (btDirection === "short" && signal.action === "long") continue;

              // 优先使用信号指定的价格（如开盘价入场），回退到收盘价
              const basePrice = (signal.price && signal.price > 0) ? signal.price : k.close;
              const execPrice = (signal.action === "long" || signal.action === "short")
                ? (signal.action === "long" ? basePrice * (1 + slippage) : basePrice * (1 - slippage))
                : basePrice;

          if (signal.action === "close" || (posSide === "long" && signal.action === "short") || (posSide === "short" && signal.action === "long")) {
            if (posSide !== "flat") {
              const dir = posSide === "long" ? 1 : -1;
              const grossPnl = equity * leverage * dir * ((execPrice - entryPrice) / entryPrice);
              const fee = equity * leverage * feeRate;
              const pnl = grossPnl - fee;
              equity += pnl;
              if (equity > peakEquity) peakEquity = equity;
              trades.push({ side: posSide, entryPrice, exitPrice: execPrice, pnl, pnlPercent: (pnl / capital) * 100, holdBars: i - entryIdx });
              posSide = "flat";
            }
          }

          if ((signal.action === "long" || signal.action === "short") && posSide === "flat") {
            posSide = signal.action;
            entryPrice = execPrice;
            entryIdx = i;
            equity -= equity * leverage * feeRate;
          }
        }

        // Force close
        if (posSide !== "flat" && data.length > 0) {
          const lastK = data[data.length - 1];
          const dir = posSide === "long" ? 1 : -1;
          const grossPnl = equity * leverage * dir * ((lastK.close - entryPrice) / entryPrice);
          const fee = equity * leverage * feeRate;
          const pnl = grossPnl - fee;
          equity += pnl;
          trades.push({ side: posSide, entryPrice, exitPrice: lastK.close, pnl, pnlPercent: (pnl / capital) * 100, holdBars: data.length - 1 - entryIdx });
        }

        const totalReturn = ((equity - capital) / capital) * 100;
        const wins = trades.filter((t) => t.pnl > 0);
        const losses = trades.filter((t) => t.pnl <= 0);
        const winRate = trades.length > 0 ? (wins.length / trades.length) * 100 : 0;
        const totalWin = wins.reduce((s, t) => s + t.pnl, 0);
        const totalLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
        const profitFactor = totalLoss > 0 ? totalWin / totalLoss : totalWin > 0 ? 999 : 0;
        const avgWin = wins.length > 0 ? wins.reduce((s, t) => s + t.pnlPercent, 0) / wins.length : 0;
        const avgLoss = losses.length > 0 ? losses.reduce((s, t) => s + t.pnlPercent, 0) / losses.length : 0;
        let maxDD = 0; let peak = capital;
        for (const pt of equityCurve) { if (pt.equity > peak) peak = pt.equity; const dd = ((peak - pt.equity) / peak) * 100; if (dd > maxDD) maxDD = dd; }
        let cw = 0, cl = 0, mcw = 0, mcl = 0;
        for (const t of trades) { if (t.pnl > 0) { cw++; cl = 0; if (cw > mcw) mcw = cw; } else { cl++; cw = 0; if (cl > mcl) mcl = cl; } }
        const durationDays = data.length > 0 ? (data[data.length - 1].timestamp - data[0].timestamp) / 86_400_000 : 1;
        const years = Math.max(durationDays / 365, 0.01);
        const annualized = (Math.pow(Math.max(equity, 0.01) / capital, 1 / years) - 1) * 100;
        const returns = trades.map((t) => t.pnlPercent);
        const avgRet = returns.length > 0 ? returns.reduce((a, b) => a + b, 0) / returns.length : 0;
        const stdDev = returns.length > 1 ? Math.sqrt(returns.reduce((s, v) => s + (v - avgRet) ** 2, 0) / (returns.length - 1)) : 1;
        const sharpe = stdDev > 0 ? (avgRet / stdDev) * Math.sqrt(252 / Math.max(1, years * 365 / Math.max(trades.length, 1))) : 0;

        const strengths: string[] = [];
        const weaknesses: string[] = [];
        if (totalReturn > 20) strengths.push("收益率良好"); if (winRate > 60) strengths.push("胜率较高"); if (maxDD < 10) strengths.push("回撤控制优秀"); if (profitFactor > 1.5) strengths.push("盈亏比优秀");
        if (totalReturn < 0) weaknesses.push("总体亏损"); if (winRate < 40) weaknesses.push("胜率偏低"); if (maxDD > 30) weaknesses.push("回撤过大"); if (trades.length < 5) weaknesses.push("交易次数过少");

        return {
          totalReturn: Math.round(totalReturn * 100) / 100, winRate: Math.round(winRate * 100) / 100,
          maxDrawdown: Math.round(maxDD * 100) / 100, totalTrades: trades.length,
          sharpeRatio: Math.round(sharpe * 100) / 100, profitFactor: Math.round(profitFactor * 100) / 100,
          avgWin: Math.round(avgWin * 100) / 100, avgLoss: Math.round(avgLoss * 100) / 100,
          maxConsecWins: mcw, maxConsecLosses: mcl, annualizedReturn: Math.round(annualized * 100) / 100,
          strengths, weaknesses, trades, equityCurve,
        };
      };

      if (btMode === "montecarlo") {
        // Monte Carlo simulation
        const runs: { totalReturn: number; maxDrawdown: number; winRate: number; sharpe: number }[] = [];
        for (let r = 0; r < mcRuns; r++) {
          const result = runSingleBacktest(klines, true);
          runs.push({ totalReturn: result.totalReturn, maxDrawdown: result.maxDrawdown, winRate: result.winRate, sharpe: result.sharpeRatio });
        }
        runs.sort((a, b) => a.totalReturn - b.totalReturn);
        const returns = runs.map(r => r.totalReturn);
        const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
        const sorted = [...returns].sort((a, b) => a - b);
        const median = sorted[Math.floor(sorted.length / 2)];
        const p5 = sorted[Math.floor(sorted.length * 0.05)];
        const p25 = sorted[Math.floor(sorted.length * 0.25)];
        const p75 = sorted[Math.floor(sorted.length * 0.75)];
        const p95 = sorted[Math.floor(sorted.length * 0.95)];

        setMcResult({
          runs,
          mean: Math.round(mean * 100) / 100,
          median: Math.round(median * 100) / 100,
          best: Math.round(Math.max(...returns) * 100) / 100,
          worst: Math.round(Math.min(...returns) * 100) / 100,
          p5: Math.round(p5 * 100) / 100,
          p25: Math.round(p25 * 100) / 100,
          p75: Math.round(p75 * 100) / 100,
          p95: Math.round(p95 * 100) / 100,
          meanDD: Math.round(runs.reduce((a, b) => a + b.maxDrawdown, 0) / runs.length * 100) / 100,
          meanWR: Math.round(runs.reduce((a, b) => a + b.winRate, 0) / runs.length * 100) / 100,
        });
          // Also set normal result from first un-shuffled run
          setBtResult(runSingleBacktest(klines, false));
        } else {
          setBtResult(runSingleBacktest(klines, false));
        }

        // Auto-compute replay signals on the same klines used for backtest
        try {
          let signalCode: string;
          if ('isCodeStrategy' in strategy && strategy.isCodeStrategy && fetchedCode) {
            signalCode = pythonCodeToJsBacktest(fetchedCode);
          } else {
            signalCode = strategy.code(strategyParams);
          }
          const sigFn = new Function("klines", "idx", "pos", "extras", `
            "use strict";
            const closes = klines.slice(0, idx + 1).map(k => k.close);
            const highs = klines.slice(0, idx + 1).map(k => k.high);
            const lows = klines.slice(0, idx + 1).map(k => k.low);
            const volumes = klines.slice(0, idx + 1).map(k => k.volume);
            const current = klines[idx];
            ${signalCode}
            if (typeof onBar === 'function') {
              return onBar(klines, idx, pos, { closes, highs, lows, volumes, current });
            }
            return { action: 'none', price: current.close, timestamp: current.timestamp };
          `);
            let pSide: "long" | "short" | "flat" = "flat";
            let ePrc = 0;
            let eIdx = 0;
            const candlesWithSignals = klines.map((k, i) => {
              const t = new Date(k.timestamp);
              const label = `${t.getMonth()+1}/${t.getDate()} ${t.getHours()}:${String(t.getMinutes()).padStart(2,'0')}`;
              // 先应用界面止损止盈（非代码策略或界面配置模式）
              if (pSide !== 'flat' && (slPctUI > 0 || tpPctUI > 0)) {
                const pricePct = pSide === 'long'
                  ? (k.close - ePrc) / ePrc * 100
                  : (ePrc - k.close) / ePrc * 100;
                if ((slPctUI > 0 && pricePct <= -slPctUI) || (tpPctUI > 0 && pricePct >= tpPctUI)) {
                  pSide = 'flat'; ePrc = 0; eIdx = 0;
                }
              }
              let sig;
              try { sig = sigFn(klines, i, { side: pSide, entryPrice: ePrc, entryIdx: eIdx }, {}); } catch { sig = { action: 'none' }; }
              let signal: string | undefined;
              if (sig && sig.action !== 'none') {
                if (btDirection === 'long' && sig.action === 'short') { /* skip */ }
                else if (btDirection === 'short' && sig.action === 'long') { /* skip */ }
                else if (sig.action === 'close' && pSide !== 'flat') {
                  // 平仓：重置持仓状态（包括 eIdx），确保下次入场时 barsSinceEntry 从0开始
                  signal = 'CLOSE'; pSide = 'flat'; ePrc = 0; eIdx = 0;
                } else if (sig.action === 'long' && pSide === 'flat') {
                  // 开多：记录入场价和入场K线索引（用 sig.price 优先，否则用开盘价）
                  const entryP = (sig.price && sig.price > 0) ? sig.price : k.open;
                  signal = 'BUY'; pSide = 'long'; ePrc = entryP; eIdx = i;
                } else if (sig.action === 'short' && pSide === 'flat') {
                  // 开空
                  const entryP = (sig.price && sig.price > 0) ? sig.price : k.open;
                  signal = 'SELL'; pSide = 'short'; ePrc = entryP; eIdx = i;
                } else if (sig.action === 'long' && pSide === 'short') {
                  // 反手：先平空再开多
                  signal = 'CLOSE'; pSide = 'flat'; ePrc = 0; eIdx = 0;
                } else if (sig.action === 'short' && pSide === 'long') {
                  // 反手：先平多再开空
                  signal = 'CLOSE'; pSide = 'flat'; ePrc = 0; eIdx = 0;
                }
              }
              return { time: label, o: k.open, h: k.high, l: k.low, c: k.close, v: Math.round(k.volume), signal };
            });
          setReplayCandles(candlesWithSignals);
          setCurrentIdx(Math.min(30, candlesWithSignals.length - 1));
          setReplaySignalsComputed(true);
          const cnt = candlesWithSignals.filter(c => c.signal).length;
          if (cnt > 0) toast.success(`回测完成，K线回放已同步标注 ${cnt} 个信号`);
        } catch { /* ignore signal errors, replay still loads */ }
      } catch (err) {
        setBtError(err instanceof Error ? err.message : "回测失败");
      } finally {
        setRunning(false);
      }
    };
    const maxViewStart = Math.max(0, replayCandles.length - visibleCount);
    const viewStart = Math.max(0, Math.min(maxViewStart, currentIdx - visibleCount + 1));
    const visibleCandles = replayCandles.slice(viewStart, viewStart + visibleCount);

  const drawChart = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || visibleCandles.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    const W = rect.width, H = rect.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#0a0a0a";
    ctx.fillRect(0, 0, W, H);
    const prices = visibleCandles.flatMap((c) => [c.h, c.l]);
    const minP = Math.min(...prices), maxP = Math.max(...prices);
    const range = maxP - minP || 1;
    const pad = 40, chartH = H - pad * 2, chartW = W - 80;
    const barW = chartW / visibleCandles.length;
    const toY = (p: number) => pad + chartH - ((p - minP) / range) * chartH;
    ctx.strokeStyle = "#222"; ctx.lineWidth = 0.5;
    for (let i = 0; i <= 5; i++) { const y = pad + (chartH / 5) * i; ctx.beginPath(); ctx.moveTo(50, y); ctx.lineTo(W - 10, y); ctx.stroke(); ctx.fillStyle = "#666"; ctx.font = "10px monospace"; ctx.fillText((maxP - (range / 5) * i).toFixed(0), 0, y + 3); }
      visibleCandles.forEach((c, i) => { const x = 50 + i * barW + barW / 2; const isUp = c.c >= c.o; const color = isUp ? "#22c55e" : "#ef4444"; ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, toY(c.h)); ctx.lineTo(x, toY(c.l)); ctx.stroke(); ctx.fillStyle = color; const bodyTop = toY(Math.max(c.o, c.c)); const bodyBot = toY(Math.min(c.o, c.c)); ctx.fillRect(x - barW * 0.35, bodyTop, barW * 0.7, Math.max(bodyBot - bodyTop, 1));
        if (c.signal === "BUY") { ctx.fillStyle = "#22c55e"; ctx.beginPath(); ctx.moveTo(x, toY(c.l) + 15); ctx.lineTo(x - 6, toY(c.l) + 25); ctx.lineTo(x + 6, toY(c.l) + 25); ctx.closePath(); ctx.fill(); ctx.font = "bold 9px sans-serif"; ctx.textAlign = "center"; ctx.fillText("B", x, toY(c.l) + 35); ctx.textAlign = "start"; }
        if (c.signal === "SELL") { ctx.fillStyle = "#ef4444"; ctx.beginPath(); ctx.moveTo(x, toY(c.h) - 15); ctx.lineTo(x - 6, toY(c.h) - 25); ctx.lineTo(x + 6, toY(c.h) - 25); ctx.closePath(); ctx.fill(); ctx.font = "bold 9px sans-serif"; ctx.textAlign = "center"; ctx.fillText("S", x, toY(c.h) - 28); ctx.textAlign = "start"; }
        if (c.signal === "CLOSE") { ctx.fillStyle = "#f59e0b"; const cy = toY((c.h + c.l) / 2); ctx.beginPath(); ctx.arc(x, cy - 12, 7, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = "#000"; ctx.font = "bold 8px sans-serif"; ctx.textAlign = "center"; ctx.fillText("C", x, cy - 9); ctx.textAlign = "start"; }
      });
    const last = visibleCandles[visibleCandles.length - 1];
    if (last) { const y = toY(last.c); ctx.strokeStyle = last.c >= last.o ? "#22c55e" : "#ef4444"; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(50, y); ctx.lineTo(W - 10, y); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = last.c >= last.o ? "#22c55e" : "#ef4444"; ctx.fillRect(W - 80, y - 8, 70, 16); ctx.fillStyle = "#fff"; ctx.font = "bold 10px monospace"; ctx.fillText(last.c.toFixed(0), W - 76, y + 4); }
  }, [visibleCandles]);
    useEffect(() => { drawChart(); }, [drawChart]);
    useEffect(() => { if (isPlaying) { timerRef.current = setInterval(() => { setCurrentIdx((prev) => { if (prev >= replayCandles.length - 1) { setIsPlaying(false); return prev; } return prev + 1; }); }, 500 / speed); } return () => { if (timerRef.current) clearInterval(timerRef.current); }; }, [isPlaying, speed, replayCandles.length]);

    // Canvas mouse drag + wheel to scroll through candles
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const delta = e.deltaY > 0 ? 3 : -3;
        setCurrentIdx(prev => Math.max(0, Math.min(replayCandles.length - 1, prev + delta)));
      };
      const onMouseDown = (e: MouseEvent) => {
        isDraggingRef.current = true;
        dragStartXRef.current = e.clientX;
        dragStartIdxRef.current = currentIdx;
        canvas.style.cursor = 'grabbing';
      };
      const onMouseMove = (e: MouseEvent) => {
        if (!isDraggingRef.current) return;
        const dx = e.clientX - dragStartXRef.current;
        const rect = canvas.getBoundingClientRect();
        const candlesPerPixel = visibleCount / rect.width;
        const idxDelta = Math.round(-dx * candlesPerPixel);
        const newIdx = Math.max(0, Math.min(replayCandles.length - 1, dragStartIdxRef.current + idxDelta));
        setCurrentIdx(newIdx);
      };
      const onMouseUp = () => {
        isDraggingRef.current = false;
        canvas.style.cursor = 'grab';
      };
      canvas.style.cursor = 'grab';
      canvas.addEventListener('wheel', onWheel, { passive: false });
      canvas.addEventListener('mousedown', onMouseDown);
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
      return () => {
        canvas.removeEventListener('wheel', onWheel);
        canvas.removeEventListener('mousedown', onMouseDown);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };
    }, [replayCandles.length, currentIdx, visibleCount]);

  const current = replayCandles[currentIdx];

  return (
    <div>
        <h1 className="text-2xl font-bold mb-2">K线回测</h1>
        <p className="text-sm text-muted-foreground mb-4">选择策略、调整参数，用真实K线数据回测验证策略效果</p>

        {/* Mode toggle */}
        <div className="flex items-center gap-2 mb-4">
          <div className="flex gap-1 p-1 bg-secondary rounded-lg">
            <button onClick={() => setBtMode("normal")} className={`px-4 py-1.5 text-sm rounded-md ${btMode === "normal" ? "bg-card shadow text-foreground font-medium" : "text-muted-foreground"}`}>普通回测</button>
              <button onClick={() => setBtMode("montecarlo")} className={`px-4 py-1.5 text-sm rounded-md ${btMode === "montecarlo" ? "bg-card shadow text-foreground font-medium" : "text-muted-foreground"}`}>蒙特卡洛模拟 (Block Bootstrap)</button>
          </div>
          {btMode === "montecarlo" && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>模拟次数:</span>
              <select value={mcRuns} onChange={e => setMcRuns(Number(e.target.value))} className="h-7 px-2 rounded bg-secondary border border-border text-xs">
                {[50, 100, 200, 500].map(n => <option key={n} value={n}>{n}次</option>)}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-12 gap-4 mb-4">
          {/* Strategy selection + params */}
            <div className="col-span-5 bg-card border border-border rounded-xl p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold flex items-center gap-1.5"><Settings className="w-4 h-4 text-primary" /> 策略选择与参数</h3>
                <button onClick={() => setShowParams(!showParams)} className="text-xs text-muted-foreground hover:text-foreground">{showParams ? "收起" : "展开"}</button>
              </div>
              {/* Source filter tabs */}
              <div className="flex gap-1 mb-2">
                {([
                  { key: "all" as const, label: "全部" },
                  { key: "builtin" as const, label: "内置" },
                  { key: "community" as const, label: "社区" },
                  { key: "favorites" as const, label: "收藏" },
                  { key: "mine" as const, label: "我的" },
                ] as const).map(tab => (
                  <button key={tab.key} onClick={() => setStrategySource(tab.key)}
                    className={`px-2.5 py-1 text-[11px] rounded-md transition-colors ${strategySource === tab.key ? "bg-primary/20 text-primary font-medium" : "text-muted-foreground hover:text-foreground"}`}>
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="relative mb-2">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <input type="text" value={strategyFilter} onChange={e => setStrategyFilter(e.target.value)}
                  placeholder="搜索策略..." className="w-full h-9 pl-8 pr-3 rounded-lg bg-secondary border border-border text-sm" />
              </div>
              {/* 可点击策略列表，支持搜索后直接点击选中 */}
              <div className="max-h-[160px] overflow-y-auto rounded-lg border border-border bg-secondary/30 mb-2">
                {allBtStrategies.length === 0 ? (
                  <div className="px-3 py-2 text-[11px] text-muted-foreground">无匹配策略</div>
                ) : allBtStrategies.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => handleStrategyChange(s.id)}
                    className={`w-full text-left px-3 py-2 text-xs transition-colors border-b border-border/30 last:border-0 flex items-center justify-between gap-2
                      ${selectedStrategy === s.id ? 'bg-primary/15 text-primary font-semibold' : 'text-foreground hover:bg-secondary/70'}`}
                  >
                    <span className="truncate flex-1">{s.name}</span>
                    {'isFav' in s && s.isFav && <span className="text-red-400 shrink-0">★</span>}
                    {selectedStrategy === s.id && <CheckCircle2 className="w-3 h-3 shrink-0 text-primary" />}
                  </button>
                ))}
              </div>
          <p className="text-[11px] text-muted-foreground mb-3">{strategy.desc}</p>

            {showParams && (
              <div className="space-y-3 border-t border-border pt-3">
                {'isCodeStrategy' in strategy && strategy.isCodeStrategy ? (
                  <div className="space-y-2">
                    <p className="text-[10px] text-muted-foreground font-medium">代码策略 (使用实际代码回测)</p>
                    {codeLoading ? (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="w-3 h-3 animate-spin" /> 加载策略代码...
                      </div>
                    ) : fetchedCode ? (
                      <div className="bg-secondary/50 rounded-lg p-2">
                        <p className="text-[10px] text-emerald-400 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> 策略代码已加载，将使用实际代码进行回测</p>
                        <pre className="text-[9px] text-muted-foreground mt-1 max-h-[100px] overflow-y-auto whitespace-pre-wrap">{fetchedCode.slice(0, 200)}{fetchedCode.length > 200 ? '...' : ''}</pre>
                      </div>
                    ) : (
                      <p className="text-[10px] text-yellow-400 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> 无法加载策略代码，请确认策略已保存代码</p>
                    )}
                  </div>
                ) : (
                  <>
                <p className="text-[10px] text-muted-foreground font-medium">策略参数 (可修改)</p>
              {strategy.params.map((p) => (
                <div key={p.key}>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs text-muted-foreground">{p.label}</label>
                    <span className="text-xs font-mono text-primary">{strategyParams[p.key] ?? p.default}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="range" min={p.min} max={p.max} step={p.max <= 5 ? 0.1 : 1}
                      value={strategyParams[p.key] ?? p.default}
                      onChange={(e) => handleParamChange(p.key, parseFloat(e.target.value))}
                      className="flex-1 h-1 appearance-none bg-secondary rounded-full cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:rounded-full"
                    />
                    <input type="number" min={p.min} max={p.max} step={p.max <= 5 ? 0.1 : 1}
                      value={strategyParams[p.key] ?? p.default}
                      onChange={(e) => handleParamChange(p.key, parseFloat(e.target.value) || p.default)}
                      className="w-16 h-7 px-2 rounded bg-secondary border border-border text-xs text-center font-mono"
                    />
                  </div>
                </div>
              ))}
              <button onClick={() => { const p: Record<string, number> = {}; strategy.params.forEach((pp) => { p[pp.key] = pp.default; }); setStrategyParams(p); }}
                  className="text-[10px] text-muted-foreground hover:text-primary flex items-center gap-1"><RefreshCcw className="w-3 h-3" /> 恢复默认参数</button>
                </>
                )}
              </div>
            )}
        </div>

          {/* Backtest config */}
            <div className="col-span-7 bg-card border border-border rounded-xl p-4">
              <h3 className="text-sm font-semibold mb-3 flex items-center gap-1.5"><BarChart3 className="w-4 h-4 text-primary" /> 回测配置</h3>
              <div className="grid grid-cols-4 gap-3 mb-3">
                  <div>
                    <label className="text-[10px] text-muted-foreground block mb-1">交易对</label>
                    <div className="relative" ref={symbolDropdownRef}>
                      <input
                        type="text"
                        value={showSymbolDropdown ? symbolSearch : btSymbol}
                        onChange={(e) => { setSymbolSearch(e.target.value); setShowSymbolDropdown(true); }}
                        onFocus={() => { setSymbolSearch(''); setShowSymbolDropdown(true); }}
                        placeholder="搜索合约..."
                        className="w-full h-8 px-2 rounded bg-secondary border border-border text-xs"
                      />
                      {showSymbolDropdown && (
                        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-card border border-border rounded-lg shadow-lg max-h-48 overflow-y-auto">
                          {symbolLoading && <div className="px-3 py-2 text-[10px] text-muted-foreground">加载中...</div>}
                          {!symbolLoading && symbolList.length === 0 && <div className="px-3 py-2 text-[10px] text-muted-foreground">无匹配合约</div>}
                          {symbolList.map(s => (
                            <button key={s.symbol} onClick={() => { setBtSymbol(s.symbol); setShowSymbolDropdown(false); setSymbolSearch(''); }}
                              className={`w-full text-left px-3 py-1.5 text-xs hover:bg-secondary/60 flex items-center justify-between ${s.symbol === btSymbol ? 'bg-primary/10 text-primary' : ''}`}>
                              <span className="font-medium">{s.baseAsset}<span className="text-muted-foreground">/USDT</span></span>
                              <span className="text-[10px] text-muted-foreground">永续</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">K线周期</label>
                  <select value={btTimeframe} onChange={(e) => setBtTimeframe(e.target.value)} className="w-full h-8 px-2 rounded bg-secondary border border-border text-xs">
                    {Object.keys(BT_TIMEFRAMES).map((t) => <option key={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1 flex items-center gap-1">
                    回测周期
                    <label className="flex items-center gap-1 ml-1 cursor-pointer">
                      <input type="checkbox" checked={useCustomDate} onChange={e => setUseCustomDate(e.target.checked)} className="rounded w-3 h-3" />
                      <span className="text-[9px]">自定义</span>
                    </label>
                  </label>
                  {useCustomDate ? (
                    <div className="flex gap-1">
                      <input type="date" value={customStartDate} onChange={e => setCustomStartDate(e.target.value)} className="flex-1 h-8 px-1 rounded bg-secondary border border-border text-[10px]" />
                      <input type="date" value={customEndDate} onChange={e => setCustomEndDate(e.target.value)} className="flex-1 h-8 px-1 rounded bg-secondary border border-border text-[10px]" />
                    </div>
                  ) : (
                    <select value={btPeriod} onChange={(e) => setBtPeriod(e.target.value)} className="w-full h-8 px-2 rounded bg-secondary border border-border text-xs">
                      {Object.keys(BT_PERIODS).map((p) => <option key={p}>{p}</option>)}
                    </select>
                  )}
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">交易方向</label>
                  <select value={btDirection} onChange={(e) => setBtDirection(e.target.value as "both" | "long" | "short")} className="w-full h-8 px-2 rounded bg-secondary border border-border text-xs">
                    <option value="both">双向</option><option value="long">只做多</option><option value="short">只做空</option>
                  </select>
                </div>
              </div>
                <div className="grid grid-cols-4 gap-3 mb-3">
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">杠杆倍数</label>
                  <input type="number" value={btLeverage} onChange={(e) => setBtLeverage(e.target.value)} className="w-full h-8 px-2 rounded bg-secondary border border-border text-xs" />
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">初始资金 (USDT)</label>
                  <input type="number" value={btCapital} onChange={(e) => setBtCapital(e.target.value)} className="w-full h-8 px-2 rounded bg-secondary border border-border text-xs" />
                </div>
                  <div>
                    <label className="text-[10px] text-muted-foreground block mb-1">
                      止损 %
                      {'isCodeStrategy' in strategy && strategy.isCodeStrategy && configSource === "code" && (
                        <span className="text-[9px] text-blue-400 ml-1">(代码内置)</span>
                      )}
                    </label>
                    {'isCodeStrategy' in strategy && strategy.isCodeStrategy && configSource === "code" ? (
                      <div className="w-full h-8 px-2 rounded bg-secondary/30 border border-border/30 text-xs flex items-center text-muted-foreground">
                        {codeExtractedMeta?.stopLoss ? `${codeExtractedMeta.stopLoss}%` : '策略内置'}
                      </div>
                    ) : (
                      <input type="number" min={0} step={0.1} value={btStopLoss} onChange={e => setBtStopLoss(e.target.value)}
                        className="w-full h-8 px-2 rounded bg-secondary border border-border text-xs" />
                    )}
                  </div>
                  <div>
                    <label className="text-[10px] text-muted-foreground block mb-1">
                      止盈 %
                      {'isCodeStrategy' in strategy && strategy.isCodeStrategy && configSource === "code" && (
                        <span className="text-[9px] text-blue-400 ml-1">(代码内置)</span>
                      )}
                    </label>
                    {'isCodeStrategy' in strategy && strategy.isCodeStrategy && configSource === "code" ? (
                      <div className="w-full h-8 px-2 rounded bg-secondary/30 border border-border/30 text-xs flex items-center text-muted-foreground">
                        {codeExtractedMeta?.takeProfit ? `${codeExtractedMeta.takeProfit}%` : '策略内置'}
                      </div>
                    ) : (
                      <input type="number" min={0} step={0.1} value={btTakeProfit} onChange={e => setBtTakeProfit(e.target.value)}
                        className="w-full h-8 px-2 rounded bg-secondary border border-border text-xs" />
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-3 mb-3">
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">下单方式</label>
                  <select value={btOrderType} onChange={e => setBtOrderType(e.target.value as "market" | "limit")} className="w-full h-8 px-2 rounded bg-secondary border border-border text-xs">
                    <option value="market">市价</option><option value="limit">限价</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">保证金模式</label>
                  <select value={btMarginMode} onChange={e => setBtMarginMode(e.target.value)} className="w-full h-8 px-2 rounded bg-secondary border border-border text-xs">
                    <option>逐仓</option><option>全仓</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground block mb-1">仓位 %</label>
                  <input type="number" min={1} max={100} value={btPositionSize} onChange={e => setBtPositionSize(e.target.value)}
                    className="w-full h-8 px-2 rounded bg-secondary border border-border text-xs" />
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <label className="text-[10px] text-muted-foreground block mb-1">追踪止损</label>
                    <button onClick={() => setBtTrailingStop(!btTrailingStop)}
                      className={`w-full h-8 text-xs rounded ${btTrailingStop ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground border border-border"}`}>
                      {btTrailingStop ? "已启用" : "未启用"}
                    </button>
                  </div>
                </div>
                </div>

                  {/* 代码策略配置来源切换 */}
                  {'isCodeStrategy' in strategy && strategy.isCodeStrategy && (
                    <div className="flex items-center gap-3 p-2.5 rounded-lg bg-secondary/40 border border-border mb-3 text-[10px]">
                      <span className="text-muted-foreground font-medium shrink-0">配置来源：</span>
                      <div className="flex gap-1 flex-1">
                        <button
                          onClick={() => setConfigSource("code")}
                          className={`flex-1 h-7 rounded text-[10px] font-medium transition-colors ${configSource === "code" ? "bg-blue-500/20 text-blue-400 border border-blue-500/30" : "bg-secondary text-muted-foreground border border-border hover:text-foreground"}`}
                        >
                          代码配置
                        </button>
                        <button
                          onClick={() => setConfigSource("ui")}
                          className={`flex-1 h-7 rounded text-[10px] font-medium transition-colors ${configSource === "ui" ? "bg-amber-500/20 text-amber-400 border border-amber-500/30" : "bg-secondary text-muted-foreground border border-border hover:text-foreground"}`}
                        >
                          界面配置
                        </button>
                      </div>
                      <span className="text-muted-foreground shrink-0">
                        {configSource === "code" ? "止损/止盈/持仓由代码决定" : "止损/止盈由界面参数覆盖"}
                      </span>
                    </div>
                  )}

                  {/* Code strategy max hold bars info */}
                  {codeExtractedMeta && codeExtractedMeta.maxHoldBars > 0 && 'isCodeStrategy' in strategy && strategy.isCodeStrategy && (
                    <div className="flex items-center gap-2 p-2 rounded-lg bg-blue-500/5 border border-blue-500/10 mb-3 text-[10px]">
                      <span className="text-blue-400 font-medium">代码内置:</span>
                      <span>最大持仓 <strong className="text-blue-300">{codeExtractedMeta.maxHoldBars}</strong> 根K线后自动平仓</span>
                      <span className="text-muted-foreground ml-auto">{configSource === "code" ? "以代码为准" : "界面配置模式下此限制仍生效"}</span>
                    </div>
                  )}
              <div className="flex items-center gap-2">
                <button onClick={runBacktest} disabled={running}
                  className="flex-1 h-8 flex items-center justify-center gap-1 text-xs rounded-lg bg-primary text-primary-foreground font-medium hover:bg-primary/90 disabled:opacity-50">
                  {running ? <><Loader2 className="w-3 h-3 animate-spin" /> 回测中...</> : <><Play className="w-3 h-3" /> 开始回测</>}
                </button>
                {replaySignalsComputed && (
                  <div className="flex items-center gap-2 text-[10px]">
                    <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" /> B:{replayCandles.filter(c => c.signal === "BUY").length}</span>
                    <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500" /> S:{replayCandles.filter(c => c.signal === "SELL").length}</span>
                    <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-500" /> C:{replayCandles.filter(c => c.signal === "CLOSE").length}</span>
                  </div>
                )}
              </div>

          {btError && <div className="p-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs mb-3">{btError}</div>}

          {/* Backtest results */}
          {btResult && (
            <div className="border-t border-border pt-3">
              <div className="grid grid-cols-4 gap-2 mb-3">
                {[
                  { l: "总收益", v: `${btResult.totalReturn >= 0 ? "+" : ""}${btResult.totalReturn}%`, c: btResult.totalReturn >= 0 ? "text-emerald-400" : "text-red-400" },
                  { l: "胜率", v: `${btResult.winRate}%`, c: btResult.winRate >= 50 ? "text-emerald-400" : "text-red-400" },
                  { l: "最大回撤", v: `${btResult.maxDrawdown}%`, c: btResult.maxDrawdown < 10 ? "text-emerald-400" : "text-red-400" },
                  { l: "交易次数", v: String(btResult.totalTrades), c: "" },
                  { l: "夏普比率", v: String(btResult.sharpeRatio), c: btResult.sharpeRatio > 1 ? "text-emerald-400" : "" },
                  { l: "盈亏比", v: String(btResult.profitFactor), c: btResult.profitFactor > 1 ? "text-emerald-400" : "text-red-400" },
                  { l: "连胜/连亏", v: `${btResult.maxConsecWins}/${btResult.maxConsecLosses}`, c: "" },
                  { l: "年化收益", v: `${btResult.annualizedReturn}%`, c: btResult.annualizedReturn >= 0 ? "text-emerald-400" : "text-red-400" },
                ].map((m) => (
                  <div key={m.l} className="bg-secondary/30 rounded-lg p-2 text-center">
                    <p className="text-[9px] text-muted-foreground">{m.l}</p>
                    <p className={`text-xs font-bold ${m.c}`}>{m.v}</p>
                  </div>
                ))}
              </div>
              {(btResult.strengths.length > 0 || btResult.weaknesses.length > 0) && (
                <div className="flex gap-2 mb-2 text-[10px]">
                  {btResult.strengths.map((s) => <span key={s} className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400">{s}</span>)}
                  {btResult.weaknesses.map((w) => <span key={w} className="px-1.5 py-0.5 rounded bg-red-500/10 text-red-400">{w}</span>)}
                </div>
              )}
              {btResult.trades.length > 0 && (
                <div className="max-h-[120px] overflow-y-auto text-[10px]">
                  <table className="w-full">
                    <thead><tr className="text-muted-foreground"><th className="text-left py-1">方向</th><th className="text-right">入场</th><th className="text-right">出场</th><th className="text-right">收益</th><th className="text-right">持仓</th></tr></thead>
                    <tbody>{btResult.trades.slice(0, 20).map((t, i) => (
                      <tr key={i} className="border-t border-border/30">
                        <td className={`py-0.5 ${t.side === "long" ? "text-emerald-400" : "text-red-400"}`}>{t.side === "long" ? "多" : "空"}</td>
                        <td className="text-right font-mono">{t.entryPrice.toFixed(2)}</td>
                        <td className="text-right font-mono">{t.exitPrice.toFixed(2)}</td>
                        <td className={`text-right font-mono ${t.pnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>{t.pnlPercent >= 0 ? "+" : ""}{t.pnlPercent.toFixed(2)}%</td>
                        <td className="text-right">{t.holdBars}根</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
              </div>
            )}

            {/* Monte Carlo results in backtest area */}
            {mcResult && (
              <div className="border-t border-border pt-3 mt-3">
                <h4 className="text-xs font-semibold mb-2 flex items-center gap-1.5"><BarChart3 className="w-3.5 h-3.5 text-purple-400" /> 蒙特卡洛模拟 ({mcRuns}次)</h4>
                <div className="grid grid-cols-5 gap-2 mb-3">
                  {[
                    { l: "平均收益", v: `${mcResult.mean >= 0 ? "+" : ""}${mcResult.mean}%`, c: mcResult.mean >= 0 ? "text-emerald-400" : "text-red-400" },
                    { l: "中位数", v: `${mcResult.median >= 0 ? "+" : ""}${mcResult.median}%`, c: mcResult.median >= 0 ? "text-emerald-400" : "text-red-400" },
                    { l: "最佳", v: `+${mcResult.best}%`, c: "text-emerald-400" },
                    { l: "最差", v: `${mcResult.worst}%`, c: "text-red-400" },
                    { l: "平均回撤", v: `${mcResult.meanDD}%`, c: mcResult.meanDD < 10 ? "text-emerald-400" : "text-red-400" },
                  ].map(m => (
                    <div key={m.l} className="bg-purple-500/5 border border-purple-500/10 rounded-lg p-2 text-center">
                      <p className="text-[9px] text-muted-foreground">{m.l}</p>
                      <p className={`text-xs font-bold ${m.c}`}>{m.v}</p>
                    </div>
                  ))}
                </div>
                <div className="bg-secondary/30 rounded-lg p-3">
                  <p className="text-[10px] text-muted-foreground mb-2">置信区间: 5%={mcResult.p5}% | 25%={mcResult.p25}% | 75%={mcResult.p75}% | 95%={mcResult.p95}%</p>
                    <p className="text-[10px] text-muted-foreground">平均胜率: {mcResult.meanWR}%</p>
                    <p className="text-[9px] text-muted-foreground/60 mt-1">* 使用区块自举法(Block Bootstrap)重采样，保留K线局部自相关性，比随机打乱更接近真实市场</p>
                  </div>
              </div>
            )}
          </div>
        </div>
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-1.5"><CandlestickChart className="w-4 h-4 text-primary" /> K线回放 <span className="text-[10px] text-muted-foreground font-normal ml-1">{btSymbol} · {btTimeframe} · 共{replayCandles.length}根</span></h3>

        {replayLoading ? (
        <div className="bg-card border border-border rounded-xl p-8 flex items-center justify-center mb-4">
          <Loader2 className="w-5 h-5 animate-spin text-primary mr-2" />
          <span className="text-sm text-muted-foreground">加载真实K线数据...</span>
        </div>
      ) : replayCandles.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-8 text-center text-sm text-muted-foreground mb-4">暂无K线数据</div>
      ) : (
        <>
        <div className="bg-card border border-border rounded-xl overflow-hidden mb-4">
        {current && (
          <div className="flex items-center gap-4 px-4 py-2 border-b border-border text-xs">
            <span className="text-muted-foreground">{current.time}</span>
              <span>开 <span className="text-foreground">{current.o.toFixed(2)}</span></span>
              <span>高 <span className="text-emerald-400">{current.h.toFixed(2)}</span></span>
              <span>低 <span className="text-red-400">{current.l.toFixed(2)}</span></span>
              <span>收 <span className={current.c >= current.o ? "text-emerald-400" : "text-red-400"}>{current.c.toFixed(2)}</span></span>
              <span>量 <span className="text-foreground">{current.v.toLocaleString()}</span></span>
              {current.signal && (
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${current.signal === "BUY" ? "bg-emerald-500/20 text-emerald-400" : current.signal === "SELL" ? "bg-red-500/20 text-red-400" : "bg-amber-500/20 text-amber-400"}`}>
                  {current.signal === "BUY" ? "买入 B" : current.signal === "SELL" ? "卖出 S" : "平仓 C"}
                </span>
              )}
          </div>
        )}
        <canvas ref={canvasRef} className="w-full" style={{ height: 320 }} />
      </div>

      <div className="flex items-center gap-3 bg-card border border-border rounded-xl p-3">
        <button onClick={() => setCurrentIdx(Math.max(0, currentIdx - 10))} className="p-2 rounded-lg hover:bg-secondary"><SkipBack className="w-4 h-4" /></button>
        <button onClick={() => setCurrentIdx(Math.max(0, currentIdx - 1))} className="p-2 rounded-lg hover:bg-secondary"><ChevronLeft className="w-4 h-4" /></button>
        <button onClick={() => setIsPlaying(!isPlaying)} className={`p-2 rounded-lg ${isPlaying ? "bg-red-500/20 text-red-400" : "bg-primary/20 text-primary"}`}>{isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}</button>
        <button onClick={() => setCurrentIdx(Math.min(replayCandles.length - 1, currentIdx + 1))} className="p-2 rounded-lg hover:bg-secondary"><ChevronRight className="w-4 h-4" /></button>
        <button onClick={() => setCurrentIdx(Math.min(replayCandles.length - 1, currentIdx + 10))} className="p-2 rounded-lg hover:bg-secondary"><SkipForward className="w-4 h-4" /></button>
        <div className="h-6 w-px bg-border mx-1" />
        <div className="flex items-center gap-1">{[0.5, 1, 2, 5, 10].map((s) => <button key={s} onClick={() => setSpeed(s)} className={`px-2 py-1 text-[10px] rounded ${speed === s ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary"}`}>{s}x</button>)}</div>
        <div className="h-6 w-px bg-border mx-1" />
        <div className="flex-1"><input type="range" min={0} max={replayCandles.length - 1} value={currentIdx} onChange={(e) => setCurrentIdx(Number(e.target.value))} className="w-full h-1 appearance-none bg-secondary rounded-full cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:rounded-full" /></div>
        <span className="text-xs text-muted-foreground shrink-0">{currentIdx + 1} / {replayCandles.length}</span>
        </div>
        </>
      )}
      </div>
  );
}
