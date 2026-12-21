import { requirePageUser } from '@/lib/auth';
import { Logo } from '@/components/Logo';
import { NavLinks } from '@/components/NavLinks';
import { LogoutButton } from '@/components/LogoutButton';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requirePageUser();
  const navItems = [
    { href: '/app', label: '我的端点', exact: true },
    { href: '/app/settings', label: '账号设置' },
    { href: '/app/audit', label: '操作日志' },
    ...(user.role === 'admin' ? [{ href: '/admin', label: '管理后台' }] : []),
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Logo href="/app" />
            <div className="hidden md:block">
              <NavLinks items={navItems} />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium leading-tight text-slate-800">{user.nickname}</p>
              <p className="text-xs text-slate-500">
                @{user.username} · {user.role === 'admin' ? '管理员' : '普通用户'}
              </p>
            </div>
            <LogoutButton />
          </div>
        </div>
        <div className="border-t border-slate-100 px-4 py-2 md:hidden">
          <NavLinks items={navItems} />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
