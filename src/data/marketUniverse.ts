import type {
  Asset,
  ChecklistItem,
  ChecklistResult,
  LiveQuoteEntry,
  MarketSecurity,
  PriceAlert,
  Transaction,
  ValuationResult,
} from '../types';
import { PERFORMANCE_SERIES } from './syntheticData';

/* ============================================================================
 * 1. Rich 22-Asset Market Universe (Carteira + Descoberta B3, FIIs & EUA)
 * ============================================================================ */
export const MARKET_UNIVERSE: MarketSecurity[] = [
  // --- AÇÕES BR ---
  {
    id: 'itub4',
    ticker: 'ITUB4',
    name: 'Itaú Unibanco PN',
    assetClass: 'Ações BR',
    sector: 'Financeiro',
    currency: 'BRL',
    referencePrice: 36.4,
    fxRate: 1,
    brandBg: '#1E3A8A',
    brandFg: '#F59E0B',
    brandCode: 'IT',
    sparkline: [31.2, 31.8, 32.5, 32.1, 33.4, 34.0, 33.8, 34.9, 35.2, 35.6, 36.0, 36.4],
    fundamentals: {
      pl: 8.6,
      pvp: 1.78,
      evEbitda: null,
      psr: 1.95,
      lpa: 4.23,
      vpa: 20.45,
      dy12m: 7.42,
      payoutPct: 62.5,
      roePct: 21.8,
      roicPct: null,
      roaPct: 1.55,
      margemBrutaPct: 48.2,
      margemEbitdaPct: null,
      margemLiquidaPct: 22.4,
      divLiqEbitda: null,
      divLiqPl: null,
      liquidezCorrente: null,
      cagrReceita5aPct: 10.4,
      cagrLucro5aPct: 13.8,
      valorMercadoBi: 356.2,
      liquidezMediaM: 890.5,
    },
    annualDps5y: [1.55, 1.88, 2.25, 2.52, 2.7],
    dre5y: [
      { year: 2022, revenueBn: 141.2, ebitdaBn: null, netIncomeBn: 30.8, netMarginPct: 21.8 },
      { year: 2023, revenueBn: 155.8, ebitdaBn: null, netIncomeBn: 35.6, netMarginPct: 22.8 },
      { year: 2024, revenueBn: 168.4, ebitdaBn: null, netIncomeBn: 40.2, netMarginPct: 23.9 },
      { year: 2025, revenueBn: 179.0, ebitdaBn: null, netIncomeBn: 41.8, netMarginPct: 23.4 },
      { year: 2026, revenueBn: 192.5, ebitdaBn: null, netIncomeBn: 43.1, netMarginPct: 22.4 },
    ],
    beta: 0.92,
    annualVolatilityPct: 19.4,
    correlationGroup: 'bancos',
  },
  {
    id: 'wege3',
    ticker: 'WEGE3',
    name: 'WEG S.A. ON',
    assetClass: 'Ações BR',
    sector: 'Bens Industriais',
    currency: 'BRL',
    referencePrice: 52.1,
    fxRate: 1,
    brandBg: '#0369A1',
    brandFg: '#E0F2FE',
    brandCode: 'WG',
    sparkline: [39.8, 41.0, 42.3, 41.6, 44.1, 45.8, 47.0, 48.2, 47.9, 49.5, 50.8, 52.1],
    fundamentals: {
      pl: 34.2,
      pvp: 10.6,
      evEbitda: 24.8,
      psr: 5.7,
      lpa: 1.52,
      vpa: 4.91,
      dy12m: 1.48,
      payoutPct: 50.2,
      roePct: 31.4,
      roicPct: 34.2,
      roaPct: 17.8,
      margemBrutaPct: 33.8,
      margemEbitdaPct: 22.6,
      margemLiquidaPct: 16.9,
      divLiqEbitda: -0.45,
      divLiqPl: -0.18,
      liquidezCorrente: 2.05,
      cagrReceita5aPct: 19.8,
      cagrLucro5aPct: 24.1,
      valorMercadoBi: 218.6,
      liquidezMediaM: 420.0,
    },
    annualDps5y: [0.46, 0.54, 0.62, 0.71, 0.77],
    dre5y: [
      { year: 2022, revenueBn: 29.9, ebitdaBn: 5.6, netIncomeBn: 4.2, netMarginPct: 14.0 },
      { year: 2023, revenueBn: 32.5, ebitdaBn: 7.1, netIncomeBn: 5.7, netMarginPct: 17.5 },
      { year: 2024, revenueBn: 37.8, ebitdaBn: 8.5, netIncomeBn: 6.2, netMarginPct: 16.4 },
      { year: 2025, revenueBn: 41.4, ebitdaBn: 9.4, netIncomeBn: 6.9, netMarginPct: 16.7 },
      { year: 2026, revenueBn: 45.2, ebitdaBn: 10.2, netIncomeBn: 7.6, netMarginPct: 16.9 },
    ],
    beta: 0.78,
    annualVolatilityPct: 24.8,
    correlationGroup: 'industria',
  },
  {
    id: 'bbas3',
    ticker: 'BBAS3',
    name: 'Banco do Brasil ON',
    assetClass: 'Ações BR',
    sector: 'Financeiro',
    currency: 'BRL',
    referencePrice: 27.8,
    fxRate: 1,
    brandBg: '#CA8A04',
    brandFg: '#1E3A8A',
    brandCode: 'BB',
    sparkline: [25.2, 26.0, 26.4, 25.8, 26.9, 27.5, 26.8, 27.2, 27.9, 27.4, 28.0, 27.8],
    fundamentals: {
      pl: 4.3,
      pvp: 0.86,
      evEbitda: null,
      psr: 1.12,
      lpa: 6.46,
      vpa: 32.32,
      dy12m: 9.85,
      payoutPct: 45.0,
      roePct: 20.6,
      roicPct: null,
      roaPct: 1.52,
      margemBrutaPct: 42.1,
      margemEbitdaPct: null,
      margemLiquidaPct: 24.8,
      divLiqEbitda: null,
      divLiqPl: null,
      liquidezCorrente: null,
      cagrReceita5aPct: 11.6,
      cagrLucro5aPct: 17.4,
      valorMercadoBi: 158.9,
      liquidezMediaM: 610.2,
    },
    annualDps5y: [1.92, 2.28, 2.55, 2.68, 2.74],
    dre5y: [
      { year: 2022, revenueBn: 112.4, ebitdaBn: null, netIncomeBn: 31.8, netMarginPct: 28.3 },
      { year: 2023, revenueBn: 126.1, ebitdaBn: null, netIncomeBn: 35.6, netMarginPct: 28.2 },
      { year: 2024, revenueBn: 138.0, ebitdaBn: null, netIncomeBn: 37.9, netMarginPct: 27.5 },
      { year: 2025, revenueBn: 145.5, ebitdaBn: null, netIncomeBn: 36.8, netMarginPct: 25.3 },
      { year: 2026, revenueBn: 151.2, ebitdaBn: null, netIncomeBn: 37.5, netMarginPct: 24.8 },
    ],
    beta: 1.04,
    annualVolatilityPct: 23.6,
    correlationGroup: 'bancos',
  },
  {
    id: 'petr4',
    ticker: 'PETR4',
    name: 'Petrobras PN',
    assetClass: 'Ações BR',
    sector: 'Petróleo e Gás',
    currency: 'BRL',
    referencePrice: 38.9,
    fxRate: 1,
    brandBg: '#166534',
    brandFg: '#FEF08A',
    brandCode: 'PT',
    sparkline: [35.4, 36.1, 37.8, 36.9, 38.2, 37.5, 39.1, 38.4, 37.9, 38.8, 39.2, 38.9],
    fundamentals: {
      pl: 5.4,
      pvp: 1.24,
      evEbitda: 3.1,
      psr: 1.02,
      lpa: 7.2,
      vpa: 31.37,
      dy12m: 13.4,
      payoutPct: 68.0,
      roePct: 22.9,
      roicPct: 18.4,
      roaPct: 9.2,
      margemBrutaPct: 51.4,
      margemEbitdaPct: 48.2,
      margemLiquidaPct: 19.6,
      divLiqEbitda: 0.92,
      divLiqPl: 0.58,
      liquidezCorrente: 1.18,
      cagrReceita5aPct: 9.2,
      cagrLucro5aPct: 11.5,
      valorMercadoBi: 504.2,
      liquidezMediaM: 1620.0,
    },
    annualDps5y: [6.7, 5.4, 4.9, 5.1, 5.21],
    dre5y: [
      { year: 2022, revenueBn: 641.2, ebitdaBn: 340.5, netIncomeBn: 188.3, netMarginPct: 29.4 },
      { year: 2023, revenueBn: 511.9, ebitdaBn: 262.2, netIncomeBn: 124.6, netMarginPct: 24.3 },
      { year: 2024, revenueBn: 498.4, ebitdaBn: 244.1, netIncomeBn: 102.5, netMarginPct: 20.6 },
      { year: 2025, revenueBn: 486.0, ebitdaBn: 235.8, netIncomeBn: 95.8, netMarginPct: 19.7 },
      { year: 2026, revenueBn: 492.5, ebitdaBn: 237.4, netIncomeBn: 96.5, netMarginPct: 19.6 },
    ],
    beta: 1.28,
    annualVolatilityPct: 30.2,
    correlationGroup: 'commodities',
  },
  {
    id: 'vale3',
    ticker: 'VALE3',
    name: 'Vale S.A. ON',
    assetClass: 'Ações BR',
    sector: 'Mineração',
    currency: 'BRL',
    referencePrice: 61.5,
    fxRate: 1,
    brandBg: '#0F766E',
    brandFg: '#FEF08A',
    brandCode: 'VL',
    sparkline: [58.0, 59.4, 57.2, 60.1, 61.8, 59.5, 62.4, 60.9, 61.2, 62.0, 61.1, 61.5],
    fundamentals: {
      pl: 6.8,
      pvp: 1.32,
      evEbitda: 4.1,
      psr: 1.34,
      lpa: 9.04,
      vpa: 46.59,
      dy12m: 8.95,
      payoutPct: 58.4,
      roePct: 19.4,
      roicPct: 16.2,
      roaPct: 8.6,
      margemBrutaPct: 40.5,
      margemEbitdaPct: 41.8,
      margemLiquidaPct: 20.4,
      divLiqEbitda: 0.78,
      divLiqPl: 0.34,
      liquidezCorrente: 1.42,
      cagrReceita5aPct: 4.8,
      cagrLucro5aPct: 6.2,
      valorMercadoBi: 279.1,
      liquidezMediaM: 1280.0,
    },
    annualDps5y: [6.4, 5.1, 4.8, 5.2, 5.5],
    dre5y: [
      { year: 2022, revenueBn: 226.5, ebitdaBn: 102.4, netIncomeBn: 95.9, netMarginPct: 42.3 },
      { year: 2023, revenueBn: 208.1, ebitdaBn: 88.6, netIncomeBn: 40.2, netMarginPct: 19.3 },
      { year: 2024, revenueBn: 212.4, ebitdaBn: 89.2, netIncomeBn: 42.1, netMarginPct: 19.8 },
      { year: 2025, revenueBn: 216.0, ebitdaBn: 90.8, netIncomeBn: 43.4, netMarginPct: 20.1 },
      { year: 2026, revenueBn: 221.3, ebitdaBn: 92.5, netIncomeBn: 45.1, netMarginPct: 20.4 },
    ],
    beta: 1.15,
    annualVolatilityPct: 27.8,
    correlationGroup: 'commodities',
  },
  {
    id: 'bbse3',
    ticker: 'BBSE3',
    name: 'BB Seguridade ON',
    assetClass: 'Ações BR',
    sector: 'Seguros',
    currency: 'BRL',
    referencePrice: 36.2,
    fxRate: 1,
    brandBg: '#1D4ED8',
    brandFg: '#FDE047',
    brandCode: 'BS',
    sparkline: [32.1, 32.8, 33.4, 33.0, 34.1, 34.6, 35.0, 34.8, 35.5, 35.9, 36.4, 36.2],
    fundamentals: {
      pl: 8.4,
      pvp: 6.1,
      evEbitda: null,
      psr: null,
      lpa: 4.31,
      vpa: 5.93,
      dy12m: 10.1,
      payoutPct: 84.5,
      roePct: 72.4,
      roicPct: null,
      roaPct: 41.2,
      margemBrutaPct: null,
      margemEbitdaPct: null,
      margemLiquidaPct: 78.5,
      divLiqEbitda: null,
      divLiqPl: null,
      liquidezCorrente: 1.88,
      cagrReceita5aPct: 12.2,
      cagrLucro5aPct: 16.5,
      valorMercadoBi: 72.4,
      liquidezMediaM: 215.4,
    },
    annualDps5y: [2.42, 2.95, 3.31, 3.52, 3.66],
    dre5y: [
      { year: 2022, revenueBn: 7.4, ebitdaBn: null, netIncomeBn: 6.0, netMarginPct: 81.1 },
      { year: 2023, revenueBn: 9.6, ebitdaBn: null, netIncomeBn: 7.7, netMarginPct: 80.2 },
      { year: 2024, revenueBn: 10.2, ebitdaBn: null, netIncomeBn: 8.1, netMarginPct: 79.4 },
      { year: 2025, revenueBn: 10.6, ebitdaBn: null, netIncomeBn: 8.4, netMarginPct: 79.2 },
      { year: 2026, revenueBn: 11.1, ebitdaBn: null, netIncomeBn: 8.7, netMarginPct: 78.5 },
    ],
    beta: 0.62,
    annualVolatilityPct: 17.5,
    correlationGroup: 'bancos',
  },
  {
    id: 'taee11',
    ticker: 'TAEE11',
    name: 'Taesa Unit',
    assetClass: 'Ações BR',
    sector: 'Energia Elétrica',
    currency: 'BRL',
    referencePrice: 34.8,
    fxRate: 1,
    brandBg: '#0E7490',
    brandFg: '#ECFEFF',
    brandCode: 'TA',
    sparkline: [33.2, 33.8, 34.1, 33.6, 34.2, 34.5, 34.0, 34.6, 34.9, 34.5, 35.1, 34.8],
    fundamentals: {
      pl: 8.9,
      pvp: 1.65,
      evEbitda: 8.4,
      psr: 3.4,
      lpa: 3.91,
      vpa: 21.09,
      dy12m: 9.2,
      payoutPct: 81.0,
      roePct: 18.6,
      roicPct: 12.1,
      roaPct: 6.8,
      margemBrutaPct: 79.2,
      margemEbitdaPct: 81.5,
      margemLiquidaPct: 44.2,
      divLiqEbitda: 3.7,
      divLiqPl: 1.32,
      liquidezCorrente: 1.65,
      cagrReceita5aPct: 8.4,
      cagrLucro5aPct: 7.2,
      valorMercadoBi: 12.0,
      liquidezMediaM: 68.4,
    },
    annualDps5y: [3.15, 3.22, 3.05, 3.12, 3.2],
    dre5y: [
      { year: 2022, revenueBn: 3.1, ebitdaBn: 2.5, netIncomeBn: 1.45, netMarginPct: 46.8 },
      { year: 2023, revenueBn: 3.2, ebitdaBn: 2.6, netIncomeBn: 1.38, netMarginPct: 43.1 },
      { year: 2024, revenueBn: 3.3, ebitdaBn: 2.7, netIncomeBn: 1.42, netMarginPct: 43.0 },
      { year: 2025, revenueBn: 3.4, ebitdaBn: 2.8, netIncomeBn: 1.48, netMarginPct: 43.5 },
      { year: 2026, revenueBn: 3.5, ebitdaBn: 2.85, netIncomeBn: 1.55, netMarginPct: 44.2 },
    ],
    beta: 0.48,
    annualVolatilityPct: 14.6,
    correlationGroup: 'utilities',
  },
  {
    id: 'egie3',
    ticker: 'EGIE3',
    name: 'Engie Brasil ON',
    assetClass: 'Ações BR',
    sector: 'Energia Elétrica',
    currency: 'BRL',
    referencePrice: 43.6,
    fxRate: 1,
    brandBg: '#0284C7',
    brandFg: '#FFFFFF',
    brandCode: 'EG',
    sparkline: [39.5, 40.2, 40.8, 41.1, 41.9, 42.3, 41.8, 42.6, 43.0, 42.8, 43.4, 43.6],
    fundamentals: {
      pl: 9.8,
      pvp: 2.75,
      evEbitda: 7.2,
      psr: 3.12,
      lpa: 4.45,
      vpa: 15.85,
      dy12m: 7.15,
      payoutPct: 70.0,
      roePct: 28.4,
      roicPct: 15.8,
      roaPct: 8.1,
      margemBrutaPct: 54.2,
      margemEbitdaPct: 65.4,
      margemLiquidaPct: 31.8,
      divLiqEbitda: 2.45,
      divLiqPl: 1.42,
      liquidezCorrente: 1.52,
      cagrReceita5aPct: 6.5,
      cagrLucro5aPct: 10.2,
      valorMercadoBi: 35.6,
      liquidezMediaM: 84.2,
    },
    annualDps5y: [2.78, 2.91, 2.95, 3.04, 3.12],
    dre5y: [
      { year: 2022, revenueBn: 11.9, ebitdaBn: 6.9, netIncomeBn: 2.66, netMarginPct: 22.4 },
      { year: 2023, revenueBn: 10.7, ebitdaBn: 7.2, netIncomeBn: 3.43, netMarginPct: 32.1 },
      { year: 2024, revenueBn: 11.2, ebitdaBn: 7.4, netIncomeBn: 3.55, netMarginPct: 31.7 },
      { year: 2025, revenueBn: 11.6, ebitdaBn: 7.6, netIncomeBn: 3.68, netMarginPct: 31.7 },
      { year: 2026, revenueBn: 12.0, ebitdaBn: 7.85, netIncomeBn: 3.82, netMarginPct: 31.8 },
    ],
    beta: 0.56,
    annualVolatilityPct: 16.2,
    correlationGroup: 'utilities',
  },
  {
    id: 'sapr11',
    ticker: 'SAPR11',
    name: 'Sanepar Unit',
    assetClass: 'Ações BR',
    sector: 'Saneamento',
    currency: 'BRL',
    referencePrice: 28.4,
    fxRate: 1,
    brandBg: '#0369A1',
    brandFg: '#BAE6FD',
    brandCode: 'SP',
    sparkline: [24.2, 24.8, 25.4, 25.1, 26.0, 26.5, 26.9, 27.1, 27.5, 27.8, 28.1, 28.4],
    fundamentals: {
      pl: 5.8,
      pvp: 0.82,
      evEbitda: 4.6,
      psr: 1.32,
      lpa: 4.9,
      vpa: 34.63,
      dy12m: 6.45,
      payoutPct: 37.5,
      roePct: 14.8,
      roicPct: 11.4,
      roaPct: 7.9,
      margemBrutaPct: 58.6,
      margemEbitdaPct: 45.2,
      margemLiquidaPct: 23.1,
      divLiqEbitda: 1.65,
      divLiqPl: 0.48,
      liquidezCorrente: 1.48,
      cagrReceita5aPct: 8.9,
      cagrLucro5aPct: 9.8,
      valorMercadoBi: 8.6,
      liquidezMediaM: 42.6,
    },
    annualDps5y: [1.38, 1.48, 1.62, 1.74, 1.83],
    dre5y: [
      { year: 2022, revenueBn: 5.68, ebitdaBn: 2.31, netIncomeBn: 1.15, netMarginPct: 20.2 },
      { year: 2023, revenueBn: 6.28, ebitdaBn: 2.84, netIncomeBn: 1.5, netMarginPct: 23.9 },
      { year: 2024, revenueBn: 6.62, ebitdaBn: 2.98, netIncomeBn: 1.54, netMarginPct: 23.3 },
      { year: 2025, revenueBn: 6.95, ebitdaBn: 3.12, netIncomeBn: 1.61, netMarginPct: 23.2 },
      { year: 2026, revenueBn: 7.25, ebitdaBn: 3.28, netIncomeBn: 1.68, netMarginPct: 23.1 },
    ],
    beta: 0.65,
    annualVolatilityPct: 18.9,
    correlationGroup: 'utilities',
  },
  {
    id: 'prio3',
    ticker: 'PRIO3',
    name: 'PRIO S.A. ON',
    assetClass: 'Ações BR',
    sector: 'Petróleo e Gás',
    currency: 'BRL',
    referencePrice: 44.2,
    fxRate: 1,
    brandBg: '#7C2D12',
    brandFg: '#FDBA74',
    brandCode: 'PR',
    sparkline: [41.2, 42.5, 40.8, 43.1, 44.8, 42.9, 45.2, 43.7, 44.1, 45.0, 43.9, 44.2],
    fundamentals: {
      pl: 7.6,
      pvp: 2.15,
      evEbitda: 4.5,
      psr: 2.85,
      lpa: 5.82,
      vpa: 20.56,
      dy12m: 0.85,
      payoutPct: 6.5,
      roePct: 28.2,
      roicPct: 22.4,
      roaPct: 14.5,
      margemBrutaPct: 68.4,
      margemEbitdaPct: 74.2,
      margemLiquidaPct: 38.4,
      divLiqEbitda: 1.12,
      divLiqPl: 0.56,
      liquidezCorrente: 2.25,
      cagrReceita5aPct: 38.4,
      cagrLucro5aPct: 42.1,
      valorMercadoBi: 39.4,
      liquidezMediaM: 385.0,
    },
    annualDps5y: [0, 0, 0.12, 0.25, 0.38],
    dre5y: [
      { year: 2022, revenueBn: 6.5, ebitdaBn: 4.8, netIncomeBn: 3.6, netMarginPct: 55.4 },
      { year: 2023, revenueBn: 11.4, ebitdaBn: 8.6, netIncomeBn: 5.2, netMarginPct: 45.6 },
      { year: 2024, revenueBn: 12.8, ebitdaBn: 9.5, netIncomeBn: 4.9, netMarginPct: 38.3 },
      { year: 2025, revenueBn: 13.6, ebitdaBn: 10.1, netIncomeBn: 5.2, netMarginPct: 38.2 },
      { year: 2026, revenueBn: 14.4, ebitdaBn: 10.7, netIncomeBn: 5.5, netMarginPct: 38.4 },
    ],
    beta: 1.32,
    annualVolatilityPct: 33.4,
    correlationGroup: 'commodities',
  },

  // --- FIIs ---
  {
    id: 'hglg11',
    ticker: 'HGLG11',
    name: 'Pátria Logística FII',
    assetClass: 'FIIs',
    sector: 'Logística',
    currency: 'BRL',
    referencePrice: 163.2,
    fxRate: 1,
    brandBg: '#312E81',
    brandFg: '#C4B5FD',
    brandCode: 'HG',
    sparkline: [159.4, 160.1, 158.9, 160.5, 161.2, 162.0, 161.4, 162.3, 161.9, 162.7, 162.9, 163.2],
    fundamentals: {
      pl: null,
      pvp: 0.99,
      evEbitda: null,
      psr: null,
      lpa: null,
      vpa: 164.85,
      dy12m: 8.46,
      payoutPct: 95.0,
      roePct: null,
      roicPct: null,
      roaPct: null,
      margemBrutaPct: null,
      margemEbitdaPct: null,
      margemLiquidaPct: null,
      divLiqEbitda: null,
      divLiqPl: null,
      liquidezCorrente: null,
      cagrReceita5aPct: null,
      cagrLucro5aPct: null,
      valorMercadoBi: 5.52,
      liquidezMediaM: 9.8,
    },
    annualDps5y: [13.2, 13.5, 13.6, 13.8, 13.8],
    dre5y: [],
    fiiMetrics: {
      tipoFii: 'Tijolo',
      segmentoFii: 'Logística',
      vacanciaFisicaPct: 4.2,
      capRatePct: 8.7,
      liquidezDiariaM: 9.8,
      patrimonioLiquidoBi: 5.58,
      cotistasMil: 498,
      ultimoRendimento: 1.1,
      vpPorCota: 164.85,
      taxaAdmPct: 0.6,
      imoveisCount: 24,
    },
    beta: 0.34,
    annualVolatilityPct: 10.2,
    correlationGroup: 'fii_tijolo',
  },
  {
    id: 'mxrf11',
    ticker: 'MXRF11',
    name: 'Maxi Renda FII',
    assetClass: 'FIIs',
    sector: 'Papel / CRI',
    currency: 'BRL',
    referencePrice: 10.35,
    fxRate: 1,
    brandBg: '#065F46',
    brandFg: '#A7F3D0',
    brandCode: 'MX',
    sparkline: [10.12, 10.18, 10.2, 10.15, 10.22, 10.25, 10.21, 10.28, 10.3, 10.29, 10.33, 10.35],
    fundamentals: {
      pl: null,
      pvp: 1.04,
      evEbitda: null,
      psr: null,
      lpa: null,
      vpa: 9.95,
      dy12m: 11.58,
      payoutPct: 96.5,
      roePct: null,
      roicPct: null,
      roaPct: null,
      margemBrutaPct: null,
      margemEbitdaPct: null,
      margemLiquidaPct: null,
      divLiqEbitda: null,
      divLiqPl: null,
      liquidezCorrente: null,
      cagrReceita5aPct: null,
      cagrLucro5aPct: null,
      valorMercadoBi: 4.52,
      liquidezMediaM: 12.4,
    },
    annualDps5y: [1.14, 1.24, 1.26, 1.18, 1.2],
    dre5y: [],
    fiiMetrics: {
      tipoFii: 'Papel',
      segmentoFii: 'Papel / CRI',
      vacanciaFisicaPct: null,
      capRatePct: null,
      liquidezDiariaM: 12.4,
      patrimonioLiquidoBi: 4.35,
      cotistasMil: 1180,
      ultimoRendimento: 0.1,
      vpPorCota: 9.95,
      taxaAdmPct: 0.9,
      imoveisCount: null,
    },
    beta: 0.28,
    annualVolatilityPct: 9.4,
    correlationGroup: 'fii_papel',
  },
  {
    id: 'kncr11',
    ticker: 'KNCR11',
    name: 'Kinea Rendimentos Imob. FII',
    assetClass: 'FIIs',
    sector: 'Papel / CRI',
    currency: 'BRL',
    referencePrice: 102.8,
    fxRate: 1,
    brandBg: '#1E293B',
    brandFg: '#38BDF8',
    brandCode: 'KN',
    sparkline: [100.5, 101.2, 101.0, 101.6, 102.0, 101.8, 102.2, 102.4, 102.1, 102.5, 102.7, 102.8],
    fundamentals: {
      pl: null,
      pvp: 1.01,
      evEbitda: null,
      psr: null,
      lpa: null,
      vpa: 101.78,
      dy12m: 11.42,
      payoutPct: 97.0,
      roePct: null,
      roicPct: null,
      roaPct: null,
      margemBrutaPct: null,
      margemEbitdaPct: null,
      margemLiquidaPct: null,
      divLiqEbitda: null,
      divLiqPl: null,
      liquidezCorrente: null,
      cagrReceita5aPct: null,
      cagrLucro5aPct: null,
      valorMercadoBi: 7.42,
      liquidezMediaM: 15.2,
    },
    annualDps5y: [10.8, 12.1, 12.4, 11.5, 11.74],
    dre5y: [],
    fiiMetrics: {
      tipoFii: 'Papel',
      segmentoFii: 'Papel / CRI',
      vacanciaFisicaPct: null,
      capRatePct: null,
      liquidezDiariaM: 15.2,
      patrimonioLiquidoBi: 7.35,
      cotistasMil: 385,
      ultimoRendimento: 0.98,
      vpPorCota: 101.78,
      taxaAdmPct: 1.08,
      imoveisCount: null,
    },
    beta: 0.22,
    annualVolatilityPct: 7.8,
    correlationGroup: 'fii_papel',
  },
  {
    id: 'xpml11',
    ticker: 'XPML11',
    name: 'XP Malls FII',
    assetClass: 'FIIs',
    sector: 'Shoppings',
    currency: 'BRL',
    referencePrice: 108.4,
    fxRate: 1,
    brandBg: '#4338CA',
    brandFg: '#E0E7FF',
    brandCode: 'XM',
    sparkline: [104.2, 105.0, 106.1, 105.5, 106.8, 107.2, 106.9, 107.5, 107.9, 108.1, 108.0, 108.4],
    fundamentals: {
      pl: null,
      pvp: 0.94,
      evEbitda: null,
      psr: null,
      lpa: null,
      vpa: 115.32,
      dy12m: 9.65,
      payoutPct: 95.0,
      roePct: null,
      roicPct: null,
      roaPct: null,
      margemBrutaPct: null,
      margemEbitdaPct: null,
      margemLiquidaPct: null,
      divLiqEbitda: null,
      divLiqPl: null,
      liquidezCorrente: null,
      cagrReceita5aPct: null,
      cagrLucro5aPct: null,
      valorMercadoBi: 6.18,
      liquidezMediaM: 14.6,
    },
    annualDps5y: [8.6, 9.5, 10.2, 10.4, 10.46],
    dre5y: [],
    fiiMetrics: {
      tipoFii: 'Tijolo',
      segmentoFii: 'Shoppings',
      vacanciaFisicaPct: 3.6,
      capRatePct: 9.2,
      liquidezDiariaM: 14.6,
      patrimonioLiquidoBi: 6.55,
      cotistasMil: 540,
      ultimoRendimento: 0.92,
      vpPorCota: 115.32,
      taxaAdmPct: 0.75,
      imoveisCount: 25,
    },
    beta: 0.42,
    annualVolatilityPct: 12.1,
    correlationGroup: 'fii_tijolo',
  },
  {
    id: 'btlg11',
    ticker: 'BTLG11',
    name: 'BTG Pactual Logística FII',
    assetClass: 'FIIs',
    sector: 'Logística',
    currency: 'BRL',
    referencePrice: 99.6,
    fxRate: 1,
    brandBg: '#0F172A',
    brandFg: '#93C5FD',
    brandCode: 'BT',
    sparkline: [96.8, 97.4, 97.9, 97.2, 98.1, 98.5, 98.2, 98.9, 99.1, 99.3, 99.4, 99.6],
    fundamentals: {
      pl: null,
      pvp: 0.96,
      evEbitda: null,
      psr: null,
      lpa: null,
      vpa: 103.75,
      dy12m: 9.24,
      payoutPct: 95.5,
      roePct: null,
      roicPct: null,
      roaPct: null,
      margemBrutaPct: null,
      margemEbitdaPct: null,
      margemLiquidaPct: null,
      divLiqEbitda: null,
      divLiqPl: null,
      liquidezCorrente: null,
      cagrReceita5aPct: null,
      cagrLucro5aPct: null,
      valorMercadoBi: 4.31,
      liquidezMediaM: 11.1,
    },
    annualDps5y: [8.64, 8.88, 9.0, 9.12, 9.2],
    dre5y: [],
    fiiMetrics: {
      tipoFii: 'Tijolo',
      segmentoFii: 'Logística',
      vacanciaFisicaPct: 2.1,
      capRatePct: 9.1,
      liquidezDiariaM: 11.1,
      patrimonioLiquidoBi: 4.48,
      cotistasMil: 345,
      ultimoRendimento: 0.78,
      vpPorCota: 103.75,
      taxaAdmPct: 0.9,
      imoveisCount: 33,
    },
    beta: 0.35,
    annualVolatilityPct: 10.6,
    correlationGroup: 'fii_tijolo',
  },
  {
    id: 'visc11',
    ticker: 'VISC11',
    name: 'Vinci Shopping Centers FII',
    assetClass: 'FIIs',
    sector: 'Shoppings',
    currency: 'BRL',
    referencePrice: 106.2,
    fxRate: 1,
    brandBg: '#581C87',
    brandFg: '#F3E8FF',
    brandCode: 'VS',
    sparkline: [103.0, 103.6, 104.2, 103.8, 104.5, 105.0, 104.8, 105.3, 105.6, 105.9, 106.0, 106.2],
    fundamentals: {
      pl: null,
      pvp: 0.86,
      evEbitda: null,
      psr: null,
      lpa: null,
      vpa: 123.48,
      dy12m: 9.48,
      payoutPct: 95.0,
      roePct: null,
      roicPct: null,
      roaPct: null,
      margemBrutaPct: null,
      margemEbitdaPct: null,
      margemLiquidaPct: null,
      divLiqEbitda: null,
      divLiqPl: null,
      liquidezCorrente: null,
      cagrReceita5aPct: null,
      cagrLucro5aPct: null,
      valorMercadoBi: 3.06,
      liquidezMediaM: 6.4,
    },
    annualDps5y: [8.4, 9.2, 9.8, 9.95, 10.07],
    dre5y: [],
    fiiMetrics: {
      tipoFii: 'Tijolo',
      segmentoFii: 'Shoppings',
      vacanciaFisicaPct: 5.4,
      capRatePct: 9.4,
      liquidezDiariaM: 6.4,
      patrimonioLiquidoBi: 3.55,
      cotistasMil: 330,
      ultimoRendimento: 0.84,
      vpPorCota: 123.48,
      taxaAdmPct: 1.05,
      imoveisCount: 29,
    },
    beta: 0.4,
    annualVolatilityPct: 11.8,
    correlationGroup: 'fii_tijolo',
  },

  // --- STOCKS / ETFs EUA ---
  {
    id: 'aapl',
    ticker: 'AAPL',
    name: 'Apple Inc.',
    assetClass: 'Stocks EUA',
    sector: 'Tecnologia',
    currency: 'USD',
    referencePrice: 228.4,
    fxRate: 5.82,
    brandBg: '#27272A',
    brandFg: '#F4F4F5',
    brandCode: 'AP',
    sparkline: [184.5, 189.0, 193.2, 190.4, 198.5, 206.0, 210.4, 215.2, 213.8, 220.1, 224.6, 228.4],
    fundamentals: {
      pl: 31.8,
      pvp: 45.2,
      evEbitda: 24.4,
      psr: 8.6,
      lpa: 7.18,
      vpa: 5.05,
      dy12m: 0.44,
      payoutPct: 14.5,
      roePct: 142.0,
      roicPct: 56.4,
      roaPct: 28.1,
      margemBrutaPct: 46.2,
      margemEbitdaPct: 34.1,
      margemLiquidaPct: 26.4,
      divLiqEbitda: 0.32,
      divLiqPl: 0.65,
      liquidezCorrente: 0.99,
      cagrReceita5aPct: 7.8,
      cagrLucro5aPct: 12.6,
      valorMercadoBi: 3460.0,
      liquidezMediaM: 9400.0,
    },
    annualDps5y: [0.88, 0.92, 0.96, 0.99, 1.01],
    dre5y: [
      { year: 2022, revenueBn: 394.3, ebitdaBn: 130.5, netIncomeBn: 99.8, netMarginPct: 25.3 },
      { year: 2023, revenueBn: 383.3, ebitdaBn: 125.8, netIncomeBn: 97.0, netMarginPct: 25.3 },
      { year: 2024, revenueBn: 391.0, ebitdaBn: 134.6, netIncomeBn: 101.2, netMarginPct: 25.9 },
      { year: 2025, revenueBn: 412.5, ebitdaBn: 141.0, netIncomeBn: 108.4, netMarginPct: 26.3 },
      { year: 2026, revenueBn: 431.2, ebitdaBn: 147.0, netIncomeBn: 113.8, netMarginPct: 26.4 },
    ],
    beta: 0.88,
    annualVolatilityPct: 22.4,
    correlationGroup: 'us_tech',
  },
  {
    id: 'msft',
    ticker: 'MSFT',
    name: 'Microsoft Corp.',
    assetClass: 'Stocks EUA',
    sector: 'Tecnologia',
    currency: 'USD',
    referencePrice: 446.5,
    fxRate: 5.82,
    brandBg: '#0C4A6E',
    brandFg: '#38BDF8',
    brandCode: 'MS',
    sparkline: [388, 396, 405, 401, 412, 420, 426, 431, 428, 435, 441, 446.5],
    fundamentals: {
      pl: 32.4,
      pvp: 11.4,
      evEbitda: 22.8,
      psr: 12.1,
      lpa: 13.78,
      vpa: 39.16,
      dy12m: 0.72,
      payoutPct: 23.8,
      roePct: 36.2,
      roicPct: 29.5,
      roaPct: 19.4,
      margemBrutaPct: 69.8,
      margemEbitdaPct: 53.4,
      margemLiquidaPct: 36.1,
      divLiqEbitda: -0.18,
      divLiqPl: -0.09,
      liquidezCorrente: 1.35,
      cagrReceita5aPct: 14.6,
      cagrLucro5aPct: 17.2,
      valorMercadoBi: 3320.0,
      liquidezMediaM: 8800.0,
    },
    annualDps5y: [2.48, 2.72, 3.0, 3.16, 3.32],
    dre5y: [
      { year: 2022, revenueBn: 198.3, ebitdaBn: 97.9, netIncomeBn: 72.7, netMarginPct: 36.7 },
      { year: 2023, revenueBn: 211.9, ebitdaBn: 102.4, netIncomeBn: 72.4, netMarginPct: 34.2 },
      { year: 2024, revenueBn: 245.1, ebitdaBn: 129.4, netIncomeBn: 88.1, netMarginPct: 35.9 },
      { year: 2025, revenueBn: 274.2, ebitdaBn: 146.1, netIncomeBn: 98.9, netMarginPct: 36.1 },
      { year: 2026, revenueBn: 302.5, ebitdaBn: 161.5, netIncomeBn: 109.2, netMarginPct: 36.1 },
    ],
    beta: 0.91,
    annualVolatilityPct: 21.8,
    correlationGroup: 'us_tech',
  },
  {
    id: 'voo',
    ticker: 'VOO',
    name: 'Vanguard S&P 500 ETF',
    assetClass: 'Stocks EUA',
    sector: 'Índice Amplo EUA',
    currency: 'USD',
    referencePrice: 542.6,
    fxRate: 5.82,
    brandBg: '#7F1D1D',
    brandFg: '#FECACA',
    brandCode: 'VO',
    sparkline: [448, 456, 468, 462, 479, 495, 504, 512, 518, 526, 535, 542.6],
    fundamentals: {
      pl: 23.4,
      pvp: 4.5,
      evEbitda: null,
      psr: null,
      lpa: 23.18,
      vpa: 120.57,
      dy12m: 1.28,
      payoutPct: null,
      roePct: 21.5,
      roicPct: null,
      roaPct: null,
      margemBrutaPct: null,
      margemEbitdaPct: null,
      margemLiquidaPct: null,
      divLiqEbitda: null,
      divLiqPl: null,
      liquidezCorrente: null,
      cagrReceita5aPct: 8.5,
      cagrLucro5aPct: 10.4,
      valorMercadoBi: 540.0,
      liquidezMediaM: 3100.0,
    },
    annualDps5y: [5.6, 5.95, 6.38, 6.68, 6.95],
    dre5y: [],
    beta: 0.82,
    annualVolatilityPct: 16.5,
    correlationGroup: 'us_broad',
  },
  {
    id: 'schd',
    ticker: 'SCHD',
    name: 'Schwab US Dividend Equity ETF',
    assetClass: 'Stocks EUA',
    sector: 'Dividendos EUA',
    currency: 'USD',
    referencePrice: 28.4,
    fxRate: 5.82,
    brandBg: '#065F46',
    brandFg: '#D1FAE5',
    brandCode: 'SC',
    sparkline: [25.2, 25.8, 26.1, 25.9, 26.5, 27.0, 27.2, 27.5, 27.8, 28.0, 28.2, 28.4],
    fundamentals: {
      pl: 15.8,
      pvp: 3.2,
      evEbitda: null,
      psr: null,
      lpa: 1.8,
      vpa: 8.88,
      dy12m: 3.55,
      payoutPct: null,
      roePct: 24.8,
      roicPct: null,
      roaPct: null,
      margemBrutaPct: null,
      margemEbitdaPct: null,
      margemLiquidaPct: null,
      divLiqEbitda: null,
      divLiqPl: null,
      liquidezCorrente: null,
      cagrReceita5aPct: 6.2,
      cagrLucro5aPct: 8.8,
      valorMercadoBi: 64.5,
      liquidezMediaM: 520.0,
    },
    annualDps5y: [0.82, 0.88, 0.93, 0.97, 1.01],
    dre5y: [],
    beta: 0.72,
    annualVolatilityPct: 14.1,
    correlationGroup: 'us_broad',
  },

  // --- TESOURO & RENDA FIXA ---
  {
    id: 'td-ipca35',
    ticker: 'TD-IPCA35',
    name: 'Tesouro IPCA+ 2035',
    assetClass: 'Tesouro',
    sector: 'Soberano Inflação',
    currency: 'BRL',
    referencePrice: 2345.0,
    fxRate: 1,
    brandBg: '#4C1D95',
    brandFg: '#DDD6FE',
    brandCode: 'TD',
    sparkline: [2180, 2195, 2210, 2202, 2230, 2255, 2270, 2285, 2292, 2310, 2328, 2345],
    fundamentals: {
      pl: null,
      pvp: null,
      evEbitda: null,
      psr: null,
      lpa: null,
      vpa: null,
      dy12m: null,
      payoutPct: null,
      roePct: null,
      roicPct: null,
      roaPct: null,
      margemBrutaPct: null,
      margemEbitdaPct: null,
      margemLiquidaPct: null,
      divLiqEbitda: null,
      divLiqPl: null,
      liquidezCorrente: null,
      cagrReceita5aPct: null,
      cagrLucro5aPct: null,
      valorMercadoBi: null,
      liquidezMediaM: null,
    },
    annualDps5y: [],
    dre5y: [],
    beta: 0.14,
    annualVolatilityPct: 7.4,
    correlationGroup: 'rf_br',
  },
  {
    id: 'cdb-112',
    ticker: 'CDB-112',
    name: 'CDB Liquidez 112% CDI',
    assetClass: 'Renda Fixa',
    sector: 'Crédito Bancário',
    currency: 'BRL',
    referencePrice: 77364.18,
    fxRate: 1,
    brandBg: '#134E4A',
    brandFg: '#99F6E4',
    brandCode: 'RF',
    sparkline: [68000, 68800, 69620, 70450, 71300, 72160, 73010, 73880, 74740, 75610, 76490, 77364],
    fundamentals: {
      pl: null,
      pvp: null,
      evEbitda: null,
      psr: null,
      lpa: null,
      vpa: null,
      dy12m: null,
      payoutPct: null,
      roePct: null,
      roicPct: null,
      roaPct: null,
      margemBrutaPct: null,
      margemEbitdaPct: null,
      margemLiquidaPct: null,
      divLiqEbitda: null,
      divLiqPl: null,
      liquidezCorrente: null,
      cagrReceita5aPct: null,
      cagrLucro5aPct: null,
      valorMercadoBi: null,
      liquidezMediaM: null,
    },
    annualDps5y: [],
    dre5y: [],
    beta: 0.02,
    annualVolatilityPct: 0.8,
    correlationGroup: 'rf_br',
  },
];

