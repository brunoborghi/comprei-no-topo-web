import * as XLSX from 'xlsx';
import { MARKET_UNIVERSE_MAP } from '../data/marketUniverse';
import { formatYieldCurveLabel } from './yieldCurve';
import type {
  Asset,
  AssetClass,
  CustomProduct,
  ImportAnalysisProposal,
  ImportColumnMap,
  ImportPreviewRow,
  ImportSheetCategory,
  ImportSheetProposal,
  LocalUserProfile,
  NativeBackupPayload,
  ParsedImportFile,
  ParsedRawSheet,
  PriceAlert,
  Transaction,
  TransactionType,
  YieldCurveType,
} from '../types';

const TODAY_ISO = new Date().toISOString().slice(0, 10);

/* ============================================================================
 * 1. Parsers & Normalizers (PT-BR / US numbers, dates, tickers, yield curves)
 * ============================================================================ */

export function parseFlexibleNumber(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  if (raw === null || raw === undefined) return 0;
  let str = String(raw).trim();
  if (!str) return 0;
  // Remove currency symbols, spaces, percent
  str = str.replace(/R\$|US\$|\$|€|%/gi, '').replace(/\s+/g, '');
  if (!str || str === '-' || str === '--' || str.toLowerCase() === 'n/d') return 0;

  // Handle parentheses negative notation (1.234,56)
  let neg = false;
  if (str.startsWith('(') && str.endsWith(')')) {
    neg = true;
    str = str.slice(1, -1);
  } else if (str.startsWith('-')) {
    neg = true;
    str = str.slice(1);
  }

  const hasComma = str.includes(',');
  const hasDot = str.includes('.');

  if (hasComma && hasDot) {
    // Whichever appears last is the decimal separator
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (hasComma) {
    // Check if comma is decimal (most PT-BR cases: 12,34 or 1234,5)
    const parts = str.split(',');
    if (parts.length === 2 && parts[1].length <= 4) {
      str = `${parts[0]}.${parts[1]}`;
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (hasDot) {
    // If multiple dots like 1.234.567 -> thousand separators
    const dotCount = (str.match(/\./g) || []).length;
    if (dotCount > 1) {
      str = str.replace(/\./g, '');
    }
  }

  const parsed = Number.parseFloat(str);
  if (!Number.isFinite(parsed)) return 0;
  return neg ? -parsed : parsed;
}

export function parseFlexibleDate(raw: unknown): string {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  if (typeof raw === 'number' && raw > 25000 && raw < 70000) {
    // Excel serial date
    const utcDays = Math.floor(raw - 25569);
    const dt = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  }
  const str = String(raw ?? '').trim();
  if (!str) return TODAY_ISO;

  // ISO YYYY-MM-DD (or with time)
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // BR DD/MM/YYYY or DD-MM-YYYY
  const brMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (brMatch) {
    const d = brMatch[1].padStart(2, '0');
    const m = brMatch[2].padStart(2, '0');
    const rawY = brMatch[3];
    const y = rawY.length === 2 ? `20${rawY}` : rawY;
    return `${y}-${m}-${d}`;
  }

  const parsed = Date.parse(str);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return TODAY_ISO;
}

export function normalizeTicker(raw: string, fallbackName = ''): string {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned) {
    const slug = fallbackName
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 8);
    return slug || 'ATIV';
  }
  // Extract ticker prefix before " - " (common in B3 / CEI exports: "ITUB4 - ITAU UNIBANCO")
  const firstToken = cleaned.split(/\s+-\s+|\s+/)[0].replace(/\.SA$/i, '');
  // Strip fractional suffix 'F' on B3 tickers (e.g. ITUB4F -> ITUB4, WEGE3F -> WEGE3)
  if (/^[A-Z]{4}(3|4|5|6|11)F$/.test(firstToken)) {
    return firstToken.slice(0, -1);
  }
  return firstToken.replace(/[^A-Z0-9._-]/g, '').slice(0, 20) || 'ATIV';
}

export function parseYieldCurveText(
  raw: string,
): { curveType: YieldCurveType; rateValue: number } | null {
  const txt = raw.trim().toUpperCase();
  if (!txt) return null;

  const ipcaMatch = txt.match(/IPCA\s*\+?\s*([\d.,]+)/);
  if (ipcaMatch) {
    return { curveType: 'ipca_plus', rateValue: Math.max(0, parseFlexibleNumber(ipcaMatch[1])) };
  }

  const cdiPlusMatch = txt.match(/CDI\s*\+\s*([\d.,]+)/);
  if (cdiPlusMatch) {
    return { curveType: 'cdi_plus', rateValue: Math.max(0, parseFlexibleNumber(cdiPlusMatch[1])) };
  }

  const pctCdiMatch = txt.match(/([\d.,]+)\s*%?\s*(?:DO\s+)?CDI/);
  if (pctCdiMatch) {
    return { curveType: 'pct_cdi', rateValue: Math.max(0, parseFlexibleNumber(pctCdiMatch[1])) };
  }

  const preMatch = txt.match(/([\d.,]+)\s*%?\s*(?:A\.A\.|AA|PR[ÉE]|FIX)/);
  if (preMatch) {
    return { curveType: 'prefixado', rateValue: Math.max(0, parseFlexibleNumber(preMatch[1])) };
  }

  const bareNum = parseFlexibleNumber(txt);
  if (bareNum > 0) {
    return bareNum >= 40
      ? { curveType: 'pct_cdi', rateValue: bareNum }
      : { curveType: 'prefixado', rateValue: bareNum };
  }
  return null;
}

export function inferAssetClass(
  rawClass: string,
  ticker: string,
  name: string,
  category: Exclude<ImportSheetCategory, 'ignore'>,
  defaultClass: AssetClass | 'auto',
  currency: 'BRL' | 'USD',
): AssetClass {
  if (category === 'custom_products') return 'Previdência / Outros';

  const combined = `${rawClass} ${name} ${ticker}`.toUpperCase();
  if (/PREVID|VGBL|PGBL|OUTROS|CUSTOM/.test(combined)) return 'Previdência / Outros';
  if (/TESOURO|SELIC 20|IPCA\+ 20|NTN-?B|LFT/.test(combined)) return 'Tesouro';
  if (/CDB|LCI|LCA|DEB[EÊ]NTURE|CRI\b|CRA\b|RENDA FIXA|LC\b/.test(combined)) return 'Renda Fixa';
  if (/FII|FUNDO IMOBILI|IMOBILI[ÁA]RIO/.test(combined)) return 'FIIs';
  if (/STOCK|REIT|ETF EUA|INTERNACIONAL|EXTERIOR|BDR|NASDAQ|NYSE/.test(combined)) {
    return 'Stocks EUA';
  }
  if (/A[ÇC][ÃA]O|A[ÇC][ÕO]ES/.test(combined)) return 'Ações BR';

  const known = MARKET_UNIVERSE_MAP[ticker];
  if (known) return known.assetClass;

  if (defaultClass !== 'auto') return defaultClass;
  if (currency === 'USD') return 'Stocks EUA';
  if (/^[A-Z]{4}11$/.test(ticker) && !/TAEE11|KLBN11|SANB11|SAPR11|BPAC11|ENGI11|ALUP11/.test(ticker)) {
    return 'FIIs';
  }
  if (/^[A-Z]{4}(3|4|5|6|11)$/.test(ticker)) return 'Ações BR';
  if (/^[A-Z]{1,5}$/.test(ticker)) return 'Stocks EUA';
  return 'Ações BR';
}

export function inferTransactionType(
  rawType: string,
  category: Exclude<ImportSheetCategory, 'ignore'>,
  defaultType: TransactionType | 'auto',
): TransactionType {
  const t = rawType.trim().toUpperCase();
  if (t) {
    if (/JCP|JUROS SOBRE CAPITAL/.test(t)) return 'JCP';
    if (/RENDIMENTO|ALUGUEL|AMORTIZA/.test(t)) return 'Rendimento';
    if (/DIVIDENDO|PROVENTO/.test(t)) return 'Dividendo';
    if (/VENDA|RESGATE|SA[ÍI]DA|SELL|DEBITO|D[ÉE]BITO/.test(t)) return 'Venda';
    if (/RETIRADA|SAQUE/.test(t)) return 'Retirada';
    if (/APORTE|DEP[ÓO]SITO/.test(t)) return 'Aporte';
    if (/TAXA|CORRETAGEM|EMOLUMENTO|CUSTO|TARIFA/.test(t)) return 'Taxa/Corretagem';
    if (/COMPRA|BUY|AQUISI|CR[ÉE]DITO|CREDITO|APLIC/.test(t)) return 'Compra';
  }
  if (category === 'dividends') return 'Dividendo';
  if (defaultType !== 'auto') return defaultType;
  return 'Compra';
}

/* ============================================================================
 * 2. Universal File Reader (JSON, CSV, XLSX/XLS)
 * ============================================================================ */

function normalizeMatrixToSheet(sheetName: string, matrix: unknown[][]): ParsedRawSheet | null {
  const nonEmptyRows = matrix.filter(
    (row) => Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== ''),
  );
  if (nonEmptyRows.length < 2) return null;

  // Find the most likely header row within first 8 rows (handles B3/brokerage title banners)
  let headerIdx = 0;
  let bestScore = -1;
  const headerKeywords =
    /data|date|ticker|ativo|c[óo]digo|produto|tipo|opera|quant|qtd|pre[çc]o|valor|total|taxa|provento|dividendo|classe|institui|curva|indexador|vencimento/i;

  for (let i = 0; i < Math.min(8, nonEmptyRows.length - 1); i++) {
    const row = nonEmptyRows[i];
    const nonEmptyCells = row.filter((c) => String(c ?? '').trim() !== '');
    const keywordHits = nonEmptyCells.filter((c) => headerKeywords.test(String(c))).length;
    const score = nonEmptyCells.length + keywordHits * 3;
    if (score > bestScore && nonEmptyCells.length >= 2) {
      bestScore = score;
      headerIdx = i;
    }
  }

  const rawHeaders = nonEmptyRows[headerIdx];
  const seenHeader = new Map<string, number>();
  const headers: string[] = rawHeaders.map((cell, colIdx) => {
    const base = String(cell ?? '').trim() || `Coluna_${colIdx + 1}`;
    const count = seenHeader.get(base) || 0;
    seenHeader.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });

  const rows: Record<string, string>[] = [];
  for (let r = headerIdx + 1; r < nonEmptyRows.length; r++) {
    const row = nonEmptyRows[r];
    const obj: Record<string, string> = {};
    let filled = 0;
    for (let c = 0; c < headers.length; c++) {
      const val = row[c];
      if (val instanceof Date && !Number.isNaN(val.getTime())) {
        obj[headers[c]] = val.toISOString().slice(0, 10);
        filled++;
      } else {
        const s = String(val ?? '').trim();
        obj[headers[c]] = s;
        if (s !== '') filled++;
      }
    }
    // Skip summary/total footer rows
    const firstVal = Object.values(obj).find((v) => v !== '') || '';
    if (filled >= 2 && !/^total(\s+geral)?$/i.test(firstVal)) {
      rows.push(obj);
    }
  }

  if (rows.length === 0) return null;
  return { sheetName, headers, rows };
}

