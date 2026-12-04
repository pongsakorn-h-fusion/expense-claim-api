import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { resetStore } from "../src/claims/store";

const app = createApp();

beforeEach(() => {
  resetStore();
});

const ids = (body: { id: string }[]) => body.map((c) => c.id);

describe("GET /claims filters", () => {
  it("filters by status", async () => {
    const res = await request(app).get("/claims?status=approved");
    expect(ids(res.body)).toEqual(["CLM-0001", "CLM-0005", "CLM-0007"]);
  });

  it("combines category and employee", async () => {
    const res = await request(app).get("/claims?category=meal&employeeId=EMP-002");
    expect(ids(res.body)).toEqual(["CLM-0006"]);
  });

  it("searches id and description case-insensitively", async () => {
    expect(ids((await request(app).get("/claims?q=chiang")).body)).toEqual(["CLM-0002"]);
    expect(ids((await request(app).get("/claims?q=clm-0010")).body)).toEqual(["CLM-0010"]);
  });

  it("filters by month", async () => {
    const res = await request(app).get("/claims?month=2026-12");
    expect(res.body).toEqual([]);
  });

  it("rejects unknown filter values", async () => {
    const res = await request(app).get("/claims?status=paid&month=2026-13");
    expect(res.status).toBe(400);
    expect(res.body.details.map((d: { field: string }) => d.field)).toEqual(["status", "month"]);
  });
});

describe("GET /claims/summary", () => {
  it("summarises the seeded month by status, category and employee", async () => {
    const res = await request(app).get("/claims/summary?month=2026-11");
    expect(res.status).toBe(200);
    const s = res.body;
    expect(s.month).toBe("2026-11");
    expect(s.count).toBe(10);
    expect(s.byStatus.submitted.count).toBe(5);
    expect(s.byStatus.submitted.amount).toBeCloseTo(4828.5, 6);
    expect(s.byStatus.approved).toEqual({ count: 3, amount: 4320 });
    expect(s.byStatus.rejected).toEqual({ count: 1, amount: 2150 });
    expect(s.byStatus.cancelled).toEqual({ count: 1, amount: 480 });
    expect(s.byCategory.travel).toEqual({ count: 3, amount: 2118 });
    expect(s.byCategory.hotel.amount).toBeCloseTo(4330.5, 6);
    const emp2 = s.byEmployee.find((e: { employeeId: string }) => e.employeeId === "EMP-002");
    expect(emp2.spent).toBeCloseTo(1250.5, 6); // rejected CLM-0006 not counted
  });

  it("returns zeros for a month with no claims", async () => {
    const res = await request(app).get("/claims/summary?month=2027-01");
    expect(res.body.count).toBe(0);
    expect(res.body.byStatus.approved).toEqual({ count: 0, amount: 0 });
  });

  it("validates the month", async () => {
    const res = await request(app).get("/claims/summary?month=nov");
    expect(res.status).toBe(400);
    expect(res.body.details[0].field).toBe("month");
  });
});

describe("employees and UI", () => {
  it("lists employees", async () => {
    const res = await request(app).get("/employees");
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(5);
    expect(res.body[0]).toMatchObject({ id: "EMP-001", monthlyBudget: 5000 });
  });

  it("returns 404 for an unknown employee", async () => {
    expect((await request(app).get("/employees/EMP-999")).status).toBe(404);
  });

  it("serves the dashboard at /", async () => {
    const res = await request(app).get("/");
    expect(res.status).toBe(200);
    expect(res.type).toBe("text/html");
    expect(res.text).toContain("app.js");
  });
});
