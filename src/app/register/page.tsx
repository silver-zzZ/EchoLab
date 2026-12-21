'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, UserPlus } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { apiFetch } from '@/lib/client';

export default function RegisterPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          username,
          password,
          nickname: nickname || undefined,
          email: email || undefined,
        }),
      });
      router.push('/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : '注册失败');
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
            <UserPlus className="h-5 w-5" />
            <h1 className="text-xl font-semibold">创建 EchoLab 账号</h1>
          </div>
          <p className="mt-1 text-sm text-slate-500">注册后即可创建专属 Webhook 调试端点。</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="username" className="label">
                用户名 <span className="text-red-500">*</span>
              </label>
              <input
                id="username"
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="3-32 位字母、数字或下划线"
                required
                minLength={3}
                maxLength={32}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="nickname" className="label">
                  昵称
                </label>
                <input
                  id="nickname"
                  className="input"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="可选"
                  maxLength={64}
                />
              </div>
              <div>
                <label htmlFor="email" className="label">
                  邮箱
                </label>
                <input
                  id="email"
                  type="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="可选"
                />
              </div>
            </div>
            <div>
              <label htmlFor="password" className="label">
                密码 <span className="text-red-500">*</span>
              </label>
              <input
                id="password"
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="至少 8 个字符"
                required
                minLength={8}
              />
            </div>
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}
            <button type="submit" disabled={pending} className="btn-primary w-full">
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              {pending ? '注册中…' : '注册'}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-500">
            已有账号？{' '}
            <Link href="/login" className="font-medium text-sky-600 hover:underline">
              返回登录
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
