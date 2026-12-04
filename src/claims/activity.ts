import type { Claim, ClaimStatus } from "./types";

export interface ActivityEntry {
  at: string;
  claimId: string;
  status: ClaimStatus;
  note?: string;
  employeeId: string;
  description: string;
  total: number;
}

/** Every history entry of every claim as one feed, newest first. */
export function recentActivity(claims: Claim[], limit: number): ActivityEntry[] {
  const entries = claims.flatMap((c) =>
    c.history.map((h): ActivityEntry => ({
      at: h.at,
      claimId: c.id,
      status: h.status,
      note: h.note,
      employeeId: c.employeeId,
      description: c.description,
      total: c.total,
    })),
  );
  // Reverse first so that entries with the same timestamp come out latest-first after the stable sort.
  return entries.reverse().sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}
