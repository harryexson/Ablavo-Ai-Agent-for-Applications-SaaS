import type { Metadata } from "next";
import { API, Code, DocTitle, List, Note, Section } from "@/components/Docs";

export const metadata: Metadata = { title: "Knowledge and app map" };

export default function Knowledge() {
  return (
    <>
      <DocTitle title="Knowledge and app map" intro="Knowledge is what the assistant can quote. The app map is what it knows about your pages, controls and roles." />

      <Section id="sources" title="Knowledge sources">
        <List
          items={[
            "Text, Markdown, HTML, FAQ, release notes and OpenAPI, pasted or sent through the API (up to 2 MB each).",
            "File uploads in the console, including PDF (up to 20 MB).",
            "A website you own or are authorized to index: same origin only, optional path prefix, up to 200 pages, honouring robots.txt.",
          ]}
        />
        <Code label="Add a document from your deploy pipeline">{`curl -X POST ${API}/v1/applications/$APP_ID/knowledge/sources \\
  -H "authorization: Bearer $AGENT_SECRET_KEY" -H "content-type: application/json" \\
  -d '{ "type": "markdown", "name": "Projects guide", "content": "# Projects\\n..." }'`}</Code>
        <p>Each source can refresh manually, on a schedule (Growth plan and above) or when you call its sync URL with the <code>x-sync-secret</code> header. Only changed documents are re-indexed. Use the retrieval test in the console to see exactly what the assistant would be given.</p>
        <Note>Documents are treated as data. Text that looks like instructions to the assistant is removed and flagged in the sync log.</Note>
      </Section>

      <Section id="manifest" title="App map (manifest)">
        <p>The app map lists routes, features, navigation, roles, permissions and the ids of controls. It starts as a draft. Production uses only an approved version; development falls back to the newest draft so you can test it first.</p>
        <Code label="Shape">{`{
  "version": "1.0",
  "routes": [{ "path": "/team", "title": "Team" }],
  "features": [],
  "uiElements": [{ "id": "invite-member-button", "label": "Invite member", "route": "/team" }]
}`}</Code>
        <p>The console can propose a draft from an OpenAPI file, a route list or control ids. Review it before approving: an API specification describes endpoints, not your screens.</p>
      </Section>
    </>
  );
}