export const MARKET_UNIVERSE_MAP: Record<string, MarketSecurity> = Object.fromEntries(
  MARKET_UNIVERSE.map((s) => [s.ticker, s]),
);

export const INITIAL_PRICE_ALERTS: PriceAlert[] = [
  {
    id: 'al-1',
    ticker: 'BBAS3',
    ruleType: 'below_bazin',
    targetValue: 6,
    note: 'Acumular quando negociar abaixo do Preço Teto Bazin (6%).',
    active: true,
    createdAt: '2026-12-01',
  },
  {
    id: 'al-2',
    ticker: 'HGLG11',
    ruleType: 'pvp_below',
    targetValue: 1.0,
    note: 'Aumentar posição em logística abaixo do valor patrimonial.',
    active: true,
    createdAt: '2026-12-04',
  },
  {
    id: 'al-3',
    ticker: 'ITUB4',
    ruleType: 'below_price',
    targetValue: 35.0,
    note: 'Aporte oportunístico se corrigir para R$ 35,00.',
    active: true,
    createdAt: '2026-12-08',
  },
  {
    id: 'al-4',
    ticker: 'VISC11',
    ruleType: 'pvp_below',
    targetValue: 0.9,
    note: 'Desconto relevante em shoppings (P/VP < 0,90).',
    active: true,
    createdAt: '2026-12-10',
  },
];

