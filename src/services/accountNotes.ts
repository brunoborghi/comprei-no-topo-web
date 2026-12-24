type Notes = Record<string, number>;

export function decodeNotes(raw: unknown): Notes {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Notas inválidas');
  const result: Notes = {};
  for (const [ticker, value] of Object.entries(raw)) {
    const symbol = ticker.trim().toUpperCase();
    if (!symbol || Object.hasOwn(result, symbol) || !Number.isInteger(value) || value < 1 || value > 10)
      throw new Error('Nota inválida ou ticker ambíguo');
    result[symbol] = value;
  }
  return result;
}

// Reapply only deliberate edits against the transaction's latest snapshot.
export function mergeNotes(current: Notes, baseline: Notes, draft: Notes): Notes {
  const result = { ...current };
  for (const [symbol, value] of Object.entries(decodeNotes(draft))) {
    if (value === baseline[symbol]) continue;
    if (current[symbol] !== baseline[symbol])
      throw new Error('Notas alteradas em outra sessão. Recarregue a carteira.');
    result[symbol] = value;
  }
  return result;
}
