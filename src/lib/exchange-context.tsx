"use client";

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import { supabase } from "@/lib/supabase";

export type ExchangeId = "binance" | "okx" | "bybit" | "bitget" | "gate";

interface ExchangeMeta {
  id: ExchangeId;
  name: string;
  nameZh: string;
  color: string;
}

export const EXCHANGES: ExchangeMeta[] = [
  { id: "binance", name: "Binance", nameZh: "币安", color: "#f0b90b" },
  { id: "okx", name: "OKX", nameZh: "欧易", color: "#fff" },
  { id: "bybit", name: "Bybit", nameZh: "Bybit", color: "#f7a600" },
  { id: "bitget", name: "Bitget", nameZh: "Bitget", color: "#00b894" },
  { id: "gate", name: "Gate.io", nameZh: "芝麻", color: "#2354e6" },
];

interface ExchangeContextType {
  exchangeId: ExchangeId;
  exchangeMeta: ExchangeMeta;
  setExchangeId: (id: ExchangeId) => void;
}

const ExchangeContext = createContext<ExchangeContextType>({
  exchangeId: "binance",
  exchangeMeta: EXCHANGES[0],
  setExchangeId: () => {},
});

const STORAGE_KEY = "zhixing_exchange_id";

export function ExchangeProvider({ children }: { children: ReactNode }) {
  const [exchangeId, setExchangeIdState] = useState<ExchangeId>("binance");

  // 从 localStorage + DB 加载选中交易所
  useEffect(() => {
    // 先从 localStorage 快速恢复（避免闪烁）
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && EXCHANGES.some((e) => e.id === stored)) {
      setExchangeIdState(stored as ExchangeId);
    }

    // 再从 DB 加载（跨设备同步）
    const token = localStorage.getItem("token");
    if (!token) return;

    fetch("/api/ai-trading-config", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((json) => {
        const ex = json?.config?.selected_exchange;
        if (ex && EXCHANGES.some((e) => e.id === ex)) {
          setExchangeIdState(ex as ExchangeId);
          localStorage.setItem(STORAGE_KEY, ex);
        }
      })
      .catch(() => {});

    // 订阅 Realtime 推送（其他设备改了交易所立刻同步）
    const userId = localStorage.getItem("userId");
    if (!userId) return;

    const channel = supabase
      .channel(`exchange-sync-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "ai_trading_config",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const newEx = (payload.new as Record<string, unknown>)?.selected_exchange as string | undefined;
          if (newEx && EXCHANGES.some((e) => e.id === newEx)) {
            setExchangeIdState(newEx as ExchangeId);
            localStorage.setItem(STORAGE_KEY, newEx);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const setExchangeId = useCallback((id: ExchangeId) => {
    setExchangeIdState(id);
    localStorage.setItem(STORAGE_KEY, id);

    // 同步保存到DB（跨设备实时同步）
    const token = localStorage.getItem("token");
    if (!token) return;
    fetch("/api/ai-trading-config", {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ selected_exchange: id }),
    }).catch(() => {});
  }, []);

  const exchangeMeta = EXCHANGES.find((e) => e.id === exchangeId) || EXCHANGES[0];

  return (
    <ExchangeContext.Provider value={{ exchangeId, exchangeMeta, setExchangeId }}>
      {children}
    </ExchangeContext.Provider>
  );
}

export function useExchange() {
  return useContext(ExchangeContext);
}
