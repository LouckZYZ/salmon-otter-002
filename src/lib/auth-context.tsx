"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";

interface User {
  id: string;
  email: string;
  username: string;
  avatar_url: string | null;
  membership_level: string;
  membership_expires_at: string | null;
  balance: number;
  is_admin?: boolean;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<{ error?: string }>;
  register: (email: string, username: string, password: string) => Promise<{ error?: string }>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

/** Decode JWT payload without verifying signature (client-side check only) */
function decodeJwt(token: string): { exp?: number; userId?: string } | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const decoded = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return decoded;
  } catch {
    return null;
  }
}

function isTokenExpired(token: string): boolean {
  const payload = decodeJwt(token);
  if (!payload?.exp) return true;
  return Date.now() / 1000 > payload.exp;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const storedToken = localStorage.getItem("token");
    const userId = localStorage.getItem("userId");

    if (!storedToken || !userId) {
      setUser(null);
      setToken(null);
      setLoading(false);
      return;
    }

    // Client-side expiry check
    if (isTokenExpired(storedToken)) {
      localStorage.removeItem("token");
      localStorage.removeItem("userId");
      setUser(null);
      setToken(null);
      setLoading(false);
      return;
    }

    try {
        const res = await fetch("/api/auth/me", {
          headers: { Authorization: `Bearer ${storedToken}` },
        });
        if (res.status === 401) {
          // Token 明确失效才清除
          localStorage.removeItem("token");
          localStorage.removeItem("userId");
          setUser(null);
          setToken(null);
        } else if (res.ok) {
          const data = await res.json();
          setUser(data.user);
          setToken(storedToken);
        } else {
          // 其他错误（网络、500等）保留 token，不强制登出
          setToken(storedToken);
          // 尝试用 Supabase 兜底获取用户信息
          try {
            const { data, error } = await supabase
              .from("users")
              .select("id, email, username, avatar_url, membership_level, membership_expires_at, balance, is_admin")
              .eq("id", userId)
              .single();
            if (!error && data) setUser(data);
          } catch { /* 兜底也失败时保持 token 有效，user 为 null 但不登出 */ }
        }
      } catch {
        // 网络完全断开时保留 token，不清除登录状态
        setToken(storedToken);
      }
      setLoading(false);
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) return { error: data.error || "登录失败" };
      localStorage.setItem("token", data.token);
      localStorage.setItem("userId", data.user.id);
      setToken(data.token);
      setUser(data.user);
      return {};
    } catch {
      return { error: "网络错误" };
    }
  };

  const register = async (email: string, username: string, password: string) => {
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, username, password }),
      });
      const data = await res.json();
      if (!res.ok) return { error: data.error || "注册失败" };
      localStorage.setItem("token", data.token);
      localStorage.setItem("userId", data.user.id);
      setToken(data.token);
      setUser(data.user);
      return {};
    } catch {
      return { error: "网络错误" };
    }
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("userId");
    setUser(null);
    setToken(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

/** Returns a stable authHeaders function that always uses the current token */
export function useAuthHeaders() {
  const { token } = useAuth();
  return React.useCallback(
    () => ({
      "Content-Type": "application/json" as const,
      Authorization: `Bearer ${token ?? ""}`,
    }),
    [token]
  );
}
