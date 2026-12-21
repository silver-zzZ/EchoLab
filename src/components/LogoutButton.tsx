'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { apiFetch } from '@/lib/client';

export function LogoutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleLogout() {
    setPending(true);
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore and redirect anyway
    } finally {
      setPending(false);
      router.push('/login');
      router.refresh();
    }
  }

  return (
    <button type="button" onClick={handleLogout} disabled={pending} className="btn-secondary btn-sm">
      <LogOut className="h-3.5 w-3.5" />
      {pending ? '退出中…' : '退出登录'}
    </button>
  );
}
