export const BLOCKED_HUNT_HOSTS = [
  "reddit.com",
  "upwork.com",
  "linkedin.com",
  "facebook.com",
  "instagram.com",
  "x.com",
  "twitter.com",
  "fiverr.com",
] as const;

export function blockedHuntHost(input: string): string | null {
  let hostname: string;
  try {
    hostname = new URL(input).hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return null;
  }
  return (
    BLOCKED_HUNT_HOSTS.find((host) => hostname === host || hostname.endsWith(`.${host}`)) ?? null
  );
}

export function assertHuntSourceAllowed(urls: string[], connector: string) {
  if (connector === "email" || connector === "manual") return;
  for (const url of urls) {
    const blocked = blockedHuntHost(url);
    if (blocked) throw new Error(`Use email alerts or Quick Add for this site (${blocked})`);
  }
}
