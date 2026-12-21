'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowUpRight,
  LayoutDashboard,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  Webhook,
} from 'lucide-react';

export type NavIconName =
  | 'endpoints'
  | 'settings'
  | 'audit'
  | 'admin'
  | 'dashboard'
  | 'users'
  | 'workspace';

export type NavItem = {
  href: string;
  label: string;
  exact?: boolean;
  icon?: NavIconName;
};

const ICONS = {
  endpoints: Webhook,
  settings: Settings,
  audit: ScrollText,
  admin: ShieldCheck,
  dashboard: LayoutDashboard,
  users: Users,
  workspace: ArrowUpRight,
} as const;

export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav className="flex items-center gap-1 overflow-x-auto">
      {items.map((item) => {
        const active = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon ? ICONS[item.icon] : null;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-sm font-medium transition-all ${
              active
                ? 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/15'
                : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
            }`}
          >
            {Icon && <Icon className={`h-4 w-4 ${active ? 'text-blue-600' : 'text-slate-400'}`} />}
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
