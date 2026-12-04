import type { LookupAddress } from "node:dns";
import { lookup } from "node:dns/promises";
import net from "node:net";
import { Agent, fetch as undiciFetch } from "undici";

/**
 * SSRF protection. IPv4 is a deny list of every non-public range. IPv6 is an allow list: only global
 * unicast (2000::/3) is reachable, which also rejects IPv4-mapped addresses (including their hex
 * spelling), NAT64, unique-local, link-local and multicast addresses.
 */
const blocked4 = new net.BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked4.addSubnet(address, prefix, "ipv4");

const global6 = new net.BlockList();
global6.addSubnet("2000::", 3, "ipv6");
const reserved6 = new net.BlockList();
// Teredo, documentation and 6to4 ranges can embed private IPv4 destinations.
for (const [address, prefix] of [["2001::", 32], ["2001:db8::", 32], ["2002::", 16]] as const) reserved6.addSubnet(address, prefix, "ipv6");

export function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) return blocked4.check(ip, "ipv4");
  if (!net.isIPv6(ip) || ip.includes("%")) return true; // unparseable or zoned addresses are never safe
  return !global6.check(ip, "ipv6") || reserved6.check(ip, "ipv6");
}

type LookupCallback = (err: Error | null, address: string | LookupAddress[], family?: number) => void;

/** Resolver used at connect time, so the address that is checked is the address that is dialled. */
export function publicLookup(hostname: string, options: { all?: boolean }, callback: LookupCallback) {
  lookup(hostname, { all: true }).then(
    (addresses) => {
      if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) return callback(new Error(`Refusing to connect to a private address for ${hostname}`), []);
      if (options.all) return callback(null, addresses);
      callback(null, addresses[0]!.address, addresses[0]!.family);
    },
    (err: Error) => callback(err, []),
  );
}

let dispatcher: Agent | undefined;

/**
 * fetch() for customer-supplied URLs: validates the URL, applies the address check to the connection
 * itself (closing the DNS-rebinding gap) and never follows redirects on its own.
 */
export const publicFetch: typeof fetch = async (input, init) => {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  await assertPublicUrl(raw);
  dispatcher ??= new Agent({ connect: { lookup: publicLookup as never } });
  const options = { ...(init as object), redirect: init?.redirect === "error" ? "error" : "manual", dispatcher };
  return (await undiciFetch(raw, options as never)) as unknown as Response;
};

/** Reads at most `max` bytes and stops downloading as soon as the limit is exceeded. */
export async function readCapped(res: Response, max: number): Promise<Uint8Array> {
  if (Number(res.headers.get("content-length") ?? 0) > max) throw new Error(`Document exceeds ${max} bytes`);
  if (!res.body) return new Uint8Array();
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      throw new Error(`Document exceeds ${max} bytes`);
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.byteLength;
  }
  return out;
}

export interface FetchPolicy {
  /** Development only: allow localhost targets (e.g. the bundled demo app). */
  allowPrivateNetworks?: boolean;
  maxBytes?: number;
  timeoutMs?: number;
  userAgent?: string;
}

export async function assertPublicUrl(raw: string, policy: FetchPolicy = {}): Promise<URL> {
  const url = new URL(raw);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only http(s) URLs are allowed");
  if (url.username || url.password) throw new Error("URLs with credentials are not allowed");
  if (policy.allowPrivateNetworks) return url;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = net.isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
  if (addresses.length === 0 || addresses.some(isPrivateAddress)) throw new Error(`Refusing to fetch private address for ${host}`);
  return url;
}

export async function safeFetch(raw: string, policy: FetchPolicy = {}): Promise<{ url: string; contentType: string; body: Uint8Array }> {
  let current = await assertPublicUrl(raw, policy);
  for (let hop = 0; hop < 4; hop++) {
    const res = await (policy.allowPrivateNetworks ? fetch : publicFetch)(current, {
      redirect: "manual",
      headers: { "user-agent": policy.userAgent ?? "KnowledgeBot/1.0 (+authorized documentation sync)", accept: "text/html,text/markdown,text/plain,application/json,application/yaml,application/pdf;q=0.9,*/*;q=0.5" },
      signal: AbortSignal.timeout(policy.timeoutMs ?? 15_000),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = await assertPublicUrl(new URL(res.headers.get("location")!, current).toString(), policy);
      continue;
    }
    if (!res.ok) throw new Error(`Fetch ${current} failed with ${res.status}`);
    const max = policy.maxBytes ?? 5 * 1024 * 1024;
    const buf = await readCapped(res, max);
    return { url: current.toString(), contentType: res.headers.get("content-type") ?? "", body: buf };
  }
  throw new Error("Too many redirects");
}

/** Minimal robots.txt support: honours Disallow rules for `*` and our user agent. */
export async function robotsAllows(target: URL, policy: FetchPolicy = {}): Promise<boolean> {
  try {
    const { body } = await safeFetch(new URL("/robots.txt", target).toString(), { ...policy, maxBytes: 256 * 1024 });
    const lines = new TextDecoder().decode(body).split(/\r?\n/);
    let applies = false;
    const disallow: string[] = [];
    for (const line of lines) {
      const [k, ...rest] = line.split(":");
      const key = k?.trim().toLowerCase();
      const value = rest.join(":").trim();
      if (key === "user-agent") applies = value === "*" || /knowledgebot/i.test(value);
      else if (applies && key === "disallow" && value) disallow.push(value);
    }
    return !disallow.some((rule) => target.pathname.startsWith(rule));
  } catch {
    return true;
  }
}

export interface CrawledPage {
  url: string;
  contentType: string;
  body: Uint8Array;
}

/**
 * Same-origin, breadth-first crawl limited to a path prefix. Only runs for sources a developer
 * explicitly authorized; never follows links to other origins.
 */
export async function crawl(
  start: string,
  opts: FetchPolicy & { maxPages?: number; pathPrefix?: string; extractLinks: (html: string) => string[] },
): Promise<{ pages: CrawledPage[]; errors: string[] }> {
  const origin = new URL(start).origin;
  const prefix = opts.pathPrefix ?? "/";
  const queue = [new URL(start).toString()];
  const seen = new Set(queue);
  const pages: CrawledPage[] = [];
  const errors: string[] = [];
  while (queue.length && pages.length < (opts.maxPages ?? 25)) {
    const next = queue.shift()!;
    try {
      if (!(await robotsAllows(new URL(next), opts))) {
        errors.push(`robots.txt disallows ${next}`);
        continue;
      }
      const page = await safeFetch(next, opts);
      pages.push(page);
      if (page.contentType.includes("html")) {
        for (const href of opts.extractLinks(new TextDecoder().decode(page.body))) {
          try {
            const u = new URL(href, page.url);
            u.hash = "";
            if (u.origin === origin && u.pathname.startsWith(prefix) && !seen.has(u.toString()) && !/\.(png|jpe?g|gif|svg|css|js|zip|ico)$/i.test(u.pathname)) {
              seen.add(u.toString());
              queue.push(u.toString());
            }
          } catch {
            /* ignore malformed links */
          }
        }
      }
    } catch (err) {
      errors.push(`${next}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return { pages, errors };
}