function arrayOfObjectsToSheet(sheetName: string, arr: unknown[]): ParsedRawSheet | null {
  const objects = arr.filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object' && !Array.isArray(x));
  if (objects.length === 0) return null;
  const headerSet = new Set<string>();
  for (const obj of objects.slice(0, 60)) {
    for (const k of Object.keys(obj)) {
      headerSet.add(k);
    }
  }
  const headers = Array.from(headerSet);
  if (headers.length === 0) return null;

  const rows: Record<string, string>[] = objects.map((obj) => {
    const out: Record<string, string> = {};
    for (const h of headers) {
      const val = obj[h];
      if (val === null || val === undefined) {
        out[h] = '';
      } else if (typeof val === 'object') {
        out[h] = JSON.stringify(val);
      } else {
        out[h] = String(val);
      }
    }
    return out;
  });

  return { sheetName, headers, rows };
}

export async function parseUploadedPortfolioFile(file: File): Promise<ParsedImportFile> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (ext === 'json') {
    const text = await file.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('Arquivo JSON inválido ou malformado.');
    }

    // Check if native Comprei no Topo backup
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const obj = parsed as NativeBackupPayload;
      const looksNative =
        obj.app === 'Comprei no Topo' ||
        (Array.isArray(obj.assets) &&
          obj.assets.length > 0 &&
          typeof obj.assets[0]?.balanceBrl === 'number' &&
          typeof obj.assets[0]?.investedBrl === 'number') ||
        (Array.isArray(obj.transactions) &&
          obj.transactions.length > 0 &&
          typeof obj.transactions[0]?.totalBrl === 'number' &&
          typeof obj.transactions[0]?.group === 'string');

      if (looksNative) {
        const sheets: ParsedRawSheet[] = [];
        if (Array.isArray(obj.assets) && obj.assets.length > 0) {
          const s = arrayOfObjectsToSheet('Posicoes', obj.assets);
          if (s) sheets.push(s);
        }
        if (Array.isArray(obj.transactions) && obj.transactions.length > 0) {
          const s = arrayOfObjectsToSheet('Transacoes', obj.transactions);
          if (s) sheets.push(s);
        }
        if (Array.isArray(obj.customProducts) && obj.customProducts.length > 0) {
          const s = arrayOfObjectsToSheet('Previdencia_Outros', obj.customProducts);
          if (s) sheets.push(s);
        }
        return {
          fileName: file.name,
          fileSizeBytes: file.size,
          fileType: 'json',
          sheets,
          nativeBackup: obj,
        };
      }

      // External JSON object containing arrays (e.g. { positions: [...], dividends: [...] })
      const sheets: ParsedRawSheet[] = [];
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (Array.isArray(v) && v.length > 0) {
          const s = arrayOfObjectsToSheet(k, v);
          if (s) sheets.push(s);
        }
      }
      if (sheets.length === 0) {
        throw new Error('Nenhuma lista de ativos, movimentações ou proventos encontrada no JSON.');
      }
      return {
        fileName: file.name,
        fileSizeBytes: file.size,
        fileType: 'json',
        sheets,
      };
    }

    if (Array.isArray(parsed)) {
      const s = arrayOfObjectsToSheet(file.name.replace(/\.json$/i, ''), parsed);
      if (!s) throw new Error('O JSON está vazio ou não contém objetos tabulares.');
      return {
        fileName: file.name,
        fileSizeBytes: file.size,
        fileType: 'json',
        sheets: [s],
      };
    }

    throw new Error('Estrutura JSON não suportada para importação.');
  }

  if (ext === 'csv' || ext === 'txt') {
    const buffer = await file.arrayBuffer();
    let text = new TextDecoder('utf-8').decode(buffer);
    // Fallback decode if Latin-1 Brazilian Excel CSV has replacement characters
    if (text.includes('\uFFFD')) {
      text = new TextDecoder('iso-8859-1').decode(buffer);
    }
    const cleanText = text.replace(/^\uFEFF/, '');
    const wb = XLSX.read(cleanText, { type: 'string', raw: true });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) throw new Error('Arquivo CSV vazio.');
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[firstSheetName], {
      header: 1,
      defval: '',
      raw: true,
    });
    const parsedSheet = normalizeMatrixToSheet(file.name.replace(/\.(csv|txt)$/i, ''), matrix);
    if (!parsedSheet) {
      throw new Error('Não foi possível identificar cabeçalho e linhas válidas no CSV.');
    }
    return {
      fileName: file.name,
      fileSizeBytes: file.size,
      fileType: 'csv',
      sheets: [parsedSheet],
    };
  }

  if (ext === 'xlsx' || ext === 'xls') {
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
    const sheets: ParsedRawSheet[] = [];
    for (const name of wb.SheetNames) {
      const ws = wb.Sheets[name];
      if (!ws) continue;
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
        header: 1,
        defval: '',
        raw: true,
      });
      const parsedSheet = normalizeMatrixToSheet(name, matrix);
      if (parsedSheet) sheets.push(parsedSheet);
    }
    if (sheets.length === 0) {
      throw new Error('Nenhuma aba com dados tabulares encontrada na planilha Excel.');
    }
    return {
      fileName: file.name,
      fileSizeBytes: file.size,
      fileType: 'xlsx',
      sheets,
    };
  }

  throw new Error('Formato não suportado. Envie um arquivo .xlsx, .xls, .csv ou .json.');
}

