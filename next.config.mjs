import { readFileSync } from "node:fs";

// Committed, public configuration. Both files are optional and fail soft so
// a site that deleted one still builds; the environment always wins.
const readConfig = (name) => {
  try {
    return JSON.parse(readFileSync(new URL(`./${name}`, import.meta.url), "utf8"));
  } catch {
    return {};
  }
};
const site = readConfig("site.config.json");
const realnet = readConfig("realnet.config.json");
const env = (...names) => names.map((n) => process.env[n]).find((v) => v !== undefined && v !== "");

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static export: every route is pre-rendered to HTML at build time and
  // served by the Supramono CDN (S3 + CloudFront). No server runtime.
  output: "export",
  // Directory-style output (/blog/post/index.html) — matches the CDN's
  // extensionless-path rewrite convention.
  trailingSlash: true,
  images: { unoptimized: true },
  env: {
    // Bridge: the Supramono build pipeline provides SUPRAMONO_API_URL /
    // SUPRAMONO_PUBLIC_KEY; local dev may use the NEXT_PUBLIC_ names, and
    // site.config.json carries the values Supramono wrote when it created
    // the repository. Declaring them here inlines the values into BOTH the
    // build-time and browser bundles (they are public by design — see
    // .env.example).
    NEXT_PUBLIC_SUPRAMONO_API_URL:
      env("NEXT_PUBLIC_SUPRAMONO_API_URL", "SUPRAMONO_API_URL") ??
      (site.supramono_api_url || "https://supramono.com"),
    NEXT_PUBLIC_SUPRAMONO_PUBLIC_KEY:
      env("NEXT_PUBLIC_SUPRAMONO_PUBLIC_KEY", "SUPRAMONO_PUBLIC_KEY") ??
      (site.supramono_public_key || ""),
    // RealNet as a second content source (src/lib/realnet). Off while the
    // API address or the site key is empty. The key is public by design.
    NEXT_PUBLIC_REALNET_API_URL: env("NEXT_PUBLIC_REALNET_API_URL", "REALNET_API_URL") ?? (realnet.api_url || ""),
    NEXT_PUBLIC_REALNET_SITE_KEY: env("NEXT_PUBLIC_REALNET_SITE_KEY", "REALNET_SITE_KEY") ?? (realnet.site_key || ""),
    NEXT_PUBLIC_REALNET_SITE_URL: env("NEXT_PUBLIC_REALNET_SITE_URL", "REALNET_SITE_URL") ?? (realnet.site_url || ""),
    NEXT_PUBLIC_REALNET_APP_URL: env("NEXT_PUBLIC_REALNET_APP_URL", "REALNET_APP_URL") ?? (realnet.app_url || ""),
  },
};

export default nextConfig;
