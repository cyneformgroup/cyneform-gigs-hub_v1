import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "default" | "hot" | "success";

const toneStyles: Record<Tone, string> = {
  default: "border-border bg-card",
  hot: "border-hot/40 bg-hot/5",
  success: "border-success/30 bg-success/5",
};

const chipStyles: Record<Tone, string> = {
  default: "bg-primary/10 text-primary ring-primary/20",
  hot: "bg-hot/10 text-hot ring-hot/25",
  success: "bg-success/10 text-success ring-success/25",
};

export function StatTile({
  icon: Icon,
  value,
  label,
  hint,
  tone = "default",
  className,
}: {
  icon: LucideIcon;
  value: ReactNode;
  label: string;
  hint?: string;
  tone?: Tone;
  className?: string;
}) {
  return (
    <div
      className={cn("flex items-start gap-4 rounded-xl border p-5", toneStyles[tone], className)}
    >
      <div
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-lg ring-1",
          chipStyles[tone],
        )}
      >
        <Icon className="size-[18px]" aria-hidden="true" />
      </div>
      <div className="min-w-0 space-y-0.5">
        <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
          {value}
        </p>
        <p className="text-sm text-muted-foreground">{label}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
}
