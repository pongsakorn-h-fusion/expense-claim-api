import { ValidationError, type FieldError } from "../errors";
import { CATEGORIES, STATUSES, type Claim, type ClaimFilter } from "./types";

type Query = Record<string, unknown>;

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export const SORT_KEYS = ["id", "date", "employeeId", "category", "total", "status"] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export interface ClaimSort {
  key: SortKey;
  order: "asc" | "desc";
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

/** Reads ?month=YYYY-MM. Throws a ValidationError when it is malformed, or missing while required. */
export function parseMonth(query: Query, required: true): string;
export function parseMonth(query: Query, required?: false): string | undefined;
export function parseMonth(query: Query, required = false): string | undefined {
  const month = str(query.month);
  if (month ? !MONTH.test(month) : required) {
    throw new ValidationError([{ field: "month", message: required ? "is required (YYYY-MM)" : "must be YYYY-MM" }]);
  }
  return month;
}

/** Reads ?limit= as a whole number from 1 to `max`. */
export function parseLimit(query: Query, fallback: number, max: number): number {
  const raw = str(query.limit);
  if (raw === undefined) return fallback;
  const limit = Number(raw);
  if (!Number.isInteger(limit) || limit < 1 || limit > max) {
    throw new ValidationError([{ field: "limit", message: `must be a whole number from 1 to ${max}` }]);
  }
  return limit;
}

/** Filters and sorting of GET /claims. All problems are reported in one ValidationError. */
export function parseListQuery(query: Query): { filter: ClaimFilter; sort?: ClaimSort } {
  const filter: ClaimFilter = {
    status: str(query.status),
    category: str(query.category),
    employeeId: str(query.employeeId),
    month: str(query.month),
    q: str(query.q),
  };
  const sortKey = str(query.sort);
  const order = str(query.order);

  const errors: FieldError[] = [];
  if (filter.status && !(STATUSES as readonly string[]).includes(filter.status)) {
    errors.push({ field: "status", message: `must be one of ${STATUSES.join(", ")}` });
  }
  if (filter.category && !(CATEGORIES as readonly string[]).includes(filter.category)) {
    errors.push({ field: "category", message: `must be one of ${CATEGORIES.join(", ")}` });
  }
  if (filter.month && !MONTH.test(filter.month)) {
    errors.push({ field: "month", message: "must be YYYY-MM" });
  }
  if (sortKey && !(SORT_KEYS as readonly string[]).includes(sortKey)) {
    errors.push({ field: "sort", message: `must be one of ${SORT_KEYS.join(", ")}` });
  }
  if (order && order !== "asc" && order !== "desc") {
    errors.push({ field: "order", message: "must be asc or desc" });
  }
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }

  const sort = sortKey || order ? { key: (sortKey ?? "id") as SortKey, order: (order ?? "asc") as "asc" | "desc" } : undefined;
  return { filter, sort };
}

/** Returns a sorted copy. Claims that compare equal stay in id order. */
export function sortClaims(claims: Claim[], sort?: ClaimSort): Claim[] {
  if (!sort) return claims;
  const direction = sort.order === "desc" ? -1 : 1;
  return [...claims].sort((a, b) => {
    const x = a[sort.key];
    const y = b[sort.key];
    const cmp = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    return cmp !== 0 ? cmp * direction : a.id.localeCompare(b.id);
  });
}