/* ============================================================================
 * 3. Instant Heuristic Fallback Mapper (works even offline / manual mode)
 * ============================================================================ */

function findHeader(headers: string[], regex: RegExp): string | null {
  return headers.find((h) => regex.test(h)) || null;
}

export function buildHeuristicProposal(file: ParsedImportFile): ImportAnalysisProposal {
  const sheets: ImportSheetProposal[] = file.sheets.map((s) => {
    const nameLower = s.sheetName.toLowerCase();
    const headerBlob = s.headers.join(' ').toLowerCase();

    let category: ImportSheetCategory = 'transactions';
    if (/meta|ir\b|resumo|capa|config/i.test(nameLower) && !/ticker|ativo|c[óo]digo/i.test(headerBlob)) {
      category = 'ignore';
    } else if (/previd|vgbl|pgbl|outros|custom|curva/i.test(nameLower) || /curva|indexador|regime/i.test(headerBlob)) {
      category = 'custom_products';
    } else if (/provento|dividendo|jcp|rendimento/i.test(nameLower) || /provento|dividendo|evento|valor\s+l[íi]quido/i.test(headerBlob)) {
      category = 'dividends';
    } else if (/posi[çc]|carteira|saldo|patrim|cust[óo]dia/i.test(nameLower) || (/pre[çc]o\s*m[ée]dio|saldo|peso/i.test(headerBlob) && !/data\s*(da\s*)?opera|movimenta/i.test(headerBlob))) {
      category = 'positions';
    }

    const columnMap: ImportColumnMap = {
      date: findHeader(s.headers, /^data|date|pagamento|neg[óo]cio|dt_/i),
      ticker: findHeader(s.headers, /ticker|c[óo]digo|papel|ativo|symbol|produto/i),
      name: findHeader(s.headers, /nome|descri[çc]|empresa|raz[ãa]o|fundo/i),
      type: findHeader(s.headers, /tipo|opera[çc]|movimenta|evento|natureza|side/i),
      assetClass: findHeader(s.headers, /classe|categoria|segmento|mercado|tipo\s*ativo/i),
      quantity: findHeader(s.headers, /quant|qtd|cotas|shares/i),
      unitPrice: findHeader(s.headers, /pre[çc]o|cota[çc]|unit|m[ée]dio|valor\s*unit/i),
      totalValue: findHeader(s.headers, /total|valor\s*(l[íi]quido|bruto|investido|atual|opera)|saldo|montante|amount/i),
      fees: findHeader(s.headers, /taxa|custo|corretagem|emolumento|ir\s*retido|fee/i),
      institution: findHeader(s.headers, /institui|corretora|banco|gestora|seguradora/i),
      yieldCurve: findHeader(s.headers, /curva|indexador|rentab|juros|taxa\s*anual|cdi|ipca/i),
      taxRegime: findHeader(s.headers, /regime|tributa|tabela/i),
      notes: findHeader(s.headers, /obs|nota|coment|hist[óo]rico|detalhe/i),
    };

    return {
      sheetName: s.sheetName,
      category,
      confidence: columnMap.ticker || columnMap.totalValue ? 'media' : 'baixa',
      notes: 'Mapeamento automático local por cabeçalhos — você pode ajustar qualquer coluna abaixo.',
      currency: /usd|d[óo]lar|\$/i.test(headerBlob) ? 'USD' : 'BRL',
      defaultAssetClass: category === 'custom_products' ? 'Previdência / Outros' : 'auto',
      defaultTransactionType: category === 'dividends' ? 'Dividendo' : 'Compra',
      columnMap,
    };
  });

  return {
    detectedSource:
      file.fileType === 'xlsx'
        ? 'Planilha Excel (Mapeamento Local)'
        : file.fileType === 'csv'
          ? 'Arquivo CSV (Mapeamento Local)'
          : 'Arquivo JSON (Mapeamento Local)',
    summary: `Leitura local concluída com ${file.sheets.length} aba(s). Revise as colunas e registros antes de salvar.`,
    sheets,
  };
}

