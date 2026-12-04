import { listEmployees } from "../employees";
import { countsAsSpend } from "./summary";
import type { Claim } from "./types";

export interface TrendDay {
  /** YYYY-MM-DD */
  date: string;
  count: number;
  /** Submitted + approved amount on that day, in THB. */
  amount: number;
  /** Running total from the first day of the month. */
  cumulative: number;
}

export interface ClaimTrend {
  month: string;
  /** Sum of every employee's monthly budget. */
  budget: number;
  total: number;
  days: TrendDay[];
}

/** Day-by-day spend for one month (YYYY-MM), one entry per calendar day, for the burn-up chart. */
export function buildTrend(claims: Claim[], month: string): ClaimTrend {
  const [year, monthNumber] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const days: TrendDay[] = Array.from({ length: daysInMonth }, (_, i) => ({
    date: `${month}-${String(i + 1).padStart(2, "0")}`,
    count: 0,
    amount: 0,
    cumulative: 0,
  }));

  for (const claim of claims) {
    if (!claim.date.startsWith(`${month}-`) || !countsAsSpend(claim)) continue;
    const day = days[Number(claim.date.slice(8, 10)) - 1];
    if (!day) continue; // a date such as 2026-02-31 has no calendar day to land on
    day.count += 1;
    day.amount += claim.total;
  }

  let running = 0;
  for (const day of days) {
    running += day.amount;
    day.cumulative = running;
  }

  return {
    month,
    budget: listEmployees().reduce((sum, e) => sum + e.monthlyBudget, 0),
    total: running,
    days,
  };
}
