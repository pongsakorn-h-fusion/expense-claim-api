import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { resetStore } from "../src/claims/store";

const app = createApp();

beforeEach(() => {
  resetStore();
});

// Seed: CLM-0001 approved · CLM-0003 submitted · CLM-0006 rejected · CLM-0008 cancelled
describe("claim workflow", () => {
  it("approves a submitted claim and records the note", async () => {
    const res = await request(app).post("/claims/CLM-0003/approve").send({ note: "ok" });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("approved");
    expect(res.body.history.at(-1)).toMatchObject({ status: "approved", note: "ok" });
  });

  it("rejects a submitted claim with a reason", async () => {
    const res = await request(app).post("/claims/CLM-0003/reject").send({ reason: "No itemised bill" });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("rejected");
    expect(res.body.history.at(-1)).toMatchObject({ status: "rejected", note: "No itemised bill" });
  });

  it("requires a reason to reject", async () => {
    const res = await request(app).post("/claims/CLM-0003/reject").send({ reason: "  " });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "ValidationError", details: [{ field: "reason", message: "is required when rejecting a claim" }] });
  });

  it("returns 409 when approving a claim that is not submitted", async () => {
    const res = await request(app).post("/claims/CLM-0001/approve").send({});
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Conflict", message: "Claim CLM-0001 is approved and cannot be approved" });
  });

  it("can cancel an approved claim", async () => {
    const res = await request(app).post("/claims/CLM-0001/cancel").send({});
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("cancelled");
  });

  it.each(["CLM-0006", "CLM-0008"])("returns 409 when cancelling closed claim %s", async (id) => {
    const res = await request(app).post(`/claims/${id}/cancel`).send({});
    expect(res.status).toBe(409);
  });

  it("returns 404 for an unknown claim", async () => {
    const res = await request(app).post("/claims/CLM-9999/approve").send({});
    expect(res.status).toBe(404);
  });
});
