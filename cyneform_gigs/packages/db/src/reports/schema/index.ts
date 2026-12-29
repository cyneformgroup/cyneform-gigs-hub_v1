import { sql } from "drizzle-orm";
import {
  char,
  datetime,
  index,
  int,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { newId } from "../../columns";

export const weeklyReports = mysqlTable(
  "weekly_reports",
  {
    id: char("id", { length: 36 }).primaryKey().$defaultFn(newId),
    userId: char("user_id", { length: 36 }).notNull(),
    weekStart: varchar("week_start", { length: 10 }).notNull(),
    challenges: text("challenges").notNull(),
    recommendations: text("recommendations").notNull(),
    feedback: text("feedback").notNull(),
    setbacks: text("setbacks").notNull(),
    nextWeekCalls: text("next_week_calls").notNull(),
    snapshot: text("snapshot").notNull(),
    onTime: int("on_time").notNull().default(0),
    submittedAt: datetime("submitted_at", { fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [uniqueIndex("weekly_report_uq").on(t.userId, t.weekStart)],
);

export const weeklyReportEditRequests = mysqlTable(
  "weekly_report_edit_requests",
  {
    id: char("id", { length: 36 }).primaryKey().$defaultFn(newId),
    reportId: char("report_id", { length: 36 }).notNull(),
    userId: char("user_id", { length: 36 }).notNull(),
    reason: text("reason").notNull(),
    status: varchar("status", { length: 16 }).notNull().default("pending"),
    reviewerId: char("reviewer_id", { length: 36 }),
    response: text("response"),
    requestedAt: datetime("requested_at", { fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),
    reviewedAt: datetime("reviewed_at", { fsp: 3 }),
    consumedAt: datetime("consumed_at", { fsp: 3 }),
  },
  (t) => [
    index("weekly_report_edit_status_idx").on(t.status, t.requestedAt),
    index("weekly_report_edit_user_idx").on(t.userId, t.reportId),
  ],
);
