import path from "node:path";
import { fileURLToPath } from "node:url";
import express, { type NextFunction, type Request, type Response } from "express";
import { claimsRouter } from "./claims/routes";
import { getEmployee, listEmployees } from "./employees";
import { ConflictError, NotFoundError, ValidationError } from "./errors";

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

export function createApp() {
  const app = express();
  app.use(express.json());
  app.use(express.static(publicDir));
  app.use("/claims", claimsRouter);
  app.get("/employees", (_req, res) => {
    res.json(listEmployees());
  });
  app.get("/employees/:id", (req, res) => {
    res.json(getEmployee(req.params.id));
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ValidationError) {
      res.status(400).json({ error: "ValidationError", details: err.details });
      return;
    }
    if (err instanceof NotFoundError) {
      res.status(404).json({ error: "NotFound", message: err.message });
      return;
    }
    if (err instanceof ConflictError) {
      res.status(409).json({ error: "Conflict", message: err.message });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "InternalError" });
  });

  return app;
}
