import { and, db, eq, harvestRuns, isNull, leadSources, newId } from "@cyneform/db";
import { type EmailConfig, EmailConfigSchema, parseAlertEmail } from "@cyneform/scraper";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { env } from "../env";
import { runOpportunitySource } from "./opportunity-run";

type EmailSource = typeof leadSources.$inferSelect & { connectorConfig: Record<string, unknown> };
function sourceMatches(source: EmailSource, from: string, subject: string): boolean {
  let config: EmailConfig;
  try {
    config = EmailConfigSchema.parse(source.connectorConfig);
  } catch {
    return false;
  }
  const sender = from.toLowerCase();
  return (
    config.fromMatch.some((pattern) => sender.includes(pattern.toLowerCase())) &&
    (!config.subjectMatch || subject.toLowerCase().includes(config.subjectMatch.toLowerCase()))
  );
}

export async function ingestEmail() {
  if (!env.HUNT_IMAP_HOST || !env.HUNT_IMAP_USER || !env.HUNT_IMAP_PASS) {
    console.info(
      "[ingest-email] disabled: configure HUNT_IMAP_HOST, HUNT_IMAP_USER, and HUNT_IMAP_PASS",
    );
    return;
  }
  const client = new ImapFlow({
    host: env.HUNT_IMAP_HOST,
    port: env.HUNT_IMAP_PORT,
    secure: true,
    auth: { user: env.HUNT_IMAP_USER, pass: env.HUNT_IMAP_PASS },
    logger: false,
  });
  let unmatched = 0;
  let processed = 0;
  try {
    await client.connect();
    const lock = await client.getMailboxLock(env.HUNT_IMAP_FOLDER);
    try {
      const sources = await db
        .select()
        .from(leadSources)
        .where(
          and(
            eq(leadSources.connector, "email"),
            eq(leadSources.enabled, true),
            isNull(leadSources.deletedAt),
          ),
        );
      const uids = await client.search({ seen: false });
      if (!Array.isArray(uids)) return;
      for await (const message of client.fetch(uids, { uid: true, source: true }, { uid: true })) {
        if (!message.source) continue;
        const parsed = await simpleParser(message.source);
        const from = parsed.from?.value.map((x) => x.address ?? "").join(",") ?? "";
        const subject = parsed.subject ?? "";
        const source = sources.find((candidate) =>
          sourceMatches(candidate as EmailSource, from, subject),
        );
        if (!source) {
          unmatched++;
          continue;
        }
        const config = EmailConfigSchema.parse(source.connectorConfig);
        const items = parseAlertEmail({
          html: typeof parsed.html === "string" ? parsed.html : undefined,
          text: parsed.text,
          parser: config.parser,
          receivedAt: parsed.date ?? new Date(),
        });
        const runId = newId();
        await db.insert(harvestRuns).values({
          id: runId,
          sourceId: source.id,
          trigger: "email",
          startedBy: null,
          status: "running",
        });
        await runOpportunitySource(source, runId, items);
        await client.messageFlagsAdd(message.uid, ["\\Seen"], { uid: true });
        await client.messageMove(message.uid, env.HUNT_IMAP_PROCESSED_FOLDER, { uid: true });
        processed++;
      }
    } finally {
      lock.release();
    }
  } catch (error) {
    console.error(`[ingest-email] mailbox poll failed: ${(error as Error).message}`);
    throw error;
  } finally {
    await client.logout().catch(() => undefined);
  }
  console.info(`[ingest-email] processed=${processed} unmatched_unread=${unmatched}`);
}
