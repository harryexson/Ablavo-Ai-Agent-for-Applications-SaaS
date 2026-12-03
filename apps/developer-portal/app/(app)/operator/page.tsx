"use client";
import { type ReactNode, useState } from "react";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Stat, Table, Tabs, Td, Toggle } from "@ablavo/ui";
import { api, fmt, useApi } from "@/lib/api";
import { useSession } from "@/lib/session";

/*
 * Platform operator dashboard. The API enforces access (verified superadmin only); hiding the page here
 * is only for tidiness. These views show operational metadata, never a customer's content.
 */
const TABS = [
  { id: "overview", label: "Overview" },
  { id: "organizations", label: "Organizations" },
  { id: "costs", label: "Costs" },
  { id: "jobs", label: "Jobs" },
  { id: "security", label: "Security" },
  { id: "audit", label: "Audit log" },
  { id: "flags", label: "Feature flags" },
] as const;
type TabId = (typeof TABS)[number]["id"];

interface Paged<T> {
  data: T[];
  pagination: { offset: number; hasMore: boolean; nextOffset: number | null };
}

function Loadable<T>({ state, children }: { state: ReturnType<typeof useApi<T>>; children: (data: T) => ReactNode }) {
  if (state.error) {
    return (
      <Alert tone="err">
        {state.error.message}{" "}
        <button type="button" className="font-semibold underline" onClick={() => void state.reload()}>
          Try again
        </button>
      </Alert>
    );
  }
  if (!state.data) return <p className="text-sm text-ink-3">Loading…</p>;
  return <>{children(state.data)}</>;
}

function Pager({ offset, next, onChange }: { offset: number; next: number | null; onChange: (o: number) => void }) {
  if (offset === 0 && next === null) return null;
  return (
    <div className="flex justify-end gap-2 border-t border-line p-3">
      <Button size="sm" variant="secondary" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - 25))}>
        Previous
      </Button>
      <Button size="sm" variant="secondary" disabled={next === null} onClick={() => next !== null && onChange(next)}>
        Next
      </Button>
    </div>
  );
}

