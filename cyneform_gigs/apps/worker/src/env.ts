import "@cyneform/db/env";
import { z } from "zod";

const blank = (v: string | undefined) => (v ? v : undefined);

export const env = z
  .object({
    REDIS_URL: z.string().default("redis://localhost:6379"),
    SMTP_HOST: z.string().optional().transform(blank),
    SMTP_PORT: z.coerce.number().default(587),
    SMTP_SECURE: z
      .enum(["true", "false"])
      .default("false")
      .transform((v) => v === "true"),
    SMTP_USER: z.string().optional().transform(blank),
    SMTP_PASS: z.string().optional().transform(blank),
    MAIL_FROM: z.string().default("CyneForm Group <no-reply@localhost>"),
    BOT_USER_AGENT: z.string().default("CyneFormBot/1.0"),
    HUNT_CONTACT_URL: z.string().optional().transform(blank),
    HUNT_CONTACT_EMAIL: z.string().optional().transform(blank),
    HUNT_IMAP_HOST: z.string().optional().transform(blank),
    HUNT_IMAP_PORT: z.coerce.number().default(993),
    HUNT_IMAP_USER: z.string().optional().transform(blank),
    HUNT_IMAP_PASS: z.string().optional().transform(blank),
    HUNT_IMAP_FOLDER: z.string().default("INBOX"),
    HUNT_IMAP_PROCESSED_FOLDER: z.string().default("Processed"),
    HUNT_SECRET_RELIEFWEB_APPNAME: z.string().optional().transform(blank),
    HUNT_SECRET_HIMALAYAS_KEY: z.string().optional().transform(blank),
  })
  .parse(process.env);
