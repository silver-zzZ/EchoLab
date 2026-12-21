'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Loader2, ScrollText, Search } from 'lucide-react';
import { apiFetch, formatDateTime } from '@/lib/client';

type AuditLog = {
  id: string;
  username: string | null;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  method: string | null;
  path: string | null;
  ip: string | null;
  userAgent: string | null;
  result: string;
  detail: Record<string, unknown> | null;
  createdAt: string;
};

const PAGE_SIZE = 20;

export default function AdminLogsPage() {
  const [records, setRecords] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [username, setUsername] = useState('');
  const [action, setAction] = useState('');
  const [filters, setFilters] = useState({ username: '', action: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (targetPage: number, f: { username: string; action: string }) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        pageSize: String(PAGE_SIZE),
      });
      if (f.username) params.set('username', f.username);
      if (f.action) params.set('action', f.action);
      const data = await apiFetch<{ total: number; records: AuditLog[] }>(
        `/api/admin/audit?${params.toString()}`,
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
    void load(page, filters);
  }, [load, page, filters]);

  function handleSearch(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setFilters({ username: username.trim(), action: action.trim() });
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">全站操作日志</h1>
          <p className="mt-1 text-sm text-slate-500">查看所有用户的登录、端点、规则、重放与管理员操作记录。</p>
        </div>
        <form onSubmit={handleSearch} className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input w-40 pl-9"
              placeholder="用户名"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>
          <input
            className="input w-52"
            placeholder="动作，如 auth.login"
            value={action}
            onChange={(e) => setAction(e.target.value)}
          />
          <button type="submit" className="btn-secondary">
            筛选
          </button>
        </form>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 text-sm text-slate-600">
          <span className="inline-flex items-center gap-2">
            <ScrollText className="h-4 w-4" /> 共 {total} 条记录
          </span>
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
                <th>时间</th>
                <th>用户</th>
                <th>动作</th>
                <th>对象</th>
                <th>请求</th>
                <th>IP</th>
                <th>结果</th>
                <th>详情</th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id}>
                  <td className="whitespace-nowrap text-xs">{formatDateTime(record.createdAt)}</td>
                  <td className="text-xs font-medium text-slate-700">{record.username ?? '-'}</td>
                  <td>
                    <span className="badge-blue font-mono">{record.action}</span>
                  </td>
                  <td className="text-xs">
                    {record.resourceType ?? '-'}
                    {record.resourceId && (
                      <span className="block font-mono text-[11px] text-slate-400">
                        {record.resourceId.slice(0, 8)}…
                      </span>
                    )}
                  </td>
                  <td className="max-w-[220px] text-xs">
                    <span className="font-mono font-medium text-slate-700">{record.method}</span>{' '}
                    <span className="break-all text-slate-500">{record.path}</span>
                    {record.userAgent && (
                      <span className="mt-0.5 block max-w-[200px] truncate text-[11px] text-slate-400" title={record.userAgent}>
                        {record.userAgent}
                      </span>
                    )}
                  </td>
                  <td className="font-mono text-xs">{record.ip}</td>
                  <td>
                    {record.result === 'success' ? (
                      <span className="badge-green">成功</span>
                    ) : (
                      <span className="badge-red">失败</span>
                    )}
                  </td>
                  <td className="max-w-[200px] truncate font-mono text-[11px] text-slate-400">
                    {record.detail ? JSON.stringify(record.detail) : '-'}
                  </td>
                </tr>
              ))}
              {records.length === 0 && !loading && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-400">
                    暂无日志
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