function Overview() {
  const overview = useApi<{
    totals: { orgs: number; users: number; apps: number; agents: number; published: number; sessions30: number; messages30: number; cost30: number | string };
    planMix: { plan: string; status: string; n: number }[];
    jobs: { status: string; n: number }[];
    knowledgeSources: { status: string; n: number }[];
    providers: { provider: string; configured: boolean; requests: number; failures: number; avgLatencyMs: number }[];
    queue: string;
  }>("/v1/admin/overview");
  const revenue = useApi<{ collectedByMonth: { month: string; amount: number | string; currency: string }[]; pastDue: number; note: string }>("/v1/admin/revenue");
  return (
    <Loadable state={overview}>
      {(d) => (
        <div className="flex flex-col gap-6">
          {!d.providers.some((p) => p.configured && p.provider !== "local") && (
            <Alert tone="warn">No AI provider key is configured. Every answer comes from the built-in engine, which only quotes documentation.</Alert>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Organizations" value={fmt.num(d.totals.orgs)} />
            <Stat label="Developers" value={fmt.num(d.totals.users)} />
            <Stat label="Applications" value={fmt.num(d.totals.apps)} hint={`${d.totals.published} published agents`} />
            <Stat label="Messages, 30 days" value={fmt.num(d.totals.messages30)} hint={`${fmt.num(d.totals.sessions30)} sessions`} />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="AI providers" description={`Counts since this server started. Queue: ${d.queue}.`} />
              <Table head={["Provider", "Status", "Requests", "Failures", "Average latency"]}>
                {d.providers.map((p) => (
                  <tr key={p.provider}>
                    <Td>{p.provider}</Td>
                    <Td>
                      <Badge tone={p.configured ? "ok" : "neutral"}>{p.configured ? "configured" : "not configured"}</Badge>
                    </Td>
                    <Td>{fmt.num(p.requests)}</Td>
                    <Td>{fmt.num(p.failures)}</Td>
                    <Td>{p.requests ? `${p.avgLatencyMs} ms` : "—"}</Td>
                  </tr>
                ))}
              </Table>
            </Card>
            <Card>
              <CardHeader title="Plans, jobs and knowledge" />
              <Table head={["Group", "State", "Count"]}>
                {[
                  ...d.planMix.map((p) => ["Plan", `${p.plan} · ${p.status}`, p.n] as const),
                  ...d.jobs.map((j) => ["Jobs", j.status, j.n] as const),
                  ...d.knowledgeSources.map((k) => ["Knowledge sources", k.status, k.n] as const),
                ].map(([group, state, n]) => (
                  <tr key={`${group}-${state}`}>
                    <Td>{group}</Td>
                    <Td>{state}</Td>
                    <Td>{fmt.num(Number(n))}</Td>
                  </tr>
                ))}
              </Table>
            </Card>
          </div>
          <Loadable state={revenue}>
            {(r) => (
              <Card>
                <CardHeader title="Collected revenue" description={`${r.note} Past-due subscriptions: ${r.pastDue}.`} />
                {r.collectedByMonth.length ? (
                  <Table head={["Month", "Collected"]}>
                    {r.collectedByMonth.map((m) => (
                      <tr key={m.month}>
                        <Td>{m.month}</Td>
                        <Td>
                          {(Number(m.amount) / 100).toLocaleString(undefined, { style: "currency", currency: m.currency.toUpperCase() })}
                        </Td>
                      </tr>
                    ))}
                  </Table>
                ) : (
                  <EmptyState title="No paid invoices received yet" />
                )}
              </Card>
            )}
          </Loadable>
        </div>
      )}
    </Loadable>
  );
}

function Organizations() {
  const [offset, setOffset] = useState(0);
  const state = useApi<Paged<{ id: string; name: string; type: string; createdAt: string; plan: string | null; status: string | null; members: number; applications: number; publishedAgents: number; messagesThisPeriod: number; supportAccess: boolean }>>(`/v1/admin/organizations?limit=25&offset=${offset}`);
  return (
    <Loadable state={state}>
      {(d) => (
        <Card>
          <CardHeader title="Organizations" description="Opening a customer's data needs a support-access grant from that customer." />
          {d.data.length ? (
            <Table head={["Organization", "Plan", "Members", "Apps", "Published", "Messages this month", "Support access"]}>
              {d.data.map((o) => (
                <tr key={o.id}>
                  <Td>
                    <div className="font-semibold text-ink">{o.name}</div>
                    <div className="text-[12px] text-ink-3">{fmt.date(o.createdAt)}</div>
                  </Td>
                  <Td>
                    {o.plan ?? "—"} {o.status && o.status !== "active" && <Badge tone="warn">{o.status}</Badge>}
                  </Td>
                  <Td>{o.members}</Td>
                  <Td>{o.applications}</Td>
                  <Td>{o.publishedAgents}</Td>
                  <Td>{fmt.num(o.messagesThisPeriod)}</Td>
                  <Td>{o.supportAccess ? <Badge tone="brand">granted</Badge> : "—"}</Td>
                </tr>
              ))}
            </Table>
          ) : (
            <EmptyState title="No organizations yet" />
          )}
          <Pager offset={offset} next={d.pagination.nextOffset} onChange={setOffset} />
        </Card>
      )}
    </Loadable>
  );
}

function Costs() {
  const state = useApi<{
    period: string;
    pricingConfigured: boolean;
    unpricedModels: string[];
    data: { orgId: string; name: string; plan: string | null; messages: number; inputTokens: number; outputTokens: number; aiCostMicros: number | null; listPriceCents: number | null }[];
  }>("/v1/admin/costs");
  return (
    <Loadable state={state}>
      {(d) => (
        <div className="flex flex-col gap-4">
          {!d.pricingConfigured && <Alert tone="warn">Model prices aren&apos;t set, so AI cost is unknown. Set MODEL_PRICING_JSON on the API.</Alert>}
          {d.unpricedModels.length > 0 && <Alert tone="warn">No price for: {d.unpricedModels.join(", ")}. Cost is shown as unknown where these were used.</Alert>}
          <Card>
            <CardHeader title={`AI cost by customer, ${d.period}`} description="List price is the plan's monthly price, not money collected. It excludes hosting, overage and discounts, so it isn't a margin." />
            {d.data.length ? (
              <Table head={["Organization", "Plan", "Messages", "Input tokens", "Output tokens", "AI cost", "Plan list price"]}>
                {d.data.map((r) => (
                  <tr key={r.orgId}>
                    <Td>{r.name}</Td>
                    <Td>{r.plan ?? "—"}</Td>
                    <Td>{fmt.num(r.messages)}</Td>
                    <Td>{fmt.num(r.inputTokens)}</Td>
                    <Td>{fmt.num(r.outputTokens)}</Td>
                    <Td>{r.aiCostMicros === null ? "Unknown" : fmt.usd(r.aiCostMicros)}</Td>
                    <Td>{r.listPriceCents === null ? "Custom" : `$${(r.listPriceCents / 100).toLocaleString()}`}</Td>
                  </tr>
                ))}
              </Table>
            ) : (
              <EmptyState title="No AI usage this month" />
            )}
          </Card>
        </div>
      )}
    </Loadable>
  );
}

function Jobs() {
  const [offset, setOffset] = useState(0);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const state = useApi<Paged<{ id: string; type: string; status: string; attempts: number; lastError: string | null; updatedAt: string }>>(`/v1/admin/jobs?limit=25&offset=${offset}`);
  return (
    <div className="flex flex-col gap-4">
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <Loadable state={state}>
        {(d) => (
          <Card>
            <CardHeader title="Background jobs" />
            {d.data.length ? (
              <Table head={["Job", "Status", "Attempts", "Last error", "Updated", ""]}>
                {d.data.map((j) => (
                  <tr key={j.id}>
                    <Td>{j.type}</Td>
                    <Td>
                      <Badge tone={j.status === "succeeded" ? "ok" : j.status === "failed" ? "err" : "neutral"}>{j.status}</Badge>
                    </Td>
                    <Td>{j.attempts}</Td>
                    <Td className="max-w-xs break-words">{j.lastError ?? "—"}</Td>
                    <Td>{fmt.date(j.updatedAt)}</Td>
                    <Td className="text-right">
                      {j.status === "failed" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            try {
                              await api(`/v1/admin/jobs/${j.id}/retry`, { body: {} });
                              setMessage({ tone: "ok", text: "Job queued again." });
                              void state.reload();
                            } catch (e) {
                              setMessage({ tone: "err", text: (e as Error).message });
                            }
                          }}
                        >
                          Retry
                        </Button>
                      )}
                    </Td>
                  </tr>
                ))}
              </Table>
            ) : (
              <EmptyState title="No jobs yet" />
            )}
            <Pager offset={offset} next={d.pagination.nextOffset} onChange={setOffset} />
          </Card>
        )}
      </Loadable>
    </div>
  );
}

