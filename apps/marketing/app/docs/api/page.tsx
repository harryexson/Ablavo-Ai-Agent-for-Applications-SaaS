"use client";
import { useEffect, useState } from "react";

interface Operation {
  summary: string;
  tags: string[];
  security: Record<string, unknown>[];
  requestBody?: { content: { "application/json": { schema: unknown } } };
}
interface Spec {
  paths: Record<string, Record<string, Operation>>;
}

const AUTH: Record<string, string> = { session: "Console sign-in", secretKey: "Secret key", agentSession: "User session token" };

/** Rendered from the running API's own OpenAPI document, which a test keeps in step with its routes. */
export default function ApiReference() {
  const [spec, setSpec] = useState<Spec | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  useEffect(() => {
    fetch("/api/openapi.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setSpec)
      .catch(() => setFailed(true));
  }, []);

  const rows = Object.entries(spec?.paths ?? {}).flatMap(([path, methods]) => Object.entries(methods).map(([method, op]) => ({ path, method: method.toUpperCase(), op })));
  const shown = rows.filter((r) => `${r.method} ${r.path} ${r.op.summary} ${r.op.tags[0]}`.toLowerCase().includes(query.toLowerCase()));
  const tags = [...new Set(shown.map((r) => r.op.tags[0]!))];

  return (
    <>
      <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink">API reference</h1>
      <p className="mt-3 text-lg text-ink-2">
        Errors have the shape <code>{"{ error: { code, message, details } }"}</code>. The full machine-readable document is at{" "}
        <a className="text-brand underline" href="/api/openapi.json">openapi.json</a>. Request fields are listed where the reference includes them; response schemas are not yet described.
      </p>
      <label className="mt-6 block text-sm font-medium text-ink" htmlFor="filter">
        Filter endpoints
      </label>
      <input id="filter" value={query} onChange={(e) => setQuery(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm" placeholder="knowledge, POST, sessions…" />
      {failed && <p role="alert" className="mt-6 text-sm text-ink-2">The API reference couldn&apos;t be loaded. Try again shortly.</p>}
      {!spec && !failed && <p className="mt-6 text-sm text-ink-3">Loading…</p>}
      {spec && shown.length === 0 && <p className="mt-6 text-sm text-ink-3">No endpoints match.</p>}
      {tags.map((tag) => (
        <section key={tag} className="mt-8">
          <h2 className="font-display text-xl font-bold text-ink">{tag}</h2>
          <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface">
            {shown
              .filter((r) => r.op.tags[0] === tag)
              .map((r) => (
                <li key={`${r.method} ${r.path}`} className="p-4">
                  <p className="break-all font-mono text-sm text-ink">
                    <span className="mr-2 font-bold text-brand">{r.method}</span>
                    {r.path}
                  </p>
                  <p className="mt-1 text-sm text-ink-2">{r.op.summary}</p>
                  <p className="mt-1 text-xs text-ink-3">{r.op.security.length ? r.op.security.flatMap((s) => Object.keys(s)).map((k) => AUTH[k] ?? k).join(" or ") : "No sign-in"}</p>
                  {r.op.requestBody && (
                    <details className="mt-2 text-xs">
                      <summary className="cursor-pointer text-ink-2">Request body</summary>
                      <pre className="mt-2 overflow-x-auto rounded-lg bg-muted p-3">{JSON.stringify(r.op.requestBody.content["application/json"].schema, null, 2)}</pre>
                    </details>
                  )}
                </li>
              ))}
          </ul>
        </section>
      ))}
    </>
  );
}
