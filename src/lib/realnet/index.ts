// RealNet as a second content source for this site (optional).
//
// RealNet (realnet.virtualspace.io) holds a product's own model: typed items,
// pages and files in the product's organisation. A RealNet App exposes what a
// visitor may read through two read-only, anonymous surfaces:
//
//   1. The content API: `<api>/api/public/v1/...` with the App's public site
//      key: manifest, pages, items, twins, a per-type export, files, embeds.
//   2. The App's own host (when it has one): `<app>/index.json`,
//      `<app>/search.json`, `<app>/w/<id>/` share pages.
//
// OFF unless realnet.config.json (or the REALNET_* / NEXT_PUBLIC_REALNET_*
// environment) names an API address and a site key; next.config.mjs bridges
// both. The key is public by design: it says which App is asking, reads only
// what a visitor may read and never writes.
//
// Fetch at BUILD time in server components (fail soft, as
// src/lib/supramono/content.ts does) so pages ship as HTML; use the browser
// only for search and other per-visitor reads.

const trim = (s: string) => s.replace(/\/+$/, "");

export const REALNET_API_URL = trim(process.env.NEXT_PUBLIC_REALNET_API_URL || "");
export const REALNET_APP_URL = trim(process.env.NEXT_PUBLIC_REALNET_APP_URL || "");
export const REALNET_SITE_URL = trim(process.env.NEXT_PUBLIC_REALNET_SITE_URL || REALNET_API_URL);
export const REALNET_SITE_KEY = process.env.NEXT_PUBLIC_REALNET_SITE_KEY || "";
/** True when the content API can be called. */
export const realnetEnabled = REALNET_API_URL !== "" && REALNET_SITE_KEY !== "";

export class RealnetError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(url, init);
  if (!resp.ok) {
    let detail = resp.statusText;
    try {
      const body = await resp.json();
      detail = body.detail || body.title || detail;
    } catch {
      /* not a problem document */
    }
    throw new RealnetError(resp.status, detail);
  }
  return resp.json() as Promise<T>;
}

/** The envelope of twins, items/ and an App's own endpoints. The cursor is an
    offset sent as a string; limit is 1 to 200, default 50. */
export interface Paged<T> {
  endpoint: string;
  total: number;
  items: T[];
  next_cursor: string | null;
}

/** An item as a visitor may read it: `values` holds only the attributes the
    type marks "read by: public". */
export interface PublicItem {
  id: string;
  name: string;
  type: string;
  parent: string | null;
  updated_at: string;
  title: string;
  values: Record<string, unknown>;
  /** Present when `body` or `content` is among the values. */
  html?: { body?: string; content?: string };
  /** items/<id>/ only. */
  definition?: string | null;
  children?: Record<string, PublicItem[]>;
}

export interface PageSummary {
  id: string;
  slug: string;
  title: string;
  summary: string;
  updated_at: string;
}

export interface PageDetail extends PageSummary {
  content: string;
  html: string;
  values: Record<string, unknown>;
}

export interface Manifest {
  app: { id: string; name: string; tagline: string; host: string };
  pages: PageSummary[];
  endpoints: Array<{ name: string; description: string; path: string }>;
  types: Array<{ name: string; count: number }>;
  updated_at: string | null;
}

/** A row of `<app>/search.json`. `details` is the App's own. */
export interface SearchResult {
  id: string;
  title: string;
  url: string;
  share: string;
  summary: string;
  chips: string[];
  date: string;
  kind: string;
  details: Record<string, string>;
}

export interface SearchAnswer {
  app: string;
  q: string;
  total: number;
  page: number;
  size: number;
  pages: number;
  results: SearchResult[];
  facets: Record<string, Array<{ value: string; count: number }>>;
  took_ms: number;
}

export interface SearchAsk {
  q?: string;
  page?: number;
  size?: number;
  from?: string;
  to?: string;
  /** Exact filters, by the App's facet names. */
  filters?: Record<string, string>;
}

