import {readGoal, type FireGoal} from './fireProjection';
import {decodeNotes, mergeNotes} from './accountNotes';
import { isNewPortfolio, requireCoverage, migrationBounds, readBounds } from './portfolioCoverage';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,runTransaction,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import type {
  Asset,
  AssetClass,
  CorporateEventOverride,
  CustomProduct,
  DensityMode,
  PriceAlert,
  ThemeMode,
  Transaction,
} from '../types';

export interface CloudPortfolioSnapshot {
  profile: {
    displayName: string;
    email: string;
    initials: string;
    theme: ThemeMode;
    density: DensityMode;
    startMasked: boolean;
    fireTarget?:FireGoal;
    targetRevision?:number;
    classTargets?: Record<AssetClass, number>;
    cerradoNotes?: Record<string, number>;
    watchlistIds?: string[];
    compareTickers?: string[];
  };
  assets: Asset[];
  transactions: Transaction[];
  customProducts: CustomProduct[];
  priceAlerts: PriceAlert[];
  corporateEventOverrides?: CorporateEventOverride[];
}

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned.length > 0 ? cleaned : `doc_${Date.now()}`;
}

function clampStr(v: string | null | undefined, max: number, fallback = ''): string {
  const str = (v ?? fallback).trim();
  return str.slice(0, max);
}

function sanitizeYieldCurve(
  curve?: { curveType: 'prefixado' | 'pct_cdi' | 'ipca_plus' | 'cdi_plus'; rateValue: number; label?: string } | null,
) {
  if (!curve) return null;
  const out: { curveType: string; rateValue: number; label?: string } = {
    curveType: curve.curveType,
    rateValue: Number.isFinite(curve.rateValue) ? Math.max(0, Math.min(500, curve.rateValue)) : 0,
  };
  if (curve.label) out.label = clampStr(curve.label, 60);
  return out;
}

