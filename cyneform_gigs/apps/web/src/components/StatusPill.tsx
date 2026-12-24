import {
  Archive,
  Ban,
  CalendarCheck,
  CalendarOff,
  CheckCircle2,
  Circle,
  CircleDot,
  Clock3,
  Flame,
  HelpCircle,
  Lock,
  type LucideIcon,
  PauseCircle,
  Send,
  Snowflake,
  Sparkles,
  Trophy,
  UserCheck,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Tone = "info" | "warning" | "violet" | "success" | "destructive" | "hot" | "muted" | "primary";

const toneStyles: Record<Tone, string> = {
  info: "bg-info/15 text-info ring-info/25",
  warning: "bg-warning/15 text-warning ring-warning/25",
  violet: "bg-violet/15 text-violet ring-violet/25",
  success: "bg-success/15 text-success ring-success/25",
  destructive: "bg-destructive/15 text-destructive ring-destructive/25",
  hot: "bg-hot/15 text-hot ring-hot/25",
  muted: "bg-muted text-muted-foreground ring-border",
  primary: "bg-primary/15 text-primary ring-primary/25",
};

type Entry = { label: string; tone: Tone; icon: LucideIcon };

const statuses: Record<string, Entry> = {
  active: { label: "Active", tone: "success", icon: CheckCircle2 },
  frozen: { label: "Frozen", tone: "info", icon: Snowflake },
  on_leave: { label: "On leave", tone: "warning", icon: CalendarOff },
  deactivated: { label: "Deactivated", tone: "destructive", icon: Ban },
  pending: { label: "Pending", tone: "warning", icon: Clock3 },
  pending_review: { label: "Pending review", tone: "warning", icon: Clock3 },
  pending_verification: {
    label: "Pending verification",
    tone: "warning",
    icon: Clock3,
  },
  new: { label: "New", tone: "info", icon: Sparkles },
  claimed: { label: "Claimed", tone: "warning", icon: UserCheck },
  outreach_sent: { label: "Outreach sent", tone: "violet", icon: Send },
  awaiting_response: { label: "Awaiting response", tone: "info", icon: Clock3 },
  meeting_booked: {
    label: "Meeting booked",
    tone: "success",
    icon: CalendarCheck,
  },
  alignment_call_booked: {
    label: "Alignment call booked",
    tone: "success",
    icon: CalendarCheck,
  },
  won: { label: "Won", tone: "success", icon: Trophy },
  lost: { label: "Lost", tone: "destructive", icon: XCircle },
  rejected: { label: "Rejected", tone: "destructive", icon: XCircle },
  archived: { label: "Archived", tone: "muted", icon: Archive },
  approved: { label: "Approved", tone: "success", icon: CheckCircle2 },
  authorized: { label: "Authorized", tone: "success", icon: CheckCircle2 },
  declined: { label: "Declined", tone: "destructive", icon: XCircle },
  deferred: { label: "Deferred", tone: "warning", icon: Clock3 },
  liquidated: { label: "Liquidated", tone: "violet", icon: CircleDot },
  paid: { label: "Paid", tone: "success", icon: CheckCircle2 },
  paid_out: { label: "Paid out", tone: "success", icon: CheckCircle2 },
  used: { label: "Used", tone: "violet", icon: CircleDot },
  expired: { label: "Expired", tone: "muted", icon: Clock3 },
  expiring: { label: "Expiring", tone: "warning", icon: Clock3 },
  voided: { label: "Voided", tone: "destructive", icon: XCircle },
  reset: { label: "Reset", tone: "muted", icon: Circle },
  forfeited: { label: "Forfeited", tone: "destructive", icon: XCircle },
  completed: { label: "Completed", tone: "success", icon: CheckCircle2 },
  in_progress: { label: "In progress", tone: "info", icon: Clock3 },
  open: { label: "Open", tone: "info", icon: CircleDot },
  overdue: { label: "Overdue", tone: "hot", icon: Flame },
  healthy: { label: "Healthy", tone: "success", icon: CheckCircle2 },
  degraded: { label: "Degraded", tone: "warning", icon: PauseCircle },
  failed: { label: "Failed", tone: "destructive", icon: XCircle },
  blocked: { label: "Blocked", tone: "hot", icon: Lock },
  unknown: { label: "Unknown", tone: "muted", icon: HelpCircle },
  running: { label: "Running", tone: "info", icon: Clock3 },
  success: { label: "Success", tone: "success", icon: CheckCircle2 },
  partial: { label: "Partial", tone: "warning", icon: CircleDot },
  cancelled: { label: "Cancelled", tone: "muted", icon: XCircle },
  fully_paid: { label: "Fully paid", tone: "success", icon: CheckCircle2 },
  not_paid: { label: "Not paid", tone: "warning", icon: Clock3 },
  missing: { label: "Missing", tone: "destructive", icon: XCircle },
  late: { label: "Late", tone: "warning", icon: Clock3 },
  on_time: { label: "On time", tone: "success", icon: CheckCircle2 },
  "1st_pitch_sent": { label: "1st pitch sent", tone: "info", icon: Send },
  responded: { label: "Responded", tone: "violet", icon: CircleDot },
  followup_1: { label: "Follow-up 1", tone: "info", icon: Clock3 },
  followup_2: { label: "Follow-up 2", tone: "warning", icon: Clock3 },
  followup_3: { label: "Follow-up 3", tone: "warning", icon: Clock3 },
};

export function StatusPill({
  value,
  label,
  className,
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const entry = statuses[value];
  const tone = entry?.tone ?? "muted";
  const Icon = entry?.icon ?? Circle;
  const text =
    label ?? entry?.label ?? value.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());

  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1.5 rounded-full px-2 text-xs font-medium ring-1",
        toneStyles[tone],
        className,
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {text}
    </span>
  );
}