export function searchUrl(ask: SearchAsk, base = REALNET_APP_URL): string {
  const p = new URLSearchParams();
  if (ask.q) p.set("q", ask.q);
  if (ask.page && ask.page > 1) p.set("page", String(ask.page));
  if (ask.size) p.set("size", String(ask.size));
  if (ask.from) p.set("from", ask.from);
  if (ask.to) p.set("to", ask.to);
  for (const [k, v] of Object.entries(ask.filters || {})) if (v) p.set(k, v);
  return `${base}/search.json${p.size ? `?${p}` : ""}`;
}

export function createRealnetClient({
  apiUrl = REALNET_API_URL,
  appUrl = REALNET_APP_URL,
  siteUrl = REALNET_SITE_URL,
  siteKey = REALNET_SITE_KEY,
} = {}) {
  const app = trim(appUrl);
  const api = `${trim(apiUrl)}/api/public/v1`;
  // The key rides as a query parameter on GETs so a CDN caches per URL.
  const q = (path: string, params: Record<string, string | number | undefined> = {}) => {
    const search = new URLSearchParams({ site_key: siteKey });
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") search.set(k, String(v));
    return `${api}/${path}?${search}`;
  };
  return {
    // ---- the content API (needs the site key)
    getManifest: () => getJson<Manifest>(q("site/manifest/")),
    listTwins: (opts: { q?: string; type?: string; cursor?: string; limit?: number } = {}) =>
      getJson<Paged<PublicItem>>(q("twins", opts)),
    listItems: (opts: { type?: string; under?: string; q?: string; cursor?: string; limit?: number } = {}) =>
      getJson<Paged<PublicItem>>(q("items/", opts)),
    getItem: (id: string) => getJson<PublicItem>(q(`items/${encodeURIComponent(id)}/`)),
    listPages: () => getJson<{ pages: PageSummary[] }>(q("pages/")),
    /** The slug "index" is the page whose slug is empty. */
    getPage: (slug = "index") => getJson<PageDetail>(q(`pages/${encodeURIComponent(slug)}/`)),
    /** Every public item of a type: NDJSON, one item a line. */
    exportItems: async (type: string, since?: string): Promise<PublicItem[]> => {
      const resp = await fetch(q("export/", { type, since }));
      if (!resp.ok) throw new RealnetError(resp.status, resp.statusText);
      return (await resp.text())
        .split("\n")
        .filter((l) => l.trim())
        .map((l) => JSON.parse(l) as PublicItem);
    },
    fileUrl: (fileId: string) => q(`files/${encodeURIComponent(fileId)}`),
    /** An address for an iframe: a file, an item's page, or the item in
        Realscape. Called on the organisation's own host (siteUrl), because the
        embed route redirects relatively. */
    embedUrl: (kind: "items" | "files" | "realscape", id: string, theme?: "light" | "dark") => {
      const p = new URLSearchParams({ site_key: siteKey });
      if (theme) p.set("theme", theme);
      const path = kind === "realscape" ? "realscape/items" : kind;
      return `${trim(siteUrl)}/embed/${path}/${encodeURIComponent(id)}?${p}`;
    },

    // ---- the App's own host (only when the App has one)
    search: (ask: SearchAsk, init?: RequestInit) => getJson<SearchAnswer>(searchUrl(ask, app), init),
    shareUrl: (id: string) => `${app}/w/${encodeURIComponent(id)}/`,
  };
}

export type RealnetClient = ReturnType<typeof createRealnetClient>;
export const realnet = createRealnetClient();

/** Build-time read that never fails the build: the fallback when RealNet is
    off, unreachable, or answers nothing. */
export async function realnetOr<T>(read: (client: RealnetClient) => Promise<T>, fallback: T): Promise<T> {
  if (!realnetEnabled) return fallback;
  try {
    return await read(realnet);
  } catch (e) {
    console.warn(`realnet: read failed (${(e as Error).message}); using the fallback`);
    return fallback;
  }
}
