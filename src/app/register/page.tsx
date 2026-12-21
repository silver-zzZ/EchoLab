'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2, UserPlus } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { apiFetch } from '@/lib/client';

export default function RegisterPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('两次输入的密码不一致，请重新核对');
      return;
    }
    setPending(true);
    try {
      await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          username: username.trim(),
          password,
          nickname: nickname.trim() || undefined,
          email: email.trim() || undefined,
        }),
      });
      router.push('/login?registered=1');
    } catch (err) {
      setError(err instanceof Error ? err.message : '注册失败');
    } finally {
      setPending(false);
    }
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
              <UserPlus className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-lg font-bold text-slate-900">注册 EchoLab 账号</h1>
              <p className="text-xs text-slate-500">创建独立工作空间，隔离管理你的 Webhook 端点</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="username" className="label">
                用户名 <span className="text-rose-500">*</span>
              </label>
              <input
                id="username"
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="3–32 位字母、数字或下划线"
                required
                minLength={3}
                maxLength={32}
                pattern="^[a-zA-Z0-9_]+$"
              />
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="nickname" className="label">
                  显示昵称
                </label>
                <input
                  id="nickname"
                  className="input"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="可选，默认同用户名"
                  maxLength={64}
                />
              </div>
              <div>
                <label htmlFor="email" className="label">
                  联系邮箱
                </label>
                <input
                  id="email"
                  type="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="可选，如 dev@example.com"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="label">
                设置密码 <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  className="input pr-10"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="至少 8 位字符（服务端 Argon2id 哈希存储）"
                  required
                  minLength={8}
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

            <div>
              <label htmlFor="confirm-password" className="label">
                确认密码 <span className="text-rose-500">*</span>
              </label>
              <input
                id="confirm-password"
                type={showPassword ? 'text' : 'password'}
                className="input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="再次输入登录密码"
                required
                minLength={8}
              />
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <button type="submit" disabled={pending} className="btn-primary w-full py-2.5">
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              {pending ? '创建账号中…' : '完成注册'}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-500">
            已有账号？{' '}
            <Link href="/login" className="font-semibold text-blue-600 hover:underline">
              返回登录
            </Link>
            {' · '}
            <Link href="/" className="text-slate-500 hover:text-slate-800 hover:underline">
              返回首页
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
