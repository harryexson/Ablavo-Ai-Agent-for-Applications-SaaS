import { zodToJsonSchema } from "zod-to-json-schema";
import { z } from "zod";
import {
  actionDefinitionSchema,
  agentConfigSchema,
  applicationInputSchema,
  brand,
  clientContextSchema,
  endUserIdentitySchema,
  manifestSchema,
  onboardingPlanSchema,
  orgRoles,
  trainingLessonSchema,
} from "@ablavo/shared";
import type { Config } from "./config";

type Auth = "cookie" | "secretKey" | "sessionToken" | "none" | "cookieOrSecretKey";
type Op = [method: string, path: string, summary: string, auth: Auth, tag: string, body?: z.ZodTypeAny];

const json = (s: z.ZodTypeAny) => zodToJsonSchema(s, { target: "openApi3", $refStrategy: "none" });

const OPS: Op[] = [
  ["post", "/v1/auth/signup", "Create a developer account", "none", "Auth", z.object({ name: z.string(), email: z.string().email(), password: z.string() })],
  ["post", "/v1/auth/login", "Sign in (code is required when two-factor is on; otherwise the error is mfa_required)", "none", "Auth", z.object({ email: z.string(), password: z.string(), code: z.string().optional() })],
  ["post", "/v1/auth/logout", "Sign out (safe to call when already signed out)", "none", "Auth"],
  ["get", "/v1/auth/me", "Current user and organizations", "cookie", "Auth"],
  ["post", "/v1/auth/verify-email", "Verify email address", "none", "Auth", z.object({ token: z.string() })],
  ["post", "/v1/auth/password-reset/request", "Request password reset", "none", "Auth"],
  ["post", "/v1/auth/password-reset/confirm", "Set new password", "none", "Auth"],
  ["post", "/v1/organizations", "Create organization", "cookie", "Organizations", z.object({ name: z.string(), type: z.enum(["developer", "saas", "enterprise", "agency"]) })],
  ["get", "/v1/organizations/{orgId}", "Get organization", "cookie", "Organizations"],
  ["patch", "/v1/organizations/{orgId}", "Update settings (retention, spending cap, providers)", "cookie", "Organizations"],
  ["get", "/v1/organizations/{orgId}/members", "List members and invitations", "cookie", "Organizations"],
  ["post", "/v1/organizations/{orgId}/invitations", "Invite a teammate", "cookie", "Organizations"],
  ["post", "/v1/invitations/accept", "Accept invitation", "cookie", "Organizations"],
  ["get", "/v1/organizations/{orgId}/audit-logs", "Audit log (paginated)", "cookie", "Organizations"],
  ["post", "/v1/organizations/{orgId}/support-access", "Grant time-boxed support access", "cookie", "Organizations"],
  ["get", "/v1/organizations/{orgId}/export", "Export organization data", "cookie", "Organizations"],
  ["delete", "/v1/organizations/{orgId}", "Delete organization", "cookie", "Organizations"],
  ["get", "/v1/organizations/{orgId}/webhooks", "List webhook endpoints", "cookie", "Webhooks"],
  ["post", "/v1/organizations/{orgId}/webhooks", "Create webhook endpoint", "cookie", "Webhooks"],
  ["get", "/v1/organizations/{orgId}/applications", "List applications", "cookie", "Applications"],
  ["post", "/v1/organizations/{orgId}/applications", "Register application (returns keys once)", "cookie", "Applications", applicationInputSchema],
  ["get", "/v1/applications/{appId}", "Get application and environments", "cookie", "Applications"],
  ["get", "/v1/applications/{appId}/setup", "Setup wizard progress", "cookie", "Applications"],
  ["post", "/v1/applications/{appId}/environments/{envId}/rotate", "Rotate secret key or signing secret", "cookie", "Environments"],
  ["patch", "/v1/applications/{appId}/environments/{envId}", "Set allowed origins", "cookie", "Environments"],
  ["get", "/v1/applications/{appId}/agents", "List agents", "cookie", "Agents"],
  ["post", "/v1/applications/{appId}/agents", "Create agent", "cookie", "Agents"],
  ["patch", "/v1/agents/{agentId}", "Update agent configuration", "cookie", "Agents", z.object({ config: agentConfigSchema.partial() })],
  ["post", "/v1/agents/{agentId}/publish", "Publish draft configuration to production", "cookie", "Agents"],
  ["post", "/v1/agents/{agentId}/sandbox-session", "Create a sandbox test session", "cookie", "Agents"],
  ["get", "/v1/applications/{appId}/knowledge/sources", "List knowledge sources", "cookieOrSecretKey", "Knowledge"],
  ["post", "/v1/applications/{appId}/knowledge/sources", "Add knowledge source (text, markdown, html, faq, openapi, url)", "cookieOrSecretKey", "Knowledge"],
  ["post", "/v1/applications/{appId}/knowledge/upload", "Upload a document (multipart)", "cookie", "Knowledge"],
  ["post", "/v1/knowledge/sources/{sourceId}/sync", "Trigger sync (portal, secret key, or x-sync-secret webhook)", "cookieOrSecretKey", "Knowledge"],
  ["post", "/v1/applications/{appId}/knowledge/search", "Test retrieval", "cookie", "Knowledge"],
  ["get", "/v1/applications/{appId}/knowledge/coverage", "What the documentation mentions, and guide targets missing from the app map", "cookie", "Knowledge"],
  ["get", "/v1/applications/{appId}/manifests", "List manifest versions", "cookieOrSecretKey", "Manifests"],
  ["post", "/v1/applications/{appId}/manifests", "Create draft manifest", "cookieOrSecretKey", "Manifests", z.object({ content: manifestSchema })],
  ["post", "/v1/applications/{appId}/manifests/discover", "Propose manifest from OpenAPI/routes", "cookie", "Manifests"],
  ["post", "/v1/manifests/{manifestId}/approve", "Approve manifest for production", "cookie", "Manifests"],
  ["post", "/v1/applications/{appId}/onboarding/plans", "Create onboarding plan", "cookie", "Onboarding", z.object({ content: onboardingPlanSchema })],
  ["post", "/v1/applications/{appId}/training/lessons", "Create training lesson", "cookie", "Training", z.object({ content: trainingLessonSchema })],
  ["put", "/v1/applications/{appId}/actions", "Register / update actions", "cookieOrSecretKey", "Actions", z.object({ actions: z.array(actionDefinitionSchema) })],
  ["get", "/v1/applications/{appId}/action-executions", "Action execution log", "cookie", "Actions"],
  ["post", "/v1/agent/sessions", "Exchange a host-verified user for a browser session token", "secretKey", "Runtime", z.object({ user: endUserIdentitySchema, agentId: z.string().optional(), context: clientContextSchema.optional() })],
  ["get", "/v1/agent/bootstrap", "Agent config, onboarding and training for this user", "sessionToken", "Runtime"],
  ["put", "/v1/agent/context", "Update page context", "sessionToken", "Runtime", clientContextSchema],
  ["post", "/v1/agent/messages", "Send a message", "sessionToken", "Runtime", z.object({ message: z.string(), conversationId: z.string().optional(), context: clientContextSchema.optional() })],
  ["post", "/v1/agent/stream", "Send a message (Server-Sent Events: delta, done, error)", "sessionToken", "Runtime"],
  ["post", "/v1/agent/actions/{executionId}/confirm", "Confirm and execute a proposed action", "sessionToken", "Runtime"],
  ["post", "/v1/agent/actions/{executionId}/cancel", "Cancel a proposed action", "sessionToken", "Runtime"],
  ["post", "/v1/actions/execute", "Execute a registered action directly", "sessionToken", "Runtime"],
  ["get", "/v1/agent/onboarding", "Personalized onboarding plans", "sessionToken", "Runtime"],
  ["post", "/v1/agent/onboarding/{planId}/steps/{stepId}/{op}", "Complete a manual step or skip an optional one (op: complete | skip)", "sessionToken", "Runtime"],
  ["get", "/v1/agent/training", "Lessons, history and recommendations", "sessionToken", "Runtime"],
  ["post", "/v1/agent/training/{lessonId}/start", "Start a lesson", "sessionToken", "Runtime"],
  ["post", "/v1/agent/training/sessions/{id}/answers", "Submit quiz answers", "sessionToken", "Runtime"],
  ["post", "/v1/agent/events", "Report a client event", "sessionToken", "Runtime"],
  ["post", "/v1/events", "Report a server-verified host event", "secretKey", "Runtime"],
  ["get", "/v1/end-users/{userId}", "Export everything held about one of your users", "secretKey", "Runtime"],
  ["delete", "/v1/end-users/{userId}", "Delete everything held about one of your users", "secretKey", "Runtime"],
  ["get", "/v1/applications/{appId}/analytics", "Analytics and knowledge gaps", "cookie", "Analytics"],
  ["get", "/v1/organizations/{orgId}/usage", "Usage against plan limits", "cookie", "Billing"],
  ["get", "/v1/plans", "Plan catalog", "none", "Billing"],
  ["get", "/v1/organizations/{orgId}/subscription", "Subscription and invoices", "cookie", "Billing"],
  ["post", "/v1/organizations/{orgId}/subscription/checkout", "Start Stripe checkout", "cookie", "Billing"],
  ["post", "/v1/billing/stripe/webhook", "Stripe webhook receiver", "none", "Billing"],
  ["get", "/health", "Liveness", "none", "Operations"],
  ["get", "/ready", "Readiness: 503 when the database is unreachable", "none", "Operations"],

  ["post", "/v1/auth/resend-verification", "Send the verification email again", "cookie", "Auth"],
  ["get", "/v1/account", "Your account", "cookie", "Account"],
  ["patch", "/v1/account", "Update your name", "cookie", "Account", z.object({ name: z.string() })],
  ["delete", "/v1/account", "Delete your account and any workspace only you belong to", "cookie", "Account", z.object({ password: z.string() })],
  ["post", "/v1/account/password", "Change password and sign out other sessions", "cookie", "Account", z.object({ currentPassword: z.string(), newPassword: z.string() })],
  ["post", "/v1/account/email", "Change email; the new address must be verified", "cookie", "Account", z.object({ email: z.string().email(), password: z.string() })],
  ["post", "/v1/account/mfa/setup", "Start two-factor setup", "cookie", "Account", z.object({ password: z.string() })],
  ["post", "/v1/account/mfa/enable", "Confirm a code and switch two-factor on; returns recovery codes once", "cookie", "Account", z.object({ code: z.string() })],
  ["post", "/v1/account/mfa/disable", "Switch two-factor off", "cookie", "Account", z.object({ password: z.string(), code: z.string() })],
  ["get", "/v1/account/sessions", "List signed-in sessions", "cookie", "Account"],
  ["delete", "/v1/account/sessions/{id}", "Sign out one session", "cookie", "Account"],
  ["get", "/v1/roles", "Workspace roles and permissions", "none", "Account"],
  ["post", "/v1/contact", "Contact sales", "none", "Account", z.object({ name: z.string(), email: z.string().email(), company: z.string().optional(), size: z.string().optional(), message: z.string() })],

  ["post", "/v1/organizations/{orgId}/client-workspaces", "Create an agency client workspace", "cookie", "Organizations", z.object({ name: z.string() })],
  ["patch", "/v1/organizations/{orgId}/members/{userId}", "Change a member's role (only owners can change owners)", "cookie", "Organizations", z.object({ role: z.enum(orgRoles) })],
  ["delete", "/v1/organizations/{orgId}/members/{userId}", "Remove a member, or leave", "cookie", "Organizations"],
  ["get", "/v1/organizations/{orgId}/support-access", "List support-access grants", "cookie", "Organizations"],
  ["delete", "/v1/organizations/{orgId}/support-access/{grantId}", "Revoke a support-access grant", "cookie", "Organizations"],
  ["delete", "/v1/organizations/{orgId}/webhooks/{id}", "Delete a webhook endpoint", "cookie", "Webhooks"],

  ["patch", "/v1/applications/{appId}", "Update an application", "cookie", "Applications", applicationInputSchema.partial()],
  ["delete", "/v1/applications/{appId}", "Delete an application and its data", "cookie", "Applications"],
  ["get", "/v1/environments/by-key/{pk}", "Look up an environment by publishable key", "cookie", "Environments"],
  ["get", "/v1/agents/{agentId}", "Get an agent", "cookie", "Agents"],
  ["delete", "/v1/agents/{agentId}", "Delete an agent", "cookie", "Agents"],

  ["get", "/v1/knowledge/sources/{sourceId}", "Source with documents and sync history", "cookie", "Knowledge"],
  ["patch", "/v1/knowledge/sources/{sourceId}", "Set manual, scheduled or webhook sync", "cookie", "Knowledge", z.object({ syncMode: z.enum(["manual", "scheduled", "webhook"]), syncIntervalMinutes: z.number().int().optional() })],
  ["delete", "/v1/knowledge/sources/{sourceId}", "Delete a source and its indexed content", "cookie", "Knowledge"],

  ["get", "/v1/applications/{appId}/onboarding/plans", "List onboarding plans", "cookie", "Onboarding"],
  ["patch", "/v1/onboarding/plans/{id}", "Edit, publish or archive a plan", "cookie", "Onboarding"],
  ["delete", "/v1/onboarding/plans/{id}", "Delete a plan", "cookie", "Onboarding"],
  ["get", "/v1/applications/{appId}/training/lessons", "List training lessons", "cookie", "Training"],
  ["patch", "/v1/training/lessons/{id}", "Edit, publish or archive a lesson", "cookie", "Training"],
  ["delete", "/v1/training/lessons/{id}", "Delete a lesson", "cookie", "Training"],
  ["get", "/v1/applications/{appId}/actions", "List registered actions", "cookieOrSecretKey", "Actions"],
  ["patch", "/v1/actions/{actionId}", "Enable or disable an action", "cookie", "Actions", z.object({ enabled: z.boolean() })],
  ["delete", "/v1/actions/{actionId}", "Delete an action", "cookie", "Actions"],

  ["post", "/v1/demo/session", "Anonymous session on the public demo application", "none", "Runtime"],
  ["get", "/v1/agent/conversations/{id}", "One of this user's conversations", "sessionToken", "Runtime"],
  ["post", "/v1/agent/messages/{id}/feedback", "Rate an answer", "sessionToken", "Runtime", z.object({ value: z.enum(["up", "down"]) })],
  ["post", "/v1/agent/onboarding/{planId}/{op}", "Start, pause, resume or restart a plan (op: start | pause | resume | restart)", "sessionToken", "Runtime"],
  ["post", "/v1/agent/training/sessions/{id}/steps/{stepId}/complete", "Complete a lesson step", "sessionToken", "Runtime"],

  ["get", "/v1/applications/{appId}/conversations", "List conversations", "cookie", "Analytics"],
  ["get", "/v1/conversations/{id}/messages", "Messages in a conversation", "cookie", "Analytics"],

  ["post", "/v1/organizations/{orgId}/subscription/portal", "Open the Stripe billing portal", "cookie", "Billing"],
  ["post", "/v1/organizations/{orgId}/subscription/{op}", "Cancel at period end, or resume (op: cancel | resume)", "cookie", "Billing"],
  ["put", "/v1/organizations/{orgId}/spending-cap", "Cap metered overage", "cookie", "Billing", z.object({ capCents: z.number().int().nullable() })],
  ["post", "/v1/organizations/{orgId}/subscription/dev-change", "Switch plan without Stripe (refused in production)", "cookie", "Billing"],

  ["get", "/v1/admin/overview", "Platform totals, queue and provider health", "cookie", "Platform operator"],
  ["get", "/v1/admin/organizations", "Organizations (metadata only)", "cookie", "Platform operator"],
  ["get", "/v1/admin/users", "Developer accounts", "cookie", "Platform operator"],
  ["get", "/v1/admin/deployments", "Published agents", "cookie", "Platform operator"],
  ["get", "/v1/admin/jobs", "Background jobs", "cookie", "Platform operator"],
  ["post", "/v1/admin/jobs/{id}/retry", "Retry a failed job", "cookie", "Platform operator"],
  ["get", "/v1/admin/audit-logs", "Platform audit events", "cookie", "Platform operator"],
  ["get", "/v1/admin/security", "Security events and active support grants", "cookie", "Platform operator"],
  ["get", "/v1/admin/costs", "AI usage and cost per customer (period=YYYY-MM)", "cookie", "Platform operator"],
  ["get", "/v1/admin/revenue", "Revenue from received Stripe invoices", "cookie", "Platform operator"],
  ["get", "/v1/admin/feature-flags", "Feature flags", "cookie", "Platform operator"],
  ["put", "/v1/admin/feature-flags/{key}", "Set a feature flag", "cookie", "Platform operator", z.object({ enabled: z.boolean(), description: z.string().optional(), orgOverrides: z.record(z.boolean()).optional() })],
];

