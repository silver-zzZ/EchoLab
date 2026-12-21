'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  MonitorSmartphone,
  Save,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react';
import { apiFetch, describeUserAgent, formatDateTime, formatRelativeTime } from '@/lib/client';
import { ConfirmDialog, Modal } from '@/components/Modal';

type Me = {
  id: string;
  username: string;
  nickname: string;
  email: string | null;
  role: string;
  status?: string;
};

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
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [revokingTarget, setRevokingTarget] = useState<SessionInfo | null>(null);
  const [revokeOthersOpen, setRevokeOthersOpen] = useState(false);
  const [revokePending, setRevokePending] = useState(false);

  const [selfDeleteOpen, setSelfDeleteOpen] = useState(false);
  const [selfDeletePassword, setSelfDeletePassword] = useState('');
  const [selfDeleting, setSelfDeleting] = useState(false);

  const flash = useCallback((msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage((prev) => (prev === msg ? '' : prev)), 3000);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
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
      setError(err instanceof Error ? err.message : '加载账号信息失败');
    } finally {
      setLoading(false);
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
        body: JSON.stringify({ nickname: nickname.trim(), email: email.trim() || null }),
      });
      setMe(updated);
      flash('个人资料已保存并同步');
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePassword(event: FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (newPassword !== confirmPassword) {
      setError('两次输入的新密码不一致');
      return;
    }
    setSavingPassword(true);
    try {
      await apiFetch('/api/auth/password', {
        method: 'PUT',
        body: JSON.stringify({ oldPassword, newPassword }),
      });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      flash('登录密码已更新，其他设备会话已自动强制下线');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '修改密码失败');
    } finally {
      setSavingPassword(false);
    }
  }

  async function confirmRevokeSingle() {
    if (!revokingTarget) return;
    setRevokePending(true);
    setError('');
    try {
      await apiFetch(`/api/auth/sessions/${revokingTarget.id}`, { method: 'DELETE' });
      if (revokingTarget.current) {
        window.location.href = '/login';
        return;
      }
      setRevokingTarget(null);
      flash('指定会话已从 Redis 移除并强制下线');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '撤销会话失败');
    } finally {
      setRevokePending(false);
    }
  }

  async function confirmRevokeOthers() {
    setRevokePending(true);
    setError('');
    try {
      await apiFetch('/api/auth/sessions', { method: 'DELETE' });
      setRevokeOthersOpen(false);
      flash('除当前设备外的其他活跃会话已全部下线');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '批量下线失败');
    } finally {
      setRevokePending(false);
    }
  }

  async function handleSelfDelete(event: FormEvent) {
    event.preventDefault();
    setSelfDeleting(true);
    setError('');
    try {
      await apiFetch('/api/auth/me', {
        method: 'DELETE',
        body: JSON.stringify({ password: selfDeletePassword }),
      });
      window.location.href = '/login';
    } catch (err) {
      setError(err instanceof Error ? err.message : '注销账号失败');
      setSelfDeleteOpen(false);
    } finally {
      setSelfDeleting(false);
    }
  }

  const otherSessionCount = sessions.filter((s) => !s.current).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">账号资料与会话安全</h1>
        <p className="mt-1 text-sm text-slate-500">
          维护账号基础信息、更新 Argon2id 登录密码，并实时管控保存在 Redis 中的活跃登录会话。
        </p>
      </div>

      {/* Account Identity Banner */}
      <div className="card flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-lg font-bold text-white shadow-xs">
            {(me?.nickname || me?.username || 'U').slice(0, 1).toUpperCase()}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">{me?.nickname ?? '加载中…'}</h2>
              <span className={me?.role === 'admin' ? 'badge-indigo' : 'badge-blue'}>
                {me?.role === 'admin' ? '系统管理员' : '标准用户'}
              </span>
              <span className="badge-green">状态正常</span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              登录账号：<span className="font-mono text-slate-700">@{me?.username ?? '-'}</span>
              {me?.email ? ` · 绑定邮箱：${me.email}` : ' · 暂未绑定联系邮箱'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          会话采用 HttpOnly 签名 Cookie + Redis 30 分钟滑动续期
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-sm font-medium text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          {message}
        </div>
      )}

      {/* Profile + Password Forms */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <UserRound className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">基本资料维护</h2>
              <p className="text-xs text-slate-500">登录用户名（@{me?.username ?? '…'}）创建后不可变更</p>
            </div>
          </div>

          <form onSubmit={handleProfile} className="mt-5 space-y-4">
            <div>
              <label className="label" htmlFor="nickname">
                显示昵称 <span className="text-rose-500">*</span>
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
                联系邮箱
              </label>
              <input
                id="email"
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="可选，例如 user@example.com"
              />
            </div>
            <div className="pt-1">
              <button type="submit" disabled={savingProfile} className="btn-primary">
                {savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                保存资料变更
              </button>
            </div>
          </form>
        </section>

        <section className="card p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <KeyRound className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900">修改登录密码</h2>
                <p className="text-xs text-slate-500">改密成功后将保留当前设备并自动注销其他设备会话</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              className="btn-secondary btn-sm"
            >
              {showPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showPass ? '隐藏' : '显示'}
            </button>
          </div>

          <form onSubmit={handlePassword} className="mt-5 space-y-3.5">
            <div>
              <label className="label" htmlFor="old-password">
                当前密码 <span className="text-rose-500">*</span>
              </label>
              <input
                id="old-password"
                type={showPass ? 'text' : 'password'}
                className="input"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                autoComplete="current-password"
                placeholder="输入现有登录密码"
                required
              />
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="new-password">
                  新密码 <span className="text-rose-500">*</span>
                </label>
                <input
                  id="new-password"
                  type={showPass ? 'text' : 'password'}
                  className="input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="至少 8 位字符"
                  required
                  minLength={8}
                />
              </div>
              <div>
                <label className="label" htmlFor="confirm-new-password">
                  确认新密码 <span className="text-rose-500">*</span>
                </label>
                <input
                  id="confirm-new-password"
                  type={showPass ? 'text' : 'password'}
                  className="input"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="再次输入新密码"
                  required
                  minLength={8}
                />
              </div>
            </div>
            <div className="pt-1">
              <button type="submit" disabled={savingPassword} className="btn-primary">
                {savingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                确认更新密码
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Active Sessions Table */}
      <section className="card overflow-hidden">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200/85 px-6 py-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <MonitorSmartphone className="h-4 w-4 text-blue-600" />
              <h2 className="text-base font-semibold text-slate-900">Redis 活跃登录会话列表</h2>
              <span className="badge-blue">{sessions.length} 台在线设备</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              服务端实时维护 <code className="font-mono">sess:{'{sid}'}</code> 状态；闲置超过 30 分钟自动销毁，亦可随时手动踢出可疑终端。
            </p>
          </div>
          {otherSessionCount > 0 && (
            <button
              type="button"
              onClick={() => setRevokeOthersOpen(true)}
              className="btn-danger btn-sm shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              一键下线其他设备 ({otherSessionCount})
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>客户端与设备</th>
                <th>脱敏会话标识</th>
                <th>来源 IP</th>
                <th>最近活跃</th>
                <th>签发时间</th>
                <th className="text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                    <Loader2 className="mr-1.5 inline h-4 w-4 animate-spin text-blue-600" /> 加载会话列表中…
                  </td>
                </tr>
              ) : (
                sessions.map((session) => {
                  const uaInfo = describeUserAgent(session.userAgent);
                  return (
                    <tr key={session.id}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                            <Laptop className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-slate-800">{uaInfo.summary}</span>
                              {session.current && <span className="badge-green">当前设备</span>}
                            </div>
                            <p
                              className="max-w-xs truncate text-[11px] text-slate-400"
                              title={session.userAgent}
                            >
                              {session.userAgent || '-'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="font-mono text-xs text-slate-600">{session.sidMasked}</td>
                      <td className="font-mono text-xs text-slate-600">{session.ip}</td>
                      <td className="whitespace-nowrap text-xs">
                        <span className="font-medium text-slate-700">{formatRelativeTime(session.lastSeenAt)}</span>
                        <span className="block text-[11px] text-slate-400">{formatDateTime(session.lastSeenAt)}</span>
                      </td>
                      <td className="whitespace-nowrap text-xs text-slate-500">
                        {formatDateTime(session.createdAt)}
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          onClick={() => setRevokingTarget(session)}
                          className="btn-danger btn-sm"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {session.current ? '注销本机' : '踢下线'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Self Account Cancellation */}
      <section className="card flex flex-col justify-between gap-4 border-rose-200/70 bg-rose-50/20 p-6 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">注销当前账号</h2>
          <p className="mt-1 text-xs text-slate-500">
            验证当前登录密码后逻辑删除本账号，立即销毁全部活跃会话并自动停用名下所有 Webhook 端点。
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSelfDeletePassword('');
            setSelfDeleteOpen(true);
          }}
          className="btn-danger btn-sm shrink-0"
        >
          <Trash2 className="h-3.5 w-3.5" /> 申请注销账号
        </button>
      </section>

      <Modal
        open={selfDeleteOpen}
        onClose={() => setSelfDeleteOpen(false)}
        title="确认注销并删除当前账号"
        subtitle="此操作不可撤销，请输入当前登录密码确认身份"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSelfDelete} className="space-y-4">
          <p className="text-xs leading-relaxed text-slate-600">
            注销后账号 <span className="font-mono font-semibold">@{me?.username}</span> 将立即退出登录并停用所有名下端点，原用户名将被释放。
          </p>
          <div>
            <label className="label">当前登录密码</label>
            <input
              type="password"
              className="input"
              value={selfDeletePassword}
              onChange={(e) => setSelfDeletePassword(e.target.value)}
              placeholder="输入当前登录密码确认注销"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setSelfDeleteOpen(false)} className="btn-secondary">
              取消
            </button>
            <button type="submit" disabled={selfDeleting} className="btn-danger">
              {selfDeleting && <Loader2 className="h-4 w-4 animate-spin" />}
              确认注销账号
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(revokingTarget)}
        title={revokingTarget?.current ? '确认注销当前设备会话' : '确认强制下线该设备'}
        description={
          revokingTarget?.current
            ? '撤销本机当前会话后，你的 Cookie 与 Redis 会话将立即销毁，需重新登录。'
            : `确定撤销会话 ${revokingTarget?.sidMasked ?? ''}（IP: ${revokingTarget?.ip ?? '-'}）吗？该设备下次请求将立即返回 401 未登录。`
        }
        confirmLabel={revokingTarget?.current ? '确认退出本机' : '确认踢下线'}
        loading={revokePending}
        onConfirm={() => void confirmRevokeSingle()}
        onCancel={() => setRevokingTarget(null)}
      />

      <ConfirmDialog
        open={revokeOthersOpen}
        title="确认下线其他所有设备"
        description={`将保留你当前正在使用的浏览器会话，并立即清除其余 ${otherSessionCount} 个已登录设备的 Redis 会话凭证。`}
        confirmLabel="确认清理其他会话"
        loading={revokePending}
        onConfirm={() => void confirmRevokeOthers()}
        onCancel={() => setRevokeOthersOpen(false)}
      />
    </div>
  );
}
