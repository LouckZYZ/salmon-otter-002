// ============================================================================
// 交易所统一适配层 - 入口文件 & 工厂函数
// ============================================================================

export * from './types';
export { BaseExchange } from './base';
export { BinanceExchange } from './binance';
export { OkxExchange } from './okx';
export { BybitExchange } from './bybit';
export { BitgetExchange } from './bitget';
export { GateExchange } from './gate';

import type { ExchangeConfig, ExchangeId, IExchange } from './types';
import { ExchangeApiError } from './types';
import { BinanceExchange } from './binance';
import { OkxExchange } from './okx';
import { BybitExchange } from './bybit';
import { BitgetExchange } from './bitget';
import { GateExchange } from './gate';

// --- 工厂函数 ---

const EXCHANGE_CONSTRUCTORS: Record<ExchangeId, new (config: ExchangeConfig) => IExchange> = {
  binance: BinanceExchange,
  okx: OkxExchange,
  bybit: BybitExchange,
  bitget: BitgetExchange,
  gate: GateExchange,
};

/**
 * 创建交易所实例
 * @param config 交易所配置
 * @returns 交易所实例 (未初始化, 需要调用 init())
 */
export function createExchange(config: ExchangeConfig): IExchange {
  const Ctor = EXCHANGE_CONSTRUCTORS[config.exchangeId];
  if (!Ctor) {
    throw new ExchangeApiError({
      code: 'UNSUPPORTED_EXCHANGE',
      message: `Exchange "${config.exchangeId}" is not supported. Supported: ${Object.keys(EXCHANGE_CONSTRUCTORS).join(', ')}`,
      exchange: config.exchangeId,
    });
  }
  return new Ctor(config);
}

/**
 * 创建并初始化交易所实例
 */
export async function createAndInitExchange(config: ExchangeConfig): Promise<IExchange> {
  const exchange = createExchange(config);
  await exchange.init();
  return exchange;
}

// --- 交易所元信息 ---

export interface ExchangeMeta {
  id: ExchangeId;
  name: string;
  logo: string;
  supportedMarkets: ('spot' | 'linear' | 'inverse')[];
  requiresPassphrase: boolean;
  testnetAvailable: boolean;
  websiteUrl: string;
  docsUrl: string;
}

export const EXCHANGE_META: Record<ExchangeId, ExchangeMeta> = {
  binance: {
    id: 'binance',
    name: 'Binance',
    logo: '/exchanges/binance.svg',
    supportedMarkets: ['spot', 'linear', 'inverse'],
    requiresPassphrase: false,
    testnetAvailable: true,
    websiteUrl: 'https://www.binance.com',
    docsUrl: 'https://binance-docs.github.io/apidocs/',
  },
  okx: {
    id: 'okx',
    name: 'OKX',
    logo: '/exchanges/okx.svg',
    supportedMarkets: ['spot', 'linear', 'inverse'],
    requiresPassphrase: true,
    testnetAvailable: true,
    websiteUrl: 'https://www.okx.com',
    docsUrl: 'https://www.okx.com/docs-v5/',
  },
  bybit: {
    id: 'bybit',
    name: 'Bybit',
    logo: '/exchanges/bybit.svg',
    supportedMarkets: ['spot', 'linear', 'inverse'],
    requiresPassphrase: false,
    testnetAvailable: true,
    websiteUrl: 'https://www.bybit.com',
    docsUrl: 'https://bybit-exchange.github.io/docs/',
  },
  bitget: {
    id: 'bitget',
    name: 'Bitget',
    logo: '/exchanges/bitget.svg',
    supportedMarkets: ['spot', 'linear', 'inverse'],
    requiresPassphrase: true,
    testnetAvailable: false,
    websiteUrl: 'https://www.bitget.com',
    docsUrl: 'https://www.bitget.com/api-doc/',
  },
  gate: {
    id: 'gate',
    name: 'Gate.io',
    logo: '/exchanges/gate.svg',
    supportedMarkets: ['spot', 'linear'],
    requiresPassphrase: false,
    testnetAvailable: false,
    websiteUrl: 'https://www.gate.io',
    docsUrl: 'https://www.gate.io/docs/developers/apiv4/',
  },
};

export const SUPPORTED_EXCHANGES: ExchangeId[] = ['binance', 'okx', 'bybit', 'bitget', 'gate'];
