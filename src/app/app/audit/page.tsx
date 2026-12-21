'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  RotateCcw,
  ScrollText,
  Search,
} from 'lucide-react';
import {
  apiFetch,
  AUDIT_ACTION_OPTIONS,
  auditToneClass,
  formatDateTime,
  getAuditActionMeta,
} from '@/lib/client';
import { Modal } from '@/components/Modal';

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

const PAGE_SIZE = 15;

export default function MyAuditPage() {
  const [records, setRecords] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);

  const [action, setAction] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [applied, setApplied] = useState({ action: '', startTime: '', endTime: '' });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewing, setViewing] = useState<AuditLog | null>(null);

  const load = useCallback(
    async (targetPage: number, filters: { action: string; startTime: string; endTime: string }) => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          pageSize: String(PAGE_SIZE),
        });
        if (filters.action) params.set('action', filters.action);
        if (filters.startTime) params.set('startTime', filters.startTime);
        if (filters.endTime) params.set('endTime', filters.endTime);

        const data = await apiFetch<{ total: number; records: AuditLog[] }>(
          `/api/audit/me?${params.toString()}`,
        );
        setRecords(data.records);
        setTotal(data.total);
      } catch (err) {
        setError(err instanceof Error ? err.message : '加载操作记录失败');
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void load(page, applied);
  }, [load, page, applied]);

  function handleFilter(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setApplied({ action: action.trim(), startTime, endTime });
  }

  function handleReset() {
    setAction('');
    setStartTime('');
    setEndTime('');
    setPage(1);
    setApplied({ action: '', startTime: '', endTime: '' });
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">我的操作记录</h1>
        <p className="mt-1 text-sm text-slate-500">
          全量记录当前账号的登录登出、资料改密、会话下线、端点与规则配置及请求重放行为，保障操作可追溯。
        </p>
      </div>

      {/* Filter Card */}
      <form onSubmit={handleFilter} className="card p-4 sm:p-5">
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_auto]">
          <div>
            <label className="label" htmlFor="audit-action">
              操作类型
            </label>
            <select
              id="audit-action"
              className="input"
              value={action}
              onChange={(e) => setAction(e.target.value)}
            >
              {AUDIT_ACTION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="audit-start">
              起始日期
            </label>
            <input
              id="audit-start"
              type="date"
              className="input"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="audit-end">
              截止日期
            </label>
            <input
              id="audit-end"
              type="date"
              className="input"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
            />
          </div>
          <div className="flex items-end gap-2">
            <button type="submit" className="btn-primary">
              <Search className="h-4 w-4" /> 筛选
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

      {/* Logs Table */}
      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200/85 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <ScrollText className="h-4 w-4 text-blue-600" /> 共检索到 {total} 条审计记录
          </div>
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
                <th>发生时间</th>
                <th>操作动作</th>
                <th>资源对象</th>
                <th>HTTP 请求</th>
                <th>来源 IP</th>
                <th>执行结果</th>
                <th className="text-right">附加详情</th>
              </tr>
            </thead>
            <tbody>
              {records.length === 0 && !loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-slate-400">
                    当前筛选条件下暂无操作记录
                  </td>
                </tr>
              ) : (
                records.map((record) => {
                  const meta = getAuditActionMeta(record.action);
                  return (
                    <tr key={record.id}>
                      <td className="whitespace-nowrap text-xs tabular-nums text-slate-600">
                        {formatDateTime(record.createdAt)}
                      </td>
                      <td>
                        <div className="flex flex-col items-start gap-0.5">
                          <span className={auditToneClass(meta.tone)}>{meta.label}</span>
                          <span className="font-mono text-[11px] text-slate-400">{record.action}</span>
                        </div>
                      </td>
                      <td className="text-xs text-slate-600">
                        <span className="font-medium">{record.resourceType ?? '-'}</span>
                        {record.resourceId && (
                          <span className="block font-mono text-[11px] text-slate-400">
                            {record.resourceId.slice(0, 10)}…
                          </span>
                        )}
                      </td>
                      <td className="max-w-[240px] text-xs">
                        {record.method ? (
                          <>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                              {record.method}
                            </span>{' '}
                            <span className="break-all font-mono text-slate-500">{record.path}</span>
                          </>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="font-mono text-xs text-slate-600">{record.ip ?? '-'}</td>
                      <td>
                        {record.result === 'success' ? (
                          <span className="badge-green">成功</span>
                        ) : (
                          <span className="badge-red">失败</span>
                        )}
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          onClick={() => setViewing(record)}
                          className="btn-secondary btn-sm"
                        >
                          <Eye className="h-3.5 w-3.5" /> 查看
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          <span>
            第 {page} / {totalPages} 页 · 每页 {PAGE_SIZE} 条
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

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title="操作审计记录详情"
        subtitle={viewing ? `记录 ID: ${viewing.id}` : undefined}
      >
        {viewing && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5">
              <div>
                <p className="text-slate-400">操作动作</p>
                <p className="mt-0.5 font-semibold text-slate-800">
                  {getAuditActionMeta(viewing.action).label} ({viewing.action})
                </p>
              </div>
              <div>
                <p className="text-slate-400">发生时间</p>
                <p className="mt-0.5 font-mono text-slate-800">{formatDateTime(viewing.createdAt)}</p>
              </div>
              <div>
                <p className="text-slate-400">请求路径</p>
                <p className="mt-0.5 break-all font-mono text-slate-700">
                  {viewing.method ?? '-'} {viewing.path ?? '-'}
                </p>
              </div>
              <div>
                <p className="text-slate-400">来源 IP / 结果</p>
                <p className="mt-0.5 font-mono text-slate-700">
                  {viewing.ip ?? '-'} · {viewing.result === 'success' ? '成功' : '失败'}
                </p>
              </div>
            </div>
            {viewing.userAgent && (
              <div>
                <p className="mb-1 font-medium text-slate-600">客户端 User-Agent</p>
                <p className="rounded-xl border border-slate-200/80 bg-slate-50 p-2.5 font-mono text-[11px] break-all text-slate-600">
                  {viewing.userAgent}
                </p>
              </div>
            )}
            <div>
              <p className="mb-1 font-medium text-slate-600">上下文结构化详情（JSON）</p>
              <pre className="code-block max-h-56 whitespace-pre-wrap">
                {viewing.detail ? JSON.stringify(viewing.detail, null, 2) : '无附加元数据'}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
