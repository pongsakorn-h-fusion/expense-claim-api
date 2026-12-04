import { EventEmitter } from "node:events";
import type { Request, Response } from "express";
import type { Claim } from "./claims/types";

export type LiveEventType = "claim.created" | "claim.status" | "store.reset";

export interface LiveEvent {
  id: number;
  type: LiveEventType;
  at: string;
  /** X-Client-Id of the request that caused the event, so a browser tab can skip its own changes. */
  clientId?: string;
  claim?: Pick<Claim, "id" | "employeeId" | "date" | "category" | "description" | "total" | "status">;
}

const bus = new EventEmitter();
bus.setMaxListeners(0); // one listener per open dashboard tab
const startedAt = new Date().toISOString();
let nextEventId = 1;

/** Tells every open /events stream that something changed. Call it after the store was updated. */
export function publish(req: Request, type: LiveEventType, claim?: Claim): void {
  const clientId = req.get("x-client-id");
  const event: LiveEvent = {
    id: nextEventId++,
    type,
    at: new Date().toISOString(),
    clientId: clientId && /^[\w-]{1,64}$/.test(clientId) ? clientId : undefined,
    claim: claim && {
      id: claim.id,
      employeeId: claim.employeeId,
      date: claim.date,
      category: claim.category,
      description: claim.description,
      total: claim.total,
      status: claim.status,
    },
  };
  bus.emit("event", event);
}

function frame(event: string, data: unknown, id?: number): string {
  return `${id === undefined ? "" : `id: ${id}\n`}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

/**
 * GET /events — Server-Sent Events. Sends `hello` once, then one event per change.
 * Try it: `curl -N localhost:3000/events` in one terminal, POST a claim in another.
 */
export function streamEvents(req: Request, res: Response): void {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write("retry: 3000\n\n");
  // startedAt changes when the server restarts, which also resets the in-memory data.
  res.write(frame("hello", { startedAt }));

  const onEvent = (event: LiveEvent) => res.write(frame(event.type, event, event.id));
  bus.on("event", onEvent);
  const heartbeat = setInterval(() => res.write(": ping\n\n"), 25_000);
  heartbeat.unref();

  req.on("close", () => {
    bus.off("event", onEvent);
    clearInterval(heartbeat);
  });
}
