'use client';

export type ApiEnvelope<T> = {
  code: number;
  message: string;
  data: T;
  details?: unknown;
};

export class ClientApiError extends Error {
  status: number;
  code: number;
  details?: unknown;

  constructor(message: string, status: number, code: number, details?: unknown) {
    super(message);
    this.name = 'ClientApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiFetch<T>(input: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(input, {
    ...init,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  });

  let payload: ApiEnvelope<T> | null = null;
  try {
    payload = (await response.json()) as ApiEnvelope<T>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload || payload.code !== 0) {
    const message = payload?.message ?? `请求失败（HTTP ${response.status}）`;
    throw new ClientApiError(message, response.status, payload?.code ?? response.status, payload?.details);
  }
  return payload.data;
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return '-';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('zh-CN', { hour12: false });
}

export function formatRelativeTime(value: string | Date | null | undefined): string {
  if (!value) return '-';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '-';
  const diffSec = Math.round((Date.now() - date.getTime()) / 1000);
  if (diffSec < 5) return '刚刚';
  if (diffSec < 60) return `${diffSec} 秒前`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
  return `${Math.floor(diffSec / 86400)} 天前`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback for HTTP LAN contexts where navigator.clipboard may be restricted
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function tryFormatJson(raw: string): { formatted: string; isJson: boolean } {
  const trimmed = raw.trim();
  if (!trimmed) return { formatted: '', isJson: false };
  try {
    const parsed = JSON.parse(trimmed);
    return { formatted: JSON.stringify(parsed, null, 2), isJson: true };
  } catch {
    return { formatted: raw, isJson: false };
  }
}

export function describeUserAgent(ua: string | null | undefined): {
  browser: string;
  os: string;
  summary: string;
} {
  if (!ua) return { browser: '未知客户端', os: '未知系统', summary: '未知设备' };
  const lower = ua.toLowerCase();
  if (lower.includes('curl/')) return { browser: 'cURL', os: 'CLI', summary: 'cURL 命令行' };
  if (lower.includes('python') || lower.includes('httpx') || lower.includes('requests')) {
    return { browser: 'Python', os: 'Script', summary: 'Python 脚本客户端' };
  }
  if (lower.includes('postman')) return { browser: 'Postman', os: 'Desktop', summary: 'Postman 调试器' };

  let browser = '浏览器';
  if (lower.includes('edg/')) browser = 'Edge';
  else if (lower.includes('firefox/')) browser = 'Firefox';
  else if (lower.includes('chrome/') && !lower.includes('edg/')) browser = 'Chrome';
  else if (lower.includes('safari/') && !lower.includes('chrome/')) browser = 'Safari';

  let os = '未知系统';
  if (lower.includes('windows')) os = 'Windows';
  else if (lower.includes('mac os x') || lower.includes('macintosh')) os = 'macOS';
  else if (lower.includes('android')) os = 'Android';
  else if (lower.includes('iphone') || lower.includes('ipad')) os = 'iOS';
  else if (lower.includes('linux')) os = 'Linux';

  return { browser, os, summary: `${browser} · ${os}` };
}

export type AuditActionMeta = {
  label: string;
  tone: 'blue' | 'green' | 'amber' | 'red' | 'indigo' | 'slate';
};

export const AUDIT_ACTION_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: '全部操作类型' },
  { value: 'auth.login', label: '用户登录 (auth.login)' },
  { value: 'auth.logout', label: '退出登录 (auth.logout)' },
  { value: 'auth.register', label: '账号注册 (auth.register)' },
  { value: 'auth.account_delete', label: '自助销户 (auth.account_delete)' },
  { value: 'auth.profile_update', label: '修改资料 (auth.profile_update)' },
  { value: 'auth.password_change', label: '修改密码 (auth.password_change)' },
  { value: 'auth.session_revoke', label: '撤销会话 (auth.session_revoke)' },
  { value: 'endpoint.create', label: '创建端点 (endpoint.create)' },
  { value: 'endpoint.update', label: '更新端点 (endpoint.update)' },
  { value: 'endpoint.delete', label: '删除端点 (endpoint.delete)' },
  { value: 'rule.create', label: '新建规则 (rule.create)' },
  { value: 'rule.update', label: '更新规则 (rule.update)' },
  { value: 'rule.delete', label: '删除规则 (rule.delete)' },
  { value: 'request.replay', label: '请求重放 (request.replay)' },
  { value: 'request.delete', label: '删除请求 (request.delete)' },
  { value: 'request.clear', label: '清空请求 (request.clear)' },
  { value: 'admin.user_create', label: '新增用户 (admin.user_create)' },
  { value: 'admin.user_update', label: '编辑用户 (admin.user_update)' },
  { value: 'admin.user_status', label: '启停用户 (admin.user_status)' },
  { value: 'admin.user_delete', label: '删除用户 (admin.user_delete)' },
  { value: 'system.seed', label: '初始化种子 (system.seed)' },
];

const AUDIT_MAP: Record<string, AuditActionMeta> = {
  'auth.login': { label: '用户登录', tone: 'green' },
  'auth.logout': { label: '退出登录', tone: 'slate' },
  'auth.register': { label: '账号注册', tone: 'blue' },
  'auth.account_delete': { label: '自助销户', tone: 'red' },
  'auth.profile_update': { label: '资料修改', tone: 'blue' },
  'auth.password_change': { label: '密码修改', tone: 'amber' },
  'auth.session_revoke': { label: '会话下线', tone: 'amber' },
  'endpoint.create': { label: '创建端点', tone: 'indigo' },
  'endpoint.update': { label: '更新端点', tone: 'blue' },
  'endpoint.delete': { label: '删除端点', tone: 'red' },
  'rule.create': { label: '新建规则', tone: 'indigo' },
  'rule.update': { label: '更新规则', tone: 'blue' },
  'rule.delete': { label: '删除规则', tone: 'red' },
  'request.replay': { label: '重放请求', tone: 'green' },
  'request.delete': { label: '删除抓包', tone: 'red' },
  'request.clear': { label: '清空抓包', tone: 'red' },
  'admin.user_create': { label: '新增用户', tone: 'indigo' },
  'admin.user_update': { label: '编辑用户', tone: 'blue' },
  'admin.user_status': { label: '用户启停', tone: 'amber' },
  'admin.user_delete': { label: '删除用户', tone: 'red' },
  'system.seed': { label: '系统初始化', tone: 'slate' },
};

export function getAuditActionMeta(action: string): AuditActionMeta {
  return AUDIT_MAP[action] ?? { label: action, tone: 'slate' };
}

export function auditToneClass(tone: AuditActionMeta['tone']): string {
  switch (tone) {
    case 'green':
      return 'badge-green';
    case 'amber':
      return 'badge-amber';
    case 'red':
      return 'badge-red';
    case 'indigo':
      return 'badge-indigo';
    case 'blue':
      return 'badge-blue';
    default:
      return 'badge-slate';
  }
}
