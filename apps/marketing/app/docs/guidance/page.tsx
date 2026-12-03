import type { Metadata } from "next";
import { API, Code, DocTitle, List, Note, Section } from "@/components/Docs";

export const metadata: Metadata = { title: "Onboarding and training" };

export default function Guidance() {
  return (
    <>
      <DocTitle title="Onboarding and training" intro="Checklists and guided lessons that follow each user's role and save their progress." />

      <Section id="steps" title="How a step completes">
        <List
          items={[
            <><b>manual</b>: the user marks it done.</>,
            <><b>route</b>: the user visits a page. Routes may contain <code>:id</code> segments or end in <code>*</code>.</>,
            <><b>action</b>: a registered action succeeds.</>,
            <><b>event</b>: your application reports that something happened.</>,
          ]}
        />
        <p>
          For anything that matters, add <code>serverOnly: true</code> to the step&apos;s completion (or to a lesson step with <code>expectEvent</code>). Then only your server can complete it.
        </p>
        <Code label="Report events">{`// From the browser: convenient, but a user could send it themselves.
agent.track("project.created");

// From your server: trusted.
await fetch("${API}/v1/events", {
  method: "POST",
  headers: { authorization: \`Bearer \${process.env.AGENT_SECRET_KEY}\`, "content-type": "application/json" },
  body: JSON.stringify({ userId: user.id, event: "project.created" }),
});`}</Code>
        <Note>
          An event step completes only when you report the event, even if the assistant performed the task. Report it from your action endpoint as well as your normal forms.
        </Note>
      </Section>

      <Section id="rules" title="Plan rules">
        <List
          items={[
            "Steps can require roles, permissions or entitlements; users never see steps they can't do.",
            "Prerequisites lock a step until earlier ones are done. Duplicate ids, unknown prerequisites and circular chains are rejected when you save.",
            "Required steps can't be skipped. Editing a published plan keeps users' progress for step ids that stay the same, so don't reuse an id for a different task.",
          ]}
        />
      </Section>

      <Section id="user-data" title="Export or delete a user's data">
        <Code label="Your server">{`curl ${API}/v1/end-users/$USER_ID -H "authorization: Bearer $AGENT_SECRET_KEY"
curl -X DELETE ${API}/v1/end-users/$USER_ID -H "authorization: Bearer $AGENT_SECRET_KEY"`}</Code>
        <p>Each key covers its own environment, so run both your development and production keys. URL-encode the user id. Aggregate usage and audit records are kept, and so are database backups until they expire.</p>
      </Section>

      <Section id="training" title="Training lessons">
        <p>Modes: walkthrough, learn by doing, demonstration, knowledge and assessment (Growth plan and above). A step with <code>expectEvent</code> advances only when that event arrives. Quiz answers are graded on the server and never sent to the browser.</p>
      </Section>
    </>
  );
}
