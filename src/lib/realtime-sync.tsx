"use client";

/**
 * 全局 Realtime 同步
 * - 订阅 ai_trading_config / quant_tasks / exchange_apis 三张表
 * - 收到变更后 dispatch CustomEvent，各页面监听后调自己的 reload 函数
 *
 * CustomEvent 名称：
 *   "sync:ai_config"       ai_trading_config 有变更
 *   "sync:quant_tasks"     quant_tasks 有变更（INSERT/UPDATE/DELETE）
 *   "sync:exchange_apis"   exchange_apis 有变更（INSERT/UPDATE/DELETE）
 */

import { createContext, useContext, useEffect, ReactNode } from "react";
import { supabase } from "@/lib/supabase";

const RealtimeSyncContext = createContext<null>(null);

export function RealtimeSyncProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    // userId 可能在 mount 时还未写入（用户刚登录），轮询等待
    let channelRef: ReturnType<typeof supabase.channel> | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;

    const tryConnect = () => {
      const userId = typeof window !== "undefined" ? localStorage.getItem("userId") : null;
      if (!userId) return; // 还没登录，继续等

      // 已拿到 userId，停止轮询并建立连接
      if (timer) { clearInterval(timer); timer = null; }

      const dispatch = (name: string, payload?: unknown) => {
        window.dispatchEvent(new CustomEvent(name, { detail: payload }));
      };

      channelRef = supabase
        .channel(`global-sync-${userId}`)

        // ── ai_trading_config ────────────────────────────────────────
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "ai_trading_config", filter: `user_id=eq.${userId}` },
          (payload) => dispatch("sync:ai_config", payload.new)
        )

        // ── quant_tasks ──────────────────────────────────────────────
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "quant_tasks", filter: `user_id=eq.${userId}` },
          (payload) => dispatch("sync:quant_tasks", { event: "INSERT", row: payload.new })
        )
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "quant_tasks", filter: `user_id=eq.${userId}` },
          (payload) => dispatch("sync:quant_tasks", { event: "UPDATE", row: payload.new })
        )
        .on(
          "postgres_changes",
          { event: "DELETE", schema: "public", table: "quant_tasks", filter: `user_id=eq.${userId}` },
          (payload) => dispatch("sync:quant_tasks", { event: "DELETE", row: payload.old })
        )

          // ── exchange_apis ────────────────────────────────────────────
          .on(
            "postgres_changes",
            { event: "INSERT", schema: "public", table: "exchange_apis", filter: `user_id=eq.${userId}` },
            (payload) => dispatch("sync:exchange_apis", { event: "INSERT", row: payload.new })
          )
          .on(
            "postgres_changes",
            { event: "UPDATE", schema: "public", table: "exchange_apis", filter: `user_id=eq.${userId}` },
            (payload) => dispatch("sync:exchange_apis", { event: "UPDATE", row: payload.new })
          )
          .on(
            "postgres_changes",
            { event: "DELETE", schema: "public", table: "exchange_apis", filter: `user_id=eq.${userId}` },
            (payload) => dispatch("sync:exchange_apis", { event: "DELETE", row: payload.old })
          )

          // ── ai_contract_trades（跨设备实时同步持仓/下单/平仓） ──────────
          .on(
            "postgres_changes",
            { event: "INSERT", schema: "public", table: "ai_contract_trades", filter: `user_id=eq.${userId}` },
            (payload) => dispatch("sync:ai_trades", { event: "INSERT", row: payload.new })
          )
          .on(
            "postgres_changes",
            { event: "UPDATE", schema: "public", table: "ai_contract_trades", filter: `user_id=eq.${userId}` },
            (payload) => dispatch("sync:ai_trades", { event: "UPDATE", row: payload.new })
          )
          .on(
            "postgres_changes",
            { event: "DELETE", schema: "public", table: "ai_contract_trades", filter: `user_id=eq.${userId}` },
            (payload) => dispatch("sync:ai_trades", { event: "DELETE", row: payload.old })
          )

          .subscribe();
    };

      // 立即尝试一次，若未登录则每500ms再试
      tryConnect();
    timer = setInterval(tryConnect, 500);

    return () => {
      if (timer) clearInterval(timer);
      if (channelRef) supabase.removeChannel(channelRef);
    };
  }, []);

  return (
    <RealtimeSyncContext.Provider value={null}>
      {children}
    </RealtimeSyncContext.Provider>
  );
}

/** 监听某个同步事件，cb 会收到 detail payload */
export function useRealtimeEvent(eventName: string, cb: (detail: unknown) => void) {
  useEffect(() => {
    const handler = (e: Event) => cb((e as CustomEvent).detail);
    window.addEventListener(eventName, handler);
    return () => window.removeEventListener(eventName, handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventName]);
}

export function useRealtimeSync() {
  return useContext(RealtimeSyncContext);
}
