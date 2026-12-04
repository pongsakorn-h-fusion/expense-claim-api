import { ConflictError, NotFoundError, ValidationError } from "../errors";
import { calcTotal } from "./total";
import type { Category, Claim, ClaimFilter, ClaimLine, ClaimStatus, HistoryEntry, NewClaimInput } from "./types";

const claims = new Map<string, Claim>();
let nextId = 1;

function seedClaim(
  employeeId: string,
  date: string,
  category: Category,
  description: string,
  lines: ClaimLine[],
  status: ClaimStatus,
  receiptUrl?: string,
  note?: string,
): void {
  const id = `CLM-${String(nextId++).padStart(4, "0")}`;
  const history: HistoryEntry[] = [{ at: `${date}T09:00:00.000Z`, status: "submitted" }];
  if (status !== "submitted") {
    history.push({ at: `${date}T15:00:00.000Z`, status, note });
  }
  claims.set(id, { id, employeeId, date, category, description, lines, total: calcTotal(lines), receiptUrl, status, history });
}

export function resetStore(): void {
  claims.clear();
  nextId = 1;
  seedClaim("EMP-001", "2026-11-03", "travel", "Taxi, airport to office", [{ description: "Taxi", amount: 450, quantity: 1 }],
    "approved", "https://receipts.example.test/r/1001");
  seedClaim("EMP-002", "2026-11-05", "hotel", "Chiang Mai workshop", [
    { description: "Hotel 1 night", amount: 890.3, quantity: 1 },
    { description: "Dinner", amount: 134.1, quantity: 1 },
    { description: "Taxi", amount: 226.1, quantity: 1 },
  ], "submitted", "https://receipts.example.test/r/1002");
  seedClaim("EMP-001", "2026-11-10", "meal", "Team lunch", [{ description: "Lunch", amount: 320, quantity: 1 }], "submitted");
  seedClaim("EMP-003", "2026-11-11", "travel", "Customer visit, Rayong", [
    { description: "Fuel", amount: 1200, quantity: 1 },
    { description: "Expressway toll", amount: 65, quantity: 4 },
  ], "submitted");
  seedClaim("EMP-004", "2026-11-12", "other", "Projector adapter", [{ description: "USB-C to HDMI", amount: 790, quantity: 1 }],
    "approved", "https://receipts.example.test/r/1005");
  seedClaim("EMP-002", "2026-11-14", "meal", "Client dinner", [{ description: "Dinner for 4", amount: 2150, quantity: 1 }],
    "rejected", "https://receipts.example.test/r/1006", "Over the meal limit, split per person");
  seedClaim("EMP-005", "2026-11-17", "hotel", "Khon Kaen go-live", [
    { description: "Hotel", amount: 1450, quantity: 2 },
    { description: "Laundry", amount: 180, quantity: 1 },
  ], "approved", "https://receipts.example.test/r/1007");
  seedClaim("EMP-003", "2026-11-18", "meal", "Overtime dinner", [{ description: "Dinner", amount: 160, quantity: 3 }], "cancelled",
    undefined, "Submitted twice");
  seedClaim("EMP-004", "2026-11-20", "travel", "BTS + MRT to customer site", [
    { description: "BTS", amount: 62, quantity: 2 },
    { description: "MRT", amount: 42, quantity: 2 },
  ], "submitted");
  seedClaim("EMP-005", "2026-11-24", "other", "Training book", [{ description: "Book", amount: 1590, quantity: 1 }], "submitted",
    "https://receipts.example.test/r/1010");
}

function matches(claim: Claim, filter: ClaimFilter): boolean {
  if (filter.status && claim.status !== filter.status) return false;
  if (filter.category && claim.category !== filter.category) return false;
  if (filter.employeeId && claim.employeeId !== filter.employeeId) return false;
  if (filter.month && !claim.date.startsWith(filter.month)) return false;
  if (filter.q) {
    const q = filter.q.toLowerCase();
    if (!claim.id.toLowerCase().includes(q) && !claim.description.toLowerCase().includes(q)) return false;
  }
  return true;
}

export function listClaims(filter: ClaimFilter = {}): Claim[] {
  return [...claims.values()].filter((c) => matches(c, filter));
}

export function getClaim(id: string): Claim {
  const claim = claims.get(id);
  if (!claim) {
    throw new NotFoundError(`Claim ${id}`);
  }
  return claim;
}

export function createClaim(input: NewClaimInput): Claim {
  const id = `CLM-${String(nextId++).padStart(4, "0")}`;
  const claim: Claim = {
    id,
    employeeId: input.employeeId,
    date: input.date,
    category: input.category as Category,
    description: input.description,
    lines: input.lines,
    total: calcTotal(input.lines),
    receiptUrl: input.receiptUrl,
    status: "submitted",
    history: [{ at: new Date().toISOString(), status: "submitted" }],
  };
  claims.set(id, claim);
  return claim;
}

/** Moves a claim to `to` if its current status is one of `from`; otherwise 409. */
function transition(id: string, from: ClaimStatus[], to: ClaimStatus, note?: string): Claim {
  const claim = getClaim(id);
  if (!from.includes(claim.status)) {
    throw new ConflictError(`Claim ${id} is ${claim.status} and cannot be ${to}`);
  }
  claim.status = to;
  claim.history.push({ at: new Date().toISOString(), status: to, note });
  return claim;
}

export function approveClaim(id: string, note?: string): Claim {
  return transition(id, ["submitted"], "approved", note);
}

export function rejectClaim(id: string, reason?: string): Claim {
  if (!reason?.trim()) {
    throw new ValidationError([{ field: "reason", message: "is required when rejecting a claim" }]);
  }
  return transition(id, ["submitted"], "rejected", reason.trim());
}

export function cancelClaim(id: string, note?: string): Claim {
  return transition(id, ["submitted", "approved"], "cancelled", note);
}

resetStore();
