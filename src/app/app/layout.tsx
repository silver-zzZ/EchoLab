import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { requirePageUser } from '@/lib/auth';
import { Logo } from '@/components/Logo';
import { NavLinks, type NavItem } from '@/components/NavLinks';
import { LogoutButton } from '@/components/LogoutButton';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requirePageUser();
  const navItems: NavItem[] = [
    { href: '/app', label: '我的端点', exact: true, icon: 'endpoints' },
    { href: '/app/settings', label: '账号与会话', icon: 'settings' },
    { href: '/app/audit', label: '操作日志', icon: 'audit' },
  ];

  const initial = (user.nickname || user.username || 'U').slice(0, 1).toUpperCase();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Logo href="/app" subtitle="工作台" />
            <div className="hidden md:block">
              <NavLinks items={navItems} />
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {user.role === 'admin' && (
              <Link
                href="/admin"
                className="btn-soft btn-sm"
                title="进入全站管理控制台"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>管理后台</span>
              </Link>
            )}
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-1">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600/10 text-xs font-bold text-blue-700">
                {initial}
              </span>
              <div className="hidden leading-tight sm:block">
                <p className="max-w-[120px] truncate text-xs font-semibold text-slate-800">
                  {user.nickname}
                </p>
                <p className="text-[11px] text-slate-500">
                  @{user.username} · {user.role === 'admin' ? '管理员' : '普通用户'}
                </p>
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
        EchoLab Webhook 调试与 Mock 响应平台 · 支持 HTTP / HTTPS 双协议与实时审计
      </footer>
    </div>
  );
}
