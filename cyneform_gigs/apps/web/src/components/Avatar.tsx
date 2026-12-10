import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback } from "./kit/avatar";

function initials(name: string | null | undefined) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function UserAvatar({
  name,
  className,
  size = "default",
}: {
  name: string | null | undefined;
  className?: string;
  size?: "default" | "sm" | "lg";
}) {
  return (
    <Avatar className={cn(size === "sm" && "size-6", size === "lg" && "size-10", className)}>
      <AvatarFallback className="bg-primary/15 text-xs font-semibold text-primary">
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
