import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { resetStore } from "../src/claims/store";

const app = createApp();

beforeEach(() => {
  resetStore();
});

const ids = (body: { id: string }[]) => body.map((c) => c.id);

describe("GET /claims sorting", () => {
  it("sorts by date, newest first", async () => {
    const res = await request(app).get("/claims?sort=date&order=desc");
    expect(ids(res.body).slice(0, 3)).toEqual(["CLM-0010", "CLM-0009", "CLM-0008"]);
  });

  it("sorts by total as a number", async () => {
    const res = await request(app).get("/claims?sort=total&order=desc");
    expect(ids(res.body)).toEqual([
      "CLM-0007", "CLM-0006", "CLM-0010", "CLM-0004", "CLM-0002",
      "CLM-0005", "CLM-0008", "CLM-0001", "CLM-0003", "CLM-0009",
    ]);
  });

  it("keeps claims with the same value in id order and combines with filters", async () => {
    const res = await request(app).get("/claims?sort=employeeId&status=submitted");
    expect(ids(res.body)).toEqual(["CLM-0003", "CLM-0002", "CLM-0004", "CLM-0009", "CLM-0010"]);
  });

  it("rejects an unknown sort key or order", async () => {
    const res = await request(app).get("/claims?sort=amount&order=up");
    expect(res.status).toBe(400);
    expect(res.body.details.map((d: { field: string }) => d.field)).toEqual(["sort", "order"]);
  });
});

describe("GET /claims/trend", () => {
  it("returns one entry per calendar day with a running total", async () => {
    const res = await request(app).get("/claims/trend?month=2026-11");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ month: "2026-11", budget: 29000 });
    expect(res.body.days).toHaveLength(30);
    expect(res.body.days[2]).toEqual({ date: "2026-11-03", count: 1, amount: 450, cumulative: 450 });
    expect(res.body.days[13]).toMatchObject({ date: "2026-11-14", count: 0, amount: 0 }); // rejected claim
    expect(res.body.days[29].cumulative).toBeCloseTo(9148.5, 6);
    expect(res.body.total).toBeCloseTo(9148.5, 6);
  });

  it("requires a valid month", async () => {
    expect((await request(app).get("/claims/trend")).status).toBe(400);
    expect((await request(app).get("/claims/trend?month=2026-13")).status).toBe(400);
  });
});

describe("GET /claims/activity", () => {
  it("lists history entries of all claims, newest first", async () => {
    const res = await request(app).get("/claims/activity?limit=4");
    expect(res.status).toBe(200);
    expect(res.body.map((e: { claimId: string; status: string }) => `${e.claimId} ${e.status}`)).toEqual([
      "CLM-0010 submitted",
      "CLM-0009 submitted",
      "CLM-0008 cancelled",
      "CLM-0008 submitted",
    ]);
    expect(res.body[2]).toMatchObject({ note: "Submitted twice", employeeId: "EMP-003", total: 480 });
  });

  it("puts a new action on top", async () => {
    await request(app).post("/claims/CLM-0003/approve").send({ note: "ok" });
    const res = await request(app).get("/claims/activity?limit=1");
    expect(res.body[0]).toMatchObject({ claimId: "CLM-0003", status: "approved", note: "ok" });
  });

  it("validates limit", async () => {
    const res = await request(app).get("/claims/activity?limit=0");
    expect(res.status).toBe(400);
    expect(res.body.details[0].field).toBe("limit");
  });
});

describe("GET /employees/:id/budget", () => {
  it("returns spent and remaining budget for the month", async () => {
    const res = await request(app).get("/employees/EMP-005/budget?month=2026-11");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      employeeId: "EMP-005", name: "ชูใจ ตั้งใจ", monthlyBudget: 7000, month: "2026-11", spent: 4670, remaining: 2330,
    });
  });

  it("does not count rejected or cancelled claims", async () => {
    const res = await request(app).get("/employees/EMP-003/budget?month=2026-11");
    expect(res.body).toMatchObject({ spent: 1460, remaining: 4540 }); // cancelled CLM-0008 is left out
  });

  it("requires month and a known employee", async () => {
    expect((await request(app).get("/employees/EMP-001/budget")).status).toBe(400);
    expect((await request(app).get("/employees/EMP-999/budget?month=2026-11")).status).toBe(404);
  });
});
