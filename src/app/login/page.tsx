'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, KeyRound, Loader2 } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { apiFetch } from '@/lib/client';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      router.push('/app');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,_#e0f2fe_0%,_#f6f7fb_50%)] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Logo />
        </div>
        <div className="card p-7">
          <div className="flex items-center gap-2 text-slate-900">
            <KeyRound className="h-5 w-5" />
            <h1 className="text-xl font-semibold">登录 EchoLab</h1>
          </div>
          <p className="mt-1 text-sm text-slate-500">使用账号密码登录，管理你的 Webhook 端点。</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="username" className="label">
                用户名
              </label>
              <input
                id="username"
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                placeholder="请输入用户名"
                required
              />
            </div>
            <div>
              <label htmlFor="password" className="label">
                密码
              </label>
              <input
                id="password"
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                placeholder="请输入密码"
                required
              />
            </div>
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}
            <button type="submit" disabled={pending} className="btn-primary w-full">
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              {pending ? '登录中…' : '登录'}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-500">
            还没有账号？{' '}
            <Link href="/register" className="font-medium text-sky-600 hover:underline">
              立即注册
            </Link>
          </p>
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 bg-white/70 px-4 py-3 text-xs text-slate-500">
          <p className="font-medium text-slate-600">演示账号（seed 数据）</p>
          <p className="mt-1 font-mono">普通用户：demo / Demo@12345</p>
          <p className="font-mono">管理员：admin / Admin@12345</p>
        </div>
      </div>
    </div>
  );
}