/** Loads the authenticated user's full cloud portfolio in bounded one-time reads (quota-efficient) */
export async function loadCloudPortfolio(uid: string): Promise<CloudPortfolioSnapshot | null> {
  const userRef = doc(db, 'users', uid);
  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  const u = userSnap.data() ?? {};
  if (userSnap.exists() && u.ownerId !== uid) throw new Error('Perfil de outra conta');

  const [assetsSnap, txSnap, productsSnap, alertsSnap, overridesSnap] = await Promise.all([
    (async () => {
      const path = `users/${uid}/assets`;
      try {
        return await getDocs(
          query(collection(db, path), where('ownerId', '==', uid), limit(readBounds[0] + 1)),
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    })(),
    (async () => {
      const path = `users/${uid}/transactions`;
      try {
        return await getDocs(
          query(collection(db, path), where('ownerId', '==', uid), limit(readBounds[1] + 1)),
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    })(),
    (async () => {
      const path = `users/${uid}/customProducts`;
      try {
        return await getDocs(
          query(collection(db, path), where('ownerId', '==', uid), limit(readBounds[2] + 1)),
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    })(),
    (async () => {
      const path = `users/${uid}/priceAlerts`;
      try {
        return await getDocs(
          query(collection(db, path), where('ownerId', '==', uid), limit(readBounds[3] + 1)),
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    })(),
    (async () => {
      const path = `users/${uid}/corporateEventOverrides`;
      try {
        return await getDocs(
          query(collection(db, path), where('ownerId', '==', uid), limit(readBounds[4] + 1)),
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    })(),
  ]);

  if (isNewPortfolio(userSnap.exists(), [
    assetsSnap.size, txSnap.size, productsSnap.size, alertsSnap.size, overridesSnap.size,
  ])) return null;

  const assets: Asset[] = assetsSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ticker: String(data.ticker || d.id),
      name: String(data.name || ''),
      assetClass: data.assetClass as AssetClass,
      sector: String(data.sector || 'Geral'),
      currency: data.currency === 'USD' ? 'USD' : 'BRL',
      quantity: Number(data.quantity || 0),
      avgPrice: Number(data.avgPrice || 0),
      currentPrice: Number(data.currentPrice || 0),
      fxRate: Number(data.fxRate || 1),
      fxCoverage: (data.fxCoverage as Asset['fxCoverage']) || 'Confirmado',
      balanceBrl: Number(data.balanceBrl || 0),
      investedBrl: Number(data.investedBrl || 0),
      priceChangePct: Number(data.priceChangePct || 0),
      personalReturnPct: typeof data.personalReturnPct === 'number' ? data.personalReturnPct : null,
      personalReturnStatus: (data.personalReturnStatus as Asset['personalReturnStatus']) || 'Confirmado',
      weightPct: Number(data.weightPct || 0),
      targetPct: Number(data.targetPct || 0),
      dy12m: typeof data.dy12m === 'number' ? data.dy12m : null,
      yoc12m: typeof data.yoc12m === 'number' ? data.yoc12m : null,
      lastQuoteLabel: String(data.lastQuoteLabel || 'Sincronizado'),
      brandBg: String(data.brandBg || '#312E81'),
      brandFg: String(data.brandFg || '#E9D5FF'),
      brandCode: String(data.brandCode || 'AT'),
      sparkline: Array.isArray(data.sparkline) ? data.sparkline.map(Number) : [],
      customProductId: typeof data.customProductId === 'string' ? data.customProductId : null,
      yieldCurve: data.yieldCurve || null,
    };
  });

  const transactions: Transaction[] = txSnap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: d.id,
        date: String(data.date || '2026-12-18'),
        group: data.group as Transaction['group'],
        type: data.type as Transaction['type'],
        ticker: typeof data.ticker === 'string' ? data.ticker : null,
        assetClass: data.assetClass as Transaction['assetClass'],
        quantity: typeof data.quantity === 'number' ? data.quantity : null,
        unitPrice: typeof data.unitPrice === 'number' ? data.unitPrice : null,
        totalBrl: Number(data.totalBrl || 0),
        feesBrl: Number(data.feesBrl || 0),
        status: (data.status as Transaction['status']) || 'Confirmado',
        notes: String(data.notes || ''),
        customProductId: typeof data.customProductId === 'string' ? data.customProductId : null,
        yieldCurve: data.yieldCurve || null,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  const customProducts: CustomProduct[] = productsSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      code: String(data.code || d.id),
      name: String(data.name || ''),
      category: (data.category as CustomProduct['category']) || 'Outro',
      institution: String(data.institution || ''),
      taxRegime: (data.taxRegime as CustomProduct['taxRegime']) || 'Padrão',
      curveType: (data.curveType as CustomProduct['curveType']) || 'pct_cdi',
      rateValue: Number(data.rateValue || 100),
      notes: typeof data.notes === 'string' ? data.notes : undefined,
    };
  });

  const priceAlerts: PriceAlert[] = alertsSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ticker: String(data.ticker || ''),
      ruleType: data.ruleType as PriceAlert['ruleType'],
      targetValue: Number(data.targetValue || 0),
      note: String(data.note || ''),
      active: Boolean(data.active),
      createdAt:
        typeof data.createdAt?.toDate === 'function'
          ? data.createdAt.toDate().toISOString().slice(0, 10)
          : '2026-12-18',
    };
  });

  const corporateEventOverrides: CorporateEventOverride[] = overridesSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      eventKey: String(data.eventKey || d.id),
      ticker: String(data.ticker || ''),
      kind: (data.kind as CorporateEventOverride['kind']) || 'dividend',
      action: (data.action as CorporateEventOverride['action']) || 'override',
      exDate: String(data.exDate || '2026-01-01'),
      paymentDate: typeof data.paymentDate === 'string' ? data.paymentDate : null,
      amountPerShare: typeof data.amountPerShare === 'number' ? data.amountPerShare : null,
      totalOverrideBrl: typeof data.totalOverrideBrl === 'number' ? data.totalOverrideBrl : null,
      numerator: typeof data.numerator === 'number' ? data.numerator : null,
      denominator: typeof data.denominator === 'number' ? data.denominator : null,
      taxRatePct: typeof data.taxRatePct === 'number' ? data.taxRatePct : null,
      notes: String(data.notes || ''),
    };
  });

  return {
    profile: {
      displayName: String(u.displayName || 'Investidor'),
      email: String(u.email || ''),
      initials: String(u.initials || 'IN'),
      theme: u.theme === 'light' ? 'light' : 'dark',
      density: u.density === 'compacta' ? 'compacta' : 'confortavel',
      startMasked: Boolean(u.startMasked),
      fireTarget:readGoal(u.fireTarget),
      targetRevision:Number(u.targetRevision??0),
      classTargets: u.classTargets as Record<AssetClass, number> | undefined,
      cerradoNotes: decodeNotes(u.cerradoNotes),
      watchlistIds: Array.isArray(u.watchlistIds) ? u.watchlistIds.map(String) : undefined,
      compareTickers: Array.isArray(u.compareTickers) ? u.compareTickers.map(String) : undefined,
    },
    assets,
    transactions,
    customProducts,
    priceAlerts,
    corporateEventOverrides,
  };
}

