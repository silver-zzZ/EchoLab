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
  describeUserAgent,
  formatDateTime,
  getAuditActionMeta,
} from '@/lib/client';
import { Modal } from '@/components/Modal';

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
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [filters, setFilters] = useState({ username: '', action: '', startTime: '', endTime: '' });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewing, setViewing] = useState<AuditLog | null>(null);

  const load = useCallback(
    async (
      targetPage: number,
      f: { username: string; action: string; startTime: string; endTime: string },
    ) => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          pageSize: String(PAGE_SIZE),
        });
        if (f.username) params.set('username', f.username);
        if (f.action) params.set('action', f.action);
        if (f.startTime) params.set('startTime', f.startTime);
        if (f.endTime) params.set('endTime', f.endTime);

        const data = await apiFetch<{ total: number; records: AuditLog[] }>(
          `/api/admin/audit?${params.toString()}`,
        );
        setRecords(data.records);
        setTotal(data.total);
      } catch (err) {
        setError(err instanceof Error ? err.message : '加载审计日志失败');
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void load(page, filters);
  }, [load, page, filters]);

  function handleSearch(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setFilters({
      username: username.trim(),
      action: action.trim(),
      startTime,
      endTime,
    });
  }

  function handleReset() {
    setUsername('');
    setAction('');
    setStartTime('');
    setEndTime('');
    setPage(1);
    setFilters({ username: '', action: '', startTime: '', endTime: '' });
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">全站操作审计中心</h1>
        <p className="mt-1 text-sm text-slate-500">
          统一检索所有用户的登录认证、会话撤销、Webhook 端点与规则变更、重放操作及管理员治理轨迹。
        </p>
      </div>

      {/* Multi-Criteria Filter */}
      <form onSubmit={handleSearch} className="card p-4 sm:p-5">
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-[1fr_1.2fr_0.9fr_0.9fr_auto]">
          <div>
            <label className="label" htmlFor="log-user">
              操作用户
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="log-user"
                className="input pl-9"
                placeholder="用户名模糊搜索"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="log-action">
              动作分类
            </label>
            <select
              id="log-action"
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
            <label className="label" htmlFor="log-start">
              起始日期
            </label>
            <input
              id="log-start"
              type="date"
              className="input"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="log-end">
              截止日期
            </label>
            <input
              id="log-end"
              type="date"
              className="input"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
            />
          </div>
          <div className="flex items-end gap-2">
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

      {/* Global Audit Table */}
      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200/85 px-5 py-3.5 text-sm font-medium text-slate-700">
          <span className="inline-flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-indigo-600" /> 共 {total} 条全站操作记录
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
                <th>时间</th>
                <th>操作者</th>
                <th>动作</th>
                <th>目标资源</th>
                <th>请求接口 / 客户端</th>
                <th>来源 IP</th>
                <th>结果</th>
                <th className="text-right">详情</th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => {
                const meta = getAuditActionMeta(record.action);
                return (
                  <tr key={record.id}>
                    <td className="whitespace-nowrap text-xs tabular-nums text-slate-600">
                      {formatDateTime(record.createdAt)}
                    </td>
                    <td>
                      <span className="font-mono text-xs font-semibold text-slate-800">
                        {record.username ? `@${record.username}` : '匿名'}
                      </span>
                    </td>
                    <td>
                      <div className="flex flex-col items-start gap-0.5">
                        <span className={auditToneClass(meta.tone)}>{meta.label}</span>
                        <span className="font-mono text-[11px] text-slate-400">{record.action}</span>
                      </div>
                    </td>
                    <td className="text-xs text-slate-600">
                      <span>{record.resourceType ?? '-'}</span>
                      {record.resourceId && (
                        <span className="block font-mono text-[11px] text-slate-400">
                          {record.resourceId.slice(0, 10)}…
                        </span>
                      )}
                    </td>
                    <td className="max-w-[230px] text-xs">
                      {record.method ? (
                        <div>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            {record.method}
                          </span>{' '}
                          <span className="break-all font-mono text-slate-500">{record.path}</span>
                        </div>
                      ) : (
                        '-'
                      )}
                      {record.userAgent && (
                        <span
                          className="mt-0.5 block text-[11px] text-slate-400"
                          title={record.userAgent}
                        >
                          {describeUserAgent(record.userAgent).summary}
                        </span>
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
              })}
              {records.length === 0 && !loading && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-slate-400">
                    暂无符合条件的操作日志
                  </td>
                </tr>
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
        title="全站审计日志详情"
        subtitle={viewing ? `记录 ID: ${viewing.id}` : undefined}
      >
        {viewing && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5">
              <div>
                <p className="text-slate-400">操作者</p>
                <p className="mt-0.5 font-mono font-semibold text-slate-800">
                  {viewing.username ? `@${viewing.username}` : '匿名访客'}
                </p>
              </div>
              <div>
                <p className="text-slate-400">发生时间</p>
                <p className="mt-0.5 font-mono text-slate-800">{formatDateTime(viewing.createdAt)}</p>
              </div>
              <div>
                <p className="text-slate-400">操作动作</p>
                <p className="mt-0.5 font-semibold text-slate-800">
                  {getAuditActionMeta(viewing.action).label} ({viewing.action})
                </p>
              </div>
              <div>
                <p className="text-slate-400">来源 IP / 状态</p>
                <p className="mt-0.5 font-mono text-slate-700">
                  {viewing.ip ?? '-'} · {viewing.result === 'success' ? '成功' : '失败'}
                </p>
              </div>
            </div>
            {viewing.userAgent && (
              <div>
                <p className="mb-1 font-medium text-slate-600">完整 User-Agent</p>
                <p className="rounded-xl border border-slate-200/80 bg-slate-50 p-2.5 font-mono text-[11px] break-all text-slate-600">
                  {viewing.userAgent}
                </p>
              </div>
            )}
            <div>
              <p className="mb-1 font-medium text-slate-600">审计元数据（JSON）</p>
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
