export function simulatePath(
  initialCapital: number,
  monthlyContribution: number,
  realReturnPct: number,
  swrPct: number,
  years: number,
  targetMonthlyIncome: number,
) {
  const startYear = new Date().getFullYear();
  if (![initialCapital,monthlyContribution,realReturnPct,swrPct,targetMonthlyIncome].every(Number.isFinite) ||
      !Number.isInteger(years) || years < 1 || years > 100 || swrPct <= 0 || targetMonthlyIncome <= 0 ||
      realReturnPct <= -98 || realReturnPct > 100 || initialCapital < 0 || monthlyContribution < 0)
    throw new RangeError('Premissas FIRE inválidas');
  const monthlyGrowthRate = Math.pow(1 + realReturnPct / 100, 1 / 12) - 1;
  const withdrawal = swrPct / 100 / 12;
  let balance = initialCapital;
  let totalInvested = initialCapital;
  let fireMonthReached: number | null =
    balance * withdrawal >= targetMonthlyIncome - 1e-10 ? 0 : null;

  const yearly: {
    year: number;
    calendarYear: number;
    balance: number;
    invested: number;
    interest: number;
    monthlyIncome: number;
  }[] = [
    {
      year: 0,
      calendarYear: startYear,
      balance,
      invested: totalInvested,
      interest: 0,
      monthlyIncome: balance * withdrawal,
    },
  ];

  const totalMonths = years * 12;
  for (let m = 1; m <= totalMonths; m++) {
    balance = balance * (1 + monthlyGrowthRate) + monthlyContribution;
    totalInvested += monthlyContribution;

    const currentPassive = balance * withdrawal;
    if (fireMonthReached === null && currentPassive >= targetMonthlyIncome - 1e-10) {
      fireMonthReached = m;
    }

    if (m % 12 === 0) {
      yearly.push({
        year: m / 12,
        calendarYear: startYear + m / 12,
        balance,
        invested: totalInvested,
        interest: Math.max(0, balance - totalInvested),
        monthlyIncome: currentPassive,
      });
    }
  }

  return { yearly, fireMonthReached };
}


export type FireGoal = { monthlyIncomeBrl:number; swrPct:number; revision:number };
export type FireIncome = { fromExclusive:string; through:string; complete:boolean; receivedBrl?:number; announcedBrl?:number; unresolved:number; estimatedTaxCount:number; origins:string[]; fxReferences:string[] };
export function readGoal(value:unknown):FireGoal|undefined {
  const g = value as FireGoal;
  if (g && Number.isSafeInteger(g.revision) && g.revision>0 && Number.isFinite(g.monthlyIncomeBrl) &&
      g.monthlyIncomeBrl>0 && g.monthlyIncomeBrl<=1e9 && Number.isFinite(g.swrPct) && g.swrPct>=3 && g.swrPct<=7) return g;
}
export function magicUnits(dy:number) {
  return Number.isFinite(dy) && dy>0 && Number.isSafeInteger(Math.ceil(1200/dy)) ? Math.ceil(1200/dy) : null;
}
