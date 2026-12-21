'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, LogOut } from 'lucide-react';
import { apiFetch } from '@/lib/client';

export function LogoutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleLogout() {
    setPending(true);
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // redirect to login regardless
    } finally {
      setPending(false);
      router.push('/login');
      router.refresh();
    }
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={pending}
      className="btn-secondary btn-sm text-slate-600 hover:text-rose-600"
      title="安全销毁当前服务端会话并退出"
    >
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogOut className="h-3.5 w-3.5" />}
      <span className="hidden sm:inline">{pending ? '退出中…' : '退出'}</span>
    </button>
  );
}
