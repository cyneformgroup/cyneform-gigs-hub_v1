import { Search } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Input } from "./kit/input";

export type FilterChip = {
  label: string;
  active: boolean;
  onClick: () => void;
};

export function FilterBar({
  search,
  onSearchChange,
  placeholder = "Search",
  chips = [],
  countLabel,
  children,
  className,
  searchLabel,
}: {
  search?: string;
  onSearchChange?: (value: string) => void;
  placeholder?: string;
  chips?: FilterChip[];
  countLabel?: string;
  children?: ReactNode;
  className?: string;
  searchLabel?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between",
        className,
      )}
    >
      <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        {onSearchChange && (
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={search ?? ""}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder={placeholder}
              aria-label={searchLabel ?? placeholder}
              className="h-9 rounded-lg border-input bg-muted/40 pl-9"
            />
          </div>
        )}
        {chips.map((chip) => (
          <button
            key={chip.label}
            type="button"
            onClick={chip.onClick}
            aria-pressed={chip.active}
            className={cn(
              "inline-flex h-9 items-center rounded-full border px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              chip.active
                ? "border-transparent bg-accent text-accent-foreground"
                : "border-border bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {chip.label}
          </button>
        ))}
        {children}
      </div>
      {countLabel && (
        <p className="shrink-0 text-sm text-muted-foreground tabular-nums">{countLabel}</p>
      )}
    </div>
  );
}
