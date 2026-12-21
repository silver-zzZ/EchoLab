'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { apiFetch, formatDateTime } from '@/lib/client';
import { ConfirmDialog, Modal } from '@/components/Modal';

type AdminUser = {
  id: string;
  username: string;
  nickname: string;
  email: string | null;
  role: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  endpointCount: number;
};

const PAGE_SIZE = 15;

export default function AdminUsersPage() {
  const [records, setRecords] = useState<AdminUser[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [confirmAction, setConfirmAction] = useState<{
    type: 'status' | 'delete';
    user: AdminUser;
    nextStatus?: 'active' | 'disabled';
  } | null>(null);
  const [actionPending, setActionPending] = useState(false);

  // Create user modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newNickname, setNewNickname] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<'user' | 'admin'>('user');
  const [creating, setCreating] = useState(false);

  // Edit user modal
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [editNickname, setEditNickname] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<'user' | 'admin'>('user');
  const [savingEdit, setSavingEdit] = useState(false);

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((prev) => (prev === msg ? '' : prev)), 3000);
  }, []);

  const load = useCallback(async (targetPage: number, kw: string, st: string) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        pageSize: String(PAGE_SIZE),
      });
      if (kw) params.set('keyword', kw);
      if (st) params.set('status', st);
      const data = await apiFetch<{ total: number; records: AdminUser[] }>(
        `/api/admin/users?${params.toString()}`,
      );
      setRecords(data.records);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载用户列表失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    apiFetch<{ id: string }>('/api/auth/me')
      .then((me) => setCurrentUserId(me.id))
      .catch(() => {});
  }, []);

  useEffect(() => {
    void load(page, appliedKeyword, status);
  }, [load, page, appliedKeyword, status]);

  function handleSearch(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setAppliedKeyword(keyword.trim());
  }

  function handleReset() {
    setKeyword('');
    setAppliedKeyword('');
    setStatus('');
    setPage(1);
  }

  async function handleCreateUser(event: FormEvent) {
    event.preventDefault();
    setCreating(true);
    setError('');
    try {
      const created = await apiFetch<AdminUser>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          username: newUsername.trim(),
          password: newPassword,
          nickname: newNickname.trim() || undefined,
          email: newEmail.trim() || undefined,
          role: newRole,
        }),
      });
      setCreateOpen(false);
      setNewUsername('');
      setNewPassword('');
      setNewNickname('');
      setNewEmail('');
      setNewRole('user');
      flash(`已新增用户 @${created.username}`);
      await load(1, appliedKeyword, status);
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建用户失败');
    } finally {
      setCreating(false);
    }
  }

  function openEditUser(user: AdminUser) {
    setEditingUser(user);
    setEditNickname(user.nickname);
    setEditEmail(user.email ?? '');
    setEditRole(user.role === 'admin' ? 'admin' : 'user');
  }

  async function handleSaveUserEdit(event: FormEvent) {
    event.preventDefault();
    if (!editingUser) return;
    setSavingEdit(true);
    setError('');
    try {
      const payload: Record<string, unknown> = {
        nickname: editNickname.trim(),
        email: editEmail.trim() || null,
      };
      if (editingUser.id !== currentUserId) {
        payload.role = editRole;
      }
      await apiFetch(`/api/admin/users/${editingUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setEditingUser(null);
      flash(`已保存用户 @${editingUser.username} 的资料与权限设置`);
      await load(page, appliedKeyword, status);
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSavingEdit(false);
    }
  }

  async function executeConfirmedAction() {
    if (!confirmAction) return;
    setActionPending(true);
    setError('');
    try {
      if (confirmAction.type === 'status' && confirmAction.nextStatus) {
        await apiFetch(`/api/admin/users/${confirmAction.user.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: confirmAction.nextStatus }),
        });
        flash(
          confirmAction.nextStatus === 'disabled'
            ? `已禁用账号 @${confirmAction.user.username} 并强制踢出其全部会话`
            : `已恢复启用账号 @${confirmAction.user.username}`,
        );
      } else if (confirmAction.type === 'delete') {
        await apiFetch(`/api/admin/users/${confirmAction.user.id}`, { method: 'DELETE' });
        flash(`已删除用户 @${confirmAction.user.username} 并注销其会话`);
      }
      setConfirmAction(null);
      await load(page, appliedKeyword, status);
    } catch (err) {
      setError(err instanceof Error ? err.message : '执行操作失败');
      setConfirmAction(null);
    } finally {
      setActionPending(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">平台用户管理</h1>
          <p className="mt-1 text-sm text-slate-500">
            支持新增用户、维护昵称邮箱与角色权限、启用/禁用或逻辑删除；删除后自动释放用户名并销毁会话。
          </p>
        </div>
        <button type="button" onClick={() => setCreateOpen(true)} className="btn-primary shrink-0">
          <Plus className="h-4 w-4" /> 新增用户
        </button>
      </div>

      {/* Search & Status Filter */}
      <form onSubmit={handleSearch} className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[220px] flex-1">
            <label className="label" htmlFor="user-kw">
              关键词检索
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="user-kw"
                className="input pl-9"
                placeholder="输入用户名或显示昵称…"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
              />
            </div>
          </div>
          <div className="w-40">
            <label className="label" htmlFor="user-status">
              账号状态
            </label>
            <select
              id="user-status"
              className="input"
              value={status}
              onChange={(e) => {
                setPage(1);
                setStatus(e.target.value);
              }}
            >
              <option value="">全部状态</option>
              <option value="active">正常可用</option>
              <option value="disabled">已被禁用</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="btn-primary">
              <Search className="h-4 w-4" /> 查询
            </button>
            <button type="button" onClick={handleReset} className="btn-secondary">
              <RotateCcw className="h-4 w-4" /> 重置
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-sm font-medium text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          {notice}
        </div>
      )}

      {/* Users Table */}
      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200/85 px-5 py-3.5 text-sm font-medium text-slate-700">
          <span className="inline-flex items-center gap-2">
            <Users className="h-4 w-4 text-blue-600" /> 共 {total} 位注册用户
          </span>
          {loading && (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" /> 加载中…
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>用户身份</th>
                <th>联系邮箱</th>
                <th>系统角色</th>
                <th>账号状态</th>
                <th>名下端点</th>
                <th>注册时间</th>
                <th className="text-right">治理操作</th>
              </tr>
            </thead>
            <tbody>
              {records.map((user) => (
                <tr key={user.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                          user.role === 'admin'
                            ? 'bg-indigo-100 text-indigo-700'
                            : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        {(user.nickname || user.username).slice(0, 1).toUpperCase()}
                      </span>
                      <div>
                        <p className="font-semibold text-slate-900">{user.nickname}</p>
                        <p className="font-mono text-xs text-slate-400">@{user.username}</p>
                      </div>
                    </div>
                  </td>
                  <td className="text-xs text-slate-500">{user.email ?? '-'}</td>
                  <td>
                    {user.role === 'admin' ? (
                      <span className="badge-indigo">管理员</span>
                    ) : (
                      <span className="badge-slate">普通用户</span>
                    )}
                  </td>
                  <td>
                    {user.status === 'active' ? (
                      <span className="badge-green">正常</span>
                    ) : (
                      <span className="badge-red">已禁用</span>
                    )}
                  </td>
                  <td>
                    <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                      {user.endpointCount}
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-xs tabular-nums text-slate-500">
                    {formatDateTime(user.createdAt)}
                  </td>
                  <td>
                    {user.id === currentUserId ? (
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditUser(user)}
                          className="btn-secondary btn-sm"
                        >
                          <Pencil className="h-3.5 w-3.5" /> 编辑
                        </button>
                        <span className="badge-slate">当前账号</span>
                      </div>
                    ) : (
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditUser(user)}
                          className="btn-secondary btn-sm"
                        >
                          <Pencil className="h-3.5 w-3.5" /> 编辑
                        </button>
                        {user.status === 'active' ? (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({ type: 'status', user, nextStatus: 'disabled' })
                            }
                            className="btn-secondary btn-sm"
                          >
                            <UserX className="h-3.5 w-3.5 text-amber-600" /> 禁用
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({ type: 'status', user, nextStatus: 'active' })
                            }
                            className="btn-soft btn-sm"
                          >
                            <UserCheck className="h-3.5 w-3.5" /> 启用
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmAction({ type: 'delete', user })}
                          className="btn-danger btn-sm"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> 删除
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {records.length === 0 && !loading && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-slate-400">
                    没有符合筛选条件的用户
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          <span>
            第 {page} / {totalPages} 页
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn-secondary btn-sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" /> 上一页
            </button>
            <button
              type="button"
              className="btn-secondary btn-sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              下一页 <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Create User Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="管理员新增用户"
        subtitle="直接创建平台账号并分配系统角色，密码采用 Argon2id 哈希存储"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="label">
                用户名 <span className="text-rose-500">*</span>
              </label>
              <input
                className="input"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="3–32 位字母/数字/下划线"
                required
                minLength={3}
                maxLength={32}
                pattern="^[a-zA-Z0-9_]+$"
              />
            </div>
            <div>
              <label className="label">系统角色</label>
              <select
                className="input"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as 'user' | 'admin')}
              >
                <option value="user">普通用户 (user)</option>
                <option value="admin">系统管理员 (admin)</option>
              </select>
            </div>
          </div>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="label">显示昵称</label>
              <input
                className="input"
                value={newNickname}
                onChange={(e) => setNewNickname(e.target.value)}
                placeholder="可选，默认同用户名"
                maxLength={64}
              />
            </div>
            <div>
              <label className="label">联系邮箱</label>
              <input
                type="email"
                className="input"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="可选"
              />
            </div>
          </div>
          <div>
            <label className="label">
              初始密码 <span className="text-rose-500">*</span>
            </label>
            <input
              type="password"
              className="input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="至少 8 位字符"
              required
              minLength={8}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
              取消
            </button>
            <button type="submit" disabled={creating} className="btn-primary">
              {creating && <Loader2 className="h-4 w-4 animate-spin" />}
              确认创建
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title="维护用户信息与权限"
        subtitle={editingUser ? `账号: @${editingUser.username}` : undefined}
      >
        <form onSubmit={handleSaveUserEdit} className="space-y-4">
          <div>
            <label className="label">
              显示昵称 <span className="text-rose-500">*</span>
            </label>
            <input
              className="input"
              value={editNickname}
              onChange={(e) => setEditNickname(e.target.value)}
              required
              maxLength={64}
            />
          </div>
          <div>
            <label className="label">联系邮箱</label>
            <input
              type="email"
              className="input"
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              placeholder="留空清空邮箱"
            />
          </div>
          <div>
            <label className="label">系统角色</label>
            <select
              className="input"
              value={editRole}
              disabled={editingUser?.id === currentUserId}
              onChange={(e) => setEditRole(e.target.value as 'user' | 'admin')}
            >
              <option value="user">普通用户 (user)</option>
              <option value="admin">系统管理员 (admin)</option>
            </select>
            {editingUser?.id === currentUserId && (
              <p className="mt-1 text-[11px] text-slate-400">当前登录管理员不可自行降级角色</p>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditingUser(null)} className="btn-secondary">
              取消
            </button>
            <button type="submit" disabled={savingEdit} className="btn-primary">
              {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
              保存变更
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'delete'
            ? '确认删除平台用户'
            : confirmAction?.nextStatus === 'disabled'
              ? '确认禁用用户账号'
              : '确认恢复启用账号'
        }
        tone={confirmAction?.nextStatus === 'active' ? 'primary' : 'danger'}
        description={
          confirmAction?.type === 'delete'
            ? `确定逻辑删除用户「${confirmAction.user.nickname} (@${confirmAction.user.username})」吗？系统将同步销毁其全部 Redis 会话并停用其名下所有 Webhook 端点。`
            : confirmAction?.nextStatus === 'disabled'
              ? `禁用「@${confirmAction?.user.username}」后，该账号将无法登录，已登录会话立即踢下线，名下端点自动暂停接收。`
              : `恢复启用「@${confirmAction?.user.username}」后，该用户可重新正常登录平台。`
        }
        confirmLabel={
          confirmAction?.type === 'delete'
            ? '确认删除'
            : confirmAction?.nextStatus === 'disabled'
              ? '确认禁用'
              : '确认启用'
        }
        loading={actionPending}
        onConfirm={() => void executeConfirmedAction()}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
