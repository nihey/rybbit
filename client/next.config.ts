import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin({
  experimental: {
    srcPath: "./src",
    extract: true,
    messages: {
      sourceLocale: "en",
      path: "./messages",
      format: "json",
      locales: ["en", "de", "fr", "zh", "es", "pl", "it", "ko", "pt", "ja", "cs", "uk"],
    },
  },
});

const nextConfig: NextConfig = {
  output: "standalone",
  env: {
    NEXT_PUBLIC_BACKEND_URL: process.env.NEXT_PUBLIC_BACKEND_URL,
    NEXT_PUBLIC_DISABLE_SIGNUP: process.env.NEXT_PUBLIC_DISABLE_SIGNUP,
    NEXT_PUBLIC_LITE_DASHBOARD: process.env.NEXT_PUBLIC_LITE_DASHBOARD,
    NEXT_PUBLIC_APP_VERSION: process.env.npm_package_version,
  },
};

export default withSentryConfig(withNextIntl(nextConfig), {
  sentryUrl: process.env.SENTRY_URL || "https://sentry.nihey.org",
  org: process.env.SENTRY_ORG || "nexus",
  project: process.env.SENTRY_PROJECT || "rybbit-client",
  authToken: process.env.SENTRY_SELF_HOSTED_AUTH_TOKEN || "",
  silent: true,
  sourcemaps: { disable: !process.env.SENTRY_SELF_HOSTED_AUTH_TOKEN },
  telemetry: false,
});
