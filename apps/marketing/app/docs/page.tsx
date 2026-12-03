import type { Metadata } from "next";
import { API, Code, DocTitle, List, Note, Section } from "@/components/Docs";

export const metadata: Metadata = { title: "Quickstart", description: "Add the assistant to your application." };

export default function Quickstart() {
  return (
    <>
      <DocTitle title="Quickstart" intro="Add the assistant to your application in four steps. Your server hands over the signed-in user; the browser never holds a secret key." />

      <Section id="setup" title="1. Create your application">
        <List
          items={[
            <>
              <a className="text-brand underline" href="/signup">Create an account</a>, verify your email, then create a workspace and an application in the console.
            </>,
            "Copy the development secret key and signing secret. They are shown once. Store them in your server's environment.",
            "Add documentation under Knowledge, then try questions in the agent test panel.",
          ]}
        />
        <Note>Development keys work on every plan. Publishing to production needs a paid plan.</Note>
      </Section>

      <Section id="session" title="2. Create a session from your server">
        <p>After your own login check, exchange the user for a short-lived session token. Roles, permissions and entitlements come only from this call, so send what your server knows to be true.</p>
        <Code label="Your server (Node.js)">{`app.post("/api/agent-session", requireLogin, async (req, res) => {
  const r = await fetch("${API}/v1/agent/sessions", {
    method: "POST",
    headers: {
      authorization: \`Bearer \${process.env.AGENT_SECRET_KEY}\`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      user: {
        id: req.user.id,                 // stable id in your system (required)
        name: req.user.name,
        email: req.user.email,
        roles: req.user.roles,
        permissions: req.user.permissions,
        entitlements: req.user.planFeatures,
        tenant: { id: req.user.accountId },
      },
    }),
  });
  const body = await r.json();
  res.status(r.status).json(r.ok ? { token: body.token, expiresAt: body.expiresAt } : body);
});`}</Code>
        <p>Protect this route exactly like any other signed-in route, including your CSRF defence: whoever can call it gets an assistant session as that user.</p>
      </Section>

      <Section id="widget" title="3. Add the widget">
        <Code label="HTML">{`<script src="${API}/sdk/widget.js"
        data-session-endpoint="/api/agent-session"
        async></script>`}</Code>
        <p>
          Then add your site&apos;s origin to the environment&apos;s allowed origins in the console. To remove the widget when someone signs out, call <code>window.AgentWidget.instance.destroy()</code>.
        </p>
      </Section>

      <Section id="next" title="4. Make it useful">
        <List
          items={[
            <><a className="text-brand underline" href="/docs/knowledge">Add knowledge and an app map</a> so answers and highlights match your product.</>,
            <><a className="text-brand underline" href="/docs/guidance">Build onboarding and training</a> and report what users do.</>,
            <><a className="text-brand underline" href="/docs/actions">Register actions</a> so the assistant can do tasks for users.</>,
          ]}
        />
      </Section>
    </>
  );
}
