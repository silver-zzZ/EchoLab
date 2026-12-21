import Link from 'next/link';
import { requirePageAdmin } from '@/lib/auth';
import { Logo } from '@/components/Logo';
import { NavLinks } from '@/components/NavLinks';
import { LogoutButton } from '@/components/LogoutButton';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requirePageAdmin();
  const navItems = [
    { href: '/admin', label: '概览', exact: true },
    { href: '/admin/users', label: '用户管理' },
    { href: '/admin/logs', label: '全站日志' },
    { href: '/app', label: '返回工作台' },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950 text-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <div className="[&_span]:text-white">
              <Logo href="/admin" />
            </div>
            <span className="hidden rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-slate-200 sm:inline">
              管理后台
            </span>
            <div className="hidden md:block">
              <NavLinks items={navItems} />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium leading-tight">{user.nickname}</p>
              <p className="text-xs text-slate-400">@{user.username} · 管理员</p>
            </div>
            <LogoutButton />
          </div>
        </div>
        <div className="border-t border-white/10 px-4 py-2 md:hidden">
          <NavLinks items={navItems} />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
      <footer className="pb-6 text-center text-xs text-slate-400">
        管理员后台受数据层 requirePageAdmin 保护 · <Link href="/app" className="hover:underline">返回用户工作台</Link>
      </footer>
    </div>
  );
}