function Security() {
  const state = useApi<{ securityEvents: { action: string; n: number }[]; promptInjectionAttempts: number; activeSupportGrants: { id: string; orgId: string; reason: string; expiresAt: string }[] }>("/v1/admin/security");
  return (
    <Loadable state={state}>
      {(d) => (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Last 7 days" description={`Messages flagged as possible prompt injection: ${d.promptInjectionAttempts}`} />
            {d.securityEvents.length ? (
              <Table head={["Event", "Count"]}>
                {d.securityEvents.map((e) => (
                  <tr key={e.action}>
                    <Td>{e.action}</Td>
                    <Td>{e.n}</Td>
                  </tr>
                ))}
              </Table>
            ) : (
              <EmptyState title="No security events" />
            )}
          </Card>
          <Card>
            <CardHeader title="Active support-access grants" />
            {d.activeSupportGrants.length ? (
              <Table head={["Organization", "Reason", "Expires"]}>
                {d.activeSupportGrants.map((g) => (
                  <tr key={g.id}>
                    <Td>{g.orgId}</Td>
                    <Td>{g.reason}</Td>
                    <Td>{fmt.date(g.expiresAt)}</Td>
                  </tr>
                ))}
              </Table>
            ) : (
              <EmptyState title="No customer has granted access" />
            )}
          </Card>
        </div>
      )}
    </Loadable>
  );
}

