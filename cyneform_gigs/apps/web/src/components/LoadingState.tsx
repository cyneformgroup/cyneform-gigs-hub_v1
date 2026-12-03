import { Skeleton } from "./kit/skeleton";

export function LoadingState({ rows = 5, className }: { rows?: number; className?: string }) {
  return (
    <div className={className}>
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, index) => (
          <div key={`col-${index}`} className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-40 max-w-full" />
                <Skeleton className="h-3 w-64 max-w-full" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
