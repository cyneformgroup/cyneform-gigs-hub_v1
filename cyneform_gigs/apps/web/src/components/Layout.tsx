import { useQuery } from "@tanstack/react-query";
import {
  BadgePercent,
  CalendarDays,
  CalendarOff,
  ChevronsUpDown,
  ClipboardList,
  Coins,
  ContactRound,
  Crosshair,
  Database,
  FileBarChart,
  FileSpreadsheet,
  FileText,
  Gem,
  GraduationCap,
  Handshake,
  LayoutDashboard,
  LogOut,
  type LucideIcon,
  Moon,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trophy,
  UserCircle,
  Users,
  Wallet,
  WalletCards,
} from "lucide-react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { closeSocket } from "../lib/realtime";
import { useTheme } from "../lib/theme";
import { useLiveNotifications } from "../lib/useLive";
import { UserAvatar } from "./Avatar";
import { ClaimBlock } from "./ClaimBlock";
import { EatClock } from "./EatClock";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./kit/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "./kit/sidebar";
import { NotificationBell } from "./NotificationBell";

const nav = [
  { to: "/dashboard", label: "Dashboard", end: true, any: ["dashboard.view"] },
  {
    to: "/reports",
    label: "Weekly report",
    end: true,
    any: ["reports.submit_own"],
  },
  { to: "/reports/admin", label: "Reports", any: ["reports.view_all"] },
  { to: "/privacy", label: "Privacy", any: ["privacy.self"] },
  { to: "/privacy/requests", label: "Data requests", any: ["privacy.manage"] },
  { to: "/users", label: "Users", end: false, any: ["users.view"] },
  {
    to: "/leave",
    label: "Leave",
    end: false,
    any: ["leave.request", "leave.view_all"],
  },
  { to: "/profile", label: "My profile", end: false, any: [] as string[] },
  { to: "/settings", label: "Settings", end: false, any: ["settings.manage"] },
  { to: "/sources", label: "Sources", any: ["sources.view"] },
  { to: "/gigs", label: "Gigs", any: ["gigs.view"] },
  { to: "/training", label: "Training", any: ["training.view"] },
  { to: "/calendar", label: "Calendar", any: ["calendar.view"] },
  { to: "/crm", label: "CRM", any: ["crm.view_own", "crm.view_all"] },
  { to: "/partners", label: "Partners", any: ["partners.view"] },
  { to: "/quotes", label: "Quotes", any: ["quotes.view"] },
  { to: "/quotes/settings", label: "Quote catalog", any: ["quotes.settings"] },
  {
    to: "/compensation",
    label: "My compensation",
    end: true,
    any: ["compensation.view_own"],
  },
  {
    to: "/compensation/admin",
    label: "Compensation admin",
    any: ["compensation.view_all"],
  },
  { to: "/rewards/bonus", label: "Performance bonus", any: ["bonus.view_all"] },
  { to: "/rewards/equity", label: "Phantom equity", any: ["equity.view_all"] },
  { to: "/points", label: "My points", end: true, any: ["points.view_own"] },
  { to: "/points/admin", label: "Points admin", any: ["points.view_all"] },
  { to: "/points/rules", label: "Points rules", any: ["rules.view"] },
];

const icons: Record<string, LucideIcon> = {
  "/dashboard": LayoutDashboard,
  "/reports": FileBarChart,
  "/reports/admin": FileText,
  "/privacy": ShieldCheck,
  "/privacy/requests": ClipboardList,
  "/users": Users,
  "/leave": CalendarOff,
  "/profile": UserCircle,
  "/settings": Settings,
  "/sources": Database,
  "/gigs": Crosshair,
  "/training": GraduationCap,
  "/calendar": CalendarDays,
  "/crm": ContactRound,
  "/partners": Handshake,
  "/quotes": FileSpreadsheet,
  "/quotes/settings": FileSpreadsheet,
  "/compensation": Wallet,
  "/compensation/admin": WalletCards,
  "/rewards/bonus": Trophy,
  "/rewards/equity": Gem,
  "/points": Coins,
  "/points/admin": BadgePercent,
  "/points/rules": SlidersHorizontal,
};

type GroupName = "Workspace" | "Management" | "Account" | "More";

const groupFor = (to: string): GroupName => {
  if (
    [
      "/dashboard",
      "/gigs",
      "/crm",
      "/partners",
      "/quotes",
      "/points",
      "/compensation",
      "/reports",
      "/training",
      "/calendar",
      "/leave",
    ].includes(to)
  ) {
    return "Workspace";
  }
  if (
    [
      "/users",
      "/sources",
      "/points/admin",
      "/points/rules",
      "/compensation/admin",
      "/rewards/bonus",
      "/rewards/equity",
      "/reports/admin",
      "/privacy/requests",
      "/settings",
    ].includes(to)
  ) {
    return "Management";
  }
  if (["/privacy", "/profile"].includes(to)) return "Account";
  return "More";
};

const groupOrder: GroupName[] = ["Workspace", "Management", "Account", "More"];

function matches(pathname: string, to: string, end?: boolean) {
  if (end) return pathname === to;
  return pathname === to || pathname.startsWith(`${to}/`);
}

