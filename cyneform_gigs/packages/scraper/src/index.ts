export { ADAPTER_NAMES } from "./adapters";
export { assertHuntSourceAllowed, blockedHuntHost } from "./compliance";
export { ApiConfigSchema, apiConnector } from "./connectors/api";
export type { EmailConfig } from "./connectors/email";
export { EmailConfigSchema, parseAlertEmail } from "./connectors/email";
export { FeedConfigSchema, feedConnector, parseFeedXml } from "./connectors/feed";
export { mapOcdsRelease, OcdsConfigSchema, ocdsConnector } from "./connectors/ocds";
export type { Connector, ConnectorContext, ConnectorResult } from "./connectors/types";
export { detectClosingDate, WatchConfigSchema, watchConnector } from "./connectors/watch";
export { createHuntFetch } from "./hunt-http";
export * from "./normalize";
export {
  classifyStale,
  inferEligibility,
  normalizeOpportunity,
  opportunityFingerprint,
  parseOpportunityBudget,
  parseOpportunityDate,
  priorityScore,
  RuleClassifier,
} from "./pipeline";
export { DEFAULT_SERVICE_TERMS } from "./pipeline/terms";
export { runSource } from "./run";
export type {
  CrawlError,
  Eligibility,
  Found,
  LeadKind,
  NormalizedOpportunity,
  RawOpportunity,
  RemoteValue,
  ServiceTerm,
  SourceSpec,
  Tuning,
} from "./types";
