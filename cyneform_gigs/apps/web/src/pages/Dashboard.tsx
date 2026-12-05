import type { Dashboard as Data } from "@cyneform/types";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarDays,
  CircleAlert,
  Coins,
  HandCoins,
  Info,
  Send,
  Snowflake,
  Sparkles,
  TriangleAlert,
  Trophy,
  Users,
} from "lucide-react";
import { Link } from "react-router";
import { Bar, CartesianGrid, BarChart as RechartsBarChart, XAxis } from "recharts";
import { UserAvatar } from "../components/Avatar";
import { ErrorState } from "../components/ErrorState";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "../components/kit/chart";
import { LoadingState } from "../components/LoadingState";
import { PageHeader } from "../components/PageHeader";
import { StatTile } from "../components/StatTile";
import { Card } from "../components/ui";
import { api } from "../lib/api";

const k = (n: number) => `${n.toLocaleString("en-KE", { maximumFractionDigits: 0 })}`;

const alertStyles = {
  urgent: {
    className: "border-hot/30 bg-hot/10 text-foreground",
    icon: TriangleAlert,
  },
  warn: {
    className: "border-warning/30 bg-warning/10 text-foreground",
    icon: CircleAlert,
  },
  info: {
    className: "border-info/30 bg-info/10 text-foreground",
    icon: Info,
  },
} as const;

const tiles = [
  { label: "Active BDPs", icon: Users, getValue: (data: Data["tiles"]) => k(data.activeBdps) },
  {
    label: "Frozen BDPs",
    icon: Snowflake,
    getValue: (data: Data["tiles"]) => k(data.frozenBdps),
  },
  {
    label: "New leads today",
    icon: Sparkles,
    getValue: (data: Data["tiles"]) => k(data.newLeadsToday),
  },
  {
    label: "Outreach, 7 days",
    icon: Send,
    getValue: (data: Data["tiles"]) => k(data.outreachWeek),
  },
  {
    label: "Deals this month",
    icon: Trophy,
    getValue: (data: Data["tiles"]) => k(data.dealsMonth),
  },
  {
    label: "Revenue this month",
    icon: HandCoins,
    getValue: (data: Data["tiles"]) => `${k(data.revenueMonth)} KES`,
  },
  {
    label: "Commission pending",
    icon: Coins,
    getValue: (data: Data["tiles"]) => `${k(data.commissionPending)} KES`,
  },
  {
    label: "Points, 7 days",
    icon: CalendarDays,
    getValue: (data: Data["tiles"]) => k(data.pointsWeek),
  },
] as const;

function ActivityChart({
  label,
  data,
  color,
}: {
  label: string;
  data: { day: string; value: number }[];
  color: string;
}) {
  const config: ChartConfig = { value: { label, color } };

  return (
    <figure>
      <figcaption className="mb-3 text-sm font-semibold text-foreground">{label}</figcaption>
      <ChartContainer
        config={config}
        className="h-[220px] w-full aspect-auto"
        role="img"
        aria-label={`${label} chart`}
      >
        <RechartsBarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey="day"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={24}
            tickFormatter={(day: string) => day.slice(5)}
          />
          <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
          <Bar dataKey="value" fill="var(--color-value)" radius={[4, 4, 0, 0]} />
        </RechartsBarChart>
      </ChartContainer>
      <div className="mt-2 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <span className="size-2 rounded-sm" style={{ backgroundColor: color }} aria-hidden="true" />
        {label}
      </div>
    </figure>
  );
}

export function Dashboard() {
  const q = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api<Data>("/dashboard"),
    refetchInterval: 60_000,
  });

  if (q.isLoading) return <LoadingState rows={4} />;
  if (q.isError) {
    return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  }
  const d = q.data;
  if (!d) return null;

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="A live overview of your team’s performance." />
      <div className="grid min-w-0 grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        {tiles.map(({ label, icon, getValue }) => (
          <StatTile
            key={label}
            icon={icon}
            value={getValue(d.tiles)}
            label={label}
            className="p-3 sm:p-5"
          />
        ))}
      </div>

      {d.alerts.length > 0 && (
        <section className="space-y-2" aria-label="Important alerts">
          {d.alerts.map((alert) => {
            const style = alertStyles[alert.level];
            const Icon = style.icon;
            return (
              <Link
                key={`${alert.link}-${alert.text}`}
                to={alert.link}
                className={`flex min-h-11 items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring ${style.className}`}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="flex-1">{alert.text}</span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            );
          })}
        </section>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <ActivityChart
            label="Outreach per day (30 days)"
            data={d.series.map((point) => ({ day: point.day, value: point.outreach }))}
            color="var(--chart-1)"
          />
        </Card>
        <Card>
          <ActivityChart
            label="Revenue closed per day, KES (30 days)"
            data={d.series.map((point) => ({ day: point.day, value: point.revenue }))}
            color="var(--chart-2)"
          />
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <h2 className="font-semibold text-foreground">Top performers, 30 days</h2>
          <ol className="mt-3 space-y-3">
            {d.top.map((performer, index) => (
              <li
                key={performer.name}
                className="flex min-w-0 flex-wrap items-center gap-3 text-sm"
              >
                <span className="w-5 text-right text-xs tabular-nums text-muted-foreground">
                  {index + 1}
                </span>
                <UserAvatar name={performer.name} size="sm" />
                <span className="min-w-0 flex-1 truncate font-medium">{performer.name}</span>
                <span className="w-full pl-8 text-left text-xs tabular-nums text-muted-foreground sm:ml-auto sm:w-auto sm:pl-0 sm:text-right">
                  {k(performer.revenue)} KES · {k(performer.points)} pts
                </span>
              </li>
            ))}
            {d.top.length === 0 && (
              <li className="text-sm text-muted-foreground">No closed deals yet.</li>
            )}
          </ol>
        </Card>
        <Card>
          <h2 className="font-semibold text-foreground">Recent activity</h2>
          <ol className="mt-3 space-y-3 border-l border-border pl-4">
            {d.feed.map((event) => (
              <li key={`${event.at}${event.action}`} className="relative text-xs">
                <span
                  className="absolute top-1 -left-[21px] size-2 rounded-full bg-primary ring-4 ring-card"
                  aria-hidden="true"
                />
                <time className="tabular-nums text-muted-foreground" dateTime={event.at}>
                  {new Date(event.at).toLocaleString("en-KE", {
                    timeZone: "Africa/Nairobi",
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </time>
                <p className="mt-0.5 text-foreground/90">
                  {event.actor ?? "System"} · {event.action}
                </p>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}