export const INITIAL_CERRADO_NOTES: Record<string, number> = {
  ITUB4: 9,
  WEGE3: 9,
  HGLG11: 8,
  MXRF11: 7,
  AAPL: 9,
  VOO: 9,
  'TD-IPCA35': 8,
  'CDB-112': 7,
};

/* ============================================================================
 * 2. Valuation Engine (Graham & Bazin + P/VP Discount)
 * ============================================================================ */
export function getEffectivePrice(
  sec: MarketSecurity,
  liveQuotes: Record<string, LiveQuoteEntry>,
): { price: number; isLive: boolean; sourceLabel: string } {
  const live = liveQuotes[sec.ticker];
  if (live && live.price > 0) {
    return {
      price: live.price,
      isLive: true,
      sourceLabel: live.source === 'yahoo' ? 'Ao vivo · Yahoo' : 'Ao vivo · brapi',
    };
  }
  return {
    price: sec.referencePrice,
    isLive: false,
    sourceLabel: 'Base local',
  };
}

export function computeValuation(
  sec: MarketSecurity,
  currentPrice: number,
  desiredDyPct = 6,
): ValuationResult {
  const { lpa, vpa, pvp } = sec.fundamentals;

  // Benjamin Graham: sqrt(22.5 * LPA * VPA) — valid for stocks with positive LPA and VPA
  let grahamPrice: number | null = null;
  let grahamMarginPct: number | null = null;
  if (
    (sec.assetClass === 'Ações BR' || sec.assetClass === 'Stocks EUA') &&
    lpa !== null &&
    vpa !== null &&
    lpa > 0 &&
    vpa > 0
  ) {
    grahamPrice = Number(Math.sqrt(22.5 * lpa * vpa).toFixed(2));
    grahamMarginPct =
      currentPrice > 0
        ? Number((((grahamPrice - currentPrice) / currentPrice) * 100).toFixed(1))
        : null;
  }

  // Décio Bazin: Average annual DPS (5 years) / (desiredDyPct / 100)
  let avgDps5y: number | null = null;
  let bazinPrice: number | null = null;
  let bazinMarginPct: number | null = null;
  if (sec.annualDps5y.length > 0) {
    const avg = sec.annualDps5y.reduce((s, v) => s + v, 0) / sec.annualDps5y.length;
    if (avg > 0 && desiredDyPct > 0) {
      avgDps5y = Number(avg.toFixed(2));
      bazinPrice = Number((avg / (desiredDyPct / 100)).toFixed(2));
      bazinMarginPct =
        currentPrice > 0
          ? Number((((bazinPrice - currentPrice) / currentPrice) * 100).toFixed(1))
          : null;
    }
  }

  const pvpDiscountPct =
    pvp !== null && pvp > 0 ? Number(((1 - pvp) * 100).toFixed(1)) : null;

  return {
    grahamPrice,
    grahamMarginPct,
    bazinPrice,
    bazinMarginPct,
    avgDps5y,
    desiredDyPct,
    pvpDiscountPct,
  };
}

