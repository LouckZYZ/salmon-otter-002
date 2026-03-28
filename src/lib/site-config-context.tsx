"use client";

import React, { createContext, useContext, useState, useEffect } from "react";

interface SiteConfig {
  site_name: string;
  site_logo: string;
  [key: string]: string;
}

const defaultConfig: SiteConfig = { site_name: "知行量化", site_logo: "" };

const SiteConfigContext = createContext<SiteConfig>(defaultConfig);

export function SiteConfigProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<SiteConfig>(defaultConfig);

  useEffect(() => {
    fetch("/api/system-config")
      .then((r) => r.json())
      .then((json) => {
        if (json.data) {
          const newConfig = { ...defaultConfig, ...json.data };
          setConfig(newConfig);
          // 动态更新浏览器标签页标题
          if (newConfig.site_name) {
            document.title = `${newConfig.site_name} - AI智能量化交易平台`;
          }
        }
      })
      .catch(() => {});
  }, []);

  return <SiteConfigContext.Provider value={config}>{children}</SiteConfigContext.Provider>;
}

export function useSiteConfig() {
  return useContext(SiteConfigContext);
}
