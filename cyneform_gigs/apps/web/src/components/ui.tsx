import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button as KitButton } from "./kit/button";

type LegacyVariant =
  | "primary"
  | "secondary"
  | "danger"
  | "default"
  | "outline"
  | "ghost"
  | "destructive";

const variantMap: Record<
  LegacyVariant,
  "default" | "outline" | "destructive" | "ghost" | "secondary"
> = {
  primary: "default",
  default: "default",
  secondary: "outline",
  danger: "destructive",
  destructive: "destructive",
  outline: "outline",
  ghost: "ghost",
};

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: React.ComponentProps<"button"> & { variant?: LegacyVariant }) {
  return (
    <KitButton
      type={type}
      variant={variantMap[variant]}
      className={cn("h-9 rounded-lg px-4 font-medium", className)}
      {...props}
    />
  );
}

const inputStyles =
  "h-9 w-full rounded-lg border border-input bg-muted/40 px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";

interface FieldBase {
  label: string;
  error?: string;
  hint?: string;
}

export function Field({
  label,
  error,
  hint,
  className,
  ...input
}: React.ComponentProps<"input"> & FieldBase) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-foreground/90">{label}</span>
      <input
        {...input}
        className={cn(
          inputStyles,
          error && "border-destructive ring-1 ring-destructive/40",
          className,
        )}
      />
      {hint && !error && <span className="block text-xs text-muted-foreground">{hint}</span>}
      {error && (
        <span role="alert" className="block text-xs text-destructive">
          {error}
        </span>
      )}
    </label>
  );
}

export function SelectField({
  label,
  error,
  hint,
  children,
  className,
  ...select
}: React.ComponentProps<"select"> & FieldBase) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-foreground/90">{label}</span>
      <select
        {...select}
        className={cn(
          inputStyles,
          error && "border-destructive ring-1 ring-destructive/40",
          className,
        )}
      >
        {children}
      </select>
      {hint && !error && <span className="block text-xs text-muted-foreground">{hint}</span>}
      {error && (
        <span role="alert" className="block text-xs text-destructive">
          {error}
        </span>
      )}
    </label>
  );
}

export function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cn("rounded-xl border border-border bg-card p-5 text-card-foreground", className)}
    />
  );
}

const alertStyles = {
  error: "border-destructive/30 bg-destructive/10 text-destructive",
  success: "border-success/30 bg-success/10 text-success",
  info: "border-info/30 bg-info/10 text-info",
} as const;

export function Alert({
  tone = "info",
  children,
  className,
}: {
  tone?: keyof typeof alertStyles;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("rounded-lg border px-3 py-2 text-sm", alertStyles[tone], className)}
    >
      {children}
    </div>
  );
}

export function Badge({ value, className }: { value: string; className?: string }) {
  const label = value.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full border border-border bg-muted px-2 text-xs font-medium text-foreground/90",
        className,
      )}
    >
      {label}
    </span>
  );
}

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary/15 text-base font-bold text-primary ring-1 ring-primary/25">
            C
          </div>
          <p className="text-lg font-semibold tracking-tight text-foreground">CyneForm Leads</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5 text-card-foreground shadow-sm">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
          <div className="mt-5 space-y-4">{children}</div>
        </div>
      </div>
    </main>
  );
}

export { PageHeader } from "./PageHeader";
