export const STATUSES = ["submitted", "approved", "rejected", "cancelled"] as const;
export type ClaimStatus = (typeof STATUSES)[number];

export const CATEGORIES = ["travel", "meal", "hotel", "other"] as const;
export type Category = (typeof CATEGORIES)[number];

export interface ClaimLine {
  description: string;
  /** Unit price in THB. */
  amount: number;
  quantity: number;
}

export interface HistoryEntry {
  at: string;
  status: ClaimStatus;
  note?: string;
}

export interface Claim {
  id: string;
  employeeId: string;
  /** Expense date, YYYY-MM-DD. */
  date: string;
  category: Category;
  description: string;
  lines: ClaimLine[];
  /** Claim total in THB. */
  total: number;
  receiptUrl?: string;
  status: ClaimStatus;
  history: HistoryEntry[];
}

export interface NewClaimInput {
  employeeId: string;
  date: string;
  category: string;
  description: string;
  lines: ClaimLine[];
  receiptUrl?: string;
}

export interface ClaimFilter {
  status?: string;
  category?: string;
  employeeId?: string;
  /** YYYY-MM, matched against the expense date. */
  month?: string;
  /** Free-text search on id and description (case-insensitive). */
  q?: string;
}
