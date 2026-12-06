import type { NotificationPage } from "@cyneform/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { api } from "../lib/api";
import { Button } from "./kit/button";
import { Popover, PopoverContent, PopoverTrigger } from "./kit/popover";

const when = new Intl.DateTimeFormat("en-KE", {
  timeZone: "Africa/Nairobi",
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["notifications"] });

  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api<NotificationPage>("/notifications"),
    refetchInterval: 5_000,
  });
  const read = useMutation({
    mutationFn: (id: string) => api<void>(`/notifications/${id}/read`, { method: "POST" }),
    onSuccess: refresh,
  });
  const readAll = useMutation({
    mutationFn: () => api<void>("/notifications/read-all", { method: "POST" }),
    onSuccess: refresh,
  });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Notifications"
          className="relative text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <Bell className="size-[18px] cursor-pointer" aria-hidden="true" />
          {!!data?.unread && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-hot px-1 text-[10px] font-semibold text-background tabular-nums">
              {data.unread > 9 ? "9+" : data.unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="flex w-[min(22rem,calc(100vw_-_1.5rem))] max-w-[calc(100vw_-_1.5rem)] flex-col gap-0 overflow-hidden bg-popover p-0"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
          <span className="text-sm font-semibold text-foreground">Notifications</span>
          {!!data?.unread && (
            <button
              type="button"
              className="text-xs font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              onClick={() => readAll.mutate()}
            >
              Mark all read
            </button>
          )}
        </div>
        <ul className="min-h-0 max-h-[min(28rem,calc(100dvh_-_9rem))] w-full divide-y divide-border overflow-y-auto overscroll-contain touch-pan-y [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {data?.items.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                className={`block min-h-11 w-full cursor-pointer px-4 py-3 text-left text-sm transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none ${n.readAt ? "text-muted-foreground" : "font-medium text-foreground"}`}
                onClick={() => {
                  if (!n.readAt) read.mutate(n.id);
                  setOpen(false);
                  if (n.link) navigate(n.link);
                }}
              >
                <span className="flex items-start gap-2">
                  {!n.readAt && (
                    <span
                      className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary"
                      aria-hidden="true"
                    />
                  )}
                  <span className="min-w-0 flex-1 break-words">
                    <span className="block">{n.title}</span>
                    {n.body && (
                      <span className="block break-words text-xs font-normal text-muted-foreground">
                        {n.body}
                      </span>
                    )}
                    <span className="block text-xs font-normal text-muted-foreground/80">
                      {when.format(new Date(n.createdAt))} EAT
                    </span>
                  </span>
                </span>
              </button>
            </li>
          ))}
          {data?.items.length === 0 && (
            <li className="px-4 py-6 text-center text-sm text-muted-foreground">Nothing yet.</li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