const SECURITY: Record<Auth, Record<string, string[]>[]> = {
  none: [],
  cookie: [{ session: [] }],
  secretKey: [{ secretKey: [] }],
  sessionToken: [{ agentSession: [] }],
  cookieOrSecretKey: [{ session: [] }, { secretKey: [] }],
};

/** Fastify route url → OpenAPI path template: `/x/:id` and `/x/:op(a|b)` become `/x/{id}` and `/x/{op}`. */
export const toOpenApiPath = (url: string) => url.replace(/:(\w+)(\([^)]*\))?/g, "{$1}");

export function openApiDocument(config: Config) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const [method, p, summary, auth, tag, body] of OPS) {
    paths[p] ??= {};
    const params = [...p.matchAll(/\{(\w+)\}/g)].map((m) => ({ name: m[1], in: "path", required: true, schema: { type: "string" } }));
    paths[p]![method] = {
      summary,
      tags: [tag],
      security: SECURITY[auth],
      ...(params.length ? { parameters: params } : {}),
      ...(body ? { requestBody: { required: true, content: { "application/json": { schema: json(body) } } } } : {}),
      responses: {
        "200": { description: "OK" },
        "4XX": { description: "Error", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
      },
    };
  }
  return {
    openapi: "3.1.0",
    info: { title: `${brand.name} API`, version: "1.0.0", description: "AI onboarding, training and in-app assistance. All endpoints are versioned under /v1." },
    servers: [{ url: config.publicApiUrl }],
    tags: [...new Set(OPS.map((o) => o[4]))].map((name) => ({ name })),
    paths,
    components: {
      securitySchemes: {
        session: { type: "apiKey", in: "cookie", name: "sid", description: "Developer portal session" },
        secretKey: { type: "http", scheme: "bearer", description: "Environment secret key (sk_test_… / sk_live_…). Server-side only." },
        agentSession: { type: "http", scheme: "bearer", description: "Short-lived end-user session token (ast_…) issued via POST /v1/agent/sessions" },
      },
      schemas: {
        Error: { type: "object", properties: { error: { type: "object", properties: { code: { type: "string" }, message: { type: "string" }, details: {} }, required: ["code", "message"] } } },
      },
    },
  };
}
