'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Activity,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  Search,
  Trash2,
  Webhook,
} from 'lucide-react';
import { apiFetch, copyText, formatDateTime } from '@/lib/client';

type EndpointRecord = {
  id: string;
  name: string;
  description: string | null;
  token: string;
  isActive: boolean;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  requestCount: number;
  hookPath: string;
};

export default function EndpointsPage() {
  const [records, setRecords] = useState<EndpointRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [origin, setOrigin] = useState('');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async (kw = '') => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<{ total: number; records: EndpointRecord[] }>(
        `/api/endpoints?page=1&pageSize=50&keyword=${encodeURIComponent(kw)}`,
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
    setOrigin(window.location.origin);
    void load();
  }, [load]);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setCreating(true);
    setError('');
    setNotice('');
    try {
      const created = await apiFetch<EndpointRecord>('/api/endpoints', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description: description || undefined,
          expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
        }),
      });
      setName('');
      setDescription('');
      setExpiresAt('');
      setNotice(`端点「${created.name}」创建成功`);
      await load(keyword);
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建失败');
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(id: string, endpointName: string) {
    if (!window.confirm(`确定删除端点「${endpointName}」？其规则与抓包记录会一并删除。`)) return;
    setError('');
    try {
      await apiFetch(`/api/endpoints/${id}`, { method: 'DELETE' });
      await load(keyword);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
    }
  }

  async function handleCopy(endpoint: EndpointRecord) {
    const url = `${origin}${endpoint.hookPath}`;
    const copied = await copyText(url);
    if (copied) {
      setNotice('接收地址已复制到剪贴板');
      setTimeout(() => setNotice(''), 2000);
    } else {
      setError('复制失败，请手动复制');
    }
  }

  function handleSearch(event: FormEvent) {
    event.preventDefault();
    void load(keyword);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">我的 Webhook 端点</h1>
          <p className="mt-1 text-sm text-slate-500">
            创建端点并把接收地址配置到你的第三方服务，所有请求都会实时出现在面板里。
          </p>
        </div>
        <form onSubmit={handleSearch} className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input w-56 pl-9"
              placeholder="搜索端点名称"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </div>
          <button type="submit" className="btn-secondary">
            搜索
          </button>
        </form>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {notice}
        </div>
      )}

      <section className="card p-5">
        <div className="flex items-center gap-2">
          <Plus className="h-4 w-4 text-slate-700" />
          <h2 className="text-base font-semibold text-slate-900">新建端点</h2>
        </div>
        <form onSubmit={handleCreate} className="mt-4 grid gap-4 md:grid-cols-[1.1fr_1.6fr_1fr_auto] md:items-end">
          <div>
            <label className="label" htmlFor="ep-name">
              端点名称 <span className="text-red-500">*</span>
            </label>
            <input
              id="ep-name"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：订单支付回调"
              required
              maxLength={100}
            />
          </div>
          <div>
            <label className="label" htmlFor="ep-desc">
              描述
            </label>
            <input
              id="ep-desc"
              className="input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="可选：说明这个端点的用途"
              maxLength={500}
            />
          </div>
          <div>
            <label className="label" htmlFor="ep-expire">
              过期时间（可选）
            </label>
            <input
              id="ep-expire"
              type="datetime-local"
              className="input"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
            />
          </div>
          <button type="submit" disabled={creating} className="btn-primary h-[38px]">
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {creating ? '创建中…' : '创建端点'}
          </button>
        </form>
      </section>

      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>共 {total} 个端点</span>
        {loading && (
          <span className="inline-flex items-center gap-1.5 text-xs">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> 加载中…
          </span>
        )}
      </div>

      {records.length === 0 && !loading ? (
        <div className="card flex flex-col items-center justify-center p-12 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <Webhook className="h-6 w-6" />
          </span>
          <h3 className="mt-4 text-base font-semibold text-slate-900">还没有端点</h3>
          <p className="mt-1 text-sm text-slate-500">在上方填写名称，创建你的第一个 Webhook 调试端点。</p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {records.map((endpoint) => {
            const expired =
              endpoint.expiresAt !== null && new Date(endpoint.expiresAt).getTime() <= Date.now();
            const active = endpoint.isActive && !expired;
            const hookUrl = `${origin}${endpoint.hookPath}`;
            return (
              <article key={endpoint.id} className="card flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-base font-semibold text-slate-900">
                        {endpoint.name}
                      </h3>
                      {active ? (
                        <span className="badge-green">● 接收中</span>
                      ) : (
                        <span className="badge-red">{expired ? '已过期' : '已停用'}</span>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-slate-500">
                      {endpoint.description || '暂无描述'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(endpoint.id, endpoint.name)}
                    className="btn-danger btn-sm shrink-0"
                    title="删除端点"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-4 rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                    接收地址（ANY）
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate font-mono text-xs text-slate-700">
                      {hookUrl || endpoint.hookPath}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopy(endpoint)}
                      className="btn-secondary btn-sm shrink-0"
                    >
                      <Copy className="h-3.5 w-3.5" /> 复制
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="inline-flex items-center gap-1">
                      <Activity className="h-3.5 w-3.5" /> {endpoint.requestCount} 次请求
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" /> {formatDateTime(endpoint.createdAt)}
                    </span>
                  </div>
                  <Link href={`/app/endpoints/${endpoint.id}`} className="btn-primary btn-sm">
                    进入调试面板 <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
