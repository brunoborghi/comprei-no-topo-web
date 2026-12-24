export const readBounds = [150, 250, 100, 100, 200] as const;
export const migrationBounds = [100, 150, 80, 80, 120] as const;

// Order follows assets, transactions, custom products, alerts and overrides.
export function requireCoverage(counts: number[], bounds: readonly number[], message: string) {
  if (counts.length !== bounds.length ||
      counts.some((n, i) => !Number.isSafeInteger(n) || n < 0 || n > bounds[i])) {
    throw new Error(message);
  }
}

export function isNewPortfolio(hasProfile: boolean, counts: number[]) {
  requireCoverage(counts, readBounds, 'Carteira além do limite de leitura direta. Consulte pela API antes de continuar.');
  return !hasProfile && counts.every(n => n === 0);
}