/* ============================================================================
 * 3. Automatic Fundamentalist Quality Checklist (Score 0–100)
 * ============================================================================ */
export function computeFundamentalChecklist(
  sec: MarketSecurity,
  currentPrice: number,
  desiredDyPct = 6,
): ChecklistResult {
  const f = sec.fundamentals;
  const val = computeValuation(sec, currentPrice, desiredDyPct);
  const items: ChecklistItem[] = [];

  if (sec.assetClass === 'FIIs' && sec.fiiMetrics) {
    const fm = sec.fiiMetrics;
    const pvpNow = fm.vpPorCota > 0 ? currentPrice / fm.vpPorCota : f.pvp;
    items.push(
      {
        id: 'fii-pvp',
        label: 'Preço sobre Valor Patrimonial',
        rule: 'P/VP ≤ 1,05',
        actualLabel: pvpNow !== null ? pvpNow.toFixed(2) : 'N/D',
        status: pvpNow === null ? 'nd' : pvpNow <= 1.05 ? 'pass' : 'fail',
        weight: 20,
      },
      {
        id: 'fii-dy',
        label: 'Dividend Yield 12 meses',
        rule: 'DY ≥ 8,0%',
        actualLabel: f.dy12m !== null ? `${f.dy12m.toFixed(2)}%` : 'N/D',
        status: f.dy12m === null ? 'nd' : f.dy12m >= 8.0 ? 'pass' : 'fail',
        weight: 20,
      },
      {
        id: 'fii-liq',
        label: 'Liquidez diária em bolsa',
        rule: '≥ R$ 5M/dia',
        actualLabel: `R$ ${fm.liquidezDiariaM.toFixed(1)}M`,
        status: fm.liquidezDiariaM >= 5 ? 'pass' : 'fail',
        weight: 15,
      },
      {
        id: 'fii-pl',
        label: 'Porte patrimonial',
        rule: 'PL ≥ R$ 2 Bi',
        actualLabel: `R$ ${fm.patrimonioLiquidoBi.toFixed(2)} Bi`,
        status: fm.patrimonioLiquidoBi >= 2 ? 'pass' : 'fail',
        weight: 15,
      },
      {
        id: 'fii-vac',
        label: 'Vacância física controlada',
        rule: '≤ 8% (Tijolo)',
        actualLabel:
          fm.vacanciaFisicaPct !== null ? `${fm.vacanciaFisicaPct.toFixed(1)}%` : 'N/D (Papel)',
        status:
          fm.vacanciaFisicaPct === null
            ? 'nd'
            : fm.vacanciaFisicaPct <= 8
              ? 'pass'
              : 'fail',
        weight: 15,
      },
      {
        id: 'fii-cotistas',
        label: 'Base pulverizada de cotistas',
        rule: '≥ 100 mil cotistas',
        actualLabel: `${fm.cotistasMil}k`,
        status: fm.cotistasMil >= 100 ? 'pass' : 'fail',
        weight: 15,
      },
    );
  } else if (sec.assetClass === 'Tesouro' || sec.assetClass === 'Renda Fixa') {
    items.push(
      {
        id: 'rf-liq',
        label: 'Liquidez e previsibilidade',
        rule: 'Resgate D+0 / D+1',
        actualLabel: 'Confirmado',
        status: 'pass',
        weight: 50,
      },
      {
        id: 'rf-vol',
        label: 'Baixa volatilidade anual',
        rule: 'Volatilidade ≤ 10%',
        actualLabel: `${sec.annualVolatilityPct.toFixed(1)}%`,
        status: sec.annualVolatilityPct <= 10 ? 'pass' : 'fail',
        weight: 50,
      },
    );
  } else {
    // Ações BR & Stocks EUA
    const profitable5y =
      sec.dre5y.length > 0 ? sec.dre5y.every((d) => d.netIncomeBn > 0) : null;
    items.push(
      {
        id: 'eq-roe',
        label: 'Retorno sobre Patrimônio (ROE)',
        rule: 'ROE ≥ 15%',
        actualLabel: f.roePct !== null ? `${f.roePct.toFixed(1)}%` : 'N/D',
        status: f.roePct === null ? 'nd' : f.roePct >= 15 ? 'pass' : 'fail',
        weight: 20,
      },
      {
        id: 'eq-profit',
        label: 'Lucros consistentes (5 anos)',
        rule: '5/5 anos positivos',
        actualLabel: profitable5y === null ? 'N/D' : profitable5y ? '5/5 anos' : 'Irregular',
        status: profitable5y === null ? 'nd' : profitable5y ? 'pass' : 'fail',
        weight: 15,
      },
      {
        id: 'eq-pl',
        label: 'Múltiplo Preço / Lucro (P/L)',
        rule: sec.currency === 'USD' ? 'P/L ≤ 32x' : 'P/L ≤ 15x',
        actualLabel: f.pl !== null ? `${f.pl.toFixed(1)}x` : 'N/D',
        status:
          f.pl === null
            ? 'nd'
            : f.pl > 0 && f.pl <= (sec.currency === 'USD' ? 32 : 15)
              ? 'pass'
              : 'fail',
        weight: 15,
      },
      {
        id: 'eq-margin',
        label: 'Margem Líquida saudável',
        rule: 'Margem ≥ 12%',
        actualLabel: f.margemLiquidaPct !== null ? `${f.margemLiquidaPct.toFixed(1)}%` : 'N/D',
        status:
          f.margemLiquidaPct === null ? 'nd' : f.margemLiquidaPct >= 12 ? 'pass' : 'fail',
        weight: 15,
      },
      {
        id: 'eq-debt',
        label: 'Alavancagem controlada',
        rule: 'Dív. Líq./EBITDA ≤ 3,0x',
        actualLabel: f.divLiqEbitda !== null ? `${f.divLiqEbitda.toFixed(2)}x` : 'N/D (Financeiro)',
        status: f.divLiqEbitda === null ? 'nd' : f.divLiqEbitda <= 3.0 ? 'pass' : 'fail',
        weight: 15,
      },
      {
        id: 'eq-cagr',
        label: 'Crescimento de Lucros (5a)',
        rule: 'CAGR Lucros ≥ 8%',
        actualLabel: f.cagrLucro5aPct !== null ? `${f.cagrLucro5aPct.toFixed(1)}%` : 'N/D',
        status: f.cagrLucro5aPct === null ? 'nd' : f.cagrLucro5aPct >= 8 ? 'pass' : 'fail',
        weight: 10,
      },
      {
        id: 'eq-margin-safety',
        label: 'Desconto Graham ou Bazin',
        rule: 'Margem > 0%',
        actualLabel:
          val.bazinMarginPct !== null && val.bazinMarginPct > 0
            ? `Bazin +${val.bazinMarginPct}%`
            : val.grahamMarginPct !== null
              ? `Graham ${val.grahamMarginPct > 0 ? '+' : ''}${val.grahamMarginPct}%`
              : 'N/D',
        status:
          (val.bazinMarginPct !== null && val.bazinMarginPct > 0) ||
          (val.grahamMarginPct !== null && val.grahamMarginPct > 0)
            ? 'pass'
            : val.bazinMarginPct === null && val.grahamMarginPct === null
              ? 'nd'
              : 'fail',
        weight: 10,
      },
    );
  }

  const evaluated = items.filter((i) => i.status !== 'nd');
  const maxWeight = evaluated.reduce((s, i) => s + i.weight, 0);
  const earnedWeight = evaluated
    .filter((i) => i.status === 'pass')
    .reduce((s, i) => s + i.weight, 0);
  const score = maxWeight > 0 ? Math.round((earnedWeight / maxWeight) * 100) : 75;
  const passedCount = evaluated.filter((i) => i.status === 'pass').length;

  const label: ChecklistResult['label'] =
    sec.assetClass === 'Tesouro' || sec.assetClass === 'Renda Fixa'
      ? 'Defensivo'
      : score >= 82
        ? 'Excelente'
        : score >= 62
          ? 'Sólido'
          : 'Atenção';

  return {
    score,
    passedCount,
    evaluatedCount: evaluated.length,
    label,
    items,
  };
}

