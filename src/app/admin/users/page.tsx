'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { apiFetch, formatDateTime } from '@/lib/client';
import { ConfirmDialog } from '@/components/Modal';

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
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">平台用户管理</h1>
        <p className="mt-1 text-sm text-slate-500">
          检索注册用户、管控账号启用/禁用状态或执行逻辑删除；禁用或删除会同步清除 Redis 会话并停用名下端点。
        </p>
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
                      <div className="flex justify-end">
                        <span className="badge-slate">当前登录账号</span>
                      </div>
                    ) : (
                      <div className="flex justify-end gap-1.5">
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
