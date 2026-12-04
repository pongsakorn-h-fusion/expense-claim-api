import { listEmployees } from "../employees";
import { CATEGORIES, STATUSES, type Category, type Claim, type ClaimStatus } from "./types";

export interface Bucket {
  count: number;
  /** Sum of claim totals in THB. */
  amount: number;
}

export interface EmployeeSpend {
  employeeId: string;
  name: string;
  monthlyBudget: number;
  /** Submitted + approved amount in the month. */
  spent: number;
}

export interface ClaimSummary {
  /** YYYY-MM the summary covers, or null for all time. */
  month: string | null;
  count: number;
  byStatus: Record<ClaimStatus, Bucket>;
  byCategory: Record<Category, Bucket>;
  byEmployee: EmployeeSpend[];
}

function emptyBuckets<K extends string>(keys: readonly K[]): Record<K, Bucket> {
  return Object.fromEntries(keys.map((k) => [k, { count: 0, amount: 0 }])) as Record<K, Bucket>;
}

/** Dashboard numbers. Cancelled and rejected claims count in byStatus only. */
export function buildSummary(claims: Claim[], month?: string): ClaimSummary {
  const inMonth = month ? claims.filter((c) => c.date.startsWith(month)) : claims;
  const byStatus = emptyBuckets(STATUSES);
  const byCategory = emptyBuckets(CATEGORIES);
  const spent = new Map<string, number>();

  for (const c of inMonth) {
    byStatus[c.status].count += 1;
    byStatus[c.status].amount += c.total;
    if (c.status === "submitted" || c.status === "approved") {
      byCategory[c.category].count += 1;
      byCategory[c.category].amount += c.total;
      spent.set(c.employeeId, (spent.get(c.employeeId) ?? 0) + c.total);
    }
  }

  return {
    month: month ?? null,
    count: inMonth.length,
    byStatus,
    byCategory,
    byEmployee: listEmployees().map((e) => ({
      employeeId: e.id,
      name: e.name,
      monthlyBudget: e.monthlyBudget,
      spent: spent.get(e.id) ?? 0,
    })),
  };
}
