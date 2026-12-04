import { Router } from "express";
import { parseMonth } from "./claims/query";
import { listClaims } from "./claims/store";
import { buildBudget } from "./claims/summary";
import { getEmployee, listEmployees } from "./employees";

export const employeesRouter = Router();

employeesRouter.get("/", (_req, res) => {
  res.json(listEmployees());
});

employeesRouter.get("/:id", (req, res) => {
  res.json(getEmployee(req.params.id));
});

employeesRouter.get("/:id/budget", (req, res) => {
  const employee = getEmployee(req.params.id);
  res.json(buildBudget(listClaims(), employee, parseMonth(req.query, true)));
});