/** Atomically seeds/migrates the user's current local portfolio into Firestore on first login */
export async function migrateLocalPortfolioToCloud(
  uid: string,
  payload: CloudPortfolioSnapshot,
): Promise<void> {
  requireCoverage([
    payload.assets.length, payload.transactions.length, payload.customProducts.length,
    payload.priceAlerts.length, payload.corporateEventOverrides?.length ?? 0,
  ], migrationBounds, 'Migração excede o limite do lote. Nenhum registro foi enviado.');
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const userRef = doc(db, 'users', uid);
  if (!(await getDoc(userRef)).exists()) batch.set(userRef, {
    ownerId: uid,
    displayName: clampStr(payload.profile.displayName, 80, 'Investidor'),
    email: clampStr(payload.profile.email, 160, 'usuario@compreinotopo.app'),
    initials: clampStr(payload.profile.initials, 4, 'IN'),
    theme: payload.profile.theme,
    density: payload.profile.density,
    startMasked: Boolean(payload.profile.startMasked),

    watchlistIds: (payload.profile.watchlistIds || []).slice(0, 100),
    compareTickers: (payload.profile.compareTickers || []).slice(0, 8),
    createdAt: now,
    updatedAt: now,
  },{merge:true});

  for (const asset of payload.assets) {
    const id = sanitizeDocId(asset.id || asset.ticker);
    const ref = doc(db, 'users', uid, 'assets', id);
    batch.set(ref, {
      ownerId: uid,
      ticker: clampStr(asset.ticker, 24, 'ATIV'),
      name: clampStr(asset.name, 120, 'Ativo'),
      assetClass: asset.assetClass,
      sector: clampStr(asset.sector, 80, 'Geral'),
      currency: asset.currency,
      quantity: Math.max(0, Number(asset.quantity) || 0),
      avgPrice: Math.max(0, Number(asset.avgPrice) || 0),
      currentPrice: Math.max(0, Number(asset.currentPrice) || 0),
      fxRate: Math.max(0.0001, Number(asset.fxRate) || 1),
      fxCoverage: asset.fxCoverage || 'Confirmado',
      balanceBrl: Math.max(0, Number(asset.balanceBrl) || 0),
      investedBrl: Math.max(0, Number(asset.investedBrl) || 0),
      priceChangePct: Number(asset.priceChangePct) || 0,
      personalReturnPct: typeof asset.personalReturnPct === 'number' ? asset.personalReturnPct : null,
      personalReturnStatus: clampStr(asset.personalReturnStatus, 24, 'Confirmado'),
      weightPct: Number(asset.weightPct) || 0,
      targetPct: Number(asset.targetPct) || 0,
      dy12m: typeof asset.dy12m === 'number' ? asset.dy12m : null,
      yoc12m: typeof asset.yoc12m === 'number' ? asset.yoc12m : null,
      lastQuoteLabel: clampStr(asset.lastQuoteLabel, 80, 'Sincronizado'),
      brandBg: clampStr(asset.brandBg, 20, '#312E81'),
      brandFg: clampStr(asset.brandFg, 20, '#E9D5FF'),
      brandCode: clampStr(asset.brandCode, 6, 'AT'),
      sparkline: (asset.sparkline || []).slice(0, 30).map((n) => Number(n) || 0),
      customProductId: asset.customProductId ? clampStr(asset.customProductId, 64) : null,
      yieldCurve: sanitizeYieldCurve(asset.yieldCurve),
      createdAt: now,
      updatedAt: now,
    });
  }

  for (const tx of payload.transactions) {
    const id = sanitizeDocId(tx.id);
    const ref = doc(db, 'users', uid, 'transactions', id);
    batch.set(ref, {
      ownerId: uid,
      date: clampStr(tx.date, 10, '2026-12-18'),
      group: tx.group,
      type: clampStr(tx.type, 32, 'Compra'),
      ticker: tx.ticker ? clampStr(tx.ticker, 24) : null,
      assetClass: clampStr(tx.assetClass, 32, 'Ações BR'),
      quantity: typeof tx.quantity === 'number' ? tx.quantity : null,
      unitPrice: typeof tx.unitPrice === 'number' ? tx.unitPrice : null,
      totalBrl: Math.max(0, Number(tx.totalBrl) || 0),
      feesBrl: Math.max(0, Number(tx.feesBrl) || 0),
      status: clampStr(tx.status, 24, 'Confirmado'),
      notes: clampStr(tx.notes, 280, ''),
      customProductId: tx.customProductId ? clampStr(tx.customProductId, 64) : null,
      yieldCurve: sanitizeYieldCurve(tx.yieldCurve),
      createdAt: now,
      updatedAt: now,
    });
  }

  for (const prod of payload.customProducts) {
    const id = sanitizeDocId(prod.id);
    const ref = doc(db, 'users', uid, 'customProducts', id);
    batch.set(ref, {
      ownerId: uid,
      code: clampStr(prod.code, 24, 'PREV'),
      name: clampStr(prod.name, 120, 'Produto'),
      category: clampStr(prod.category, 48, 'Outro'),
      institution: clampStr(prod.institution, 80, 'Instituição'),
      taxRegime: clampStr(prod.taxRegime, 32, 'Padrão'),
      curveType: prod.curveType,
      rateValue: Math.max(0, Math.min(500, Number(prod.rateValue) || 0)),
      notes: clampStr(prod.notes, 280, ''),
      createdAt: now,
      updatedAt: now,
    });
  }

  for (const alert of payload.priceAlerts) {
    const id = sanitizeDocId(alert.id);
    const ref = doc(db, 'users', uid, 'priceAlerts', id);
    batch.set(ref, {
      ownerId: uid,
      ticker: clampStr(alert.ticker, 24, 'ITUB4'),
      ruleType: alert.ruleType,
      targetValue: Math.max(0, Number(alert.targetValue) || 0),
      note: clampStr(alert.note, 200, ''),
      active: Boolean(alert.active),
      createdAt: now,
      updatedAt: now,
    });
  }

  for (const ov of (payload.corporateEventOverrides || [])) {
    const id = sanitizeDocId(ov.id);
    const ref = doc(db, 'users', uid, 'corporateEventOverrides', id);
    batch.set(ref, {
      ownerId: uid,
      eventKey: clampStr(ov.eventKey, 96, id),
      ticker: clampStr(ov.ticker, 24, 'ITUB4'),
      kind: ov.kind,
      action: ov.action,
      exDate: clampStr(ov.exDate, 10, '2026-01-01'),
      paymentDate: ov.paymentDate ? clampStr(ov.paymentDate, 10) : null,
      amountPerShare: typeof ov.amountPerShare === 'number' ? ov.amountPerShare : null,
      totalOverrideBrl: typeof ov.totalOverrideBrl === 'number' ? ov.totalOverrideBrl : null,
      numerator: typeof ov.numerator === 'number' ? ov.numerator : null,
      denominator: typeof ov.denominator === 'number' ? ov.denominator : null,
      taxRatePct: typeof ov.taxRatePct === 'number' ? ov.taxRatePct : null,
      notes: clampStr(ov.notes, 240, ''),
      createdAt: now,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function saveCloudUserPreferences(uid:string, profile:Partial<CloudPortfolioSnapshot['profile']>) {
  const ref=doc(db,'users',uid);
  const patch:Record<string,unknown>={updatedAt:serverTimestamp()};
  for(const field of ['displayName','email','initials','theme','density','startMasked','compareTickers'] as const)
    if(profile[field]!==undefined)patch[field]=profile[field];
  await setDoc(ref,patch,{merge:true});
}

export async function saveNotes(uid:string,baseline:Record<string,number>,draft:Record<string,number>){
  const ref=doc(db,'users',uid);
  return runTransaction(db,async tx=>{
    const profile=(await tx.get(ref)).data();
    if(profile?.ownerId!==uid)throw new Error('Conta indisponível');
    const current = decodeNotes(profile.cerradoNotes);
    const saved = mergeNotes(current, baseline, draft);
    if (Object.keys(saved).some(key => current[key] !== saved[key]))
      tx.update(ref, { cerradoNotes: saved, updatedAt: serverTimestamp() });
    return saved;
  });
}

export async function upsertCloudAsset(uid: string, asset: Asset): Promise<void> {
  const id = sanitizeDocId(asset.id || asset.ticker);
  const path = `users/${uid}/assets/${id}`;
  const ref = doc(db, 'users', uid, 'assets', id);
  try {
    const snap = await getDoc(ref);
    const existingCreated = snap.exists() ? snap.data().createdAt : null;
    await setDoc(ref, {
      ownerId: uid,
      ticker: clampStr(asset.ticker, 24, 'ATIV'),
      name: clampStr(asset.name, 120, 'Ativo'),
      assetClass: asset.assetClass,
      sector: clampStr(asset.sector, 80, 'Geral'),
      currency: asset.currency,
      quantity: Math.max(0, Number(asset.quantity) || 0),
      avgPrice: Math.max(0, Number(asset.avgPrice) || 0),
      currentPrice: Math.max(0, Number(asset.currentPrice) || 0),
      fxRate: Math.max(0.0001, Number(asset.fxRate) || 1),
      fxCoverage: asset.fxCoverage || 'Confirmado',
      balanceBrl: Math.max(0, Number(asset.balanceBrl) || 0),
      investedBrl: Math.max(0, Number(asset.investedBrl) || 0),
      priceChangePct: Number(asset.priceChangePct) || 0,
      personalReturnPct: typeof asset.personalReturnPct === 'number' ? asset.personalReturnPct : null,
      personalReturnStatus: clampStr(asset.personalReturnStatus, 24, 'Confirmado'),
      weightPct: Number(asset.weightPct) || 0,
      targetPct: Number(asset.targetPct) || 0,
      dy12m: typeof asset.dy12m === 'number' ? asset.dy12m : null,
      yoc12m: typeof asset.yoc12m === 'number' ? asset.yoc12m : null,
      lastQuoteLabel: clampStr(asset.lastQuoteLabel, 80, 'Sincronizado'),
      brandBg: clampStr(asset.brandBg, 20, '#312E81'),
      brandFg: clampStr(asset.brandFg, 20, '#E9D5FF'),
      brandCode: clampStr(asset.brandCode, 6, 'AT'),
      sparkline: (asset.sparkline || []).slice(0, 30).map((n) => Number(n) || 0),
      customProductId: asset.customProductId ? clampStr(asset.customProductId, 64) : null,
      yieldCurve: sanitizeYieldCurve(asset.yieldCurve),
      createdAt: existingCreated || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertCloudTransaction(uid: string, tx: Transaction): Promise<void> {
  const id = sanitizeDocId(tx.id);
  const path = `users/${uid}/transactions/${id}`;
  const ref = doc(db, 'users', uid, 'transactions', id);
  try {
    const snap = await getDoc(ref);
    const existingCreated = snap.exists() ? snap.data().createdAt : null;
    await setDoc(ref, {
      ownerId: uid,
      date: clampStr(tx.date, 10, '2026-12-18'),
      group: tx.group,
      type: clampStr(tx.type, 32, 'Compra'),
      ticker: tx.ticker ? clampStr(tx.ticker, 24) : null,
      assetClass: clampStr(tx.assetClass, 32, 'Ações BR'),
      quantity: typeof tx.quantity === 'number' ? tx.quantity : null,
      unitPrice: typeof tx.unitPrice === 'number' ? tx.unitPrice : null,
      totalBrl: Math.max(0, Number(tx.totalBrl) || 0),
      feesBrl: Math.max(0, Number(tx.feesBrl) || 0),
      status: clampStr(tx.status, 24, 'Confirmado'),
      notes: clampStr(tx.notes, 280, ''),
      customProductId: tx.customProductId ? clampStr(tx.customProductId, 64) : null,
      yieldCurve: sanitizeYieldCurve(tx.yieldCurve),
      createdAt: existingCreated || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertCloudCustomProduct(uid: string, prod: CustomProduct): Promise<void> {
  const id = sanitizeDocId(prod.id);
  const path = `users/${uid}/customProducts/${id}`;
  const ref = doc(db, 'users', uid, 'customProducts', id);
  try {
    const snap = await getDoc(ref);
    const existingCreated = snap.exists() ? snap.data().createdAt : null;
    await setDoc(ref, {
      ownerId: uid,
      code: clampStr(prod.code, 24, 'PREV'),
      name: clampStr(prod.name, 120, 'Produto'),
      category: clampStr(prod.category, 48, 'Outro'),
      institution: clampStr(prod.institution, 80, 'Instituição'),
      taxRegime: clampStr(prod.taxRegime, 32, 'Padrão'),
      curveType: prod.curveType,
      rateValue: Math.max(0, Math.min(500, Number(prod.rateValue) || 0)),
      notes: clampStr(prod.notes, 280, ''),
      createdAt: existingCreated || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCloudCustomProduct(uid: string, prodId: string): Promise<void> {
  const id = sanitizeDocId(prodId);
  const path = `users/${uid}/customProducts/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'customProducts', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function upsertCloudPriceAlert(uid: string, alert: PriceAlert): Promise<void> {
  const id = sanitizeDocId(alert.id);
  const path = `users/${uid}/priceAlerts/${id}`;
  const ref = doc(db, 'users', uid, 'priceAlerts', id);
  try {
    const snap = await getDoc(ref);
    const existingCreated = snap.exists() ? snap.data().createdAt : null;
    await setDoc(ref, {
      ownerId: uid,
      ticker: clampStr(alert.ticker, 24, 'ITUB4'),
      ruleType: alert.ruleType,
      targetValue: Math.max(0, Number(alert.targetValue) || 0),
      note: clampStr(alert.note, 200, ''),
      active: Boolean(alert.active),
      createdAt: existingCreated || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCloudPriceAlert(uid: string, alertId: string): Promise<void> {
  const id = sanitizeDocId(alertId);
  const path = `users/${uid}/priceAlerts/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'priceAlerts', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function upsertCloudCorporateEventOverride(
  uid: string,
  ov: CorporateEventOverride,
): Promise<void> {
  const id = sanitizeDocId(ov.id);
  const path = `users/${uid}/corporateEventOverrides/${id}`;
  const ref = doc(db, 'users', uid, 'corporateEventOverrides', id);
  try {
    const snap = await getDoc(ref);
    const existingCreated = snap.exists() ? snap.data().createdAt : null;
    await setDoc(ref, {
      ownerId: uid,
      eventKey: clampStr(ov.eventKey, 96, id),
      ticker: clampStr(ov.ticker, 24, 'ITUB4'),
      kind: ov.kind,
      action: ov.action,
      exDate: clampStr(ov.exDate, 10, '2026-01-01'),
      paymentDate: ov.paymentDate ? clampStr(ov.paymentDate, 10) : null,
      amountPerShare: typeof ov.amountPerShare === 'number' ? ov.amountPerShare : null,
      totalOverrideBrl: typeof ov.totalOverrideBrl === 'number' ? ov.totalOverrideBrl : null,
      numerator: typeof ov.numerator === 'number' ? ov.numerator : null,
      denominator: typeof ov.denominator === 'number' ? ov.denominator : null,
      taxRatePct: typeof ov.taxRatePct === 'number' ? ov.taxRatePct : null,
      notes: clampStr(ov.notes, 240, ''),
      createdAt: existingCreated || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCloudCorporateEventOverride(
  uid: string,
  overrideId: string,
): Promise<void> {
  const id = sanitizeDocId(overrideId);
  const path = `users/${uid}/corporateEventOverrides/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'corporateEventOverrides', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export type MarketSnapshotKey = 'macro' | 'treasury' | 'investor_flow' | 'dump_manifest';
export type MarketSnapshotSource = 'dump' | 'dadosdemercado_api' | 'bcb_public' | 'reference';

export interface CloudMarketSnapshotRecord {
  snapshotKey: MarketSnapshotKey;
  source: MarketSnapshotSource;
  summary: Record<string, unknown>;
  recordCount: number;
  updatedAtIso: string;
}

/** Saves a compact market intelligence snapshot to /users/{uid}/marketSnapshots/{snapshotKey} using native Firestore maps */
export async function saveCloudMarketSnapshot(
  uid: string,
  snapshotKey: MarketSnapshotKey,
  source: MarketSnapshotSource,
  summary: Record<string, unknown>,
  recordCount: number,
): Promise<void> {
  const path = `users/${uid}/marketSnapshots/${snapshotKey}`;
  const ref = doc(db, 'users', uid, 'marketSnapshots', snapshotKey);
  try {
    const snap = await getDoc(ref);
    const existingCreated = snap.exists() ? snap.data().createdAt : null;

    // Enforce blueprint cap: at most 24 top-level keys on summary map, no undefined values
    const cleanSummary: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(summary).slice(0, 24)) {
      if (v !== undefined) cleanSummary[k] = v;
    }

    await setDoc(ref, {
      ownerId: uid,
      snapshotKey,
      source,
      summary: cleanSummary,
      recordCount: Math.max(0, Math.min(500000, Math.round(Number(recordCount) || 0))),
      createdAt: existingCreated || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/** Loads compact market snapshots saved for the authenticated user (bounded one-time read, max 8 docs) */
export async function loadCloudMarketSnapshots(
  uid: string,
): Promise<Partial<Record<MarketSnapshotKey, CloudMarketSnapshotRecord>>> {
  const path = `users/${uid}/marketSnapshots`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(8)),
    );
    const out: Partial<Record<MarketSnapshotKey, CloudMarketSnapshotRecord>> = {};
    for (const d of snap.docs) {
      const data = d.data();
      const key = String(data.snapshotKey || d.id) as MarketSnapshotKey;
      if (!['macro', 'treasury', 'investor_flow', 'dump_manifest'].includes(key)) continue;
      out[key] = {
        snapshotKey: key,
        source: (data.source as MarketSnapshotSource) || 'reference',
        summary: (data.summary as Record<string, unknown>) || {},
        recordCount: Number(data.recordCount || 0),
        updatedAtIso:
          typeof data.updatedAt?.toDate === 'function'
            ? data.updatedAt.toDate().toISOString()
            : new Date().toISOString(),
      };
    }
    return out;
  } catch {
    return {};
  }
}