/* ============================================================================
 * 4. Alert Evaluation Helper
 * ============================================================================ */
export function evaluatePriceAlert(
  alert: PriceAlert,
  liveQuotes: Record<string, LiveQuoteEntry>,
): {
  triggered: boolean;
  currentLabel: string;
  targetLabel: string;
  distancePct: number | null;
} {
  const sec = MARKET_UNIVERSE_MAP[alert.ticker];
  if (!sec) {
    return { triggered: false, currentLabel: 'N/D', targetLabel: 'N/D', distancePct: null };
  }
  const { price } = getEffectivePrice(sec, liveQuotes);
  const val = computeValuation(sec, price, alert.ruleType === 'below_bazin' ? alert.targetValue : 6);
  const curPrefix = sec.currency === 'USD' ? 'US$ ' : 'R$ ';

  if (alert.ruleType === 'below_price') {
    const dist = ((price - alert.targetValue) / alert.targetValue) * 100;
    return {
      triggered: price <= alert.targetValue,
      currentLabel: `${curPrefix}${price.toFixed(2)}`,
      targetLabel: `≤ ${curPrefix}${alert.targetValue.toFixed(2)}`,
      distancePct: Number(dist.toFixed(1)),
    };
  }
  if (alert.ruleType === 'above_price') {
    const dist = ((price - alert.targetValue) / alert.targetValue) * 100;
    return {
      triggered: price >= alert.targetValue,
      currentLabel: `${curPrefix}${price.toFixed(2)}`,
      targetLabel: `≥ ${curPrefix}${alert.targetValue.toFixed(2)}`,
      distancePct: Number(dist.toFixed(1)),
    };
  }
  if (alert.ruleType === 'below_bazin') {
    const target = val.bazinPrice;
    if (!target) {
      return {
        triggered: false,
        currentLabel: `${curPrefix}${price.toFixed(2)}`,
        targetLabel: 'Bazin N/D',
        distancePct: null,
      };
    }
    return {
      triggered: price <= target,
      currentLabel: `${curPrefix}${price.toFixed(2)}`,
      targetLabel: `Teto Bazin ${curPrefix}${target.toFixed(2)} (${alert.targetValue}%)`,
      distancePct: Number((((price - target) / target) * 100).toFixed(1)),
    };
  }
  if (alert.ruleType === 'below_graham') {
    const target = val.grahamPrice;
    if (!target) {
      return {
        triggered: false,
        currentLabel: `${curPrefix}${price.toFixed(2)}`,
        targetLabel: 'Graham N/D',
        distancePct: null,
      };
    }
    return {
      triggered: price <= target,
      currentLabel: `${curPrefix}${price.toFixed(2)}`,
      targetLabel: `Graham ${curPrefix}${target.toFixed(2)}`,
      distancePct: Number((((price - target) / target) * 100).toFixed(1)),
    };
  }
  // pvp_below
  const pvp =
    sec.fiiMetrics && sec.fiiMetrics.vpPorCota > 0
      ? Number((price / sec.fiiMetrics.vpPorCota).toFixed(2))
      : sec.fundamentals.pvp;
  if (pvp === null) {
    return { triggered: false, currentLabel: 'P/VP N/D', targetLabel: `≤ ${alert.targetValue}`, distancePct: null };
  }
  return {
    triggered: pvp <= alert.targetValue,
    currentLabel: `P/VP ${pvp.toFixed(2)}`,
    targetLabel: `P/VP ≤ ${alert.targetValue.toFixed(2)}`,
    distancePct: Number((((pvp - alert.targetValue) / alert.targetValue) * 100).toFixed(1)),
  };
}

