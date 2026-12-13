import { type ConnectorContext, createHuntFetch } from "@cyneform/scraper";
import { env } from "./env";

let client: ReturnType<typeof createHuntFetch> | undefined;

export const huntFetch: ConnectorContext["fetch"] = (url, options) => {
  if (!env.HUNT_CONTACT_URL || !env.HUNT_CONTACT_EMAIL) {
    throw new Error(
      "Hunting requests require HUNT_CONTACT_URL and HUNT_CONTACT_EMAIL; mail processing can run without them.",
    );
  }
  client ??= createHuntFetch({
    contactUrl: env.HUNT_CONTACT_URL,
    contactEmail: env.HUNT_CONTACT_EMAIL,
  });
  return client(url, options);
};
