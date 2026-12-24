'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  Braces,
  CheckCircle2,
  Copy,
  GitCompareArrows,
  Loader2,
  PauseCircle,
  Pencil,
  Play,
  PlayCircle,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Search,
  Send,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import {
  apiFetch,
  copyText,
  formatBytes,
  formatDateTime,
  formatRelativeTime,
  tryFormatJson,
} from '@/lib/client';
import { ConfirmDialog, Modal } from '@/components/Modal';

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

type ReplayHistoryItem = {
  id: string;
  targetUrl: string;
  status: number | null;
  durationMs: number | null;
  headers: Record<string, string>;
  body: string;
  createdAt: string;
};

type RequestDetail = RequestSummary & {
  endpointId: string;
  endpointName: string;
  endpointToken: string;
  matchedRuleName?: string | null;
  query: Record<string, string | string[]>;
  headers: Record<string, string>;
  body: string;
  replays?: ReplayHistoryItem[];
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
  createdAt?: string;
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

const SIMULATOR_PRESETS = [
  {
    label: '订单支付成功（命中规则）',
    method: 'POST',
    subpath: '',
    query: 'source=checkout',
    headerKey: 'X-Event',
    headerValue: 'order.paid',
    body: JSON.stringify({ event: 'order.paid', orderId: 10092, amount: 199.0, currency: 'CNY' }, null, 2),
  },
  {
    label: '子路径回调（/v1/orders/paid）',
    method: 'POST',
    subpath: '/v1/orders/paid',
    query: 'env=staging',
    headerKey: 'X-Event',
    headerValue: 'order.paid',
    body: JSON.stringify({ event: 'order.paid', orderId: 10093, amount: 99.5 }, null, 2),
  },
  {
    label: 'GET 健康探针',
    method: 'GET',
    subpath: '',
    query: 'ping=1&env=demo',
    headerKey: 'X-Probe',
    headerValue: 'healthcheck',
    body: '',
  },
];

const RULE_TEMPLATES = [
  {
    label: '200 支付成功回调',
    name: '订单支付成功响应',
    priority: '10',
    method: 'POST',
    headers: '{\n  "x-event": "order.paid"\n}',
    bodyContains: '',
    status: '200',
    delayMs: '0',
    respHeaders: '{\n  "Content-Type": "application/json"\n}',
    respBody: '{\n  "code": 0,\n  "message": "payment webhook accepted"\n}',
  },
  {
    label: '201 创建回执',
    name: '资源创建确认',
    priority: '20',
    method: 'POST',
    headers: '{}',
    bodyContains: 'order.created',
    status: '201',
    delayMs: '0',
    respHeaders: '{\n  "Content-Type": "application/json",\n  "X-Mock-Rule": "created"\n}',
    respBody: '{\n  "code": 0,\n  "status": "created"\n}',
  },
  {
    label: '429 模拟限流重试',
    name: '模拟上游限流 429',
    priority: '50',
    method: 'POST',
    headers: '{\n  "x-test-mode": "ratelimit"\n}',
    bodyContains: '',
    status: '429',
    delayMs: '120',
    respHeaders: '{\n  "Content-Type": "application/json",\n  "Retry-After": "30"\n}',
    respBody: '{\n  "code": 429,\n  "message": "rate limit simulated"\n}',
  },
  {
    label: '503 延迟故障注入',
    name: '慢响应超时演练',
    priority: '80',
    method: '',
    headers: '{\n  "x-chaos": "latency"\n}',
    bodyContains: '',
    status: '503',
    delayMs: '1500',
    respHeaders: '{\n  "Content-Type": "application/json"\n}',
    respBody: '{\n  "code": 503,\n  "message": "service temporarily unavailable"\n}',
  },
];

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
    responseBody: '{\n  "code": 0,\n  "received": true\n}',
  };
}