/* ============================================================================
 * 5. Quantitative Portfolio Risk, Drawdown & Correlation Engine
 * ============================================================================ */
const GROUP_CORRELATION: Record<string, Record<string, number>> = {
  bancos: { bancos: 0.82, industria: 0.56, commodities: 0.44, utilities: 0.52, fii_tijolo: 0.42, fii_papel: 0.28, us_tech: 0.14, us_broad: 0.22, rf_br: -0.18 },
  industria: { bancos: 0.56, industria: 0.78, commodities: 0.36, utilities: 0.41, fii_tijolo: 0.34, fii_papel: 0.22, us_tech: 0.38, us_broad: 0.44, rf_br: -0.12 },
  commodities: { bancos: 0.44, industria: 0.36, commodities: 0.76, utilities: 0.28, fii_tijolo: 0.21, fii_papel: 0.15, us_tech: 0.18, us_broad: 0.31, rf_br: -0.09 },
  utilities: { bancos: 0.52, industria: 0.41, commodities: 0.28, utilities: 0.8, fii_tijolo: 0.55, fii_papel: 0.34, us_tech: 0.08, us_broad: 0.14, rf_br: 0.15 },
  fii_tijolo: { bancos: 0.42, industria: 0.34, commodities: 0.21, utilities: 0.55, fii_tijolo: 0.79, fii_papel: 0.52, us_tech: 0.06, us_broad: 0.12, rf_br: 0.24 },
  fii_papel: { bancos: 0.28, industria: 0.22, commodities: 0.15, utilities: 0.34, fii_tijolo: 0.52, fii_papel: 0.74, us_tech: 0.02, us_broad: 0.08, rf_br: 0.46 },
  us_tech: { bancos: 0.14, industria: 0.38, commodities: 0.18, utilities: 0.08, fii_tijolo: 0.06, fii_papel: 0.02, us_tech: 0.86, us_broad: 0.84, rf_br: -0.22 },
  us_broad: { bancos: 0.22, industria: 0.44, commodities: 0.31, utilities: 0.14, fii_tijolo: 0.12, fii_papel: 0.08, us_tech: 0.84, us_broad: 0.9, rf_br: -0.19 },
  rf_br: { bancos: -0.18, industria: -0.12, commodities: -0.09, utilities: 0.15, fii_tijolo: 0.24, fii_papel: 0.46, us_tech: -0.22, us_broad: -0.19, rf_br: 0.72 },
};

