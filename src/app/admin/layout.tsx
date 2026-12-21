import Link from 'next/link';
import { ArrowLeftRight } from 'lucide-react';
import { requirePageAdmin } from '@/lib/auth';
import { Logo } from '@/components/Logo';
import { NavLinks, type NavItem } from '@/components/NavLinks';
import { LogoutButton } from '@/components/LogoutButton';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requirePageAdmin();
  const navItems: NavItem[] = [
    { href: '/admin', label: '全站概览', exact: true, icon: 'dashboard' },
    { href: '/admin/users', label: '用户管理', icon: 'users' },
    { href: '/admin/logs', label: '全站审计', icon: 'audit' },
  ];

  const initial = (user.nickname || user.username || 'A').slice(0, 1).toUpperCase();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-indigo-200/70 bg-white/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Logo href="/admin" subtitle="管理控制台" />
            <div className="hidden md:block">
              <NavLinks items={navItems} />
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <Link href="/app" className="btn-secondary btn-sm">
              <ArrowLeftRight className="h-3.5 w-3.5 text-slate-500" />
              <span>返回工作台</span>
            </Link>
            <div className="flex items-center gap-2.5 rounded-xl border border-indigo-200/70 bg-indigo-50/50 px-2.5 py-1">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600/15 text-xs font-bold text-indigo-700">
                {initial}
              </span>
              <div className="hidden leading-tight sm:block">
                <p className="max-w-[120px] truncate text-xs font-semibold text-slate-800">
                  {user.nickname}
                </p>
                <p className="text-[11px] text-indigo-600">@{user.username} · 系统管理员</p>
              </div>
            </div>
            <LogoutButton />
          </div>
        </div>
        <div className="border-t border-slate-100 px-4 py-2 md:hidden">
          <NavLinks items={navItems} />
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-7 sm:px-6">{children}</main>

      <footer className="border-t border-slate-200/70 bg-white/60 py-4 text-center text-xs text-slate-400">
        EchoLab 管理控制台 · 数据层鉴权（requirePageAdmin / requireApiAdmin）保护 ·{' '}
        <Link href="/app" className="text-blue-600 hover:underline">
          切换至个人工作台
        </Link>
      </footer>
    </div>
  );
}
