import "./instrument";
import { type MailJob, QUEUES, redisOptions, type ScrapeJob } from "@cyneform/queue";
import { Worker } from "bullmq";
import { registerSchedules, runCron } from "./cron";
import { env } from "./env";
import { huntFetch } from "./hunting";
import { processScrape } from "./jobs/scrape";
import { syncSources } from "./jobs/sync-sources";
import { sendMail } from "./mail";
import { attachSentry } from "./sentry";

const connection = redisOptions(env.REDIS_URL, "worker");
void huntFetch;

const mailWorker = new Worker<MailJob>(QUEUES.mail, sendMail, {
  connection,
  concurrency: 5,
});
const cronWorker = new Worker(QUEUES.cron, runCron, {
  connection,
  concurrency: 1,
});
const scrapeWorker = new Worker<ScrapeJob>(QUEUES.scrape, processScrape, {
  connection,
  concurrency: 2,
});

for (const worker of [mailWorker, cronWorker, scrapeWorker]) attachSentry(worker);

for (const w of [mailWorker, cronWorker, scrapeWorker]) {
  w.on("failed", (job, err) => console.error(`[${w.name}] job ${job?.id} failed: ${err.message}`));
  w.on("error", (err) => console.error(`[${w.name}] worker error: ${err.message}`));
}

await registerSchedules();
console.log("Worker ready: mail + cron");

await syncSources();

const stop = async () => {
  await Promise.all([mailWorker.close(), cronWorker.close(), scrapeWorker.close()]);
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