export function getPairCorrelation(a: MarketSecurity, b: MarketSecurity): number {
  if (a.ticker === b.ticker) return 1.0;
  return GROUP_CORRELATION[a.correlationGroup]?.[b.correlationGroup] ?? 0.25;
}

export function computePortfolioRiskMetrics(assets: Asset[]) {
  const total = Math.max(1, assets.reduce((s, a) => s + a.balanceBrl, 0));
  const weights = assets.map((a) => a.balanceBrl / total);
  const secs = assets.map((a) => MARKET_UNIVERSE_MAP[a.ticker]);

  // Weighted Beta vs IBOV
  const portfolioBeta = assets.reduce((sum, _, idx) => {
    const beta = secs[idx]?.beta ?? 0.7;
    return sum + weights[idx] * beta;
  }, 0);

  // Portfolio Variance using pairwise correlations
  let variance = 0;
  for (let i = 0; i < assets.length; i++) {
    for (let j = 0; j < assets.length; j++) {
      const volI = (secs[i]?.annualVolatilityPct ?? 16) / 100;
      const volJ = (secs[j]?.annualVolatilityPct ?? 16) / 100;
      const corr =
        secs[i] && secs[j] ? getPairCorrelation(secs[i], secs[j]) : i === j ? 1 : 0.3;
      variance += weights[i] * weights[j] * volI * volJ * corr;
    }
  }
  const annualVolatilityPct = Math.sqrt(Math.max(0.0001, variance)) * 100;

  // Portfolio 12M return from PERFORMANCE_SERIES
  const firstIdx = PERFORMANCE_SERIES[0].personalIdx;
  const lastIdx = PERFORMANCE_SERIES[PERFORMANCE_SERIES.length - 1].personalIdx;
  const annualReturnPct = ((lastIdx / firstIdx) - 1) * 100;
  const riskFreePct = 11.75; // Selic
  const sharpeRatio = annualVolatilityPct > 0 ? (annualReturnPct - riskFreePct) / annualVolatilityPct : 0;

  // Drawdown curve from PERFORMANCE_SERIES
  let peak = PERFORMANCE_SERIES[0].personalIdx;
  let maxDrawdownPct = 0;
  const drawdownSeries = PERFORMANCE_SERIES.map((pt) => {
    if (pt.personalIdx > peak) peak = pt.personalIdx;
    const dd = ((pt.personalIdx - peak) / peak) * 100;
    if (dd < maxDrawdownPct) maxDrawdownPct = dd;
    return { month: pt.month, drawdownPct: Number(dd.toFixed(2)) };
  });

  // Correlation matrix for portfolio assets
  const correlationMatrix = assets.map((rowAsset, i) => ({
    ticker: rowAsset.ticker,
    values: assets.map((colAsset, j) => ({
      ticker: colAsset.ticker,
      corr:
        secs[i] && secs[j]
          ? getPairCorrelation(secs[i], secs[j])
          : i === j
            ? 1
            : 0.25,
    })),
  }));

  // Diversification score (0–100) from average off-diagonal correlation
  let offDiagSum = 0;
  let offDiagCount = 0;
  for (let i = 0; i < assets.length; i++) {
    for (let j = i + 1; j < assets.length; j++) {
      const c = secs[i] && secs[j] ? getPairCorrelation(secs[i], secs[j]) : 0.3;
      offDiagSum += c;
      offDiagCount++;
    }
  }
  const avgCorr = offDiagCount > 0 ? offDiagSum / offDiagCount : 0.5;
  const diversificationScore = Math.max(0, Math.min(100, Math.round((1 - avgCorr) * 105)));

  return {
    annualReturnPct: Number(annualReturnPct.toFixed(2)),
    annualVolatilityPct: Number(annualVolatilityPct.toFixed(2)),
    sharpeRatio: Number(sharpeRatio.toFixed(2)),
    portfolioBeta: Number(portfolioBeta.toFixed(2)),
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
    diversificationScore,
    drawdownSeries,
    correlationMatrix,
  };
}

