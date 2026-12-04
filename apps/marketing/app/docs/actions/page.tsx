import type { Metadata } from "next";
import { API, Code, DocTitle, List, Note, Section } from "@/components/Docs";

export const metadata: Metadata = { title: "Actions and webhooks" };

export default function Actions() {
  return (
    <>
      <DocTitle title="Actions and webhooks" intro="Let the assistant do tasks in your application, with your server as the final authority." />

      <Section id="register" title="Register an action">
        <Code label="curl">{`curl -X PUT ${API}/v1/applications/$APP_ID/actions \\
  -H "authorization: Bearer $AGENT_SECRET_KEY" -H "content-type: application/json" \\
  -d '{ "actions": [{
    "key": "projects.create",
    "name": "Create project",
    "description": "Create a new project",
    "inputSchema": { "type": "object", "properties": { "name": { "type": "string" } }, "required": ["name"] },
    "requiredPermissions": ["projects.write"],
    "riskLevel": "low",
    "confirmation": "always",
    "executionUrl": "https://app.example.com/agent/actions",
    "timeoutMs": 10000
  }] }'`}</Code>
        <p>Also add the action to the agent&apos;s allowed actions. Execution URLs must be public HTTPS addresses.</p>
      </Section>

      <Section id="confirm" title="Confirmation">
        <List
          items={[
            "Medium and high risk actions always need the user to confirm. Only low risk actions can set confirmation to never.",
            "A confirmation request expires after 10 minutes.",
            <>From your own interface, <code>agent.execute(key, input)</code> throws <code>confirmation_required</code> with <code>details.executionId</code>. Show the user what will happen, then call <code>confirmAction(executionId)</code> or <code>cancelAction(executionId)</code>.</>,
          ]}
        />
        <Note>Confirmation protects against the assistant acting on its own. It does not protect against hostile script already running in your page. For payments, deletion or other high-impact work, also require your own re-authentication.</Note>
      </Section>

      <Section id="endpoint" title="Your endpoint">
        <p>The request body holds <code>executionId</code>, <code>idempotencyKey</code>, <code>action</code>, <code>input</code>, <code>user</code> (id, roles, tenantId) and <code>environment</code>. Do these four things, in order:</p>
        <List items={["Verify the signature against the raw body.", "Return the stored result if you have already handled the idempotency key.", "Check permission again with your own data.", "Do the work and return JSON."]} />
        <Code label="Verify the x-agent-signature header">{`import { createHmac, timingSafeEqual } from "node:crypto";

export function verify(rawBody, header, signingSecret) {
  const parts = Object.fromEntries((header ?? "").split(",").map((p) => p.split("=")));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300 || !parts.v1) return false;
  const expected = createHmac("sha256", signingSecret).update(\`\${t}.\${rawBody}\`).digest("hex");
  return expected.length === parts.v1.length && timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1));
}`}</Code>
        <p>Redirects are refused.</p>
      </Section>

      <Section id="results" title="Results">
        <List
          items={[
            <><b>succeeded</b>: your endpoint returned 2xx JSON that matched the output schema, if you set one.</>,
            <><b>failed</b>: your endpoint returned a 4xx error.</>,
            <><b>unknown</b>: a timeout, network error, 5xx, or a 2xx response that couldn&apos;t be read or didn&apos;t match. The work may have happened, so check before trying again.</>,
          ]}
        />
      </Section>

      <Section id="webhooks" title="Webhooks">
        <p>Add endpoints in workspace settings. Events: onboarding.completed, training.completed, action.succeeded, action.failed, escalation.requested, knowledge.sync.completed and knowledge.sync.failed. The body is <code>{"{ id, type, createdAt, data }"}</code>, signed the same way with the endpoint&apos;s own secret. An <code>action.failed</code> event carries <code>data.status</code>, which may be unknown. Failed deliveries are retried, so handle each event id once.</p>
      </Section>
    </>
  );
}
