import { Router } from "express";
import { publish } from "../events";
import { recentActivity } from "./activity";
import { toCsv } from "./export";
import { parseLimit, parseListQuery, parseMonth, sortClaims } from "./query";
import { approveClaim, cancelClaim, createClaim, getClaim, listClaims, rejectClaim } from "./store";
import { buildSummary } from "./summary";
import { buildTrend } from "./trend";
import { validateClaim } from "./validate";

export const claimsRouter = Router();

claimsRouter.get("/", (req, res) => {
  const { filter, sort } = parseListQuery(req.query);
  res.json(sortClaims(listClaims(filter), sort));
});

claimsRouter.get("/summary", (req, res) => {
  res.json(buildSummary(listClaims(), parseMonth(req.query)));
});

claimsRouter.get("/trend", (req, res) => {
  res.json(buildTrend(listClaims(), parseMonth(req.query, true)));
});

claimsRouter.get("/activity", (req, res) => {
  res.json(recentActivity(listClaims(), parseLimit(req.query, 20, 100)));
});

claimsRouter.get("/export.csv", (_req, res) => {
  res.type("text/csv").send(toCsv(listClaims()));
});

claimsRouter.get("/:id", (req, res) => {
  res.json(getClaim(req.params.id));
});

claimsRouter.post("/", (req, res) => {
  validateClaim(req.body);
  const claim = createClaim(req.body);
  publish(req, "claim.created", claim);
  res.status(201).json(claim);
});

claimsRouter.post("/:id/approve", (req, res) => {
  const claim = approveClaim(req.params.id, req.body?.note);
  publish(req, "claim.status", claim);
  res.json(claim);
});

claimsRouter.post("/:id/reject", (req, res) => {
  const claim = rejectClaim(req.params.id, req.body?.reason);
  publish(req, "claim.status", claim);
  res.json(claim);
});

claimsRouter.post("/:id/cancel", (req, res) => {
  const claim = cancelClaim(req.params.id, req.body?.note);
  publish(req, "claim.status", claim);
  res.json(claim);
});
