import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Skeleton } from "./kit/skeleton";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./kit/table";

export type DataTableColumn = {
  label: ReactNode;
  className?: string;
  numeric?: boolean;
};

export function DataTable({
  columns,
  children,
  loading = false,
  loadingRows = 5,
  empty,
  caption,
  className,
  minWidth,
  footer,
}: {
  columns: DataTableColumn[];
  children?: ReactNode;
  loading?: boolean;
  loadingRows?: number;
  empty?: ReactNode;
  caption?: string;
  className?: string;
  minWidth?: string;
  footer?: ReactNode;
}) {
  const colCount = columns.length;

  return (
    <div className={cn("overflow-hidden rounded-xl border border-border bg-card", className)}>
      <Table style={minWidth ? { minWidth } : undefined}>
        {caption && <TableCaption className="sr-only">{caption}</TableCaption>}
        <TableHeader>
          <TableRow className="border-border hover:bg-transparent">
            {columns.map((column, index) => (
              <TableHead
                key={`col-${index}`}
                scope="col"
                className={cn(
                  "sticky top-0 z-10 h-10 bg-card px-4 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase",
                  column.numeric && "text-right",
                  column.className,
                )}
              >
                {column.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            Array.from({ length: loadingRows }).map((_, rowIndex) => (
              <TableRow key={`row-${rowIndex}`} className="h-12 border-border">
                {columns.map((_, cellIndex) => (
                  <TableCell key={`cell-${cellIndex}`} className="px-4 py-3">
                    <Skeleton className="h-4 w-full max-w-32" />
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : colCount === 0 || (children == null && empty) ? (
            <TableRow className="border-0 hover:bg-transparent">
              <TableCell colSpan={Math.max(colCount, 1)} className="p-0">
                {empty}
              </TableCell>
            </TableRow>
          ) : (
            children
          )}
        </TableBody>
        {footer}
      </Table>
    </div>
  );
}

export function DataTableRow({
  children,
  className,
  expanded,
  colSpan,
  onClick,
}: {
  children: ReactNode;
  className?: string;
  expanded?: ReactNode;
  colSpan: number;
  onClick?: () => void;
}) {
  return (
    <Fragment>
      <TableRow
        className={cn("h-12 border-border transition-colors hover:bg-muted/60", className)}
        onClick={onClick}
      >
        {children}
      </TableRow>
      {expanded && (
        <TableRow className="border-border bg-muted/30 hover:bg-muted/30">
          <TableCell colSpan={colSpan} className="p-0">
            {expanded}
          </TableCell>
        </TableRow>
      )}
    </Fragment>
  );
}

export function DataTableCell({
  children,
  className,
  numeric,
  ...props
}: React.ComponentProps<"td"> & { numeric?: boolean }) {
  return (
    <TableCell
      className={cn(
        "px-4 py-3 text-foreground/90",
        numeric && "text-right tabular-nums",
        className,
      )}
      {...props}
    >
      {children}
    </TableCell>
  );
}

export function DataTableHeadCell({
  children,
  className,
  numeric,
  ...props
}: React.ComponentProps<"th"> & { numeric?: boolean }) {
  return (
    <TableHead
      scope="col"
      className={cn(
        "sticky top-0 z-10 h-10 bg-card px-4 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase",
        numeric && "text-right",
        className,
      )}
      {...props}
    >
      {children}
    </TableHead>
  );
}

export function DataTableSkeleton({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card p-4">
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, rowIndex) => (
          <div
            key={`row-${rowIndex}`}
            className="grid gap-4"
            style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}
          >
            {Array.from({ length: columns }).map((__, cellIndex) => (
              <Skeleton key={`cell-${cellIndex}`} className="h-4 w-full" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