/* ============================================================================
 * 4. Deterministic Full-File Transformation + Duplicate/Conflict Detection
 * ============================================================================ */

function makeTxFingerprint(
  date: string,
  type: TransactionType,
  ticker: string | null,
  qty: number | null,
  totalBrl: number,
): string {
  return [
    date,
    type,
    (ticker || 'CAIXA').toUpperCase(),
    qty !== null ? Math.round(qty * 100) : 'na',
    Math.round(totalBrl * 10),
  ].join('|');
}

function makeTxLooseKey(date: string, type: TransactionType, ticker: string | null): string {
  return [date, type, (ticker || 'CAIXA').toUpperCase()].join('|');
}

export function buildPreviewRowsFromProposal(
  file: ParsedImportFile,
  proposal: ImportAnalysisProposal,
  existingAssets: Asset[],
  existingTransactions: Transaction[],
  existingCustomProducts: CustomProduct[],
): ImportPreviewRow[] {
  const existingAssetByTicker = new Map<string, Asset>();
  for (const a of existingAssets) {
    existingAssetByTicker.set(a.ticker.toUpperCase(), a);
  }

  const existingCustomByKey = new Map<string, CustomProduct>();
  for (const p of existingCustomProducts) {
    existingCustomByKey.set(p.code.toUpperCase(), p);
    existingCustomByKey.set(p.name.trim().toLowerCase(), p);
  }

  const existingTxExact = new Set<string>();
  const existingTxLoose = new Map<string, Transaction>();
  for (const tx of existingTransactions) {
    existingTxExact.add(makeTxFingerprint(tx.date, tx.type, tx.ticker, tx.quantity, tx.totalBrl));
    existingTxLoose.set(makeTxLooseKey(tx.date, tx.type, tx.ticker), tx);
  }

  const seenInFileExact = new Set<string>();
  const previewRows: ImportPreviewRow[] = [];

  for (const sheetPlan of proposal.sheets) {
    if (sheetPlan.category === 'ignore') continue;
    const sheetCategory = sheetPlan.category;
    const rawSheet = file.sheets.find((s) => s.sheetName === sheetPlan.sheetName);
    if (!rawSheet) continue;

    const map = sheetPlan.columnMap;
    const fxDefault = sheetPlan.currency === 'USD' ? 5.65 : 1;

    rawSheet.rows.forEach((rawRow, idx) => {
      const read = (col: string | null): string => (col && rawRow[col] !== undefined ? String(rawRow[col]).trim() : '');

      const rawTicker = read(map.ticker);
      const rawName = read(map.name);
      const rawDate = read(map.date);
      const rawType = read(map.type);
      const rawClass = read(map.assetClass);
      const rawQty = read(map.quantity);
      const rawPrice = read(map.unitPrice);
      const rawTotal = read(map.totalValue);
      const rawFees = read(map.fees);
      const rawInstitution = read(map.institution);
      const rawCurve = read(map.yieldCurve);
      const rawTaxRegime = read(map.taxRegime);
      const rawNotes = read(map.notes);

      if (!rawTicker && !rawName && !rawTotal && !rawQty) return;

      const ticker = normalizeTicker(rawTicker, rawName);
      const knownSec = MARKET_UNIVERSE_MAP[ticker];
      const name = rawName || knownSec?.name || ticker;
      const date = parseFlexibleDate(rawDate);
      const assetClass = inferAssetClass(
        rawClass,
        ticker,
        name,
        sheetCategory,
        sheetPlan.defaultAssetClass,
        sheetPlan.currency,
      );
      const txType = inferTransactionType(
        rawType,
        sheetCategory,
        sheetPlan.defaultTransactionType,
      );

      let quantity = Math.abs(parseFlexibleNumber(rawQty));
      let unitPrice = Math.abs(parseFlexibleNumber(rawPrice));
      let totalRaw = Math.abs(parseFlexibleNumber(rawTotal));
      const feesBrl = Math.abs(parseFlexibleNumber(rawFees));

      if (totalRaw === 0 && quantity > 0 && unitPrice > 0) {
        totalRaw = Number((quantity * unitPrice).toFixed(2));
      } else if (unitPrice === 0 && quantity > 0 && totalRaw > 0) {
        unitPrice = Number((totalRaw / quantity).toFixed(2));
      } else if (quantity === 0 && unitPrice > 0 && totalRaw > 0) {
        quantity = Number((totalRaw / unitPrice).toFixed(4));
      } else if (quantity === 0 && totalRaw > 0 && (sheetPlan.category === 'custom_products' || assetClass === 'Previdência / Outros')) {
        quantity = 1;
        unitPrice = totalRaw;
      }

      const totalBrl = Number((totalRaw * fxDefault).toFixed(2));
      if (totalBrl <= 0 && quantity <= 0 && sheetPlan.category !== 'custom_products') return;

      const parsedCurve = parseYieldCurveText(rawCurve);
      const curveType: YieldCurveType | null =
        parsedCurve?.curveType ??
        (sheetPlan.category === 'custom_products' || assetClass === 'Previdência / Outros'
          ? 'pct_cdi'
          : null);
      const curveRate: number | null =
        parsedCurve?.rateValue ??
        (sheetPlan.category === 'custom_products' || assetClass === 'Previdência / Outros'
          ? 100
          : null);

      const taxRegimeNorm = /regress/i.test(rawTaxRegime)
        ? 'Regressivo'
        : /progress/i.test(rawTaxRegime)
          ? 'Progressivo'
          : /isent/i.test(rawTaxRegime)
            ? 'Isento'
            : 'Padrão';

      // Status & Duplicate/Conflict Classification
      let status: ImportPreviewRow['status'] = 'novo';
      let statusReason = 'Registro novo pronto para importar';
      let action: ImportPreviewRow['action'] = 'importar';
      let existingAssetId: string | null = null;
      let existingCustomProductId: string | null = null;

      if (sheetPlan.category === 'transactions' || sheetPlan.category === 'dividends') {
        const fp = makeTxFingerprint(
          date,
          txType,
          ticker,
          sheetPlan.category === 'dividends' ? null : quantity || null,
          totalBrl,
        );
        const loose = makeTxLooseKey(date, txType, ticker);

        if (existingTxExact.has(fp)) {
          status = 'duplicado';
          statusReason = 'Lançamento idêntico já existe no extrato';
          action = 'ignorar';
        } else if (seenInFileExact.has(fp)) {
          status = 'duplicado';
          statusReason = 'Linha repetida dentro do próprio arquivo';
          action = 'ignorar';
        } else if (existingTxLoose.has(loose)) {
          const prev = existingTxLoose.get(loose)!;
          status = 'conflito';
          statusReason = `Mesmo dia/ativo no extrato (atual R$ ${prev.totalBrl.toFixed(2)})`;
          action = 'ignorar';
        }
        seenInFileExact.add(fp);
      } else if (sheetPlan.category === 'positions') {
        const existing = existingAssetByTicker.get(ticker);
        if (existing) {
          existingAssetId = existing.id;
          const qtyClose =
            existing.quantity > 0
              ? Math.abs(existing.quantity - quantity) / existing.quantity < 0.01
              : quantity === 0;
          const balClose =
            existing.balanceBrl > 0
              ? Math.abs(existing.balanceBrl - totalBrl) / existing.balanceBrl < 0.015
              : totalBrl === 0;
          if (qtyClose && balClose) {
            status = 'duplicado';
            statusReason = 'Posição igual já cadastrada na carteira';
            action = 'ignorar';
          } else {
            status = 'conflito';
            statusReason = `Já existe na carteira (${existing.quantity} un. · R$ ${existing.balanceBrl.toFixed(2)})`;
            action = 'mesclar';
          }
        }
      } else if (sheetPlan.category === 'custom_products') {
        const existingProd =
          existingCustomByKey.get(ticker) || existingCustomByKey.get(name.trim().toLowerCase());
        if (existingProd) {
          existingCustomProductId = existingProd.id;
          const sameCurve =
            existingProd.curveType === curveType &&
            Math.abs(existingProd.rateValue - (curveRate ?? 0)) < 0.05;
          if (sameCurve && totalBrl <= 0) {
            status = 'duplicado';
            statusReason = 'Produto customizado idêntico já cadastrado';
            action = 'ignorar';
          } else {
            status = 'conflito';
            statusReason = `Produto existente (${formatYieldCurveLabel({ curveType: existingProd.curveType, rateValue: existingProd.rateValue })})`;
            action = 'mesclar';
          }
        }
      }

      previewRows.push({
        id: `imp-${sheetPlan.sheetName}-${idx}-${ticker}`,
        sheetName: sheetPlan.sheetName,
        sourceRowIndex: idx + 1,
        category: sheetCategory,
        status,
        statusReason,
        action,
        date,
        ticker,
        name,
        transactionType: txType,
        assetClass,
        currency: sheetPlan.currency,
        quantity,
        unitPrice,
        totalBrl,
        feesBrl,
        institution: rawInstitution || (sheetPlan.category === 'custom_products' ? 'Instituição' : ''),
        taxRegime: taxRegimeNorm,
        curveType,
        curveRate,
        notes: rawNotes,
        existingAssetId,
        existingCustomProductId,
      });
    });
  }

  return previewRows;
}