function AuditLog() {
  const [offset, setOffset] = useState(0);
  const state = useApi<Paged<{ id: string; action: string; actorType: string; orgId: string | null; createdAt: string }>>(`/v1/admin/audit-logs?limit=25&offset=${offset}`);
  return (
    <Loadable state={state}>
      {(d) => (
        <Card>
          <CardHeader title="Audit log" description="Customer event details are withheld from operators." />
          {d.data.length ? (
            <Table head={["When", "Event", "Actor", "Organization"]}>
              {d.data.map((l) => (
                <tr key={l.id}>
                  <Td>{fmt.date(l.createdAt)}</Td>
                  <Td>{l.action}</Td>
                  <Td>{l.actorType}</Td>
                  <Td>{l.orgId ?? "—"}</Td>
                </tr>
              ))}
            </Table>
          ) : (
            <EmptyState title="No events yet" />
          )}
          <Pager offset={offset} next={d.pagination.nextOffset} onChange={setOffset} />
        </Card>
      )}
    </Loadable>
  );
}

function Flags() {
  const state = useApi<{ data: { key: string; enabled: boolean; description: string; orgOverrides: Record<string, boolean> }[] }>("/v1/admin/feature-flags");
  const [error, setError] = useState<string | null>(null);
  const save = async (key: string, body: { enabled: boolean; description: string; orgOverrides?: Record<string, boolean> }) => {
    try {
      await api(`/v1/admin/feature-flags/${encodeURIComponent(key)}`, { method: "PUT", body });
      setError(null);
      await state.reload();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <div className="flex flex-col gap-4">
      {error && <Alert tone="err">{error}</Alert>}
      <Alert>Flags are stored here, but no part of the product reads them yet.</Alert>
      <Loadable state={state}>
        {(d) => (
          <Card>
            <CardHeader title="Feature flags" />
            <div className="divide-y divide-line px-5">
              {d.data.map((f) => (
                <Toggle key={f.key} label={f.key} description={f.description} checked={f.enabled} onChange={(enabled) => void save(f.key, { enabled, description: f.description, orgOverrides: f.orgOverrides })} />
              ))}
            </div>
            {!d.data.length && <EmptyState title="No flags yet" />}
          </Card>
        )}
      </Loadable>
      <Card>
        <CardHeader title="Add a flag" />
        <form
          className="grid gap-3 p-5 sm:grid-cols-[1fr_2fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            void save(String(f.get("key")), { enabled: false, description: String(f.get("description")) }).then(() => form.reset());
          }}
        >
          <Field label="Key" htmlFor="flag-key">
            <Input id="flag-key" name="key" required pattern="[a-z0-9_.\-]+" />
          </Field>
          <Field label="Description" htmlFor="flag-description">
            <Input id="flag-description" name="description" />
          </Field>
          <Button type="submit">Add flag</Button>
        </form>
      </Card>
    </div>
  );
}

export default function OperatorPage() {
  const { me } = useSession();
  const [tab, setTab] = useState<TabId>("overview");
  if (me?.user.platformRole !== "superadmin") return <EmptyState title="Page not found" />;
  const views: Record<TabId, ReactNode> = { overview: <Overview />, organizations: <Organizations />, costs: <Costs />, jobs: <Jobs />, security: <Security />, audit: <AuditLog />, flags: <Flags /> };
  return (
    <>
      <PageHeader eyebrow="Platform operator" title="Operations" description="Health, customers and costs across the platform. Customer content is never shown here." />
      <div className="mb-6">
        <Tabs value={tab} onChange={setTab} items={[...TABS]} />
      </div>
      {views[tab]}
    </>
  );
}
