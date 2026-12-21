'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Search,
  Send,
  Terminal,
  Trash2,
  Webhook,
} from 'lucide-react';
import { apiFetch, copyText, formatDateTime, formatRelativeTime } from '@/lib/client';
import { ConfirmDialog, Modal } from '@/components/Modal';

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

const QUICK_PRESETS = [
  { name: '订单支付回调', desc: '接收收银台支付成功、退款与对账状态回调通知' },
  { name: 'GitHub 仓库事件', desc: '接收 Push / Pull Request / Release 自动构建钩子' },
  { name: '设备监控告警流', desc: '接收边缘网关状态上报与阈值越限告警回调' },
];

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function EndpointsPage() {
  const [records, setRecords] = useState<EndpointRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [origin, setOrigin] = useState('');

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [creating, setCreating] = useState(false);

  // Edit modal
  const [editing, setEditing] = useState<EndpointRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editExpires, setEditExpires] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirm
  const [deletingTarget, setDeletingTarget] = useState<EndpointRecord | null>(null);
  const [deletingPending, setDeletingPending] = useState(false);

  // Quick test ping
  const [sendingId, setSendingId] = useState<string | null>(null);

  const flashNotice = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((prev) => (prev === msg ? '' : prev)), 2800);
  }, []);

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
      setError(err instanceof Error ? err.message : '加载端点列表失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setOrigin(window.location.origin);
    void load();
  }, [load]);

  const filteredRecords = useMemo(() => {
    return records.filter((ep) => {
      const expired = ep.expiresAt !== null && new Date(ep.expiresAt).getTime() <= Date.now();
      const active = ep.isActive && !expired;
      if (statusFilter === 'active') return active;
      if (statusFilter === 'inactive') return !active;
      return true;
    });
  }, [records, statusFilter]);

  const summary = useMemo(() => {
    let activeCount = 0;
    let totalCaptures = 0;
    for (const ep of records) {
      const expired = ep.expiresAt !== null && new Date(ep.expiresAt).getTime() <= Date.now();
      if (ep.isActive && !expired) activeCount += 1;
      totalCaptures += ep.requestCount;
    }
    return { activeCount, totalCaptures };
  }, [records]);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setCreating(true);
    setError('');
    try {
      const created = await apiFetch<EndpointRecord>('/api/endpoints', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
          expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
        }),
      });
      setName('');
      setDescription('');
      setExpiresAt('');
      setCreateOpen(false);
      flashNotice(`端点「${created.name}」已创建，可立即接收请求`);
      await load(keyword);
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建失败');
    } finally {
      setCreating(false);
    }
  }

  function openEditModal(ep: EndpointRecord) {
    setEditing(ep);
    setEditName(ep.name);
    setEditDesc(ep.description ?? '');
    setEditExpires(toDatetimeLocalValue(ep.expiresAt));
  }

  async function handleSaveEdit(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    setError('');
    try {
      await apiFetch(`/api/endpoints/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          description: editDesc.trim() || null,
          expiresAt: editExpires ? new Date(editExpires).toISOString() : null,
        }),
      });
      setEditing(null);
      flashNotice('端点配置已保存');
      await load(keyword);
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleToggleActive(ep: EndpointRecord) {
    setError('');
    try {
      await apiFetch(`/api/endpoints/${ep.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !ep.isActive }),
      });
      flashNotice(ep.isActive ? `已暂停端点「${ep.name}」` : `已启用端点「${ep.name}」`);
      await load(keyword);
    } catch (err) {
      setError(err instanceof Error ? err.message : '切换状态失败');
    }
  }

  async function confirmDelete() {
    if (!deletingTarget) return;
    setDeletingPending(true);
    setError('');
    try {
      await apiFetch(`/api/endpoints/${deletingTarget.id}`, { method: 'DELETE' });
      flashNotice(`已删除端点「${deletingTarget.name}」`);
      setDeletingTarget(null);
      await load(keyword);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
    } finally {
      setDeletingPending(false);
    }
  }

  async function handleCopyUrl(ep: EndpointRecord) {
    const url = `${origin}${ep.hookPath}`;
    const ok = await copyText(url);
    if (ok) flashNotice('接收地址已复制到剪贴板');
    else setError('复制失败，请手动选中复制');
  }

  async function handleCopyCurl(ep: EndpointRecord) {
    const url = `${origin}${ep.hookPath}`;
    const cmd = `curl -X POST "${url}" -H "Content-Type: application/json" -H "X-Event: order.paid" -d '{"event":"order.paid","orderId":10086,"amount":99.5}'`;
    const ok = await copyText(cmd);
    if (ok) flashNotice('cURL 调试命令已复制');
    else setError('复制失败，请手动复制');
  }

  async function handleSendSample(ep: EndpointRecord) {
    setSendingId(ep.id);
    setError('');
    try {
      const res = await fetch(ep.hookPath, {
        method: 'POST',
        credentials: 'omit',
        headers: {
          'Content-Type': 'application/json',
          'X-Event': 'order.paid',
          'X-EchoLab-Simulator': 'workspace-quick-send',
        },
        body: JSON.stringify({
          event: 'order.paid',
          orderId: Math.floor(10000 + Math.random() * 90000),
          amount: 128.0,
          sentAt: new Date().toISOString(),
        }),
      });
      flashNotice(`已向「${ep.name}」发送示例回调，响应 HTTP ${res.status}`);
      await load(keyword);
    } catch (err) {
      setError(err instanceof Error ? err.message : '发送示例请求失败');
    } finally {
      setSendingId(null);
    }
  }

  function handleSearch(event: FormEvent) {
    event.preventDefault();
    void load(keyword.trim());
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">我的 Webhook 端点</h1>
          <p className="mt-1 text-sm text-slate-500">
            每个端点拥有唯一接收地址，可在线发送模拟回调、实时观测捕获流量并配置可编程 Mock 响应。
          </p>
        </div>
        <button type="button" onClick={() => setCreateOpen(true)} className="btn-primary shrink-0">
          <Plus className="h-4 w-4" />
          新建调试端点
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card flex items-center gap-4 p-4 sm:p-5">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-inset ring-blue-200/70">
            <Webhook className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-medium text-slate-500">端点总数</p>
            <p className="mt-0.5 text-2xl font-bold tabular-nums text-slate-900">{total}</p>
          </div>
        </div>
        <div className="card flex items-center gap-4 p-4 sm:p-5">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-200/70">
            <CheckCircle2 className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-medium text-slate-500">正在接收（活跃）</p>
            <p className="mt-0.5 text-2xl font-bold tabular-nums text-slate-900">{summary.activeCount}</p>
          </div>
        </div>
        <div className="card flex items-center gap-4 p-4 sm:p-5">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-200/70">
            <Activity className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-medium text-slate-500">累计捕获请求</p>
            <p className="mt-0.5 text-2xl font-bold tabular-nums text-slate-900">{summary.totalCaptures}</p>
          </div>
        </div>
      </div>

      {/* Feedback Banners */}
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

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="inline-flex rounded-xl border border-slate-200/90 bg-white p-1 shadow-2xs">
          {[
            { key: 'all', label: `全部 (${records.length})` },
            { key: 'active', label: `接收中 (${summary.activeCount})` },
            { key: 'inactive', label: `已停用/过期 (${records.length - summary.activeCount})` },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setStatusFilter(item.key as 'all' | 'active' | 'inactive')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                statusFilter === item.key
                  ? 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/15'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearch} className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input pl-9"
              placeholder="按端点名称检索…"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </div>
          <button type="submit" className="btn-secondary">
            查询
          </button>
        </form>
      </div>

      {/* Endpoint Cards */}
      {loading ? (
        <div className="card flex items-center justify-center py-16 text-sm text-slate-400">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" /> 正在加载端点数据…
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="card flex flex-col items-center justify-center p-12 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
            <Webhook className="h-6 w-6" />
          </span>
          <h3 className="mt-4 text-base font-semibold text-slate-900">
            {records.length === 0 ? '还没有创建任何端点' : '当前筛选条件下没有端点'}
          </h3>
          <p className="mt-1 max-w-md text-sm text-slate-500">
            点击右上角「新建调试端点」即可生成唯一接收地址，并立即体验实时捕获与可编程 Mock 规则。
          </p>
          {records.length === 0 && (
            <button type="button" onClick={() => setCreateOpen(true)} className="btn-primary mt-5">
              <Plus className="h-4 w-4" /> 立即创建第一个端点
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filteredRecords.map((endpoint) => {
            const expired =
              endpoint.expiresAt !== null && new Date(endpoint.expiresAt).getTime() <= Date.now();
            const active = endpoint.isActive && !expired;
            const hookUrl = `${origin}${endpoint.hookPath}`;
            return (
              <article key={endpoint.id} className="card card-hover flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/app/endpoints/${endpoint.id}`}
                        className="truncate text-base font-semibold text-slate-900 hover:text-blue-600"
                      >
                        {endpoint.name}
                      </Link>
                      {active ? (
                        <span className="badge-green">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> 接收中
                        </span>
                      ) : (
                        <span className="badge-red">{expired ? '已过期' : '已停用'}</span>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                      {endpoint.description || '未填写端点用途说明'}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(endpoint)}
                      className="btn-secondary btn-sm"
                      title="编辑名称、描述与过期时间"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(endpoint)}
                      className="btn-secondary btn-sm"
                      title={endpoint.isActive ? '暂停接收请求' : '恢复接收请求'}
                    >
                      {endpoint.isActive ? (
                        <PauseCircle className="h-3.5 w-3.5 text-amber-600" />
                      ) : (
                        <PlayCircle className="h-3.5 w-3.5 text-emerald-600" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingTarget(endpoint)}
                      className="btn-danger btn-sm"
                      title="删除端点"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="surface-muted mt-4 p-3">
                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                    <span>公共接收地址（支持任意 HTTP 方法）</span>
                    {endpoint.expiresAt && (
                      <span className="text-amber-600">
                        有效期至 {formatDateTime(endpoint.expiresAt)}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <code className="min-w-0 flex-1 truncate rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-700">
                      {hookUrl || endpoint.hookPath}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyUrl(endpoint)}
                      className="btn-secondary btn-sm shrink-0"
                    >
                      <Copy className="h-3.5 w-3.5" /> 复制
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyCurl(endpoint)}
                      className="btn-secondary btn-sm shrink-0"
                      title="复制带 JSON 请求体的 cURL 命令"
                    >
                      <Terminal className="h-3.5 w-3.5" /> cURL
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-3.5">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                      <Activity className="h-3.5 w-3.5 text-blue-600" /> {endpoint.requestCount} 条抓包
                    </span>
                    <span className="inline-flex items-center gap-1" title={formatDateTime(endpoint.createdAt)}>
                      <Clock className="h-3.5 w-3.5 text-slate-400" /> 创建于 {formatRelativeTime(endpoint.createdAt)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {active && (
                      <button
                        type="button"
                        disabled={sendingId === endpoint.id}
                        onClick={() => void handleSendSample(endpoint)}
                        className="btn-soft btn-sm"
                        title="直接向此端点发送一条示例 POST 回调"
                      >
                        {sendingId === endpoint.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        发测试包
                      </button>
                    )}
                    <Link href={`/app/endpoints/${endpoint.id}`} className="btn-primary btn-sm">
                      调试工作台
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create Endpoint Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="新建 Webhook 调试端点"
        subtitle="创建后将自动分配唯一接收 Token，支持实时捕获与 Mock 规则配置"
      >
        <div className="mb-4">
          <p className="mb-2 text-xs font-medium text-slate-500">快速填充常用场景：</p>
          <div className="flex flex-wrap gap-2">
            {QUICK_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => {
                  setName(preset.name);
                  setDescription(preset.desc);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
              >
                + {preset.name}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="label" htmlFor="ep-name">
              端点名称 <span className="text-rose-500">*</span>
            </label>
            <input
              id="ep-name"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：订单支付回调接口"
              required
              maxLength={100}
            />
          </div>
          <div>
            <label className="label" htmlFor="ep-desc">
              用途说明（可选）
            </label>
            <textarea
              id="ep-desc"
              className="input min-h-20 resize-y"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="备注该端点对接的上游系统或联调说明"
              maxLength={500}
            />
          </div>
          <div>
            <label className="label" htmlFor="ep-expire">
              自动过期时间（可选，留空永久有效）
            </label>
            <input
              id="ep-expire"
              type="datetime-local"
              className="input"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
              取消
            </button>
            <button type="submit" disabled={creating} className="btn-primary">
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {creating ? '正在创建…' : '创建端点'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Endpoint Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="编辑端点信息"
        subtitle={editing ? `Token: ${editing.token}` : undefined}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="label" htmlFor="edit-ep-name">
              端点名称 <span className="text-rose-500">*</span>
            </label>
            <input
              id="edit-ep-name"
              className="input"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
              maxLength={100}
            />
          </div>
          <div>
            <label className="label" htmlFor="edit-ep-desc">
              用途说明
            </label>
            <textarea
              id="edit-ep-desc"
              className="input min-h-20 resize-y"
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              placeholder="留空清空描述"
              maxLength={500}
            />
          </div>
          <div>
            <label className="label" htmlFor="edit-ep-expire">
              自动过期时间（清空则永不过期）
            </label>
            <input
              id="edit-ep-expire"
              type="datetime-local"
              className="input"
              value={editExpires}
              onChange={(e) => setEditExpires(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setEditing(null)} className="btn-secondary">
              取消
            </button>
            <button type="submit" disabled={savingEdit} className="btn-primary">
              {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
              保存修改
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(deletingTarget)}
        title="确认删除调试端点"
        description={
          deletingTarget
            ? `确定删除端点「${deletingTarget.name}」吗？其关联的全部 Mock 规则、历史捕获请求与重放记录将一并级联删除，不可恢复。`
            : ''
        }
        confirmLabel="确认删除"
        loading={deletingPending}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeletingTarget(null)}
      />
    </div>
  );
}
