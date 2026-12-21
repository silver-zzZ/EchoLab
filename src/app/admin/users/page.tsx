'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Search, Trash2, UserCheck, UserX } from 'lucide-react';
import { apiFetch, formatDateTime } from '@/lib/client';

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
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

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
      setError(err instanceof Error ? err.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(page, appliedKeyword, status);
  }, [load, page, appliedKeyword, status]);

  function handleSearch(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setAppliedKeyword(keyword.trim());
  }

  async function updateStatus(user: AdminUser, nextStatus: 'active' | 'disabled') {
    const actionText = nextStatus === 'disabled' ? '禁用' : '启用';
    if (!window.confirm(`确定${actionText}用户「${user.username}」？${nextStatus === 'disabled' ? '其全部会话将被踢下线，端点将被停用。' : ''}`)) return;
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/admin/users/${user.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setNotice(`已${actionText}用户 ${user.username}`);
      await load(page, appliedKeyword, status);
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败');
    }
  }

  async function deleteUser(user: AdminUser) {
    if (!window.confirm(`确定删除用户「${user.username}」？该操作会逻辑删除用户并踢出其全部会话。`)) return;
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/admin/users/${user.id}`, { method: 'DELETE' });
      setNotice(`已删除用户 ${user.username}`);
      await load(page, appliedKeyword, status);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">用户管理</h1>
          <p className="mt-1 text-sm text-slate-500">管理平台注册用户：启用/禁用、删除并撤销其会话。</p>
        </div>
        <form onSubmit={handleSearch} className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input w-52 pl-9"
              placeholder="用户名 / 昵称"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </div>
          <select
            className="input w-32"
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
          >
            <option value="">全部状态</option>
            <option value="active">正常</option>
            <option value="disabled">已禁用</option>
          </select>
          <button type="submit" className="btn-secondary">
            搜索
          </button>
        </form>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>
      )}

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 text-sm text-slate-600">
          <span>共 {total} 位用户</span>
          {loading && (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> 加载中…
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>用户</th>
                <th>邮箱</th>
                <th>角色</th>
                <th>状态</th>
                <th>端点数</th>
                <th>注册时间</th>
                <th className="text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {records.map((user) => (
                <tr key={user.id}>
                  <td>
                    <p className="font-medium text-slate-900">{user.nickname}</p>
                    <p className="font-mono text-xs text-slate-400">@{user.username}</p>
                  </td>
                  <td className="text-xs text-slate-500">{user.email ?? '-'}</td>
                  <td>
                    {user.role === 'admin' ? (
                      <span className="badge-blue">管理员</span>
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
                  <td className="tabular-nums">{user.endpointCount}</td>
                  <td className="whitespace-nowrap text-xs">{formatDateTime(user.createdAt)}</td>
                  <td>
                    <div className="flex justify-end gap-1.5">
                      {user.status === 'active' ? (
                        <button type="button" onClick={() => void updateStatus(user, 'disabled')} className="btn-secondary btn-sm">
                          <UserX className="h-3.5 w-3.5" /> 禁用
                        </button>
                      ) : (
                        <button type="button" onClick={() => void updateStatus(user, 'active')} className="btn-secondary btn-sm">
                          <UserCheck className="h-3.5 w-3.5" /> 启用
                        </button>
                      )}
                      <button type="button" onClick={() => void deleteUser(user)} className="btn-danger btn-sm">
                        <Trash2 className="h-3.5 w-3.5" /> 删除
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {records.length === 0 && !loading && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-400">
                    没有符合条件的用户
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
            <button type="button" className="btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              <ChevronLeft className="h-3.5 w-3.5" /> 上一页
            </button>
            <button type="button" className="btn-secondary btn-sm" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
              下一页 <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
