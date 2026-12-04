import {
  type Database,
  actionExecutions,
  agentSessions,
  analyticsEvents,
  applications,
  conversations,
  customerTenants,
  endUsers,
  eq,
  inArray,
  jobs,
  messages,
  onboardingProgress,
  organizations,
  trainingSessions,
} from "@ablavo/database";

/**
 * Deleting an application or a workspace must remove its end users' data. Foreign-key cascades cover
 * most tables; these have no foreign key back to the application or organization, so they are removed
 * explicitly in the same transaction. Audit, billing and usage records are deliberately kept.
 * Any new table without a cascading key belongs in this list (tests/integration/deletion.test.ts).
 */
const UNLINKED = [messages, conversations, agentSessions, actionExecutions, analyticsEvents, customerTenants] as const;

export async function deleteApplication(db: Database, appId: string) {
  await db.transaction(async (tx) => {
    for (const table of UNLINKED) await tx.delete(table).where(eq(table.appId, appId));
    await tx.delete(applications).where(eq(applications.id, appId));
  });
}

/** Everything held about one end user, without session token hashes. */
export async function exportEndUser(db: Database, user: typeof endUsers.$inferSelect) {
  const threads = await db.select().from(conversations).where(eq(conversations.endUserId, user.id));
  const ids = threads.map((c) => c.id);
  return {
    exportedAt: new Date().toISOString(),
    user,
    conversations: threads,
    messages: ids.length ? await db.select({ conversationId: messages.conversationId, role: messages.role, content: messages.content, feedback: messages.feedback, createdAt: messages.createdAt }).from(messages).where(inArray(messages.conversationId, ids)) : [],
    sessions: await db.select({ createdAt: agentSessions.createdAt, expiresAt: agentSessions.expiresAt, identity: agentSessions.identity, context: agentSessions.context }).from(agentSessions).where(eq(agentSessions.endUserId, user.id)),
    onboarding: await db.select().from(onboardingProgress).where(eq(onboardingProgress.endUserId, user.id)),
    training: await db.select().from(trainingSessions).where(eq(trainingSessions.endUserId, user.id)),
    actions: await db.select().from(actionExecutions).where(eq(actionExecutions.endUserId, user.id)),
    events: await db.select({ type: analyticsEvents.type, properties: analyticsEvents.properties, createdAt: analyticsEvents.createdAt }).from(analyticsEvents).where(eq(analyticsEvents.endUserId, user.id)),
  };
}

export async function deleteEndUser(db: Database, endUserId: string) {
  await db.transaction(async (tx) => {
    const ids = (await tx.select({ id: conversations.id }).from(conversations).where(eq(conversations.endUserId, endUserId))).map((c) => c.id);
    if (ids.length) await tx.delete(messages).where(inArray(messages.conversationId, ids));
    for (const table of [conversations, agentSessions, onboardingProgress, trainingSessions, actionExecutions, analyticsEvents] as const) {
      await tx.delete(table).where(eq(table.endUserId, endUserId));
    }
    await tx.delete(endUsers).where(eq(endUsers.id, endUserId));
  });
}

export async function deleteOrganization(db: Database, orgId: string) {
  await db.transaction(async (tx) => {
    for (const table of UNLINKED) await tx.delete(table).where(eq(table.orgId, orgId));
    await tx.delete(jobs).where(eq(jobs.orgId, orgId)); // queued payloads can contain customer data
    await tx.delete(organizations).where(eq(organizations.id, orgId)); // cascades to applications and below
  });
}