/* ============================================================================
 * 5. Multi-Format Portfolio Exporters (XLSX Multi-Sheet, CSV PT-BR, JSON)
 * ============================================================================ */

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function autoFitSheetColumns(rows: Record<string, unknown>[], ws: XLSX.WorkSheet) {
  if (rows.length === 0) return;
  const keys = Object.keys(rows[0]);
  ws['!cols'] = keys.map((k) => {
    const maxLen = Math.max(
      k.length,
      ...rows.slice(0, 100).map((r) => String(r[k] ?? '').length),
    );
    return { wch: Math.min(42, Math.max(10, maxLen + 3)) };
  });
}

export function exportPortfolioXlsx({
  assets,
  transactions,
  customProducts,
  classTargets,
}: {
  assets: Asset[];
  transactions: Transaction[];
  customProducts: CustomProduct[];
  classTargets: Record<AssetClass, number>;
}) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Posicoes
  const posRows = assets.map((a) => ({
    Ticker: a.ticker,
    Nome: a.name,
    Classe: a.assetClass,
    Setor: a.sector,
    Moeda: a.currency,
    Quantidade: a.quantity,
    'Preço Médio': a.avgPrice,
    'Preço Atual': a.currentPrice,
    'Câmbio (BRL)': a.fxRate,
    'Investido (BRL)': a.investedBrl,
    'Saldo Atual (BRL)': a.balanceBrl,
    'Variação (%)': a.priceChangePct,
    'Peso Carteira (%)': a.weightPct,
    'DY 12m (%)': a.dy12m ?? '',
    'Curva Anualizada': a.yieldCurve ? formatYieldCurveLabel(a.yieldCurve) : '',
  }));
  const wsPos = XLSX.utils.json_to_sheet(
    posRows.length > 0 ? posRows : [{ Aviso: 'Sem posições cadastradas' }],
  );
  autoFitSheetColumns(posRows, wsPos);
  XLSX.utils.book_append_sheet(wb, wsPos, 'Posicoes');

  // Sheet 2: Extrato Completo
  const txRows = transactions.map((tx) => ({
    Data: tx.date,
    Grupo: tx.group,
    Tipo: tx.type,
    Ticker: tx.ticker || 'CONTA',
    Classe: tx.assetClass,
    Quantidade: tx.quantity ?? '',
    'Preço Unitário': tx.unitPrice ?? '',
    'Total (BRL)': tx.totalBrl,
    'Taxas (BRL)': tx.feesBrl,
    Status: tx.status,
    'Curva Anualizada': tx.yieldCurve ? formatYieldCurveLabel(tx.yieldCurve) : '',
    Observações: tx.notes,
  }));
  const wsTx = XLSX.utils.json_to_sheet(
    txRows.length > 0 ? txRows : [{ Aviso: 'Sem movimentações cadastradas' }],
  );
  autoFitSheetColumns(txRows, wsTx);
  XLSX.utils.book_append_sheet(wb, wsTx, 'Extrato');

  // Sheet 3: Proventos
  const divRows = transactions
    .filter((tx) => tx.group === 'Renda' || tx.type === 'Dividendo' || tx.type === 'JCP' || tx.type === 'Rendimento')
    .map((tx) => ({
      Data: tx.date,
      Tipo: tx.type,
      Ticker: tx.ticker || '',
      Classe: tx.assetClass,
      'Valor Líquido (BRL)': tx.totalBrl,
      'IR / Taxas (BRL)': tx.feesBrl,
      Observações: tx.notes,
    }));
  const wsDiv = XLSX.utils.json_to_sheet(
    divRows.length > 0 ? divRows : [{ Aviso: 'Sem proventos registrados' }],
  );
  autoFitSheetColumns(divRows, wsDiv);
  XLSX.utils.book_append_sheet(wb, wsDiv, 'Proventos');

  // Sheet 4: Previdência e Outros
  const prevRows = customProducts.map((p) => {
    const pos = assets.find((a) => a.customProductId === p.id || a.ticker === p.code);
    return {
      Código: p.code,
      Nome: p.name,
      Categoria: p.category,
      Instituição: p.institution,
      'Regime Tributário': p.taxRegime || 'Padrão',
      'Curva de Juros': formatYieldCurveLabel({ curveType: p.curveType, rateValue: p.rateValue }),
      'Investido (BRL)': pos?.investedBrl ?? 0,
      'Saldo Atualizado (BRL)': pos?.balanceBrl ?? 0,
      Observações: p.notes || '',
    };
  });
  const wsPrev = XLSX.utils.json_to_sheet(
    prevRows.length > 0 ? prevRows : [{ Aviso: 'Sem produtos customizados' }],
  );
  autoFitSheetColumns(prevRows, wsPrev);
  XLSX.utils.book_append_sheet(wb, wsPrev, 'Previdencia_Outros');

  // Sheet 5: Metas & Resumo IR
  const totalBrl = Math.max(1, assets.reduce((s, a) => s + a.balanceBrl, 0));
  const metaRows = (Object.entries(classTargets) as [AssetClass, number][]).map(([cls, target]) => {
    const curBrl = assets.filter((a) => a.assetClass === cls).reduce((s, a) => s + a.balanceBrl, 0);
    const curPct = Number(((curBrl / totalBrl) * 100).toFixed(2));
    return {
      Classe: cls,
      'Saldo Atual (BRL)': Number(curBrl.toFixed(2)),
      'Alocação Atual (%)': curPct,
      'Meta Alvo (%)': target,
      'Desvio (p.p.)': Number((curPct - target).toFixed(2)),
    };
  });
  const wsMeta = XLSX.utils.json_to_sheet(metaRows);
  autoFitSheetColumns(metaRows, wsMeta);
  XLSX.utils.book_append_sheet(wb, wsMeta, 'Metas_e_IR');

  const outArray = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([outArray], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  downloadBlob(blob, `comprei-no-topo-carteira-${TODAY_ISO}.xlsx`);
}

