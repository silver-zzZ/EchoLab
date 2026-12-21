'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Loader2, ScrollText, Search } from 'lucide-react';
import { apiFetch, formatDateTime } from '@/lib/client';

type AuditLog = {
  id: string;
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

export default function MyAuditPage() {
  const [records, setRecords] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const [appliedAction, setAppliedAction] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (targetPage: number, actionFilter: string) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        pageSize: String(PAGE_SIZE),
      });
      if (actionFilter) params.set('action', actionFilter);
      const data = await apiFetch<{ total: number; records: AuditLog[] }>(
        `/api/audit/me?${params.toString()}`,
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
    void load(page, appliedAction);
  }, [load, page, appliedAction]);

  function handleSearch(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setAppliedAction(action.trim());
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">我的操作日志</h1>
          <p className="mt-1 text-sm text-slate-500">记录登录、端点、规则、重放等关键操作，便于审计追踪。</p>
        </div>
        <form onSubmit={handleSearch} className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input w-60 pl-9"
              placeholder="按动作筛选，如 endpoint.create"
              value={action}
              onChange={(e) => setAction(e.target.value)}
            />
          </div>
          <button type="submit" className="btn-secondary">
            筛选
          </button>
        </form>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <ScrollText className="h-4 w-4" /> 共 {total} 条记录
          </div>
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
                <th>动作</th>
                <th>对象</th>
                <th>请求</th>
                <th>IP</th>
                <th>结果</th>
                <th>详情</th>
              </tr>
            </thead>
            <tbody>
              {records.length === 0 && !loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-400">
                    暂无操作记录
                  </td>
                </tr>
              ) : (
                records.map((record) => (
                  <tr key={record.id}>
                    <td className="whitespace-nowrap text-xs">{formatDateTime(record.createdAt)}</td>
                    <td>
                      <span className="badge-blue font-mono">{record.action}</span>
                    </td>
                    <td className="text-xs">
                      {record.resourceType ?? '-'}
                      {record.resourceId ? (
                        <span className="block font-mono text-[11px] text-slate-400">
                          {record.resourceId.slice(0, 8)}…
                        </span>
                      ) : null}
                    </td>
                    <td className="max-w-[220px] text-xs">
                      <span className="font-mono font-medium text-slate-700">{record.method}</span>{' '}
                      <span className="break-all text-slate-500">{record.path}</span>
                    </td>
                    <td className="font-mono text-xs">{record.ip}</td>
                    <td>
                      {record.result === 'success' ? (
                        <span className="badge-green">成功</span>
                      ) : (
                        <span className="badge-red">失败</span>
                      )}
                    </td>
                    <td className="max-w-[220px] truncate font-mono text-[11px] text-slate-400">
                      {record.detail ? JSON.stringify(record.detail) : '-'}
                    </td>
                  </tr>
                ))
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
    </div>
  );
}
