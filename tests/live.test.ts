import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { resetStore } from "../src/claims/store";

const app = createApp();

beforeEach(() => {
  resetStore();
});

/** Opens GET /events on a real port and lets a test wait for the next event of a given type. */
async function openStream() {
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  const abort = new AbortController();
  const res = await fetch(`http://127.0.0.1:${port}/events`, { signal: abort.signal });
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  async function next(type: string): Promise<any> {
    for (;;) {
      const end = buffer.indexOf("\n\n");
      if (end === -1) {
        const { value, done } = await reader.read();
        if (done) throw new Error(`stream closed before ${type}`);
        buffer += decoder.decode(value, { stream: true });
        continue;
      }
      const frame = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      if (frame.includes(`event: ${type}\n`)) {
        return JSON.parse(frame.slice(frame.indexOf("data: ") + 6));
      }
    }
  }

  async function close() {
    abort.abort();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }

  return { res, next, close };
}

describe("GET /events (Server-Sent Events)", () => {
  let stream: Awaited<ReturnType<typeof openStream>>;

  beforeEach(async () => {
    stream = await openStream();
  });
  afterEach(async () => {
    await stream.close();
  });

  it("greets with hello on an event stream", async () => {
    expect(stream.res.headers.get("content-type")).toBe("text/event-stream");
    expect(await stream.next("hello")).toHaveProperty("startedAt");
  });

  it("pushes claim.created with the caller's client id", async () => {
    await stream.next("hello");
    await request(app).post("/claims").set("X-Client-Id", "tab-1").send({
      employeeId: "EMP-003",
      date: "2026-11-25",
      category: "meal",
      description: "Client lunch",
      lines: [{ description: "Lunch", amount: 480, quantity: 1 }],
    });
    expect(await stream.next("claim.created")).toMatchObject({
      type: "claim.created",
      clientId: "tab-1",
      claim: { id: "CLM-0011", status: "submitted", total: 480, category: "meal", date: "2026-11-25" },
    });
  });

  it("pushes claim.status for approve, and nothing for a failed request", async () => {
    await stream.next("hello");
    await request(app).post("/claims/CLM-0001/approve").send({}); // 409: already approved, no event
    await request(app).post("/claims/CLM-0003/approve").send({});
    const event = await stream.next("claim.status");
    expect(event.claim).toMatchObject({ id: "CLM-0003", status: "approved" });
    expect(event.clientId).toBeUndefined();
  });
});

describe("POST /demo/reset", () => {
  it("puts the seed data back and announces it", async () => {
    const stream = await openStream();
    try {
      await stream.next("hello");
      await request(app).post("/claims/CLM-0003/cancel").send({});
      const res = await request(app).post("/demo/reset").send({});
      expect(res.body).toEqual({ ok: true, claims: 10 });
      expect((await stream.next("store.reset")).type).toBe("store.reset");
      expect((await request(app).get("/claims/CLM-0003")).body.status).toBe("submitted");
    } finally {
      await stream.close();
    }
  });
});
