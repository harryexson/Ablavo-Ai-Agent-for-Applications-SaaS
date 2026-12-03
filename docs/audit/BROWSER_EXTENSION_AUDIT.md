# Chrome browser extension and workflow recorder audit

Scope: sections 25, 26.

**Status: MISSING.** No extension exists. There is no Manifest V3 manifest in the repository (a search for `manifest_version` in application code and JSON returned nothing), and no workflow-event capture format, recorder UI, or upload path.

| Requirement | Status |
|---|---|
| MV3 extension: start/pause/resume/stop recording | MISSING |
| Screen/tab capture, optional microphone, screenshots | MISSING |
| Workflow event capture with a structured format | MISSING |
| UI element identification, step annotation, preview | MISSING |
| Secure upload, project/org/application association | MISSING |
| Visible recording indicator; no covert recording | N/A (nothing to audit) |
| Excludes passwords, secrets, payment, sensitive fields | N/A (nothing to audit) |

**Constraints that still apply when it is built:** explicit user initiation, minimum permissions, no recording of credentials or payment data, and — per standing authorization — the extension must not be published publicly without approval. Recommended to build alongside the workflow-capture format (section 26) and privacy redaction (section 28).