export function Layout() {
  useLiveNotifications();
  const { user, can, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const teamSettings = useQuery({
    queryKey: ["settings", "team-mode"],
    queryFn: () => api<{ enabled: boolean }>("/settings/team-mode"),
    staleTime: 15_000,
  });
  const teamEnabled = teamSettings.data?.enabled === true;

  async function signOut() {
    await logout();
    closeSocket();
    navigate("/login", { replace: true });
  }

  const teamPaths = ["/leave", "/training", "/points", "/points/admin", "/points/rules"];
  const visible = nav.filter((item) => {
    if (!teamEnabled && teamPaths.includes(item.to)) return false;
    return item.any.length === 0 || item.any.some((p) => can(p));
  });
  const grouped = groupOrder
    .map((group) => ({
      group,
      items: visible.filter((item) => groupFor(item.to) === group),
    }))
    .filter((entry) => entry.items.length > 0);

  const current = visible
    .filter((item) => matches(pathname, item.to, item.end))
    .sort((a, b) => b.to.length - a.to.length)[0];

  return (
    <>
      <a
        href="#main"
        className="sr-only rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
      >
        Skip to content
      </a>
      <SidebarProvider>
        <Sidebar collapsible="icon">
          <SidebarHeader className="border-b border-sidebar-border">
            <div className="flex h-12 items-center gap-2.5 px-2">
              <img
                src="/logo.png"
                alt="CyneForm Leads"
                className="size-8 shrink-0 rounded-lg object-contain"
              />
              <div className="min-w-0 group-data-[collapsible=icon]:hidden">
                <p className="truncate text-sm font-semibold text-sidebar-foreground">
                  CyneForm Group
                </p>
                <p className="truncate text-[11px] text-sidebar-foreground/60">Leads</p>
              </div>
            </div>
          </SidebarHeader>
          <SidebarContent>
            {grouped.map(({ group, items }) => (
              <SidebarGroup key={group}>
                <SidebarGroupLabel>{group}</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {items.map((item) => {
                      const Icon = icons[item.to] ?? LayoutDashboard;
                      const isActive = matches(pathname, item.to, item.end);
                      return (
                        <SidebarMenuItem key={item.to}>
                          <SidebarMenuButton
                            asChild
                            isActive={isActive}
                            tooltip={item.label}
                            className="h-9 text-sidebar-foreground/85 data-[active=true]:relative data-[active=true]:before:absolute data-[active=true]:before:inset-y-1.5 data-[active=true]:before:-left-2 data-[active=true]:before:w-0.5 data-[active=true]:before:rounded-full data-[active=true]:before:bg-sidebar-primary"
                          >
                            <NavLink to={item.to} end={item.end}>
                              <Icon className="size-[18px]" aria-hidden="true" />
                              <span>{item.label}</span>
                            </NavLink>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      );
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ))}
          </SidebarContent>
          <SidebarFooter className="border-t border-sidebar-border">
            <SidebarMenu>
              <SidebarMenuItem>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
                      <UserAvatar name={user?.fullName ?? "User"} size="lg" />
                      <div className="grid min-w-0 flex-1 text-left group-data-[collapsible=icon]:hidden">
                        <span className="truncate text-sm font-medium">{user?.fullName}</span>
                        <span className="truncate text-xs capitalize text-sidebar-foreground/60">
                          {user?.role.replaceAll("_", " ")}
                        </span>
                      </div>
                      <ChevronsUpDown className="ml-auto size-4 group-data-[collapsible=icon]:hidden" />
                    </SidebarMenuButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent side="top" align="start" className="w-56 bg-popover">
                    <DropdownMenuLabel>
                      <span className="block truncate">{user?.fullName}</span>
                      <span className="block truncate text-xs font-normal capitalize text-muted-foreground">
                        {user?.role.replaceAll("_", " ")}
                      </span>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={toggleTheme}>
                      {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
                      {theme === "dark" ? "Light mode" : "Dark mode"}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => navigate("/privacy")}>
                      <ShieldCheck className="size-4" />
                      Privacy
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={signOut}>
                      <LogOut className="size-4" />
                      Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarFooter>
          <SidebarRail />
        </Sidebar>
        <SidebarInset id="main">
          <header className="sticky top-0 z-30 flex h-14 min-w-0 shrink-0 items-center gap-2 border-b border-border bg-background/90 px-3 backdrop-blur sm:gap-3 sm:px-4 md:px-6">
            <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
            <div className="h-4 w-px bg-border" aria-hidden="true" />
            <p className="truncate text-sm font-medium text-foreground">
              {current?.label ?? "Overview"}
            </p>
            <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
              <EatClock />
              <NotificationBell />
            </div>
          </header>
          <div className="mx-auto w-full min-w-0 max-w-[1400px] space-y-5 px-3 py-4 sm:space-y-6 sm:px-5 sm:py-6 lg:px-8">
            {!teamEnabled && teamPaths.some((path) => matches(pathname, path)) && (
              <div
                role="status"
                className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200"
              >
                Team features are off. Staff activity and lifecycle automation are paused.
              </div>
            )}
            <ClaimBlock>
              <Outlet />
            </ClaimBlock>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </>
  );
}
