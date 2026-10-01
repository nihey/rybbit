import Fastify from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sentry = vi.hoisted(() => ({
  init: vi.fn(),
  captureException: vi.fn(),
  captureMessage: vi.fn(),
  flush: vi.fn().mockResolvedValue(true),
  onUnhandledRejectionIntegration: vi.fn().mockReturnValue({ name: "OnUnhandledRejection" }),
}));
vi.mock("@sentry/node", () => sentry);

import { registerErrorMonitoring } from "./sentry.js";

describe("HTTP error monitoring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SENTRY_DSN", "https://public@example.invalid/1");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("captures a thrown server failure once without changing the response", async () => {
    const app = Fastify();
    const failure = new Error("test database failure");
    registerErrorMonitoring(app);
    app.get("/fail", async () => {
      throw failure;
    });
    expect((await app.inject("/fail")).statusCode).toBe(500);
    expect(sentry.captureException).toHaveBeenCalledWith(failure);
    expect(sentry.captureMessage).not.toHaveBeenCalled();
    await app.close();
  });

  it("reports a caught 500 using only the route pattern, never credentials or body", async () => {
    const app = Fastify();
    registerErrorMonitoring(app);
    app.get("/fail/:key", async (_request, reply) => reply.code(500).send({ secret: "private-body" }));
    expect((await app.inject("/fail/private-key?token=private-token")).statusCode).toBe(500);
    expect(sentry.captureMessage).toHaveBeenCalledWith("HTTP server error response", {
      level: "error",
      tags: { method: "GET", route: "/fail/:key", status: 500 },
    });
    expect(JSON.stringify(sentry.captureMessage.mock.calls)).not.toContain("private-");
    await app.close();
  });

  it("ignores expected client errors and is disabled with an empty DSN", async () => {
    const app = Fastify();
    registerErrorMonitoring(app);
    app.get("/invalid", async () => {
      throw Object.assign(new Error("invalid"), { statusCode: 400 });
    });
    app.get("/disabled", async () => {
      throw new Error("disabled");
    });
    expect((await app.inject("/invalid")).statusCode).toBe(400);
    expect(sentry.captureException).not.toHaveBeenCalled();
    vi.stubEnv("SENTRY_DSN", "");
    expect((await app.inject("/disabled")).statusCode).toBe(500);
    expect(sentry.captureException).not.toHaveBeenCalled();
    await app.close();
  });

  it("removes a provider's signed URL and private event payload before sending", async () => {
    vi.resetModules();
    await import("./sentry.js");
    const options = sentry.init.mock.calls[0][0];
    const event = options.beforeSend({
      request: { url: "https://private.invalid/?token=secret" },
      extra: { body: "private-payload" },
      user: { email: "private-email" },
      breadcrumbs: [{ message: "private-navigation" }],
      exception: {
        values: [
          {
            type: "Error",
            value: "Failed at https://private.invalid/?signature=secret",
            stacktrace: { frames: [{ filename: "handler.ts", lineno: 42 }] },
          },
        ],
      },
    });
    expect(JSON.stringify(event)).not.toMatch(/private|secret/);
    expect(event.exception.values[0].stacktrace.frames[0].lineno).toBe(42);
    expect(sentry.onUnhandledRejectionIntegration).toHaveBeenCalledWith({ mode: "strict" });
  });
});