/* ============================================================================
 * 6. Diagrama do Cerrado Rebalancer (Weighted by 0-10 Asset Quality Notes)
 * ============================================================================ */
export function computeCerradoAllocation(
  assets: Asset[],
  notesMap: Record<string, number>,
  contributionBrl: number,
) {
  const totalBalance = assets.reduce((s, a) => s + a.balanceBrl, 0);
  const futureTotal = totalBalance + Math.max(0, contributionBrl);
  const totalNotes = assets.reduce((s, a) => s + Math.max(0, notesMap[a.ticker] ?? 5), 0);

  const prelim = assets.map((a) => {
    const note = Math.max(0, Math.min(10, notesMap[a.ticker] ?? 5));
    const idealWeightPct = totalNotes > 0 ? (note / totalNotes) * 100 : 0;
    const currentWeightPct = totalBalance > 0 ? (a.balanceBrl / totalBalance) * 100 : 0;
    const targetBrl = (idealWeightPct / 100) * futureTotal;
    const gapBrl = Math.max(0, targetBrl - a.balanceBrl);
    return {
      asset: a,
      note,
      idealWeightPct,
      currentWeightPct,
      diffPp: currentWeightPct - idealWeightPct,
      gapBrl,
    };
  });

  const totalGap = prelim.reduce((s, r) => s + r.gapBrl, 0);
  return prelim
    .map((r) => {
      const buyBrl =
        totalGap > 0 && contributionBrl > 0 ? (r.gapBrl / totalGap) * contributionBrl : 0;
      const unitBrl = r.asset.currentPrice * r.asset.fxRate;
      const estimatedUnits = unitBrl > 0 ? Math.floor(buyBrl / unitBrl) : 0;
      return {
        ...r,
        buyBrl,
        estimatedUnits,
      };
    })
    .sort((a, b) => b.buyBrl - a.buyBrl);
}

/* ============================================================================
 * 7. Brazilian Income Tax Engine (IRPF — Isenção 20k, FIIs 20%, Exterior 15%)
 * ============================================================================ */
export interface MonthlyTaxRow {
  monthKey: string; // YYYY-MM
  monthLabel: string;
  acoesSalesBrl: number;
  acoesProfitBrl: number;
  acoesExempt: boolean;
  acoesTaxBrl: number;
  fiiSalesBrl: number;
  fiiProfitBrl: number;
  fiiTaxBrl: number;
  usSalesBrl: number;
  usProfitBrl: number;
  usTaxBrl: number;
  totalDarfBrl: number;
  darfDueDate: string;
}

export function computeBrazilianTaxReport(
  transactions: Transaction[],
  assets: Asset[],
  accumulatedLossAcoes = 0,
  accumulatedLossFiis = 0,
) {
  const assetByTicker = Object.fromEntries(assets.map((a) => [a.ticker, a]));

  // Collect sales grouped by YYYY-MM
  const byMonth = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    if (tx.type !== 'Venda') continue;
    const monthKey = tx.date.slice(0, 7);
    const list = byMonth.get(monthKey) || [];
    list.push(tx);
    byMonth.set(monthKey, list);
  }

  // Always include current month 2026-12 so user sees the 20k exemption meter live
  if (!byMonth.has('2026-12')) {
    byMonth.set('2026-12', []);
  }

  const monthNames = [
    'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
    'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
  ];

  let lossPoolAcoes = Math.max(0, accumulatedLossAcoes);
  let lossPoolFiis = Math.max(0, accumulatedLossFiis);

  const sortedKeys = Array.from(byMonth.keys()).sort();
  const monthlyRows: MonthlyTaxRow[] = sortedKeys.map((key) => {
    const [yr, mStr] = key.split('-');
    const mIdx = Math.max(0, Number(mStr) - 1);
    const list = byMonth.get(key) || [];

    let acoesSalesBrl = 0;
    let acoesProfitBrl = 0;
    let fiiSalesBrl = 0;
    let fiiProfitBrl = 0;
    let usSalesBrl = 0;
    let usProfitBrl = 0;

    for (const tx of list) {
      const refAsset = tx.ticker ? assetByTicker[tx.ticker] : null;
      const costBasisUnitBrl = refAsset
        ? refAsset.avgPrice * refAsset.fxRate
        : (tx.unitPrice || 0) * 0.85;
      const qty = tx.quantity || 0;
      const costTotal = qty * costBasisUnitBrl;
      const profit = tx.totalBrl - costTotal - tx.feesBrl;

      if (tx.assetClass === 'Ações BR') {
        acoesSalesBrl += tx.totalBrl;
        acoesProfitBrl += profit;
      } else if (tx.assetClass === 'FIIs') {
        fiiSalesBrl += tx.totalBrl;
        fiiProfitBrl += profit;
      } else if (tx.assetClass === 'Stocks EUA') {
        usSalesBrl += tx.totalBrl;
        usProfitBrl += profit;
      }
    }

    // Ações BR Swing Trade: Exempt if total monthly sales <= R$ 20.000
    const acoesExempt = acoesSalesBrl <= 20000;
    let acoesTaxBrl = 0;
    if (acoesProfitBrl < 0) {
      lossPoolAcoes += Math.abs(acoesProfitBrl);
    } else if (!acoesExempt && acoesProfitBrl > 0) {
      const taxable = Math.max(0, acoesProfitBrl - lossPoolAcoes);
      lossPoolAcoes = Math.max(0, lossPoolAcoes - acoesProfitBrl);
      acoesTaxBrl = taxable * 0.15;
    }

    // FIIs: 20% over capital gain, NO exemption
    let fiiTaxBrl = 0;
    if (fiiProfitBrl < 0) {
      lossPoolFiis += Math.abs(fiiProfitBrl);
    } else if (fiiProfitBrl > 0) {
      const taxable = Math.max(0, fiiProfitBrl - lossPoolFiis);
      lossPoolFiis = Math.max(0, lossPoolFiis - fiiProfitBrl);
      fiiTaxBrl = taxable * 0.2;
    }

    // Exterior (Lei 14.754/2023): 15% anual (apuração destacada separadamente)
    const usTaxBrl = usProfitBrl > 0 ? usProfitBrl * 0.15 : 0;

    // Next month last business day approximation
    const nextMonthNum = mIdx === 11 ? 1 : mIdx + 2;
    const nextYear = mIdx === 11 ? Number(yr) + 1 : Number(yr);
    const darfDueDate = `30/${String(nextMonthNum).padStart(2, '0')}/${nextYear}`;

    return {
      monthKey: key,
      monthLabel: `${monthNames[mIdx]}/${yr}`,
      acoesSalesBrl: Number(acoesSalesBrl.toFixed(2)),
      acoesProfitBrl: Number(acoesProfitBrl.toFixed(2)),
      acoesExempt,
      acoesTaxBrl: Number(acoesTaxBrl.toFixed(2)),
      fiiSalesBrl: Number(fiiSalesBrl.toFixed(2)),
      fiiProfitBrl: Number(fiiProfitBrl.toFixed(2)),
      fiiTaxBrl: Number(fiiTaxBrl.toFixed(2)),
      usSalesBrl: Number(usSalesBrl.toFixed(2)),
      usProfitBrl: Number(usProfitBrl.toFixed(2)),
      usTaxBrl: Number(usTaxBrl.toFixed(2)),
      totalDarfBrl: Number((acoesTaxBrl + fiiTaxBrl).toFixed(2)),
      darfDueDate,
    };
  });

  // Annual IRPF Income Categorization
  let exemptDividendsBrl = 0;
  let exemptFiiBrl = 0;
  let jcpExclusiveBrl = 0;
  let usDividendsBrl = 0;

  for (const tx of transactions) {
    if (tx.group !== 'Renda') continue;
    if (tx.type === 'JCP') jcpExclusiveBrl += tx.totalBrl;
    else if (tx.assetClass === 'FIIs') exemptFiiBrl += tx.totalBrl;
    else if (tx.assetClass === 'Stocks EUA') usDividendsBrl += tx.totalBrl;
    else exemptDividendsBrl += tx.totalBrl;
  }

  return {
    monthlyRows: monthlyRows.reverse(),
    remainingLossAcoes: Number(lossPoolAcoes.toFixed(2)),
    remainingLossFiis: Number(lossPoolFiis.toFixed(2)),
    exemptDividendsBrl: Number(exemptDividendsBrl.toFixed(2)),
    exemptFiiBrl: Number(exemptFiiBrl.toFixed(2)),
    jcpExclusiveBrl: Number(jcpExclusiveBrl.toFixed(2)),
    usDividendsBrl: Number(usDividendsBrl.toFixed(2)),
    bensEDireitos: assets.map((a) => ({
      ticker: a.ticker,
      name: a.name,
      assetClass: a.assetClass,
      grupoCodigo:
        a.assetClass === 'Ações BR'
          ? '03 · 01'
          : a.assetClass === 'FIIs'
            ? '07 · 03'
            : a.assetClass === 'Stocks EUA'
              ? '03 · 01 (Exterior)'
              : '04 · 02',
      quantity: a.quantity,
      avgCostBrl: a.investedBrl,
      discriminacao: `${a.quantity} un. de ${a.ticker} (${a.name}) ao preço médio de ${
        a.currency === 'USD' ? 'US$' : 'R$'
      } ${a.avgPrice.toFixed(2)}. Custo total de aquisição: R$ ${a.investedBrl.toFixed(2)}.`,
    })),
  };
}
