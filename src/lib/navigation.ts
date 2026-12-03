import {
  Archive,
  Bell,
  ChartColumn,
  Compass,
  GraduationCap,
  House,
  Layers,
  Library,
  ListOrdered,
  MessageCircle,
  Settings,
  Star,
  type LucideIcon,
} from "lucide-react";

export type NavGroup = "main" | "learn" | "more";

export type NavItem = {
  href: string;
  label: string;
  /** Short label for the mobile tab bar. */
  shortLabel?: string;
  icon: LucideIcon;
  group: NavGroup;
  /** Shown as the page description and in the jump-to menu. */
  description: string;
  comingSoon?: boolean;
};

/** Core routes from docs/PRODUCT_PLAN.md, in sidebar order. */
export const NAV_ITEMS: readonly NavItem[] = [
  {
    href: "/dashboard",
    label: "Dashboard",
    shortLabel: "Home",
    icon: House,
    group: "main",
    description: "Capture links and see what to come back to.",
  },
  {
    href: "/library",
    label: "Library",
    icon: Library,
    group: "main",
    description: "Everything you have saved, in one searchable place.",
  },
  {
    href: "/favorites",
    label: "Favorites",
    icon: Star,
    group: "main",
    description: "The links you starred to find again quickly.",
  },
  {
    href: "/queue",
    label: "Queue",
    icon: ListOrdered,
    group: "main",
    description: "What you plan to read, watch or try next.",
  },
  {
    href: "/rediscover",
    label: "Rediscover",
    icon: Compass,
    group: "main",
    description: "Saved links you have not opened in a while.",
  },
  {
    href: "/courses",
    label: "Courses",
    icon: GraduationCap,
    group: "learn",
    description: "Progress, modules and where you left off.",
  },
  {
    href: "/collections",
    label: "Collections",
    icon: Layers,
    group: "learn",
    description: "Shelves of related links you curate.",
  },
  {
    href: "/reminders",
    label: "Reminders",
    icon: Bell,
    group: "learn",
    description: "Nudges to come back to specific links.",
  },
  {
    href: "/analytics",
    label: "Analytics",
    icon: ChartColumn,
    group: "learn",
    description: "What you save, what you finish and what you enjoy.",
  },
  {
    href: "/archive",
    label: "Archive",
    icon: Archive,
    group: "more",
    description: "Finished or set-aside links, out of the way.",
  },
  {
    href: "/ask",
    label: "Ask Stash",
    icon: MessageCircle,
    group: "more",
    description: "Ask questions across everything you have saved.",
    comingSoon: true,
  },
  {
    href: "/settings",
    label: "Settings",
    icon: Settings,
    group: "more",
    description: "Appearance and account preferences.",
  },
];

export const NAV_GROUP_LABELS: Record<NavGroup, string | null> = {
  main: null,
  learn: "Learning",
  more: "More",
};

/** Destinations pinned to the mobile tab bar; the rest live under "More". */
export const MOBILE_TAB_HREFS = ["/dashboard", "/library", "/queue", "/rediscover"] as const;

export function getNavItem(href: string): NavItem {
  const item = NAV_ITEMS.find((entry) => entry.href === href);
  if (!item) throw new Error(`Unknown route: ${href}`);
  return item;
}

/** True when `pathname` is the route or one of its children. */
export function isActivePath(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}
