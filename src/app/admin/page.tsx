'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Loader2,
  Repeat2,
  ScrollText,
  Users,
  Webhook,
} from 'lucide-react';
import {
  apiFetch,
  auditToneClass,
  formatDateTime,
  getAuditActionMeta,
} from '@/lib/client';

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
        setError(err instanceof Error ? err.message : '加载管理数据失败');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const sevenDayTotal = useMemo(
    () => (stats ? stats.trend.reduce((sum, item) => sum + item.count, 0) : 0),
    [stats],
  );

  if (loading) {
    return (
      <div className="card flex items-center justify-center py-20 text-sm text-slate-400">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" /> 正在汇总全站运行指标…
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
        {error || '加载失败'}
      </div>
    );
  }

  const cards = [
    {
      label: '注册用户数',
      value: stats.users,
      icon: Users,
      tone: 'bg-blue-50 text-blue-600 ring-blue-200/70',
      href: '/admin/users',
    },
    {
      label: 'Webhook 端点数',
      value: stats.endpoints,
      icon: Webhook,
      tone: 'bg-emerald-50 text-emerald-600 ring-emerald-200/70',
      href: '/app',
    },
    {
      label: '累计捕获请求',
      value: stats.requests,
      icon: Activity,
      tone: 'bg-indigo-50 text-indigo-600 ring-indigo-200/70',
    },
    {
      label: '请求重放次数',
      value: stats.replays,
      icon: Repeat2,
      tone: 'bg-amber-50 text-amber-600 ring-amber-200/70',
    },
    {
      label: '审计日志总量',
      value: stats.auditLogs,
      icon: ScrollText,
      tone: 'bg-sky-50 text-sky-600 ring-sky-200/70',
      href: '/admin/logs',
    },
  ];

  const maxCount = Math.max(1, ...stats.trend.map((item) => item.count));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">全站运行概览</h1>
          <p className="mt-1 text-sm text-slate-500">
            实时监控注册用户规模、Webhook 流量趋势、重放频次与全平台安全审计动态。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/admin/users" className="btn-secondary btn-sm">
            管理用户 <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link href="/admin/logs" className="btn-soft btn-sm">
            查看全站日志 <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((card) => (
          <div key={card.label} className="card flex items-center gap-4 p-5">
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${card.tone}`}
            >
              <card.icon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-500">{card.label}</p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums text-slate-900">{card.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Trend Chart + Recent Audit Feed */}
      <div className="grid gap-6 lg:grid-cols-[1.12fr_0.88fr]">
        <section className="card flex flex-col p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-blue-600" />
              <h2 className="text-base font-semibold text-slate-900">近 7 天 Webhook 捕获趋势</h2>
            </div>
            <span className="badge-blue">近 7 日合计 {sevenDayTotal} 次</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            按自然日统计全平台各端点接收的 HTTP 回调总量与峰值分布
          </p>

          {stats.trend.length === 0 ? (
            <p className="py-20 text-center text-sm text-slate-400">近 7 天暂无捕获流量数据</p>
          ) : (
            <div className="mt-5 flex flex-1 flex-col">
              <div className="relative flex min-h-[260px] flex-1 items-end gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 px-5 pb-4 pt-10 sm:gap-6">
                {stats.trend.map((item) => {
                  const pct = item.count === 0 ? 6 : Math.max(14, Math.round((item.count / maxCount) * 100));
                  return (
                    <div key={item.day} className="flex h-full flex-1 flex-col items-center justify-end gap-2.5">
                      <span className="rounded-md bg-white px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-700 shadow-2xs ring-1 ring-slate-200/80">
                        {item.count}
                      </span>
                      <div className="flex h-44 w-full max-w-[52px] items-end rounded-xl bg-blue-100/60 p-1">
                        <div
                          className={`w-full rounded-lg transition-all ${
                            item.count > 0
                              ? 'bg-gradient-to-t from-blue-600 to-sky-400 shadow-xs'
                              : 'bg-slate-200'
                          }`}
                          style={{ height: `${pct}%` }}
                          title={`${item.day}: ${item.count} 次请求`}
                        />
                      </div>
                      <span className="font-mono text-xs font-medium text-slate-500">{item.day.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3">
                <div className="surface-muted p-3">
                  <p className="text-[11px] text-slate-500">单日最高峰值</p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-800">{maxCount} 次</p>
                </div>
                <div className="surface-muted p-3">
                  <p className="text-[11px] text-slate-500">有流量活跃天数</p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-800">
                    {stats.trend.filter((d) => d.count > 0).length} 天
                  </p>
                </div>
                <div className="surface-muted p-3">
                  <p className="text-[11px] text-slate-500">日均捕获请求</p>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-800">
                    {(sevenDayTotal / Math.max(1, stats.trend.length)).toFixed(1)} 次
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200/85 px-5 py-4">
            <div className="flex items-center gap-2">
              <ScrollText className="h-4 w-4 text-indigo-600" />
              <h2 className="text-base font-semibold text-slate-900">最新安全与业务审计</h2>
            </div>
            <Link href="/admin/logs" className="text-xs font-medium text-blue-600 hover:underline">
              全部记录
            </Link>
          </div>

          <div className="divide-y divide-slate-100">
            {recentLogs.length === 0 ? (
              <p className="px-5 py-12 text-center text-sm text-slate-400">暂无操作日志</p>
            ) : (
              recentLogs.map((log) => {
                const meta = getAuditActionMeta(log.action);
                return (
                  <div key={log.id} className="flex items-start justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-800">
                          {log.username ?? '匿名访客'}
                        </span>
                        <span className={auditToneClass(meta.tone)}>{meta.label}</span>
                        {log.result !== 'success' && <span className="badge-red">失败</span>}
                      </div>
                      <p className="mt-1 truncate font-mono text-[11px] text-slate-400">
                        {log.method ?? '-'} {log.path ?? '-'} · IP {log.ip ?? '-'}
                      </p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-[11px] tabular-nums text-slate-400">
                      {formatDateTime(log.createdAt)}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
