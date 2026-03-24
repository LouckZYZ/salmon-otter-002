"use client";

import AppLayout from "@/components/app-layout";
import {
  Flame, Clock, TrendingUp, TrendingDown, ExternalLink,
  Filter, RefreshCw, Bookmark, Share2, AlertTriangle,
  Zap, Globe, Loader2, Bell, Minus, ArrowLeft, Languages,
} from "lucide-react";
import { useState, useEffect, useCallback } from "react";

const newsCategories = ["全部", "BTC", "ETH", "SOL", "DeFi", "监管", "宏观", "NFT"];

interface NewsItem {
  id: string;
  category: string;
  title: string;
  summary: string;
  source: string;
  time: number;
  url: string;
  impact: "bullish" | "bearish" | "neutral";
  importance: "high" | "medium";
  tags: string[];
  body?: string;
  imageUrl?: string;
}

function timeAgo(ts: number) {
  const diff = Math.floor(Date.now() / 1000) - ts;
  if (diff < 60) return "刚刚";
  if (diff < 3600) return `${Math.floor(diff / 60)}分钟前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}小时前`;
  return `${Math.floor(diff / 86400)}天前`;
}

function formatDate(ts: number) {
  return new Date(ts * 1000).toLocaleString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

const trendingTokens = [
  { symbol: "BTC", change: 0, volume: "-" },
  { symbol: "ETH", change: 0, volume: "-" },
  { symbol: "SOL", change: 0, volume: "-" },
  { symbol: "XRP", change: 0, volume: "-" },
  { symbol: "DOGE", change: 0, volume: "-" },
];

// Simple translation cache
const translationCache = new Map<string, string>();

async function translateChunk(text: string): Promise<string> {
  if (!text.trim()) return text;
  try {
    const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|zh-CN`);
    const data = await res.json();
    if (data.responseData?.translatedText) {
      return data.responseData.translatedText;
    }
  } catch { /* fall through */ }
  return text;
}

async function translateText(text: string): Promise<string> {
  if (translationCache.has(text)) return translationCache.get(text)!;
  // Split long text into chunks of ~450 chars at sentence boundaries
  const chunks: string[] = [];
  let remaining = text;
  while (remaining.length > 0) {
    if (remaining.length <= 450) {
      chunks.push(remaining);
      break;
    }
    // Find a good break point (sentence end) within 450 chars
    let breakAt = 450;
    const sentenceEnd = remaining.lastIndexOf('. ', breakAt);
    if (sentenceEnd > 200) breakAt = sentenceEnd + 2;
    else {
      const spaceAt = remaining.lastIndexOf(' ', breakAt);
      if (spaceAt > 200) breakAt = spaceAt + 1;
    }
    chunks.push(remaining.slice(0, breakAt));
    remaining = remaining.slice(breakAt);
  }
  // Translate all chunks (sequential to avoid rate limits)
  const translatedChunks: string[] = [];
  for (const chunk of chunks) {
    const translated = await translateChunk(chunk);
    translatedChunks.push(translated);
  }
  const result = translatedChunks.join('');
  translationCache.set(text, result);
  return result;
}

export default function NewsPage() {
  const [selectedCategory, setSelectedCategory] = useState("全部");
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [importantAlerts, setImportantAlerts] = useState<NewsItem[]>([]);
  const [dismissedAlerts, setDismissedAlerts] = useState<Set<string>>(new Set());
  const [tickers, setTickers] = useState(trendingTokens);
  const [selectedNews, setSelectedNews] = useState<NewsItem | null>(null);
  const [showTranslated, setShowTranslated] = useState(false);
  const [translatedTitle, setTranslatedTitle] = useState("");
  const [translatedBody, setTranslatedBody] = useState("");
  const [translating, setTranslating] = useState(false);

  const fetchNews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/market/news");
      const json = await res.json();
      if (json.data && json.data.length > 0) {
        setNews(json.data);
        setImportantAlerts(json.data.filter((n: NewsItem) => n.importance === "high").slice(0, 3));
      } else {
        setError("暂无新闻数据");
      }
    } catch {
      setError("获取新闻失败");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchTickers = useCallback(async () => {
    try {
      const symbols = ["BTC/USDT", "ETH/USDT", "SOL/USDT", "XRP/USDT", "DOGE/USDT"];
      const results = await Promise.allSettled(
        symbols.map((s) =>
          fetch(`/api/exchange/market/klines?exchange=binance&symbol=${encodeURIComponent(s)}&interval=1d&limit=2`)
            .then((r) => r.json())
        )
      );
      const updated = trendingTokens.map((t, i) => {
        const r = results[i];
        if (r.status === "fulfilled" && r.value?.data?.length >= 2) {
          const d = r.value.data;
          const last = d[d.length - 1];
          const prev = d[d.length - 2];
          const change = prev.close ? ((last.close - prev.close) / prev.close) * 100 : 0;
          const vol = last.volume > 1e9 ? `${(last.volume / 1e9).toFixed(1)}B` : last.volume > 1e6 ? `${(last.volume / 1e6).toFixed(0)}M` : `${last.volume.toFixed(0)}`;
          return { ...t, change: Math.round(change * 100) / 100, volume: vol };
        }
        return t;
      });
      setTickers(updated);
    } catch { /* silent */ }
  }, []);

  useEffect(() => { fetchNews(); fetchTickers(); }, [fetchNews, fetchTickers]);

  const filteredNews = selectedCategory === "全部"
    ? news
    : news.filter((n) => n.category === selectedCategory || n.tags.some((t) => t.toUpperCase().includes(selectedCategory)));

  const toggleSave = (id: string) => {
    setSavedIds((prev) => prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]);
  };

  const dismissAlert = (id: string) => {
    setDismissedAlerts((prev) => new Set(prev).add(id));
  };

  const openDetail = (item: NewsItem) => {
    setSelectedNews(item);
    setShowTranslated(false);
    setTranslatedTitle("");
    setTranslatedBody("");
  };

  const handleTranslate = async () => {
    if (!selectedNews) return;
    if (showTranslated && translatedTitle) {
      setShowTranslated(!showTranslated);
      return;
    }
    setTranslating(true);
    try {
      const [tt, tb] = await Promise.all([
        translateText(selectedNews.title),
        translateText(selectedNews.body || selectedNews.summary),
      ]);
      setTranslatedTitle(tt);
      setTranslatedBody(tb);
      setShowTranslated(true);
    } catch { /* silent */ }
    finally { setTranslating(false); }
  };

  const activeAlerts = importantAlerts.filter((a) => !dismissedAlerts.has(a.id));

  // ===== DETAIL VIEW =====
  if (selectedNews) {
    return (
      <AppLayout>
        <div className="h-full overflow-y-auto">
          <div className="max-w-4xl mx-auto px-6 py-6">
            {/* Back button */}
            <button onClick={() => setSelectedNews(null)}
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors">
              <ArrowLeft className="w-4 h-4" /> 返回新闻列表
            </button>

            <div className="glass-card rounded-2xl p-8">
              {/* Category + Impact */}
              <div className="flex items-center gap-2 mb-4">
                <span className="px-2 py-1 rounded bg-secondary text-xs text-muted-foreground">{selectedNews.category}</span>
                <span className={`px-2 py-1 rounded text-xs font-medium ${
                  selectedNews.impact === "bullish" ? "bg-emerald-500/10 text-emerald-400" :
                  selectedNews.impact === "bearish" ? "bg-red-500/10 text-red-400" :
                  "bg-yellow-500/10 text-yellow-400"
                }`}>
                  {selectedNews.impact === "bullish" ? "利好" : selectedNews.impact === "bearish" ? "利空" : "中性"}
                </span>
                {selectedNews.importance === "high" && (
                  <span className="px-2 py-1 rounded bg-orange-500/10 text-orange-400 text-xs font-medium flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> 重大消息
                  </span>
                )}
              </div>

              {/* Title */}
              <h1 className="text-xl font-bold mb-3">
                {showTranslated && translatedTitle ? translatedTitle : selectedNews.title}
              </h1>

              {/* Meta */}
              <div className="flex items-center gap-4 text-sm text-muted-foreground mb-6">
                <span className="flex items-center gap-1"><Globe className="w-4 h-4" /> {selectedNews.source}</span>
                <span className="flex items-center gap-1"><Clock className="w-4 h-4" /> {formatDate(selectedNews.time)}</span>
              </div>

              {/* Image */}
              {selectedNews.imageUrl && (
                <div className="mb-6 rounded-xl overflow-hidden">
                  <img src={selectedNews.imageUrl} alt="" className="w-full h-64 object-cover" />
                </div>
              )}

              {/* Body */}
              <div className="prose prose-invert max-w-none text-sm leading-relaxed text-muted-foreground mb-6 whitespace-pre-wrap">
                {showTranslated && translatedBody
                  ? translatedBody
                  : (selectedNews.body || selectedNews.summary)}
              </div>

              {/* Tags */}
              {selectedNews.tags.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-6">
                  {selectedNews.tags.map((tag) => (
                    <span key={tag} className="px-3 py-1 rounded-full bg-secondary text-xs text-muted-foreground">{tag}</span>
                  ))}
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center gap-3 pt-4 border-t border-border">
                <button onClick={handleTranslate} disabled={translating}
                  className={`px-4 py-2 rounded-lg text-sm flex items-center gap-2 transition-colors ${
                    showTranslated ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground hover:text-foreground"
                  }`}>
                  <Languages className="w-4 h-4" />
                  {translating ? "翻译中..." : showTranslated ? "显示原文" : "翻译为中文"}
                </button>
                <button onClick={() => toggleSave(selectedNews.id)}
                  className={`px-4 py-2 rounded-lg text-sm flex items-center gap-2 ${
                    savedIds.includes(selectedNews.id) ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground hover:text-foreground"
                  }`}>
                  <Bookmark className={`w-4 h-4 ${savedIds.includes(selectedNews.id) ? "fill-current" : ""}`} />
                  {savedIds.includes(selectedNews.id) ? "已收藏" : "收藏"}
                </button>
                <button onClick={() => navigator.clipboard.writeText(selectedNews.url).then(() => alert("链接已复制"))}
                  className="px-4 py-2 rounded-lg bg-secondary text-muted-foreground hover:text-foreground text-sm flex items-center gap-2">
                  <Share2 className="w-4 h-4" /> 分享
                </button>
                <a href={selectedNews.url} target="_blank" rel="noopener noreferrer"
                  className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm flex items-center gap-2 hover:bg-primary/90 ml-auto">
                  <ExternalLink className="w-4 h-4" /> 查看原文
                </a>
              </div>
            </div>
          </div>
        </div>
      </AppLayout>
    );
  }

  // ===== LIST VIEW =====
  return (
    <AppLayout>
      <div className="h-full overflow-y-auto">
        <div className="max-w-7xl mx-auto px-6 py-6">
          {/* Important news alerts */}
          {activeAlerts.length > 0 && (
            <div className="mb-4 space-y-2">
              {activeAlerts.map((alert) => (
                <div key={alert.id} className={`flex items-center gap-3 px-4 py-3 rounded-xl border ${
                  alert.impact === "bullish" ? "bg-emerald-500/5 border-emerald-500/20" :
                  alert.impact === "bearish" ? "bg-red-500/5 border-red-500/20" :
                  "bg-yellow-500/5 border-yellow-500/20"
                }`}>
                  <Bell className={`w-5 h-5 shrink-0 animate-pulse ${
                    alert.impact === "bullish" ? "text-emerald-400" : alert.impact === "bearish" ? "text-red-400" : "text-yellow-400"
                  }`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                        alert.impact === "bullish" ? "bg-emerald-500/20 text-emerald-400" : alert.impact === "bearish" ? "bg-red-500/20 text-red-400" : "bg-yellow-500/20 text-yellow-400"
                      }`}>
                        {alert.impact === "bullish" ? "利好" : alert.impact === "bearish" ? "利空" : "重要"}
                      </span>
                      <span className="text-sm font-medium truncate">{alert.title}</span>
                      <span className="text-[10px] text-muted-foreground shrink-0">{timeAgo(alert.time)}</span>
                    </div>
                  </div>
                  <button onClick={() => openDetail(alert)} className="text-xs text-primary hover:underline shrink-0">详情</button>
                  <button onClick={() => dismissAlert(alert.id)} className="text-muted-foreground hover:text-foreground shrink-0"><Minus className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
          )}

          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold flex items-center gap-2">
                <Flame className="w-6 h-6 text-orange-500" /> 热点信息
              </h2>
              <p className="text-sm text-muted-foreground mt-1">实时追踪加密市场重要动态与热点事件</p>
            </div>
            <button onClick={fetchNews} disabled={loading}
              className="px-3 py-2 rounded-lg bg-secondary hover:bg-secondary/80 text-sm flex items-center gap-2 disabled:opacity-50">
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /> 刷新
            </button>
          </div>

          {/* Trending tokens */}
          <div className="glass-card rounded-xl p-4 mb-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-medium flex items-center gap-1.5"><Zap className="w-4 h-4 text-primary" /> 热门币种 (24H)</h3>
            </div>
            <div className="grid grid-cols-5 gap-4">
              {tickers.map((token) => (
                <div key={token.symbol} className="flex items-center justify-between text-xs bg-secondary/30 rounded-lg p-3">
                  <span className="text-foreground font-medium">{token.symbol}</span>
                  <span className="text-muted-foreground font-mono">Vol {token.volume}</span>
                  <span className={`font-mono font-bold ${token.change >= 0 ? "text-profit" : "text-loss"}`}>
                    {token.change >= 0 ? "+" : ""}{token.change.toFixed(2)}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Category filter */}
          <div className="flex items-center gap-2 mb-4">
            <Filter className="w-4 h-4 text-muted-foreground" />
            {newsCategories.map((cat) => (
              <button key={cat} onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs transition-colors ${
                  selectedCategory === cat ? "bg-primary text-primary-foreground font-medium" : "bg-secondary text-muted-foreground hover:text-foreground"
                }`}>
                {cat}
              </button>
            ))}
            <span className="text-[10px] text-muted-foreground ml-2">{filteredNews.length} 条新闻</span>
          </div>

          {/* Loading / Error */}
          {loading && news.length === 0 && (
            <div className="text-center py-20"><Loader2 className="w-8 h-8 mx-auto animate-spin opacity-30 mb-3" /><p className="text-muted-foreground">加载新闻中...</p></div>
          )}
          {error && news.length === 0 && (
            <div className="text-center py-20 text-muted-foreground"><p>{error}</p></div>
          )}

          {/* News list */}
          <div className="space-y-3">
            {filteredNews.map((item) => (
              <div key={item.id}
                className={`glass-card rounded-xl p-5 hover:border-primary/20 transition-colors cursor-pointer ${
                  item.importance === "high" ? "border-l-2 border-l-yellow-500/50" : ""
                }`}
                onClick={() => openDetail(item)}
              >
                <div className="flex items-start gap-4">
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                    item.impact === "bullish" ? "bg-profit/10" : item.impact === "bearish" ? "bg-loss/10" : "bg-secondary"
                  }`}>
                    {item.impact === "bullish" ? <TrendingUp className="w-5 h-5 text-profit" /> :
                     item.impact === "bearish" ? <TrendingDown className="w-5 h-5 text-loss" /> :
                     <Minus className="w-5 h-5 text-muted-foreground" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1.5">
                      {item.importance === "high" && (
                        <span className="px-1.5 py-0.5 rounded bg-loss/10 text-loss text-[10px] font-medium flex items-center gap-0.5 shrink-0">
                          <AlertTriangle className="w-3 h-3" /> 重要
                        </span>
                      )}
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-secondary text-muted-foreground shrink-0">{item.category}</span>
                      <h3 className="text-sm font-medium text-foreground line-clamp-1">{item.title}</h3>
                    </div>
                    <p className="text-xs text-muted-foreground mb-3 line-clamp-2">{item.summary}</p>
                    {item.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-3">
                        {item.tags.map((tag) => (
                          <span key={tag} className="px-2 py-0.5 rounded-full bg-secondary text-[10px] text-muted-foreground">{tag}</span>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
                      <span className="flex items-center gap-1"><Globe className="w-3 h-3" /> {item.source}</span>
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {timeAgo(item.time)}</span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => toggleSave(item.id)}
                      className={`p-2 rounded-lg transition-colors ${savedIds.includes(item.id) ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground hover:text-foreground"}`}
                      title="收藏">
                      <Bookmark className={`w-4 h-4 ${savedIds.includes(item.id) ? "fill-current" : ""}`} />
                    </button>
                    <a href={item.url} target="_blank" rel="noopener noreferrer"
                      className="p-2 rounded-lg bg-secondary text-muted-foreground hover:text-foreground" title="查看原文">
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
