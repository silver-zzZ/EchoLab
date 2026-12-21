'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  Braces,
  Copy,
  Loader2,
  Pencil,
  Play,
  Plus,
  Radio,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, copyText, formatBytes, formatDateTime } from '@/lib/client';

type RuleMatch = {
  method?: string;
  path?: string;
  pathPrefix?: string;
  query?: Record<string, string>;
  headers?: Record<string, string>;
  bodyContains?: string;
};

type EndpointDetail = {
  id: string;
  name: string;
  description: string | null;
  token: string;
  isActive: boolean;
  expiresAt: string | null;
  createdAt: string;
  hookPath: string;
  requestCount: number;
  ruleCount: number;
};

type RequestSummary = {
  id: string;
  endpointId?: string;
  method: string;
  path: string;
  responseStatus: number;
  matchedRuleId: string | null;
  bodySize: number;
  contentType?: string | null;
  sourceIp: string;
  receivedAt: string;
};

type RequestDetail = RequestSummary & {
  endpointId: string;
  endpointName: string;
  endpointToken: string;
  query: Record<string, string | string[]>;
  headers: Record<string, string>;
  body: string;
};

type MockRule = {
  id: string;
  endpointId: string;
  name: string;
  priority: number;
  enabled: boolean;
  match: RuleMatch;
  responseStatus: number;
  responseHeaders: Record<string, string>;
  responseBody: string;
  delayMs: number;
  createdAt: string;
};

type ReplayResult = {
  replayId: string;
  targetUrl: string;
  status: number;
  durationMs: number;
  headers: Record<string, string>;
  body: string;
  bodyTruncated: boolean;
};

type RuleFormState = {
  id: string | null;
  name: string;
  priority: string;
  enabled: boolean;
  matchMethod: string;
  matchPath: string;
  matchPathPrefix: string;
  matchBodyContains: string;
  matchHeaders: string;
  matchQuery: string;
  responseStatus: string;
  delayMs: string;
  responseHeaders: string;
  responseBody: string;
};

function emptyRuleForm(): RuleFormState {
  return {
    id: null,
    name: '',
    priority: '100',
    enabled: true,
    matchMethod: '',
    matchPath: '',
    matchPathPrefix: '',
    matchBodyContains: '',
    matchHeaders: '{}',
    matchQuery: '{}',
    responseStatus: '200',
    delayMs: '0',
    responseHeaders: '{\n  "Content-Type": "application/json"\n}',
    responseBody: '{\n  "ok": true\n}',
  };
}

