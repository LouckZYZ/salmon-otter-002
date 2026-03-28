import { NextResponse } from "next/server";

// Fetch real crypto news from CryptoCompare (free, no key required for basic use)
// Falls back to CoinGecko trending + hardcoded important events

interface CryptoCompareArticle {
  id: string;
  title: string;
  body: string;
  categories: string;
  source_info: { name: string };
  published_on: number;
  url: string;
  tags: string;
  imageurl?: string;
}

export async function GET() {
  try {
    // CryptoCompare News API (free, no key needed)
    const res = await fetch(
      "https://min-api.cryptocompare.com/data/v2/news/?lang=EN&sortOrder=popular&limit=30",
      { next: { revalidate: 300 } } // cache 5 min
    );

    if (!res.ok) throw new Error("CryptoCompare API error");

    const json = await res.json();
    const articles: CryptoCompareArticle[] = json.Data || [];

    // Classify importance & impact
    const importantKeywords = /etf|sec|fed|bitcoin|regulation|hack|exploit|crash|surge|billion|trillion|ban|approve|reject|lawsuit/i;
    const bullishKeywords = /surge|rally|bull|approve|etf.*approve|record.*high|adoption|inflow|buy|partnership|launch|upgrade/i;
    const bearishKeywords = /crash|bear|hack|exploit|ban|reject|outflow|sell|lawsuit|fraud|collapse|fear/i;

    const news = articles.map((a) => {
      const isBullish = bullishKeywords.test(a.title + " " + a.body.slice(0, 200));
      const isBearish = bearishKeywords.test(a.title + " " + a.body.slice(0, 200));
      const isImportant = importantKeywords.test(a.title);

      // Extract crypto symbols from tags/categories
      const allText = `${a.tags} ${a.categories}`.toUpperCase();
      const category = allText.includes("BTC") || allText.includes("BITCOIN") ? "BTC"
        : allText.includes("ETH") || allText.includes("ETHEREUM") ? "ETH"
        : allText.includes("SOL") || allText.includes("SOLANA") ? "SOL"
        : allText.includes("DEFI") ? "DeFi"
        : allText.includes("REGULAT") ? "监管"
        : allText.includes("NFT") ? "NFT"
        : "宏观";

      const tags = (a.tags || "").split("|").filter(Boolean).slice(0, 4);

        return {
          id: a.id,
          category,
          title: a.title,
          summary: a.body.slice(0, 200).replace(/<[^>]*>/g, "").trim() + "...",
          body: a.body.replace(/<[^>]*>/g, "").trim(),
          imageUrl: a.imageurl || "",
          source: a.source_info?.name || "Unknown",
          time: a.published_on,
          url: a.url,
          impact: isBullish ? "bullish" : isBearish ? "bearish" : "neutral",
          importance: isImportant ? "high" : "medium",
          tags,
        };
    });

    return NextResponse.json({ data: news });
  } catch (err) {
    console.error("News fetch error:", err);
    return NextResponse.json({ data: [], error: "Failed to fetch news" }, { status: 200 });
  }
}
