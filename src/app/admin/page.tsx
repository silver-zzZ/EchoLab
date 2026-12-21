'use client';

import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Loader2,
  Repeat2,
  ScrollText,
  Users,
  Webhook,
} from 'lucide-react';
import { apiFetch, formatDateTime } from '@/lib/client';

type Stats = {
  users: number;
  endpoints: number;
  requests: number;
  replays: number;
  auditLogs: number;
  trend: Array<{ day: string; count: number }>;
};

type AuditLog = {
  id: string;
  username: string | null;
  action: string;
  method: string | null;
  path: string | null;
  ip: string | null;
  result: string;
  createdAt: string;
};

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recentLogs, setRecentLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [statsData, logsData] = await Promise.all([
          apiFetch<Stats>('/api/admin/stats'),
          apiFetch<{ records: AuditLog[] }>('/api/admin/audit?page=1&pageSize=8'),
        ]);
        setStats(statsData);
        setRecentLogs(logsData.records);
      } catch (err) {
        setError(err instanceof Error ? err.message : '加载失败');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> 加载管理数据…
      </div>
    );
  }

  if (error || !stats) {
    return <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error || '加载失败'}</div>;
  }

  const cards = [
    { label: '注册用户', value: stats.users, icon: Users, tone: 'bg-sky-50 text-sky-700' },
    { label: 'Webhook 端点', value: stats.endpoints, icon: Webhook, tone: 'bg-emerald-50 text-emerald-700' },
    { label: '捕获请求', value: stats.requests, icon: Activity, tone: 'bg-amber-50 text-amber-700' },
    { label: '重放次数', value: stats.replays, icon: Repeat2, tone: 'bg-violet-50 text-violet-700' },
    { label: '审计日志', value: stats.auditLogs, icon: ScrollText, tone: 'bg-slate-100 text-slate-700' },
  ];

  const maxCount = Math.max(1, ...stats.trend.map((item) => item.count));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">管理概览</h1>
        <p className="mt-1 text-sm text-slate-500">全站用户、流量与审计日志概览。</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((card) => (
          <div key={card.label} className="card flex items-center gap-4 p-5">
            <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${card.tone}`}>
              <card.icon className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs text-slate-500">{card.label}</p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums text-slate-900">{card.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="card p-6">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">近 7 天请求趋势</h2>
          </div>
          {stats.trend.length === 0 ? (
            <p className="py-16 text-center text-sm text-slate-400">近 7 天暂无捕获请求</p>
          ) : (
            <div className="mt-6 flex h-56 items-end gap-4">
              {stats.trend.map((item) => (
                <div key={item.day} className="flex flex-1 flex-col items-center gap-2">
                  <span className="text-xs font-medium tabular-nums text-slate-600">{item.count}</span>
                  <div className="flex h-40 w-full items-end rounded-t-lg bg-slate-100">
                    <div
                      className="w-full rounded-t-lg bg-gradient-to-t from-sky-500 to-sky-400"
                      style={{ height: `${Math.max(4, Math.round((item.count / maxCount) * 100))}%` }}
                      title={`${item.day}: ${item.count}`}
                    />
                  </div>
                  <span className="text-[11px] text-slate-400">{item.day.slice(5)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
            <ScrollText className="h-4 w-4 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">最近操作</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {recentLogs.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-slate-400">暂无日志</p>
            ) : (
              recentLogs.map((log) => (
                <div key={log.id} className="flex items-start justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm text-slate-800">
                      <span className="font-medium">{log.username ?? '匿名'}</span>{' '}
                      <span className="font-mono text-xs text-sky-700">{log.action}</span>
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-400">
                      {log.method} {log.path} · {log.ip}
                    </p>
                  </div>
                  <span className="shrink-0 whitespace-nowrap text-[11px] text-slate-400">
                    {formatDateTime(log.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
