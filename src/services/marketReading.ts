import type {MarketSearchItem} from '../types';

export function marketReading(item: MarketSearchItem, key: 'price'|'changePct', now = Date.now()) {
  if (!item.trace) return {state:'legacy', value:item[key]};
  const field = item.trace.fields[key];
  if (field?.value == null) return {state:'missing', value:null};
  if (field.nature === 'illustrative') return {state:'illustrative', value:null};
  const until = Date.parse(field.validUntil || '');
  if (until <= now) return {state:'stale', value:null};
  const observed = field.nature === 'observed' && field.coverage === 'complete' &&
    Date.parse(field.asOf || '') <= now && until > now;
  return {state:observed ? 'observed' : 'unverified', value:field.value};
}