function parseStringRecord(text: string, label: string): Record<string, string> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.trim() || '{}');
  } catch {
    throw new Error(`${label} 不是合法 JSON 对象`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${label} 必须是 JSON 键值对象`);
  }
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof value !== 'string') throw new Error(`${label} 中字段「${key}」的值必须是字符串`);
    out[key] = value;
  }
  return out;
}

function statusClass(status: number | null | undefined): string {
  if (!status) return 'badge-slate';
  if (status >= 200 && status < 300) return 'badge-green';
  if (status >= 300 && status < 400) return 'badge-blue';
  if (status >= 400 && status < 500) return 'badge-amber';
  if (status >= 500) return 'badge-red';
  return 'badge-slate';
}

function methodBadge(method: string): string {
  switch (method.toUpperCase()) {
    case 'GET':
      return 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200/80';
    case 'POST':
      return 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/80';
    case 'PUT':
    case 'PATCH':
      return 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200/80';
    case 'DELETE':
      return 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200/80';
    default:
      return 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200/80';
  }
}

function describeMatchTags(match: RuleMatch): string[] {
  const tags: string[] = [];
  if (match.method) tags.push(`Method = ${match.method}`);
  if (match.path) tags.push(`Path = ${match.path}`);
  if (match.pathPrefix) tags.push(`Prefix = ${match.pathPrefix}`);
  if (match.headers) {
    for (const [k, v] of Object.entries(match.headers)) tags.push(`Header ${k}=${v}`);
  }
  if (match.query) {
    for (const [k, v] of Object.entries(match.query)) tags.push(`Query ${k}=${v}`);
  }
  if (match.bodyContains) tags.push(`Body ⊃ "${match.bodyContains}"`);
  return tags;
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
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

  // Filters on captured requests
  const [filterMethod, setFilterMethod] = useState('');
  const [filterQuery, setFilterQuery] = useState('');

  // Selected request & inspector sub-tab
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<RequestDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'payload' | 'replay' | 'diff'>('payload');
  const [rawBodyMode, setRawBodyMode] = useState(false);

  // Diff comparison target
  const [compareId, setCompareId] = useState<string>('');
  const [compareDetail, setCompareDetail] = useState<RequestDetail | null>(null);
  const [compareLoading, setCompareLoading] = useState(false);

  // Replay state
  const [targetUrl, setTargetUrl] = useState('');
  const [replaying, setReplaying] = useState(false);
  const [replayResult, setReplayResult] = useState<ReplayResult | null>(null);
  const [replayError, setReplayError] = useState('');

  // Built-in Webhook Simulator
  const [simOpen, setSimOpen] = useState(false);
  const [simMethod, setSimMethod] = useState('POST');
  const [simSubpath, setSimSubpath] = useState('');
  const [simQuery, setSimQuery] = useState('source=checkout');
  const [simHeaderKey, setSimHeaderKey] = useState('X-Event');
  const [simHeaderVal, setSimHeaderVal] = useState('order.paid');
  const [simBody, setSimBody] = useState(SIMULATOR_PRESETS[0].body);
  const [simSending, setSimSending] = useState(false);
  const [simResponse, setSimResponse] = useState<{
    status: number;
    durationMs: number;
    body: string;
  } | null>(null);
  const seenRequestIdsRef = useRef<Set<string>>(new Set());

  // Edit endpoint modal
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editExpires, setEditExpires] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Confirm dialogs
  const [confirmState, setConfirmState] = useState<
    | { kind: 'delete-endpoint' }
    | { kind: 'clear-requests' }
    | { kind: 'delete-request'; requestId: string }
    | { kind: 'delete-rule'; ruleId: string; ruleName: string }
    | null
  >(null);
  const [confirmPending, setConfirmPending] = useState(false);

  // Rule form
  const [ruleForm, setRuleForm] = useState<RuleFormState>(emptyRuleForm());
  const [savingRule, setSavingRule] = useState(false);
  const [ruleError, setRuleError] = useState('');

  const flashNotice = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((prev) => (prev === msg ? '' : prev)), 2800);
  }, []);

  const selectRequest = useCallback(async (requestId: string) => {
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
  }, []);

  const loadRequests = useCallback(
    async (methodVal = filterMethod, qVal = filterQuery, autoPickFirst = false) => {
      const search = new URLSearchParams({ page: '1', pageSize: '100' });
      if (methodVal) search.set('method', methodVal);
      if (qVal.trim()) search.set('q', qVal.trim());
      const requestData = await apiFetch<{ total: number; records: RequestSummary[] }>(
        `/api/endpoints/${id}/requests?${search.toString()}`,
      );
      seenRequestIdsRef.current = new Set(requestData.records.map((item) => item.id));
      setRequests(requestData.records);
      setTotalRequests(requestData.total);
      if (autoPickFirst && requestData.records.length > 0) {
        void selectRequest(requestData.records[0].id);
      }
    },
    [id, filterMethod, filterQuery, selectRequest],
  );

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
      seenRequestIdsRef.current = new Set(requestData.records.map((item) => item.id));
      setRequests(requestData.records);
      setTotalRequests(requestData.total);
      setRules(ruleData);
      if (requestData.records.length > 0) {
        void selectRequest(requestData.records[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载端点工作台失败');
    } finally {
      setLoading(false);
    }
  }, [id, selectRequest]);

  useEffect(() => {
    setOrigin(window.location.origin);
    void loadAll();
  }, [loadAll]);

  // Live SSE Stream
  useEffect(() => {
    if (!id) return;
    const source = new EventSource(`/api/endpoints/${id}/stream`);
    source.onopen = () => setLive(true);
    source.addEventListener('connected', () => setLive(true));
    source.addEventListener('request', (event) => {
      try {
        const payload = JSON.parse((event as MessageEvent).data) as RequestSummary;
        setLive(true);
        if (seenRequestIdsRef.current.has(payload.id)) return;
        seenRequestIdsRef.current.add(payload.id);
        setRequests((prev) => {
          if (prev.some((item) => item.id === payload.id)) return prev;
          return [payload, ...prev].slice(0, 200);
        });
        setTotalRequests((value) => value + 1);
        setSelectedId((curr) => {
          if (!curr) {
            void selectRequest(payload.id);
            return payload.id;
          }
          return curr;
        });
      } catch {
        // ignore malformed SSE event
      }
    });
    source.onerror = () => setLive(false);
    return () => {
      source.close();
    };
  }, [id, selectRequest]);

  // Load diff target when compareId changes
  useEffect(() => {
    if (!compareId) {
      setCompareDetail(null);
      return;
    }
    let cancelled = false;
    setCompareLoading(true);
    apiFetch<RequestDetail>(`/api/requests/${compareId}`)
      .then((d) => {
        if (!cancelled) setCompareDetail(d);
      })
      .catch(() => {
        if (!cancelled) setCompareDetail(null);
      })
      .finally(() => {
        if (!cancelled) setCompareLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [compareId]);

  const hookUrl = useMemo(
    () => (endpoint ? `${origin}${endpoint.hookPath}` : ''),
    [endpoint, origin],
  );

  const ruleNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rules) map.set(r.id, r.name);
    return map;
  }, [rules]);

  async function copyHookUrl() {
    if (!hookUrl) return;
    const ok = await copyText(hookUrl);
    if (ok) flashNotice('接收地址已复制到剪贴板');
    else setError('复制失败，请手动复制');
  }

  async function copyEndpointCurl() {
    if (!hookUrl) return;
    const cmd = `curl -X POST "${hookUrl}" -H "Content-Type: application/json" -H "X-Event: order.paid" -d '{"event":"order.paid","orderId":10086,"amount":99.5}'`;
    const ok = await copyText(cmd);
    if (ok) flashNotice('示例 cURL 命令已复制');
    else setError('复制失败');
  }

  async function copySelectedAsCurl() {
    if (!selected) return;
    const target = `${origin}${selected.path}`;
    const qEntries = Object.entries(selected.query ?? {});
    const qs =
      qEntries.length > 0
        ? '?' +
          qEntries
            .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(Array.isArray(v) ? v.join(',') : v)}`)
            .join('&')
        : '';
    const headerFlags = Object.entries(selected.headers ?? {})
      .filter(([k]) => !['host', 'content-length', 'connection'].includes(k.toLowerCase()))
      .map(([k, v]) => `-H ${JSON.stringify(`${k}: ${v}`)}`)
      .join(' ');
    const bodyFlag = selected.body ? ` --data-raw ${JSON.stringify(selected.body)}` : '';
    const cmd = `curl -X ${selected.method} "${target}${qs}" ${headerFlags}${bodyFlag}`.trim();
    const ok = await copyText(cmd);
    if (ok) flashNotice('该请求的完整 cURL 命令已复制');
  }

  async function toggleEndpoint() {
    if (!endpoint) return;
    try {
      const updated = await apiFetch<EndpointDetail>(`/api/endpoints/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !endpoint.isActive }),
      });
      setEndpoint((prev) => (prev ? { ...prev, ...updated } : prev));
      flashNotice(updated.isActive ? '端点已恢复接收' : '端点已暂停接收');
    } catch (err) {
      setError(err instanceof Error ? err.message : '切换失败');
    }
  }

  function openEditEndpoint() {
    if (!endpoint) return;
    setEditName(endpoint.name);
    setEditDesc(endpoint.description ?? '');
    setEditExpires(toDatetimeLocalValue(endpoint.expiresAt));
    setEditOpen(true);
  }

  async function handleSaveEndpointEdit(event: FormEvent) {
    event.preventDefault();
    if (!endpoint) return;
    setSavingEdit(true);
    setError('');
    try {
      const updated = await apiFetch<EndpointDetail>(`/api/endpoints/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          description: editDesc.trim() || null,
          expiresAt: editExpires ? new Date(editExpires).toISOString() : null,
        }),
      });
      setEndpoint((prev) => (prev ? { ...prev, ...updated } : prev));
      setEditOpen(false);
      flashNotice('端点配置已更新');
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleSendSimulatedWebhook(event: FormEvent) {
    event.preventDefault();
    if (!endpoint) return;
    setSimSending(true);
    setError('');
    const cleanSubpath = simSubpath.trim()
      ? '/' +
        simSubpath
          .trim()
          .replace(/^\/+/, '')
          .split('/')
          .filter((seg) => seg && seg !== '.' && seg !== '..')
          .join('/')
      : '';
    const qs = simQuery.trim() ? `?${simQuery.trim().replace(/^\?/, '')}` : '';
    const headers: Record<string, string> = {};
    if (simMethod !== 'GET' && simMethod !== 'HEAD') {
      headers['Content-Type'] = 'application/json';
    }
    if (simHeaderKey.trim()) {
      headers[simHeaderKey.trim()] = simHeaderVal;
    }
    const t0 = performance.now();
    try {
      const res = await fetch(`${endpoint.hookPath}${cleanSubpath}${qs}`, {
        method: simMethod,
        credentials: 'omit',
        headers,
        body: simMethod === 'GET' || simMethod === 'HEAD' ? undefined : simBody,
      });
      const text = await res.text();
      const durationMs = Math.max(1, Math.round(performance.now() - t0));
      setSimResponse({ status: res.status, durationMs, body: text });
      flashNotice(`模拟请求已送达，返回 HTTP ${res.status}（${durationMs} ms）`);
      // Refresh list while respecting active filters
      const search = new URLSearchParams({ page: '1', pageSize: '100' });
      if (filterMethod) search.set('method', filterMethod);
      if (filterQuery.trim()) search.set('q', filterQuery.trim());
      const latest = await apiFetch<{ total: number; records: RequestSummary[] }>(
        `/api/endpoints/${id}/requests?${search.toString()}`,
      );
      seenRequestIdsRef.current = new Set(latest.records.map((item) => item.id));
      setRequests(latest.records);
      setTotalRequests(latest.total);
      if (latest.records[0]) {
        void selectRequest(latest.records[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '发送模拟请求失败');
    } finally {
      setSimSending(false);
    }
  }

  async function handleConfirmAction() {
    if (!confirmState) return;
    setConfirmPending(true);
    setError('');
    try {
      if (confirmState.kind === 'delete-endpoint') {
        await apiFetch(`/api/endpoints/${id}`, { method: 'DELETE' });
        router.push('/app');
        router.refresh();
        return;
      }
      if (confirmState.kind === 'clear-requests') {
        await apiFetch(`/api/endpoints/${id}/requests`, { method: 'DELETE' });
        seenRequestIdsRef.current.clear();
        setRequests([]);
        setTotalRequests(0);
        setSelectedId(null);
        setSelected(null);
        setCompareId('');
        flashNotice('已清空当前端点的全部捕获记录');
      } else if (confirmState.kind === 'delete-request') {
        const rid = confirmState.requestId;
        await apiFetch(`/api/requests/${rid}`, { method: 'DELETE' });
        seenRequestIdsRef.current.delete(rid);
        const nextList = requests.filter((item) => item.id !== rid);
        setRequests(nextList);
        setTotalRequests((v) => Math.max(0, v - 1));
        if (selectedId === rid) {
          setSelectedId(nextList[0]?.id ?? null);
          if (nextList[0]) void selectRequest(nextList[0].id);
          else setSelected(null);
        }
        flashNotice('已删除该条捕获请求');
      } else if (confirmState.kind === 'delete-rule') {
        await apiFetch(`/api/rules/${confirmState.ruleId}`, { method: 'DELETE' });
        setRules((prev) => prev.filter((r) => r.id !== confirmState.ruleId));
        if (ruleForm.id === confirmState.ruleId) setRuleForm(emptyRuleForm());
        flashNotice(`已删除规则「${confirmState.ruleName}」`);
      }
      setConfirmState(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败');
      setConfirmState(null);
    } finally {
      setConfirmPending(false);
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
        body: JSON.stringify({ targetUrl: targetUrl.trim() }),
      });
      setReplayResult(result);
      // Reload request detail so replay history updates
      const refreshed = await apiFetch<RequestDetail>(`/api/requests/${selected.id}`);
      setSelected(refreshed);
      flashNotice(`请求重放完成，目标响应 HTTP ${result.status}`);
    } catch (err) {
      setReplayError(err instanceof Error ? err.message : '重放请求被拦截或失败');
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

  async function toggleRuleEnabled(rule: MockRule) {
    try {
      await apiFetch(`/api/rules/${rule.id}`, {
        method: 'PUT',
        body: JSON.stringify({ enabled: !rule.enabled }),
      });
      const updatedRules = await apiFetch<MockRule[]>(`/api/endpoints/${id}/rules`);
      setRules(updatedRules);
      flashNotice(rule.enabled ? `已停用规则「${rule.name}」` : `已启用规则「${rule.name}」`);
    } catch (err) {
      setRuleError(err instanceof Error ? err.message : '更新规则状态失败');
    }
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
        name: ruleForm.name.trim(),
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
        flashNotice('Mock 规则已保存更新');
      } else {
        await apiFetch(`/api/endpoints/${id}/rules`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        flashNotice('新 Mock 规则已创建生效');
      }
      setRuleForm(emptyRuleForm());
      const updatedRules = await apiFetch<MockRule[]>(`/api/endpoints/${id}/rules`);
      setRules(updatedRules);
    } catch (err) {
      setRuleError(err instanceof Error ? err.message : '保存规则失败');
    } finally {
      setSavingRule(false);
    }
  }

  if (loading) {
    return (
      <div className="card flex items-center justify-center py-24 text-sm text-slate-400">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" /> 正在初始化实时调试工作台…
      </div>
    );
  }

  if (!endpoint) {
    return (
      <div className="card p-10 text-center">
        <p className="text-sm font-medium text-rose-600">{error || '该端点不存在或无权访问'}</p>
        <Link href="/app" className="btn-secondary mt-4">
          返回我的端点列表
        </Link>
      </div>
    );
  }

  const formattedSelectedBody = selected ? tryFormatJson(selected.body) : { formatted: '', isJson: false };
  const allHeaderKeysForDiff =
    selected && compareDetail
      ? Array.from(
          new Set([...Object.keys(selected.headers ?? {}), ...Object.keys(compareDetail.headers ?? {})]),
        ).sort()
      : [];

  return (
    <div className="space-y-5">
      {/* Breadcrumb & Endpoint Title Bar */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <Link
            href="/app"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition hover:text-blue-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> 返回我的端点
          </Link>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{endpoint.name}</h1>
            {endpoint.isActive ? (
              <span className="badge-green">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> 接收中
              </span>
            ) : (
              <span className="badge-red">已暂停接收</span>
            )}
            <span className={live ? 'badge-blue' : 'badge-slate'}>
              <Radio className="h-3 w-3" /> {live ? 'SSE 实时流在线' : 'SSE 重连中…'}
            </span>
          </div>
          {endpoint.description && (
            <p className="mt-1 text-sm text-slate-500">{endpoint.description}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={openEditEndpoint} className="btn-secondary btn-sm">
            <Pencil className="h-3.5 w-3.5" /> 编辑信息
          </button>
          <button type="button" onClick={() => void toggleEndpoint()} className="btn-secondary btn-sm">
            {endpoint.isActive ? (
              <>
                <PauseCircle className="h-3.5 w-3.5 text-amber-600" /> 暂停端点
              </>
            ) : (
              <>
                <PlayCircle className="h-3.5 w-3.5 text-emerald-600" /> 启用端点
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setConfirmState({ kind: 'delete-endpoint' })}
            className="btn-danger btn-sm"
          >
            <Trash2 className="h-3.5 w-3.5" /> 删除端点
          </button>
        </div>
      </div>

      {/* Feedback */}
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

      {/* Endpoint Address Bar + Online Webhook Simulator */}
      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              <span>Webhook 接收地址（支持任意 HTTP 方法）</span>
              {endpoint.expiresAt && (
                <span className="normal-case text-amber-600">
                  · 过期时间：{formatDateTime(endpoint.expiresAt)}
                </span>
              )}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-xl border border-slate-200/90 bg-slate-50/90 px-3 py-2 font-mono text-xs font-medium text-slate-800">
                {hookUrl || endpoint.hookPath}
              </code>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void copyHookUrl()} className="btn-secondary btn-sm">
              <Copy className="h-3.5 w-3.5" /> 复制链接
            </button>
            <button type="button" onClick={() => void copyEndpointCurl()} className="btn-secondary btn-sm">
              <Terminal className="h-3.5 w-3.5" /> 复制 cURL
            </button>
            <button
              type="button"
              onClick={() => setSimOpen((v) => !v)}
              className={simOpen ? 'btn-primary btn-sm' : 'btn-soft btn-sm'}
            >
              <Send className="h-3.5 w-3.5" />
              {simOpen ? '收起在线发包器' : '在线发送测试请求'}
            </button>
          </div>
        </div>

        {/* Collapsible Online Simulator */}
        {simOpen && (
          <div className="border-t border-slate-100 bg-slate-50/75 p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <Sparkles className="h-4 w-4 text-blue-600" />
                在线 Webhook 回调模拟器（直接在浏览器内构造请求发送到当前端点）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SIMULATOR_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setSimMethod(preset.method);
                      setSimSubpath(preset.subpath);
                      setSimQuery(preset.query);
                      setSimHeaderKey(preset.headerKey);
                      setSimHeaderVal(preset.headerValue);
                      setSimBody(preset.body);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 transition hover:border-blue-300 hover:text-blue-700"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleSendSimulatedWebhook} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-[110px_1fr_1fr_1fr_1fr_auto]">
                <div>
                  <label className="label">HTTP 方法</label>
                  <select
                    className="input"
                    value={simMethod}
                    onChange={(e) => setSimMethod(e.target.value)}
                  >
                    {['POST', 'GET', 'PUT', 'PATCH', 'DELETE'].map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">子路径（可选）</label>
                  <input
                    className="input font-mono text-xs"
                    value={simSubpath}
                    onChange={(e) => setSimSubpath(e.target.value)}
                    placeholder="如 /v1/orders/paid"
                  />
                </div>
                <div>
                  <label className="label">Query 参数（可选）</label>
                  <input
                    className="input font-mono text-xs"
                    value={simQuery}
                    onChange={(e) => setSimQuery(e.target.value)}
                    placeholder="如 source=checkout"
                  />
                </div>
                <div>
                  <label className="label">自定义 Header 名</label>
                  <input
                    className="input font-mono text-xs"
                    value={simHeaderKey}
                    onChange={(e) => setSimHeaderKey(e.target.value)}
                    placeholder="如 X-Event"
                  />
                </div>
                <div>
                  <label className="label">自定义 Header 值</label>
                  <input
                    className="input font-mono text-xs"
                    value={simHeaderVal}
                    onChange={(e) => setSimHeaderVal(e.target.value)}
                    placeholder="如 order.paid"
                  />
                </div>
                <div className="flex items-end">
                  <button type="submit" disabled={simSending} className="btn-primary w-full">
                    {simSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    发送请求
                  </button>
                </div>
              </div>

              {simMethod !== 'GET' && (
                <div>
                  <label className="label">请求体（JSON / 文本）</label>
                  <textarea
                    className="input min-h-20 font-mono text-xs"
                    value={simBody}
                    onChange={(e) => setSimBody(e.target.value)}
                  />
                </div>
              )}
            </form>

            {simResponse && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200/80 bg-white px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-600">端点实时响应：</span>
                  <span className={statusClass(simResponse.status)}>HTTP {simResponse.status}</span>
                  <span className="text-slate-400">{simResponse.durationMs} ms</span>
                </div>
                <code className="max-w-xl truncate font-mono text-slate-700">{simResponse.body}</code>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Workbench Tabs */}
      <div className="flex items-center justify-between border-b border-slate-200/85">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab('traffic')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
              tab === 'traffic'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Activity className="h-4 w-4" />
            实时捕获流
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs tabular-nums text-slate-600">
              {totalRequests}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('rules')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
              tab === 'rules'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Braces className="h-4 w-4" />
            可编程 Mock 规则
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs tabular-nums text-slate-600">
              {rules.length}
            </span>
          </button>
        </div>
      </div>

      {/* TAB 1: Real-Time Traffic & Request Inspector */}
      {tab === 'traffic' && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)]">
          {/* Left: Captured Request Stream */}
          <section className="card flex flex-col overflow-hidden">
            <div className="space-y-2.5 border-b border-slate-200/85 bg-slate-50/50 p-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">捕获请求列表</h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void loadRequests(filterMethod, filterQuery)}
                    className="btn-secondary btn-sm"
                    title="刷新列表"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                  {requests.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setConfirmState({ kind: 'clear-requests' })}
                      className="btn-danger btn-sm"
                    >
                      清空
                    </button>
                  )}
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void loadRequests(filterMethod, filterQuery, true);
                }}
                className="flex items-center gap-2"
              >
                <select
                  className="input w-28 py-1.5 text-xs"
                  value={filterMethod}
                  onChange={(e) => {
                    const next = e.target.value;
                    setFilterMethod(next);
                    void loadRequests(next, filterQuery, true);
                  }}
                >
                  <option value="">全部方法</option>
                  {['POST', 'GET', 'PUT', 'PATCH', 'DELETE'].map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    className="input py-1.5 pl-8 text-xs"
                    placeholder="检索路径或请求体内容…"
                    value={filterQuery}
                    onChange={(e) => setFilterQuery(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn-secondary btn-sm">
                  过滤
                </button>
              </form>
            </div>

            <div className="max-h-[650px] divide-y divide-slate-100 overflow-y-auto">
              {requests.length === 0 ? (
                <div className="px-6 py-16 text-center">
                  <p className="text-sm font-medium text-slate-600">暂无捕获到的 Webhook 请求</p>
                  <p className="mt-1 text-xs text-slate-400">
                    点击上方「在线发送测试请求」或使用 cURL 发送回调，报文将实时推送至此处。
                  </p>
                  <button
                    type="button"
                    onClick={() => setSimOpen(true)}
                    className="btn-soft btn-sm mt-4"
                  >
                    <Send className="h-3.5 w-3.5" /> 打开在线发包器
                  </button>
                </div>
              ) : (
                requests.map((item) => {
                  const isSelected = selectedId === item.id;
                  const hitRuleName = item.matchedRuleId ? ruleNameMap.get(item.matchedRuleId) : null;
                  return (
                    <div
                      key={item.id}
                      onClick={() => void selectRequest(item.id)}
                      className={`group flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors ${
                        isSelected
                          ? 'bg-blue-50/75 ring-1 ring-inset ring-blue-500/20'
                          : 'hover:bg-slate-50/90'
                      }`}
                    >
                      <span
                        className={`inline-flex w-14 shrink-0 justify-center rounded-lg px-1.5 py-0.5 font-mono text-[11px] font-bold ${methodBadge(
                          item.method,
                        )}`}
                      >
                        {item.method}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate font-mono text-xs font-medium text-slate-800">
                            {item.path}
                          </p>
                          {item.matchedRuleId && (
                            <span className="badge-indigo shrink-0 text-[10px]">
                              {hitRuleName ? `命中: ${hitRuleName}` : '命中规则'}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {formatRelativeTime(item.receivedAt)} · {formatBytes(item.bodySize)} · IP{' '}
                          {item.sourceIp}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {selected && selected.id !== item.id && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCompareId(item.id);
                              setInspectorTab('diff');
                            }}
                            className="hidden rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] text-slate-500 hover:border-blue-300 hover:text-blue-600 group-hover:inline-flex"
                            title="与当前选中的请求进行差异比对"
                          >
                            对比
                          </button>
                        )}
                        <span className={statusClass(item.responseStatus)}>{item.responseStatus}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Right: Request Inspector / Replay / Diff */}
          <section className="card overflow-hidden">
            {!selected ? (
              <div className="flex min-h-[420px] flex-col items-center justify-center p-8 text-center">
                {detailLoading ? (
                  <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                ) : (
                  <>
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                      <Activity className="h-6 w-6" />
                    </span>
                    <p className="mt-3 text-sm font-medium text-slate-700">选择左侧任意请求查看报文详情</p>
                    <p className="mt-1 text-xs text-slate-400">
                      支持 JSON 美化预览、一键导出 cURL、安全目标重放及双请求报文差异对比
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className="flex flex-col">
                {/* Inspector Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/85 bg-slate-50/50 px-5 py-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex rounded-lg px-2 py-0.5 font-mono text-xs font-bold ${methodBadge(
                          selected.method,
                        )}`}
                      >
                        {selected.method}
                      </span>
                      <code className="break-all font-mono text-xs font-semibold text-slate-800">
                        {selected.path}
                      </code>
                      <span className={statusClass(selected.responseStatus)}>
                        HTTP {selected.responseStatus}
                      </span>
                      {selected.matchedRuleId && (
                        <span className="badge-indigo">
                          命中规则：{selected.matchedRuleName ?? ruleNameMap.get(selected.matchedRuleId) ?? '已匹配'}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">
                      接收时间：{formatDateTime(selected.receivedAt)} · 来源 IP：{selected.sourceIp} · 大小：
                      {formatBytes(selected.bodySize)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void copySelectedAsCurl()}
                      className="btn-secondary btn-sm"
                      title="导出为完整 cURL 命令"
                    >
                      <Terminal className="h-3.5 w-3.5" /> 复制 cURL
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmState({ kind: 'delete-request', requestId: selected.id })}
                      className="btn-danger btn-sm"
                      title="删除此条请求"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Inspector Sub-Tabs */}
                <div className="flex items-center gap-1 border-b border-slate-100 px-5 pt-2">
                  {[
                    { key: 'payload', label: '请求报文详情' },
                    {
                      key: 'replay',
                      label: `请求重放 (${selected.replays?.length ?? 0})`,
                    },
                    { key: 'diff', label: '报文差异对比 (Diff)' },
                  ].map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setInspectorTab(item.key as 'payload' | 'replay' | 'diff')}
                      className={`border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
                        inspectorTab === item.key
                          ? 'border-blue-600 text-blue-600'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {/* Sub-Tab 1: Payload & Headers */}
                {inspectorTab === 'payload' && (
                  <div className="max-h-[620px] space-y-5 overflow-y-auto p-5">
                    {/* Query */}
                    <div>
                      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Query 查询参数
                      </h3>
                      {Object.keys(selected.query ?? {}).length === 0 ? (
                        <p className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs text-slate-400">
                          无 URL 查询参数
                        </p>
                      ) : (
                        <div className="overflow-hidden rounded-xl border border-slate-200/85">
                          <table className="table-base text-xs">
                            <tbody>
                              {Object.entries(selected.query).map(([k, v]) => (
                                <tr key={k}>
                                  <td className="w-1/3 bg-slate-50/70 font-mono font-semibold text-slate-600">
                                    {k}
                                  </td>
                                  <td className="break-all font-mono text-slate-800">
                                    {Array.isArray(v) ? v.join(', ') : v}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Headers */}
                    <div>
                      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                        HTTP 请求头 ({Object.keys(selected.headers ?? {}).length})
                      </h3>
                      <div className="max-h-56 overflow-auto rounded-xl border border-slate-200/85">
                        <table className="table-base text-xs">
                          <tbody>
                            {Object.entries(selected.headers).map(([key, value]) => (
                              <tr key={key}>
                                <td className="w-1/3 bg-slate-50/70 font-mono font-medium text-slate-600">
                                  {key}
                                </td>
                                <td className="break-all font-mono text-slate-800">{value}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Body */}
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                          Request Body 请求载荷
                        </h3>
                        {selected.body && (
                          <div className="flex items-center gap-2">
                            {formattedSelectedBody.isJson && (
                              <button
                                type="button"
                                onClick={() => setRawBodyMode((v) => !v)}
                                className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:border-blue-300 hover:text-blue-600"
                              >
                                {rawBodyMode ? '切换美化 JSON' : '查看原始字符串'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                if (await copyText(selected.body)) flashNotice('请求体已复制');
                              }}
                              className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:border-blue-300 hover:text-blue-600"
                            >
                              复制内容
                            </button>
                          </div>
                        )}
                      </div>
                      {selected.body ? (
                        <pre className="code-block max-h-64 whitespace-pre-wrap break-all">
                          {rawBodyMode ? selected.body : formattedSelectedBody.formatted}
                        </pre>
                      ) : (
                        <p className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs text-slate-400">
                          该请求未携带 Body 载荷
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Sub-Tab 2: Request Replay & History */}
                {inspectorTab === 'replay' && (
                  <div className="max-h-[620px] space-y-5 overflow-y-auto p-5">
                    <div className="rounded-2xl border border-blue-200/75 bg-blue-50/40 p-4">
                      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        <Play className="h-4 w-4 text-blue-600" /> 将捕获报文重放至目标 URL
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">
                        服务端按原请求方法、安全清洗后的请求头与原始载荷发起请求。内置出站地址安全策略：自动解析并拦截回环/内网/链路本地保留地址，禁止重定向。
                      </p>

                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setTargetUrl('https://httpbin.org/anything')}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600 hover:border-blue-300 hover:text-blue-700"
                        >
                          示例公网回显：https://httpbin.org/anything
                        </button>
                        <button
                          type="button"
                          onClick={() => setTargetUrl('http://127.0.0.1:80/internal')}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600 hover:border-amber-300 hover:text-amber-700"
                        >
                          内网拦截验证：http://127.0.0.1:80/internal
                        </button>
                      </div>

                      <form onSubmit={handleReplay} className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <input
                          className="input flex-1 font-mono text-xs"
                          value={targetUrl}
                          onChange={(e) => setTargetUrl(e.target.value)}
                          placeholder="输入 http:// 或 https:// 目标地址"
                          required
                        />
                        <button type="submit" disabled={replaying} className="btn-primary shrink-0">
                          {replaying ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Play className="h-4 w-4" />
                          )}
                          执行重放
                        </button>
                      </form>

                      {replayError && (
                        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                          安全校验/请求提示：{replayError}
                        </div>
                      )}

                      {replayResult && (
                        <div className="mt-3 space-y-2.5 rounded-xl border border-emerald-200 bg-white p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2">
                              <span className={statusClass(replayResult.status)}>
                                HTTP {replayResult.status}
                              </span>
                              <span className="font-mono text-slate-500">
                                耗时 {replayResult.durationMs} ms
                              </span>
                              {replayResult.bodyTruncated && (
                                <span className="badge-amber">超长已截断</span>
                              )}
                            </div>
                            <span className="truncate font-mono text-[11px] text-slate-400">
                              {replayResult.targetUrl}
                            </span>
                          </div>
                          <div>
                            <p className="mb-1 text-[11px] font-semibold text-slate-500">响应载荷</p>
                            <pre className="code-block max-h-44 whitespace-pre-wrap break-all">
                              {tryFormatJson(replayResult.body).formatted || '(空响应体)'}
                            </pre>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Replay History */}
                    <div>
                      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                        该请求的历史重放记录 ({selected.replays?.length ?? 0})
                      </h3>
                      {!selected.replays || selected.replays.length === 0 ? (
                        <p className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-3 text-xs text-slate-400">
                          暂无历史重放记录
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {selected.replays.map((rep) => (
                            <details
                              key={rep.id}
                              className="rounded-xl border border-slate-200/85 bg-white px-3.5 py-2.5 text-xs"
                            >
                              <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className={statusClass(rep.status)}>
                                    HTTP {rep.status ?? '-'}
                                  </span>
                                  <span className="truncate font-mono text-slate-700">
                                    {rep.targetUrl}
                                  </span>
                                </div>
                                <span className="font-mono text-[11px] text-slate-400">
                                  {rep.durationMs ?? 0} ms · {formatDateTime(rep.createdAt)}
                                </span>
                              </summary>
                              <pre className="code-block mt-2 max-h-36 whitespace-pre-wrap break-all">
                                {tryFormatJson(rep.body).formatted || '(空响应)'}
                              </pre>
                            </details>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Sub-Tab 3: Request Diff Comparison */}
                {inspectorTab === 'diff' && (
                  <div className="max-h-[620px] space-y-4 overflow-y-auto p-5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <label className="text-xs font-semibold text-slate-600 shrink-0">
                        <GitCompareArrows className="mr-1 inline h-4 w-4 text-blue-600" />
                        选择对比基准请求：
                      </label>
                      <select
                        className="input flex-1 font-mono text-xs"
                        value={compareId}
                        onChange={(e) => setCompareId(e.target.value)}
                      >
                        <option value="">-- 请选择本端点下另一条捕获请求 --</option>
                        {requests
                          .filter((r) => r.id !== selected.id)
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              [{r.method}] {r.path} · {formatDateTime(r.receivedAt)} ({r.responseStatus})
                            </option>
                          ))}
                      </select>
                    </div>

                    {compareLoading ? (
                      <div className="py-10 text-center text-xs text-slate-400">
                        <Loader2 className="mr-1.5 inline h-4 w-4 animate-spin text-blue-600" /> 加载对比报文中…
                      </div>
                    ) : !compareDetail ? (
                      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-8 text-center text-xs text-slate-500">
                        从上方下拉框或左侧列表悬浮点击「对比」，即可并排比对两条 Webhook 请求的 Header 与 Body 差异。
                      </div>
                    ) : (
                      <div className="space-y-4 text-xs">
                        <div className="grid grid-cols-2 gap-3">
                          <div className="surface-muted p-3">
                            <p className="text-[11px] font-semibold text-blue-600">当前请求 A</p>
                            <p className="mt-1 font-mono font-semibold text-slate-800">
                              {selected.method} {selected.path}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              {formatDateTime(selected.receivedAt)}
                            </p>
                          </div>
                          <div className="surface-muted p-3">
                            <p className="text-[11px] font-semibold text-indigo-600">对比请求 B</p>
                            <p className="mt-1 font-mono font-semibold text-slate-800">
                              {compareDetail.method} {compareDetail.path}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              {formatDateTime(compareDetail.receivedAt)}
                            </p>
                          </div>
                        </div>

                        <div>
                          <p className="mb-1.5 font-semibold text-slate-600">Header 键值差异</p>
                          <div className="overflow-hidden rounded-xl border border-slate-200/85">
                            <table className="table-base table-fixed text-xs">
                              <thead>
                                <tr>
                                  <th className="w-[26%]">Header</th>
                                  <th className="w-[37%] whitespace-nowrap">请求 A</th>
                                  <th className="w-[37%] whitespace-nowrap">请求 B</th>
                                </tr>
                              </thead>
                              <tbody>
                                {allHeaderKeysForDiff.map((k) => {
                                  const va = selected.headers?.[k] ?? '';
                                  const vb = compareDetail.headers?.[k] ?? '';
                                  const diff = va !== vb;
                                  return (
                                    <tr key={k} className={diff ? 'bg-amber-50/55' : ''}>
                                      <td className="break-all font-mono font-medium text-slate-700">{k}</td>
                                      <td className="break-all font-mono text-slate-600">{va || '-'}</td>
                                      <td className="break-all font-mono text-slate-600">{vb || '-'}</td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <p className="mb-1 font-semibold text-slate-600">请求 A 载荷</p>
                            <pre className="code-block max-h-52 whitespace-pre-wrap break-all">
                              {tryFormatJson(selected.body).formatted || '(空)'}
                            </pre>
                          </div>
                          <div>
                            <p className="mb-1 font-semibold text-slate-600">请求 B 载荷</p>
                            <pre className="code-block max-h-52 whitespace-pre-wrap break-all">
                              {tryFormatJson(compareDetail.body).formatted || '(空)'}
                            </pre>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Programmable Mock Rules */}
      {tab === 'rules' && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
          {/* Left: Rule List */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">已配置规则列表</h2>
                <p className="text-xs text-slate-500">请求到达时按优先级数值从小到大依次匹配第一条启用规则</p>
              </div>
              <button
                type="button"
                onClick={() => setRuleForm(emptyRuleForm())}
                className="btn-secondary btn-sm"
              >
                <Plus className="h-3.5 w-3.5" /> 新建空白规则
              </button>
            </div>

            {rules.length === 0 ? (
              <div className="card p-10 text-center">
                <p className="text-sm font-medium text-slate-600">尚未配置自定义 Mock 规则</p>
                <p className="mt-1 text-xs text-slate-400">
                  未命中任何规则时，系统默认返回 <code className="font-mono">200 {'{"received":true}'}</code>
                </p>
              </div>
            ) : (
              rules.map((rule) => {
                const tags = describeMatchTags(rule.match);
                return (
                  <article key={rule.id} className="card card-hover p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="badge-indigo font-mono">P{rule.priority}</span>
                          <h3 className="text-sm font-bold text-slate-900">{rule.name}</h3>
                          {rule.enabled ? (
                            <span className="badge-green">已启用</span>
                          ) : (
                            <span className="badge-slate">已停用</span>
                          )}
                          <span className={statusClass(rule.responseStatus)}>
                            返回 {rule.responseStatus}
                          </span>
                          {rule.delayMs > 0 && (
                            <span className="badge-amber">延迟 {rule.delayMs} ms</span>
                          )}
                        </div>

                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {tags.length === 0 ? (
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                              匹配当前端点全部请求
                            </span>
                          ) : (
                            tags.map((t) => (
                              <span
                                key={t}
                                className="rounded-md border border-blue-100 bg-blue-50/70 px-2 py-0.5 font-mono text-[11px] text-blue-700"
                              >
                                {t}
                              </span>
                            ))
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void toggleRuleEnabled(rule)}
                          className="btn-secondary btn-sm"
                          title={rule.enabled ? '停用此规则' : '启用此规则'}
                        >
                          {rule.enabled ? '停用' : '启用'}
                        </button>
                        <button
                          type="button"
                          onClick={() => editRule(rule)}
                          className="btn-secondary btn-sm"
                          title="编辑规则"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              kind: 'delete-rule',
                              ruleId: rule.id,
                              ruleName: rule.name,
                            })
                          }
                          className="btn-danger btn-sm"
                          title="删除规则"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {rule.responseBody && (
                      <pre className="code-block mt-3 max-h-28 whitespace-pre-wrap">
                        {tryFormatJson(rule.responseBody).formatted}
                      </pre>
                    )}
                  </article>
                );
              })
            )}
          </section>

          {/* Right: Rule Editor with Templates */}
          <section className="card h-fit p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {ruleForm.id ? '编辑 Mock 规则' : '新建 Mock 响应规则'}
                </h2>
                <p className="text-xs text-slate-500">支持一键套用常用联调模板或自定义匹配条件</p>
              </div>
              {ruleForm.id && (
                <button
                  type="button"
                  onClick={() => setRuleForm(emptyRuleForm())}
                  className="btn-secondary btn-sm"
                >
                  <X className="h-3.5 w-3.5" /> 取消编辑
                </button>
              )}
            </div>

            {!ruleForm.id && (
              <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/75 p-3">
                <p className="mb-2 text-[11px] font-semibold text-slate-500">一键载入规则模板：</p>
                <div className="flex flex-wrap gap-1.5">
                  {RULE_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() =>
                        setRuleForm({
                          id: null,
                          name: tpl.name,
                          priority: tpl.priority,
                          enabled: true,
                          matchMethod: tpl.method,
                          matchPath: '',
                          matchPathPrefix: '',
                          matchBodyContains: tpl.bodyContains,
                          matchHeaders: tpl.headers,
                          matchQuery: '{}',
                          responseStatus: tpl.status,
                          delayMs: tpl.delayMs,
                          responseHeaders: tpl.respHeaders,
                          responseBody: tpl.respBody,
                        })
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 transition hover:border-blue-300 hover:text-blue-700"
                    >
                      + {tpl.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleRuleSubmit} className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-[1.5fr_0.7fr_auto] sm:items-end">
                <div>
                  <label className="label" htmlFor="rule-name">
                    规则名称 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="rule-name"
                    className="input"
                    value={ruleForm.name}
                    onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })}
                    placeholder="例如：订单支付成功回调"
                    required
                    maxLength={120}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="rule-priority">
                    优先级 (越小越先)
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
                <label className="flex h-[38px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200/95 bg-slate-50/70 px-3 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={ruleForm.enabled}
                    onChange={(e) => setRuleForm({ ...ruleForm, enabled: e.target.checked })}
                  />
                  立即启用
                </label>
              </div>

              <fieldset className="rounded-2xl border border-slate-200/85 bg-slate-50/40 p-4">
                <legend className="px-1.5 text-xs font-semibold text-slate-600">
                  1. 请求匹配条件（留空表示不限制该维度）
                </legend>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="label" htmlFor="match-method">
                      HTTP 方法
                    </label>
                    <select
                      id="match-method"
                      className="input"
                      value={ruleForm.matchMethod}
                      onChange={(e) => setRuleForm({ ...ruleForm, matchMethod: e.target.value })}
                    >
                      <option value="">任意方法</option>
                      {['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'].map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="match-path">
                      精确路径
                    </label>
                    <input
                      id="match-path"
                      className="input font-mono text-xs"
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
                      className="input font-mono text-xs"
                      value={ruleForm.matchPathPrefix}
                      onChange={(e) => setRuleForm({ ...ruleForm, matchPathPrefix: e.target.value })}
                      placeholder="留空不限制"
                    />
                  </div>
                </div>

                <div className="mt-3">
                  <label className="label" htmlFor="match-body">
                    Body 包含子串
                  </label>
                  <input
                    id="match-body"
                    className="input font-mono text-xs"
                    value={ruleForm.matchBodyContains}
                    onChange={(e) => setRuleForm({ ...ruleForm, matchBodyContains: e.target.value })}
                    placeholder='例如："event":"order.paid"'
                  />
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="match-headers">
                      匹配 Header（JSON 键值）
                    </label>
                    <textarea
                      id="match-headers"
                      className="input min-h-20 font-mono text-xs"
                      value={ruleForm.matchHeaders}
                      onChange={(e) => setRuleForm({ ...ruleForm, matchHeaders: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="match-query">
                      匹配 Query（JSON 键值）
                    </label>
                    <textarea
                      id="match-query"
                      className="input min-h-20 font-mono text-xs"
                      value={ruleForm.matchQuery}
                      onChange={(e) => setRuleForm({ ...ruleForm, matchQuery: e.target.value })}
                    />
                  </div>
                </div>
              </fieldset>

              <fieldset className="rounded-2xl border border-slate-200/85 bg-slate-50/40 p-4">
                <legend className="px-1.5 text-xs font-semibold text-slate-600">
                  2. 自定义 Mock 响应定义
                </legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="resp-status">
                      响应状态码 (200–599)
                    </label>
                    <input
                      id="resp-status"
                      type="number"
                      min={200}
                      max={599}
                      className="input font-mono"
                      value={ruleForm.responseStatus}
                      onChange={(e) => setRuleForm({ ...ruleForm, responseStatus: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="resp-delay">
                      模拟响应延迟（ms，0–5000）
                    </label>
                    <input
                      id="resp-delay"
                      type="number"
                      min={0}
                      max={5000}
                      className="input font-mono"
                      value={ruleForm.delayMs}
                      onChange={(e) => setRuleForm({ ...ruleForm, delayMs: e.target.value })}
                    />
                  </div>
                </div>
                <div className="mt-3">
                  <label className="label" htmlFor="resp-headers">
                    响应头（JSON 键值）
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
                    响应体内容（≤ 64 KB）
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
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {ruleError}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <p className="text-xs text-slate-400">支持动态调整优先级，保存后立即对新请求生效</p>
                <button type="submit" disabled={savingRule} className="btn-primary">
                  {savingRule ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  {ruleForm.id ? '保存规则修改' : '创建并启用规则'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Edit Endpoint Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="编辑端点信息"
        subtitle={`Token: ${endpoint.token}`}
      >
        <form onSubmit={handleSaveEndpointEdit} className="space-y-4">
          <div>
            <label className="label">端点名称</label>
            <input
              className="input"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
              maxLength={100}
            />
          </div>
          <div>
            <label className="label">用途说明</label>
            <textarea
              className="input min-h-20"
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              maxLength={500}
            />
          </div>
          <div>
            <label className="label">自动过期时间（清空为永不过期）</label>
            <input
              type="datetime-local"
              className="input"
              value={editExpires}
              onChange={(e) => setEditExpires(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditOpen(false)} className="btn-secondary">
              取消
            </button>
            <button type="submit" disabled={savingEdit} className="btn-primary">
              {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
              保存修改
            </button>
          </div>
        </form>
      </Modal>

      {/* Unified Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(confirmState)}
        title={
          confirmState?.kind === 'delete-endpoint'
            ? '确认删除当前端点'
            : confirmState?.kind === 'clear-requests'
              ? '确认清空捕获请求'
              : confirmState?.kind === 'delete-rule'
                ? '确认删除 Mock 规则'
                : '确认删除此条抓包'
        }
        description={
          confirmState?.kind === 'delete-endpoint'
            ? `确定删除端点「${endpoint.name}」吗？所有关联规则、历史请求与重放记录将永久移除。`
            : confirmState?.kind === 'clear-requests'
              ? `将清空「${endpoint.name}」下的全部 ${totalRequests} 条捕获请求记录，Mock 规则配置不受影响。`
              : confirmState?.kind === 'delete-rule'
                ? `确定删除规则「${confirmState.ruleName}」吗？删除后后续请求将按剩余规则匹配。`
                : '确定删除该条捕获请求及其重放记录吗？'
        }
        confirmLabel="确认执行"
        loading={confirmPending}
        onConfirm={() => void handleConfirmAction()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
