'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { apiFetch } from '@/lib/client';

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const registered = searchParams.get('registered') === '1';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function submitLogin(targetUser: string, targetPass: string) {
    setError('');
    setPending(true);
    try {
      const user = await apiFetch<{ role?: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: targetUser, password: targetPass }),
      });
      router.push(user?.role === 'admin' ? '/app' : '/app');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setPending(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    await submitLogin(username, password);
  }

  function fillAccount(u: string, p: string) {
    setUsername(u);
    setPassword(p);
    setError('');
  }

  return (
    <div className="flex min-h-screen flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Logo />
        </div>

        <div className="card p-7 sm:p-8">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-inset ring-blue-200/80">
              <KeyRound className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-lg font-bold text-slate-900">登录 EchoLab</h1>
              <p className="text-xs text-slate-500">管理专属 Webhook 端点、Mock 规则与会话状态</p>
            </div>
          </div>

          {registered && !error && (
            <div className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              账号注册成功，请使用刚创建的用户名与密码登录。
            </div>
          )}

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
                登录密码
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  className="input pr-10"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="请输入密码"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <button type="submit" disabled={pending} className="btn-primary w-full py-2.5">
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              {pending ? '正在验证并签发会话…' : '立即登录'}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-500">
            还没有账号？{' '}
            <Link href="/register" className="font-semibold text-blue-600 hover:underline">
              免费注册新账号
            </Link>
            {' · '}
            <Link href="/" className="text-slate-500 hover:text-slate-800 hover:underline">
              返回首页
            </Link>
          </p>
        </div>

        {/* One-Click Demo Quick Fill */}
        <div className="mt-4 rounded-2xl border border-slate-200/85 bg-white/85 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-700">实验环境预置账号（点击一键填入）</p>
            <span className="text-[11px] text-slate-400">seed 演示数据</span>
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={pending}
              onClick={() => fillAccount('demo', 'Demo@12345')}
              className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 py-2 text-left transition hover:border-blue-300 hover:bg-blue-50/60"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-100/80 text-blue-600">
                <UserRound className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800">普通用户</p>
                <p className="truncate font-mono text-[11px] text-slate-500">demo / Demo@12345</p>
              </div>
            </button>

            <button
              type="button"
              disabled={pending}
              onClick={() => fillAccount('admin', 'Admin@12345')}
              className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 py-2 text-left transition hover:border-indigo-300 hover:bg-indigo-50/60"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-100/80 text-indigo-600">
                <ShieldCheck className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800">系统管理员</p>
                <p className="truncate font-mono text-[11px] text-slate-500">admin / Admin@12345</p>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> 加载中…
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