function parseStringRecord(text: string, label: string): Record<string, string> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.trim() || '{}');
  } catch {
    throw new Error(`${label} 不是合法 JSON`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${label} 必须是 JSON 对象`);
  }
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof value !== 'string') throw new Error(`${label} 的值必须是字符串：${key}`);
    out[key] = value;
  }
  return out;
}

function statusClass(status: number): string {
  if (status >= 200 && status < 300) return 'badge-green';
  if (status >= 300 && status < 400) return 'badge-blue';
  if (status >= 400 && status < 500) return 'badge-red';
  if (status >= 500) return 'badge-red';
  return 'badge-slate';
}

function methodBadge(method: string): string {
  switch (method.toUpperCase()) {
    case 'GET':
      return 'bg-sky-50 text-sky-700';
    case 'POST':
      return 'bg-emerald-50 text-emerald-700';
    case 'PUT':
    case 'PATCH':
      return 'bg-amber-50 text-amber-700';
    case 'DELETE':
      return 'bg-red-50 text-red-700';
    default:
      return 'bg-slate-100 text-slate-600';
  }
}

function describeMatch(match: RuleMatch): string {
  const parts: string[] = [];
  if (match.method) parts.push(`method=${match.method}`);
  if (match.path) parts.push(`path=${match.path}`);
  if (match.pathPrefix) parts.push(`pathPrefix=${match.pathPrefix}`);
  if (match.headers) {
    for (const [k, v] of Object.entries(match.headers)) parts.push(`header ${k}=${v}`);
  }
  if (match.query) {
    for (const [k, v] of Object.entries(match.query)) parts.push(`query ${k}=${v}`);
  }
  if (match.bodyContains) parts.push(`body⊃"${match.bodyContains}"`);
  return parts.length > 0 ? parts.join(' · ') : '匹配所有请求';
}

export default function EndpointDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();

  const [endpoint, setEndpoint] = useState<EndpointDetail | null>(null);
  const [requests, setRequests] = useState<RequestSummary[]>([]);
  const [totalRequests, setTotalRequests] = useState(0);
  const [rules, setRules] = useState<MockRule[]>([]);
  const [tab, setTab] = useState<'traffic' | 'rules'>('traffic');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [origin, setOrigin] = useState('');
  const [live, setLive] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<RequestDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [targetUrl, setTargetUrl] = useState('');
  const [replaying, setReplaying] = useState(false);
  const [replayResult, setReplayResult] = useState<ReplayResult | null>(null);
  const [replayError, setReplayError] = useState('');

  const [ruleForm, setRuleForm] = useState<RuleFormState>(emptyRuleForm());
  const [savingRule, setSavingRule] = useState(false);
  const [ruleError, setRuleError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [endpointData, requestData, ruleData] = await Promise.all([
        apiFetch<EndpointDetail>(`/api/endpoints/${id}`),
        apiFetch<{ total: number; records: RequestSummary[] }>(
          `/api/endpoints/${id}/requests?page=1&pageSize=100`,
        ),
        apiFetch<MockRule[]>(`/api/endpoints/${id}/rules`),
      ]);
      setEndpoint(endpointData);
      setRequests(requestData.records);
      setTotalRequests(requestData.total);
      setRules(ruleData);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setOrigin(window.location.origin);
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!id) return;
    const source = new EventSource(`/api/endpoints/${id}/stream`);
    source.onopen = () => setLive(true);
    source.addEventListener('connected', () => setLive(true));
    source.addEventListener('request', (event) => {
      try {
        const payload = JSON.parse((event as MessageEvent).data) as RequestSummary;
        setLive(true);
        setRequests((prev) => {
          if (prev.some((item) => item.id === payload.id)) return prev;
          return [payload, ...prev].slice(0, 200);
        });
        setTotalRequests((value) => value + 1);
      } catch {
        // ignore malformed event
      }
    });
    source.onerror = () => setLive(false);
    return () => {
      source.close();
    };
  }, [id]);

  const hookUrl = useMemo(
    () => (endpoint ? `${origin}${endpoint.hookPath}` : ''),
    [endpoint, origin],
  );

  async function copyHookUrl() {
    if (!hookUrl) return;
    const copied = await copyText(hookUrl);
    setNotice(copied ? '接收地址已复制' : '复制失败，请手动复制');
    setTimeout(() => setNotice(''), 2000);
  }

  async function toggleEndpoint() {
    if (!endpoint) return;
    try {
      const updated = await apiFetch<EndpointDetail>(`/api/endpoints/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !endpoint.isActive }),
      });
      setEndpoint((prev) => (prev ? { ...prev, ...updated } : prev));
      setNotice(updated.isActive ? '端点已启用' : '端点已停用');
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败');
    }
  }

  async function deleteEndpoint() {
    if (!endpoint || !window.confirm(`确定删除端点「${endpoint.name}」？相关规则与请求记录会一并删除。`)) return;
    try {
      await apiFetch(`/api/endpoints/${id}`, { method: 'DELETE' });
      router.push('/app');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
    }
  }

  async function selectRequest(requestId: string) {
    setSelectedId(requestId);
    setDetailLoading(true);
    setReplayResult(null);
    setReplayError('');
    try {
      const detail = await apiFetch<RequestDetail>(`/api/requests/${requestId}`);
      setSelected(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载请求详情失败');
    } finally {
      setDetailLoading(false);
    }
  }

  async function deleteRequest(requestId: string) {
    if (!window.confirm('确定删除这条请求记录？')) return;
    try {
      await apiFetch(`/api/requests/${requestId}`, { method: 'DELETE' });
      setRequests((prev) => prev.filter((item) => item.id !== requestId));
      setTotalRequests((value) => Math.max(0, value - 1));
      if (selectedId === requestId) {
        setSelectedId(null);
        setSelected(null);
        setReplayResult(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
    }
  }

  async function handleReplay(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setReplaying(true);
    setReplayError('');
    setReplayResult(null);
    try {
      const result = await apiFetch<ReplayResult>(`/api/requests/${selected.id}/replay`, {
        method: 'POST',
        body: JSON.stringify({ targetUrl }),
      });
      setReplayResult(result);
    } catch (err) {
      setReplayError(err instanceof Error ? err.message : '重放失败');
    } finally {
      setReplaying(false);
    }
  }

  function editRule(rule: MockRule) {
    setRuleError('');
    setRuleForm({
      id: rule.id,
      name: rule.name,
      priority: String(rule.priority),
      enabled: rule.enabled,
      matchMethod: rule.match.method ?? '',
      matchPath: rule.match.path ?? '',
      matchPathPrefix: rule.match.pathPrefix ?? '',
      matchBodyContains: rule.match.bodyContains ?? '',
      matchHeaders: JSON.stringify(rule.match.headers ?? {}, null, 2),
      matchQuery: JSON.stringify(rule.match.query ?? {}, null, 2),
      responseStatus: String(rule.responseStatus),
      delayMs: String(rule.delayMs),
      responseHeaders: JSON.stringify(rule.responseHeaders ?? {}, null, 2),
      responseBody: rule.responseBody ?? '',
    });
  }

  async function handleRuleSubmit(event: FormEvent) {
    event.preventDefault();
    setSavingRule(true);
    setRuleError('');
    try {
      const matchHeaders = parseStringRecord(ruleForm.matchHeaders, '匹配 Header');
      const matchQuery = parseStringRecord(ruleForm.matchQuery, '匹配 Query');
      const responseHeaders = parseStringRecord(ruleForm.responseHeaders, '响应 Header');

      const match: RuleMatch = {};
      if (ruleForm.matchMethod.trim()) match.method = ruleForm.matchMethod.trim().toUpperCase();
      if (ruleForm.matchPath.trim()) match.path = ruleForm.matchPath.trim();
      if (ruleForm.matchPathPrefix.trim()) match.pathPrefix = ruleForm.matchPathPrefix.trim();
      if (ruleForm.matchBodyContains) match.bodyContains = ruleForm.matchBodyContains;
      if (Object.keys(matchHeaders).length > 0) match.headers = matchHeaders;
      if (Object.keys(matchQuery).length > 0) match.query = matchQuery;

      const payload = {
        name: ruleForm.name,
        priority: Number.parseInt(ruleForm.priority, 10) || 100,
        enabled: ruleForm.enabled,
        match,
        response: {
          status: Number.parseInt(ruleForm.responseStatus, 10) || 200,
          headers: responseHeaders,
          body: ruleForm.responseBody,
          delayMs: Number.parseInt(ruleForm.delayMs, 10) || 0,
        },
      };

      if (ruleForm.id) {
        await apiFetch(`/api/rules/${ruleForm.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setNotice('规则已更新');
      } else {
        await apiFetch(`/api/endpoints/${id}/rules`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setNotice('规则已创建');
      }
      setRuleForm(emptyRuleForm());
      const updatedRules = await apiFetch<MockRule[]>(`/api/endpoints/${id}/rules`);
      setRules(updatedRules);
      setTimeout(() => setNotice(''), 2000);
    } catch (err) {
      setRuleError(err instanceof Error ? err.message : '保存规则失败');
    } finally {
      setSavingRule(false);
    }
  }

  async function deleteRule(ruleId: string) {
    if (!window.confirm('确定删除该规则？')) return;
    try {
      await apiFetch(`/api/rules/${ruleId}`, { method: 'DELETE' });
      setRules((prev) => prev.filter((rule) => rule.id !== ruleId));
      if (ruleForm.id === ruleId) setRuleForm(emptyRuleForm());
    } catch (err) {
      setRuleError(err instanceof Error ? err.message : '删除失败');
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> 加载端点信息…
      </div>
    );
  }

  if (!endpoint) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm text-red-600">{error || '端点不存在'}</p>
        <Link href="/app" className="btn-secondary mt-4">
          返回端点列表
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <Link href="/app" className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
            <ArrowLeft className="h-3.5 w-3.5" /> 返回端点列表
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{endpoint.name}</h1>
            {endpoint.isActive ? <span className="badge-green">● 接收中</span> : <span className="badge-red">已停用</span>}
          </div>
          {endpoint.description && <p className="mt-1 text-sm text-slate-500">{endpoint.description}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={toggleEndpoint} className="btn-secondary btn-sm">
            {endpoint.isActive ? '停用端点' : '启用端点'}
          </button>
          <button type="button" onClick={deleteEndpoint} className="btn-danger btn-sm">
            <Trash2 className="h-3.5 w-3.5" /> 删除端点
          </button>
        </div>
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

      <div className="card flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">接收地址（ANY 方法）</p>
          <code className="mt-1 block truncate font-mono text-sm text-slate-800">
            {hookUrl || endpoint.hookPath}
          </code>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={copyHookUrl} className="btn-secondary btn-sm">
            <Copy className="h-3.5 w-3.5" /> 复制地址
          </button>
          <div className="flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-500">
            <span>{totalRequests} 次请求</span>
            <span>{rules.length} 条规则</span>
            <span className={`inline-flex items-center gap-1 ${live ? 'text-emerald-600' : 'text-slate-400'}`}>
              <Radio className="h-3 w-3" /> {live ? '实时连接' : '连接中…'}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('traffic')}
          className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
            tab === 'traffic'
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Activity className="h-4 w-4" /> 实时流量
        </button>
        <button
          type="button"
          onClick={() => setTab('rules')}
          className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
            tab === 'rules'
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Braces className="h-4 w-4" /> Mock 规则
        </button>
      </div>

      {tab === 'traffic' && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-slate-900">捕获的请求</h2>
              <span className="text-xs text-slate-400">最新 {requests.length} 条</span>
            </div>
            <div className="max-h-[640px] divide-y divide-slate-100 overflow-y-auto">
              {requests.length === 0 ? (
                <div className="px-4 py-10 text-center text-sm text-slate-400">
                  还没有请求。复制上方地址，用 curl 发送一个请求试试。
                </div>
              ) : (
                requests.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void selectRequest(item.id)}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                      selectedId === item.id ? 'bg-sky-50/70' : ''
                    }`}
                  >
                    <span
                      className={`inline-flex w-16 shrink-0 justify-center rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold ${methodBadge(item.method)}`}
                    >
                      {item.method}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-xs text-slate-700">{item.path}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {formatDateTime(item.receivedAt)} · {formatBytes(item.bodySize)}
                      </p>
                    </div>
                    <span className={`${statusClass(item.responseStatus)} shrink-0`}>
                      {item.responseStatus}
                    </span>
                  </button>
                ))
              )}
            </div>
          </section>

          <section className="card overflow-hidden">
            {!selected ? (
              <div className="flex h-full min-h-[320px] flex-col items-center justify-center p-8 text-center">
                {detailLoading ? (
                  <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                ) : (
                  <>
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                      <Activity className="h-5 w-5" />
                    </span>
                    <p className="mt-3 text-sm text-slate-500">选择左侧任意请求查看 Header、Query、Body 并重放</p>
                  </>
                )}
              </div>
            ) : (
              <div className="flex max-h-[720px] flex-col overflow-y-auto">
                <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex rounded-md px-2 py-0.5 font-mono text-xs font-semibold ${methodBadge(selected.method)}`}>
                        {selected.method}
                      </span>
                      <code className="break-all font-mono text-xs text-slate-700">{selected.path}</code>
                      <span className={statusClass(selected.responseStatus)}>{selected.responseStatus}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {formatDateTime(selected.receivedAt)} · IP {selected.sourceIp} · {formatBytes(selected.bodySize)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteRequest(selected.id)}
                    className="btn-danger btn-sm shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="space-y-4 px-5 py-4">
                  <div>
                    <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Query</h3>
                    {Object.keys(selected.query).length === 0 ? (
                      <p className="text-xs text-slate-400">无</p>
                    ) : (
                      <pre className="code-block max-h-40 whitespace-pre-wrap">{JSON.stringify(selected.query, null, 2)}</pre>
                    )}
                  </div>

                  <div>
                    <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Headers</h3>
                    <div className="max-h-52 overflow-auto rounded-xl border border-slate-200">
                      <table className="table-base text-xs">
                        <tbody>
                          {Object.entries(selected.headers).map(([key, value]) => (
                            <tr key={key}>
                              <td className="w-1/3 bg-slate-50/60 font-mono font-medium text-slate-600">{key}</td>
                              <td className="break-all font-mono text-slate-700">{value}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Body</h3>
                    {selected.body ? (
                      <pre className="code-block max-h-56 whitespace-pre-wrap break-all">{selected.body}</pre>
                    ) : (
                      <p className="text-xs text-slate-400">空请求体</p>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                      <Play className="h-4 w-4" /> 重放该请求
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      将历史请求重放到指定目标地址，记录响应状态码、耗时与响应内容；默认不跟随重定向。
                    </p>
                    <form onSubmit={handleReplay} className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <input
                        className="input flex-1"
                        value={targetUrl}
                        onChange={(e) => setTargetUrl(e.target.value)}
                        placeholder="目标 URL，例如 http://sender:8080/echo 或 https://httpbin.org/anything"
                        required
                      />
                      <button type="submit" disabled={replaying} className="btn-primary shrink-0">
                        {replaying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                        重放
                      </button>
                    </form>
                    {replayError && (
                      <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                        {replayError}
                      </div>
                    )}
                    {replayResult && (
                      <div className="mt-3 space-y-2 rounded-lg border border-emerald-200 bg-white p-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className={statusClass(replayResult.status)}>HTTP {replayResult.status}</span>
                          <span className="text-slate-500">{replayResult.durationMs} ms</span>
                          {replayResult.bodyTruncated && <span className="badge-slate">响应体已截断</span>}
                        </div>
                        <details open>
                          <summary className="cursor-pointer text-xs font-medium text-slate-600">响应头</summary>
                          <pre className="code-block mt-2 max-h-32 whitespace-pre-wrap">{JSON.stringify(replayResult.headers, null, 2)}</pre>
                        </details>
                        <div>
                          <p className="mb-1 text-xs font-medium text-slate-600">响应体</p>
                          <pre className="code-block max-h-48 whitespace-pre-wrap break-all">{replayResult.body || '(空)'}</pre>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'rules' && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">已配置规则（按优先级升序匹配）</h2>
              <button type="button" onClick={() => setRuleForm(emptyRuleForm())} className="btn-secondary btn-sm">
                <Plus className="h-3.5 w-3.5" /> 新建规则
              </button>
            </div>
            {rules.length === 0 ? (
              <div className="card p-8 text-center text-sm text-slate-400">
                暂无规则，所有请求都会返回默认的 <code>200 {'{"received":true}'}</code>。
              </div>
            ) : (
              rules.map((rule) => (
                <article key={rule.id} className="card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="badge-slate font-mono">P{rule.priority}</span>
                        <h3 className="text-sm font-semibold text-slate-900">{rule.name}</h3>
                        {rule.enabled ? (
                          <span className="badge-green">启用</span>
                        ) : (
                          <span className="badge-red">停用</span>
                        )}
                      </div>
                      <p className="mt-2 break-all font-mono text-[11px] text-slate-500">
                        {describeMatch(rule.match)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        响应 <span className="font-mono font-medium text-slate-700">{rule.responseStatus}</span>
                        {rule.delayMs > 0 && ` · 延迟 ${rule.delayMs}ms`}
                        {rule.responseHeaders && Object.keys(rule.responseHeaders).length > 0 &&
                          ` · ${Object.keys(rule.responseHeaders).length} 个响应头`}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button type="button" onClick={() => editRule(rule)} className="btn-secondary btn-sm">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" onClick={() => void deleteRule(rule.id)} className="btn-danger btn-sm">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  {rule.responseBody && (
                    <pre className="code-block mt-3 max-h-24 whitespace-pre-wrap">{rule.responseBody}</pre>
                  )}
                </article>
              ))
            )}
          </section>

          <section className="card h-fit p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {ruleForm.id ? '编辑 Mock 规则' : '新建 Mock 规则'}
              </h2>
              {ruleForm.id && (
                <button type="button" onClick={() => setRuleForm(emptyRuleForm())} className="btn-secondary btn-sm">
                  <X className="h-3.5 w-3.5" /> 取消编辑
                </button>
              )}
            </div>
            <form onSubmit={handleRuleSubmit} className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-[1.5fr_0.7fr_auto] sm:items-end">
                <div>
                  <label className="label" htmlFor="rule-name">
                    规则名称 <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="rule-name"
                    className="input"
                    value={ruleForm.name}
                    onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })}
                    placeholder="例如：订单支付成功"
                    required
                    maxLength={120}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="rule-priority">
                    优先级
                  </label>
                  <input
                    id="rule-priority"
                    type="number"
                    min={1}
                    max={10000}
                    className="input"
                    value={ruleForm.priority}
                    onChange={(e) => setRuleForm({ ...ruleForm, priority: e.target.value })}
                    required
                  />
                </div>
                <label className="flex h-[38px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={ruleForm.enabled}
                    onChange={(e) => setRuleForm({ ...ruleForm, enabled: e.target.checked })}
                  />
                  启用
                </label>
              </div>

              <fieldset className="rounded-xl border border-slate-200 p-4">
                <legend className="px-1 text-xs font-semibold text-slate-500">匹配条件（留空则忽略该项）</legend>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="label" htmlFor="match-method">
                      方法
                    </label>
                    <select
                      id="match-method"
                      className="input"
                      value={ruleForm.matchMethod}
                      onChange={(e) => setRuleForm({ ...ruleForm, matchMethod: e.target.value })}
                    >
                      <option value="">任意</option>
                      {['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'].map((method) => (
                        <option key={method} value={method}>
                          {method}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="match-path">
                      路径精确匹配
                    </label>
                    <input
                      id="match-path"
                      className="input"
                      value={ruleForm.matchPath}
                      onChange={(e) => setRuleForm({ ...ruleForm, matchPath: e.target.value })}
                      placeholder={`/hook/${endpoint.token}`}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="match-prefix">
                      路径前缀
                    </label>
                    <input
                      id="match-prefix"
                      className="input"
                      value={ruleForm.matchPathPrefix}
                      onChange={(e) => setRuleForm({ ...ruleForm, matchPathPrefix: e.target.value })}
                      placeholder="留空不限制"
                    />
                  </div>
                </div>
                <div className="mt-3">
                  <label className="label" htmlFor="match-body">
                    Body 包含字符串
                  </label>
                  <input
                    id="match-body"
                    className="input"
                    value={ruleForm.matchBodyContains}
                    onChange={(e) => setRuleForm({ ...ruleForm, matchBodyContains: e.target.value })}
                    placeholder='例如："event":"order.paid"'
                  />
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="match-headers">
                      匹配 Header（JSON 对象，全部相等）
                    </label>
                    <textarea
                      id="match-headers"
                      className="input min-h-20 font-mono text-xs"
                      value={ruleForm.matchHeaders}
                      onChange={(e) => setRuleForm({ ...ruleForm, matchHeaders: e.target.value })}
                      placeholder={'{\n  "x-event": "order.paid"\n}'}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="match-query">
                      匹配 Query（JSON 对象）
                    </label>
                    <textarea
                      id="match-query"
                      className="input min-h-20 font-mono text-xs"
                      value={ruleForm.matchQuery}
                      onChange={(e) => setRuleForm({ ...ruleForm, matchQuery: e.target.value })}
                      placeholder={'{\n  "source": "demo"\n}'}
                    />
                  </div>
                </div>
              </fieldset>

              <fieldset className="rounded-xl border border-slate-200 p-4">
                <legend className="px-1 text-xs font-semibold text-slate-500">Mock 响应</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="resp-status">
                      状态码
                    </label>
                    <input
                      id="resp-status"
                      type="number"
                      min={200}
                      max={599}
                      className="input"
                      value={ruleForm.responseStatus}
                      onChange={(e) => setRuleForm({ ...ruleForm, responseStatus: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="resp-delay">
                      延迟（毫秒，0-5000）
                    </label>
                    <input
                      id="resp-delay"
                      type="number"
                      min={0}
                      max={5000}
                      className="input"
                      value={ruleForm.delayMs}
                      onChange={(e) => setRuleForm({ ...ruleForm, delayMs: e.target.value })}
                    />
                  </div>
                </div>
                <div className="mt-3">
                  <label className="label" htmlFor="resp-headers">
                    响应 Header（JSON 对象）
                  </label>
                  <textarea
                    id="resp-headers"
                    className="input min-h-20 font-mono text-xs"
                    value={ruleForm.responseHeaders}
                    onChange={(e) => setRuleForm({ ...ruleForm, responseHeaders: e.target.value })}
                  />
                </div>
                <div className="mt-3">
                  <label className="label" htmlFor="resp-body">
                    响应体
                  </label>
                  <textarea
                    id="resp-body"
                    className="input min-h-28 font-mono text-xs"
                    value={ruleForm.responseBody}
                    onChange={(e) => setRuleForm({ ...ruleForm, responseBody: e.target.value })}
                    maxLength={65536}
                  />
                </div>
              </fieldset>

              {ruleError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {ruleError}
                </div>
              )}
              <div className="flex items-center gap-2">
                <button type="submit" disabled={savingRule} className="btn-primary">
                  {savingRule ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  {ruleForm.id ? '保存修改' : '创建规则'}
                </button>
                <p className="text-xs text-slate-400">优先级数值越小越先匹配。</p>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
