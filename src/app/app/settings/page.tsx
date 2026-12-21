'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Loader2, MonitorSmartphone, Save, Trash2, UserRound } from 'lucide-react';
import { apiFetch, formatDateTime } from '@/lib/client';

type Me = { id: string; username: string; nickname: string; email: string | null; role: string };
type SessionInfo = {
  id: string;
  sidMasked: string;
  ip: string;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
};

export default function SettingsPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const load = useCallback(async () => {
    try {
      const [meData, sessionData] = await Promise.all([
        apiFetch<Me>('/api/auth/me'),
        apiFetch<SessionInfo[]>('/api/auth/sessions'),
      ]);
      setMe(meData);
      setNickname(meData.nickname);
      setEmail(meData.email ?? '');
      setSessions(sessionData);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleProfile(event: FormEvent) {
    event.preventDefault();
    setSavingProfile(true);
    setError('');
    setMessage('');
    try {
      const updated = await apiFetch<Me>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ nickname, email: email || null }),
      });
      setMe(updated);
      setMessage('资料已更新');
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePassword(event: FormEvent) {
    event.preventDefault();
    setSavingPassword(true);
    setError('');
    setMessage('');
    try {
      await apiFetch('/api/auth/password', {
        method: 'PUT',
        body: JSON.stringify({ oldPassword, newPassword }),
      });
      setOldPassword('');
      setNewPassword('');
      setMessage('密码已修改，其他设备的会话已失效');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '修改失败');
    } finally {
      setSavingPassword(false);
    }
  }

  async function revokeSession(session: SessionInfo) {
    if (!window.confirm(session.current ? '确定撤销当前会话？你将需要重新登录。' : '确定踢出该会话？')) return;
    setError('');
    try {
      await apiFetch(`/api/auth/sessions/${session.id}`, { method: 'DELETE' });
      if (session.current) {
        window.location.href = '/login';
        return;
      }
      setMessage('会话已撤销');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">账号设置</h1>
        <p className="mt-1 text-sm text-slate-500">维护个人资料、修改密码，并查看当前登录会话。</p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {message}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-6">
          <div className="flex items-center gap-2">
            <UserRound className="h-4 w-4 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">个人资料</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">用户名不可修改：{me?.username ?? '…'}</p>
          <form onSubmit={handleProfile} className="mt-5 space-y-4">
            <div>
              <label className="label" htmlFor="nickname">
                昵称
              </label>
              <input
                id="nickname"
                className="input"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                required
                maxLength={64}
              />
            </div>
            <div>
              <label className="label" htmlFor="email">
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
            <button type="submit" disabled={savingProfile} className="btn-primary">
              {savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              保存资料
            </button>
          </form>
        </section>

        <section className="card p-6">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">修改密码</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">修改成功后会撤销除当前设备外的其他会话。</p>
          <form onSubmit={handlePassword} className="mt-5 space-y-4">
            <div>
              <label className="label" htmlFor="old-password">
                当前密码
              </label>
              <input
                id="old-password"
                type="password"
                className="input"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
            <div>
              <label className="label" htmlFor="new-password">
                新密码
              </label>
              <input
                id="new-password"
                type="password"
                className="input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="至少 8 个字符"
                required
                minLength={8}
              />
            </div>
            <button type="submit" disabled={savingPassword} className="btn-primary">
              {savingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              修改密码
            </button>
          </form>
        </section>
      </div>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <MonitorSmartphone className="h-4 w-4 text-slate-700" />
              <h2 className="text-base font-semibold text-slate-900">登录会话</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              会话保存在 Redis 中，闲置 30 分钟自动过期；可随时撤销可疑会话。
            </p>
          </div>
          <span className="badge-slate">{sessions.length} 个活跃会话</span>
        </div>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>会话</th>
                <th>IP</th>
                <th>客户端</th>
                <th>最近活跃</th>
                <th>登录时间</th>
                <th className="text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((session) => (
                <tr key={session.id}>
                  <td className="font-mono text-xs">
                    {session.sidMasked}
                    {session.current && <span className="badge-green ml-2">当前设备</span>}
                  </td>
                  <td className="font-mono text-xs">{session.ip}</td>
                  <td className="max-w-xs truncate text-xs text-slate-500" title={session.userAgent}>
                    {session.userAgent}
                  </td>
                  <td className="whitespace-nowrap text-xs">{formatDateTime(session.lastSeenAt)}</td>
                  <td className="whitespace-nowrap text-xs">{formatDateTime(session.createdAt)}</td>
                  <td className="text-right">
                    <button
                      type="button"
                      onClick={() => revokeSession(session)}
                      className="btn-danger btn-sm"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> 撤销
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