function toCsvLine(values: unknown[]): string {
  return values
    .map((v) => {
      const s = String(v ?? '').replace(/"/g, '""');
      return /[;"\n\r]/.test(s) ? `"${s}"` : s;
    })
    .join(';');
}

export function exportPortfolioCsv(
  scope: 'posicoes' | 'extrato' | 'proventos',
  assets: Asset[],
  transactions: Transaction[],
) {
  const lines: string[] = [];

  if (scope === 'posicoes') {
    lines.push(
      toCsvLine([
        'Ticker',
        'Nome',
        'Classe',
        'Setor',
        'Moeda',
        'Quantidade',
        'Preco_Medio',
        'Preco_Atual',
        'Investido_BRL',
        'Saldo_Atual_BRL',
        'Variacao_Pct',
        'Curva_Anualizada',
      ]),
    );
    for (const a of assets) {
      lines.push(
        toCsvLine([
          a.ticker,
          a.name,
          a.assetClass,
          a.sector,
          a.currency,
          a.quantity.toFixed(4).replace('.', ','),
          a.avgPrice.toFixed(2).replace('.', ','),
          a.currentPrice.toFixed(2).replace('.', ','),
          a.investedBrl.toFixed(2).replace('.', ','),
          a.balanceBrl.toFixed(2).replace('.', ','),
          a.priceChangePct.toFixed(2).replace('.', ','),
          a.yieldCurve ? formatYieldCurveLabel(a.yieldCurve) : '',
        ]),
      );
    }
  } else if (scope === 'extrato') {
    lines.push(
      toCsvLine([
        'Data',
        'Grupo',
        'Tipo',
        'Ticker',
        'Classe',
        'Quantidade',
        'Preco_Unitario',
        'Total_BRL',
        'Taxas_BRL',
        'Curva_Anualizada',
        'Observacoes',
      ]),
    );
    for (const tx of transactions) {
      lines.push(
        toCsvLine([
          tx.date,
          tx.group,
          tx.type,
          tx.ticker || '',
          tx.assetClass,
          tx.quantity !== null ? tx.quantity.toFixed(4).replace('.', ',') : '',
          tx.unitPrice !== null ? tx.unitPrice.toFixed(2).replace('.', ',') : '',
          tx.totalBrl.toFixed(2).replace('.', ','),
          tx.feesBrl.toFixed(2).replace('.', ','),
          tx.yieldCurve ? formatYieldCurveLabel(tx.yieldCurve) : '',
          tx.notes,
        ]),
      );
    }
  } else {
    lines.push(
      toCsvLine(['Data', 'Tipo', 'Ticker', 'Classe', 'Valor_Liquido_BRL', 'Taxas_BRL', 'Observacoes']),
    );
    for (const tx of transactions.filter(
      (t) => t.group === 'Renda' || t.type === 'Dividendo' || t.type === 'JCP' || t.type === 'Rendimento',
    )) {
      lines.push(
        toCsvLine([
          tx.date,
          tx.type,
          tx.ticker || '',
          tx.assetClass,
          tx.totalBrl.toFixed(2).replace('.', ','),
          tx.feesBrl.toFixed(2).replace('.', ','),
          tx.notes,
        ]),
      );
    }
  }

  // UTF-8 with BOM so Brazilian Excel opens accents flawlessly
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  downloadBlob(blob, `comprei-no-topo-${scope}-${TODAY_ISO}.csv`);
}

export function exportPortfolioJson(payload: {
  profile: LocalUserProfile;
  classTargets: Record<AssetClass, number>;
  cerradoNotes: Record<string, number>;
  priceAlerts: PriceAlert[];
  compareTickers: string[];
  customProducts: CustomProduct[];
  assets: Asset[];
  transactions: Transaction[];
  watchlistIds: string[];
}) {
  const full = {
    app: 'Comprei no Topo',
    version: '2.3',
    exportedAt: new Date().toISOString(),
    ...payload,
  };
  const blob = new Blob([JSON.stringify(full, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `comprei-no-topo-backup-${TODAY_ISO}.json`);
}
