import { Router } from "express";
import { ValidationError, type FieldError } from "../errors";
import { toCsv } from "./export";
import { approveClaim, cancelClaim, createClaim, getClaim, listClaims, rejectClaim } from "./store";
import { buildSummary } from "./summary";
import { CATEGORIES, STATUSES, type ClaimFilter } from "./types";
import { validateClaim } from "./validate";

export const claimsRouter = Router();

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

function str(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

function parseFilter(query: Record<string, unknown>): ClaimFilter {
  const filter: ClaimFilter = {
    status: str(query.status),
    category: str(query.category),
    employeeId: str(query.employeeId),
    month: str(query.month),
    q: str(query.q),
  };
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
  if (errors.length > 0) {
    throw new ValidationError(errors);
  }
  return filter;
}

claimsRouter.get("/", (req, res) => {
  res.json(listClaims(parseFilter(req.query)));
});

claimsRouter.get("/summary", (req, res) => {
  const month = str(req.query.month);
  if (month && !MONTH.test(month)) {
    throw new ValidationError([{ field: "month", message: "must be YYYY-MM" }]);
  }
  res.json(buildSummary(listClaims(), month));
});

claimsRouter.get("/export.csv", (_req, res) => {
  res.type("text/csv").send(toCsv(listClaims()));
});

claimsRouter.get("/:id", (req, res) => {
  res.json(getClaim(req.params.id));
});

claimsRouter.post("/", (req, res) => {
  validateClaim(req.body);
  res.status(201).json(createClaim(req.body));
});

claimsRouter.post("/:id/approve", (req, res) => {
  res.json(approveClaim(req.params.id, req.body?.note));
});

claimsRouter.post("/:id/reject", (req, res) => {
  res.json(rejectClaim(req.params.id, req.body?.reason));
});

claimsRouter.post("/:id/cancel", (req, res) => {
  res.json(cancelClaim(req.params.id, req.body?.note));
});
