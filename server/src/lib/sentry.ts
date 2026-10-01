import "dotenv/config";
import * as Sentry from "@sentry/node";
import type { FastifyInstance, FastifyRequest } from "fastify";

if (process.env.SENTRY_DSN && process.env.NODE_ENV !== "test") {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || "development",
    release: process.env.SENTRY_RELEASE,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    enableLogs: false,
    integrations: [Sentry.onUnhandledRejectionIntegration({ mode: "strict" })],
    beforeSend(event) {
      // Analytics ingestion and dashboard URLs can contain private customer data.
      delete event.request;
      delete event.user;
      delete event.breadcrumbs;
      delete event.extra;
      for (const exception of event.exception?.values || []) {
        // Upstream database/provider errors may embed credential-bearing URLs.
        if (exception.value) exception.value = exception.value.replace(/https?:\/\/[^\s"'<>]+/g, "[redacted URL]");
      }
      return event;
    },
  });
}

export function captureServerError(error: unknown): void {
  if (process.env.SENTRY_DSN && process.env.NODE_ENV !== "test") Sentry.captureException(error);
}

export async function flushSentry(): Promise<void> {
  await Sentry.flush(2000);
}

export function registerErrorMonitoring(server: FastifyInstance): void {
  const reported = new WeakSet<FastifyRequest>();
  server.addHook("onError", async (request, _reply, error) => {
    if ((error.statusCode || 500) < 500) return;
    reported.add(request);
    captureServerError(error);
  });
  server.addHook("onResponse", async (request, reply) => {
    if (reply.statusCode < 500 || reported.has(request)) return;
    if (!process.env.SENTRY_DSN || process.env.NODE_ENV === "test") return;
    // Some handlers intentionally catch exceptions and return JSON with status 500.
    Sentry.captureMessage("HTTP server error response", {
      level: "error",
      tags: { method: request.method, route: request.routeOptions.url || "unknown", status: reply.statusCode },
    });
  });
}
