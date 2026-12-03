import type { Metadata } from "next";
import { API, Code, DocTitle, List, Note, Section } from "@/components/Docs";

export const metadata: Metadata = { title: "Widget and SDKs" };

export default function Sdks() {
  return (
    <>
      <DocTitle title="Widget and SDKs" intro="Use the ready-made widget, or build your own interface on the JavaScript or React SDK." />
      <Note>The packages are not on the npm registry yet. Use the script tag today; if you need the packages before they are published, ask us for build files.</Note>

      <Section id="script" title="Script tag options">
        <List
          items={[
            <><code>data-session-endpoint</code>: your route that returns {"{ token }"} (required).</>,
            <><code>data-mode</code>: floating, side_panel or fullscreen.</>,
            <><code>data-theme</code>: light, dark or auto.</>,
            <><code>data-language</code>: widget labels in en, es or fr.</>,
            <><code>data-open=&quot;true&quot;</code> and <code>data-hide-launcher=&quot;true&quot;</code>: open on load, or open it from your own menu.</>,
          ]}
        />
        <Code label="Control it from your code">{`const widget = window.AgentWidget.instance;
widget.open();
widget.ask("How do I invite a teammate?");
widget.highlight("invite-member-button");
widget.destroy();   // on sign-out`}</Code>
      </Section>

      <Section id="targets" title="Mark controls the assistant may point at">
        <p>Give controls a stable id and declare the same id in your app map. The assistant can only highlight ids that appear in both places; it never builds CSS selectors or runs code in your page.</p>
        <Code label="HTML">{`<button data-agent-id="new-project-button">New project</button>`}</Code>
      </Section>

      <Section id="js" title="JavaScript SDK">
        <Code label="JavaScript">{`import { AgentClient, fromEndpoint } from "@ablavo/sdk";

const agent = new AgentClient({
  apiUrl: "${API}",
  getSessionToken: fromEndpoint("/api/agent-session"),
});

await agent.setContext({ route: "/projects", pageTitle: "Projects" });
const reply = await agent.stream("How do I archive a project?", (text) => append(text));
await agent.track("project.created");`}</Code>
        <p>Handle <code>reply.directives</code> to react to onboarding, training, highlights, escalation and proposed actions. If the token expires, the SDK asks your endpoint for a new one.</p>
      </Section>

      <Section id="react" title="React and Next.js">
        <Code label="React">{`import { AgentProvider, AgentWidget, useAgentContext, useAgentTarget } from "@ablavo/react";

export function Root({ children }) {
  return (
    <AgentProvider apiUrl="${API}" sessionEndpoint="/api/agent-session">
      {children}
      <AgentWidget />
    </AgentProvider>
  );
}

function Projects() {
  useAgentContext({ route: "/projects", featureId: "projects" });
  return <button ref={useAgentTarget("new-project-button")}>New project</button>;
}`}</Code>
        <p>In the Next.js App Router, put these in a client component (<code>&quot;use client&quot;</code>). Remove the provider when your user signs out so the next user starts a fresh session.</p>
      </Section>

      <Section id="native" title="React Native">
        <p>A React Native package is in preview. It has not been verified on devices or simulators, so don&apos;t ship it to your users yet.</p>
      </Section>

      <Section id="limits" title="Known limits">
        <List items={["The widget does not restore earlier chat messages after a full page load. Onboarding and training progress are saved.", "Page context sent by the browser is a hint. It never grants permissions."]} />
      </Section>
    </>
  );
}
