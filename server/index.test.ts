import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./index.js";

let server: Server;
let baseUrl = "";

const validRequest = {
  mode: "next",
  context: {
    project: "服务端验收",
    stage: "选题关",
    task: "圈定目标用户",
    artifact: "",
    rationale: "",
    aiContribution: "",
    evidence: "",
    rubric: ["用户边界具体"],
  },
};

beforeAll(async () => {
  delete process.env.AI_API_KEY;
  delete process.env.AI_MODEL;
  server = await new Promise<Server>((resolve) => {
    const instance = createApp().listen(0, "127.0.0.1", () => resolve(instance));
  });
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

describe("production HTTP boundary", () => {
  it("serves a no-store health response without exposing credentials", async () => {
    const response = await fetch(`${baseUrl}/api/health`);
    const body = await response.json() as Record<string, unknown>;

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("cross-origin-opener-policy")).toBe("same-origin");
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(response.headers.get("x-powered-by")).toBeNull();
    expect(body).toEqual({ ok: true, aiConfigured: false });
    expect(JSON.stringify(body)).not.toContain("key");
  });

  it("accepts a typed coach request and returns the static fallback", async () => {
    const response = await fetch(`${baseUrl}/api/coach`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validRequest),
    });
    const body = await response.json() as { source: string; content: string };

    expect(response.status).toBe(200);
    expect(body.source).toBe("fallback");
    expect(body.content).toContain("45 分钟");
  });

  it.each([
    { payload: { ...validRequest, mode: "invent" }, label: "unsupported mode" },
    { payload: { ...validRequest, context: { ...validRequest.context, artifact: 42 } }, label: "non-string context" },
    { payload: { ...validRequest, context: { ...validRequest.context, rubric: ["valid", 42] } }, label: "non-string rubric" },
  ])("rejects malformed coach payloads: $label", async ({ payload }) => {
    const response = await fetch(`${baseUrl}/api/coach`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "invalid coach request" });
  });

  it("returns JSON for invalid and oversized request bodies", async () => {
    const invalid = await fetch(`${baseUrl}/api/coach`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{broken-json",
    });
    expect(invalid.status).toBe(400);
    await expect(invalid.json()).resolves.toEqual({ error: "invalid json" });

    const oversized = await fetch(`${baseUrl}/api/coach`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload: "x".repeat(70 * 1024) }),
    });
    expect(oversized.status).toBe(413);
    await expect(oversized.json()).resolves.toEqual({ error: "request body too large" });
  });

  it("keeps unknown API routes out of the application shell", async () => {
    const response = await fetch(`${baseUrl}/api/unknown`);
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "api route not found" });
  });
});
