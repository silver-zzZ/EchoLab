import Link from 'next/link';
import {
  ArrowRight,
  Braces,
  CheckCircle2,
  KeyRound,
  Layers,
  Radio,
  Repeat2,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Webhook,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { getAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const workflowSteps = [
  {
    step: '01',
    title: '创建专属端点',
    desc: '一键生成唯一接收地址 /hook/{token}，支持启停控制与过期时间。',
  },
  {
    step: '02',
    title: 'SSE 毫秒级捕获',
    desc: '无论是第三方回调还是内置模拟器发包，Header、Query、Body 实时上屏。',
  },
  {
    step: '03',
    title: '可编程规则 Mock',
    desc: '按优先级匹配请求特征，返回自定义状态码、响应头、JSON 载荷与延迟。',
  },
  {
    step: '04',
    title: '重放对比与审计',
    desc: '将捕获报文安全重放至目标服务，支持报文差异比对与全量操作日志追踪。',
  },
];

const features = [
  {
    icon: Webhook,
    tone: 'bg-blue-50 text-blue-600 ring-blue-200/70',
    title: '全方法 Webhook 接入',
    desc: '每个端点拥有独立 Token 地址，支持 GET / POST / PUT / PATCH / DELETE 等全部 HTTP 方法，自动结构化入库。',
  },
  {
    icon: Radio,
    tone: 'bg-emerald-50 text-emerald-600 ring-emerald-200/70',
    title: 'SSE + Redis 实时流',
    desc: '基于 Redis Pub/Sub 与原生 Server-Sent Events 推送，无需手动刷新页面即可实时观测每一条到达流量。',
  },
  {
    icon: Braces,
    tone: 'bg-indigo-50 text-indigo-600 ring-indigo-200/70',
    title: '声明式 Mock 规则引擎',
    desc: '支持按方法、精确路径、路径前缀、Header、Query 与 Body 子串多维匹配，灵活模拟成功、限流与慢响应。',
  },
  {
    icon: Repeat2,
    tone: 'bg-amber-50 text-amber-600 ring-amber-200/70',
    title: '请求重放与报文对比',
    desc: '内置双报文 Diff 比对视图与安全出站重放器，持久化记录每次重放的状态码、耗时与响应结果。',
  },
  {
    icon: KeyRound,
    tone: 'bg-violet-50 text-violet-600 ring-violet-200/70',
    title: '服务端会话精细管控',
    desc: '采用 Argon2id 密码哈希与 JWT 签名 Cookie + Redis 会话机制，支持滑动续期、设备识别与远程踢下线。',
  },
  {
    icon: ScrollText,
    tone: 'bg-sky-50 text-sky-600 ring-sky-200/70',
    title: '多租户隔离与操作审计',
    desc: '严格按用户隔离端点与抓包数据，登录、配置变更、重放与管理员治理动作全量写入可检索审计日志。',
  },
];

export default async function HomePage() {
  const auth = await getAuth();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200/75 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <div className="flex items-center gap-2.5">
            {auth ? (
              <>
                {auth.user.role === 'admin' && (
                  <Link href="/admin" className="btn-soft btn-sm">
                    <ShieldCheck className="h-3.5 w-3.5" /> 管理后台
                  </Link>
                )}
                <Link href="/app" className="btn-primary">
                  进入工作台
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            ) : (
              <>
                <Link href="/login" className="btn-secondary">
                  登录
                </Link>
                <Link href="/register" className="btn-primary">
                  免费注册
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-20 pt-12 sm:px-6">
        {/* Hero */}
        <section className="grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-blue-50/85 px-3 py-1 text-xs font-medium text-blue-700">
              <Sparkles className="h-3.5 w-3.5 text-blue-600" />
              Next.js 16 · PostgreSQL · Redis · HTTP/HTTPS 双协议
            </div>

            <h1 className="mt-5 text-4xl font-extrabold leading-[1.18] tracking-tight text-slate-900 sm:text-5xl">
              清爽、直观地捕获与调试
              <span className="mt-1 block bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                每一个 Webhook 回调
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
              EchoLab 为开发者提供一站式 Webhook 联调工作台：创建专属接收端点、SSE 毫秒级观测实时报文、用优先级规则声明
              Mock 响应，并随时重放验证与比对请求差异。
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href={auth ? '/app' : '/register'}
                className="btn-primary px-5 py-2.5 text-base"
              >
                {auth ? '打开我的工作台' : '立即创建端点'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              {!auth && (
                <Link href="/login" className="btn-secondary px-5 py-2.5 text-base">
                  使用演示账号体验
                </Link>
              )}
            </div>

            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" /> 支持本机与局域网 HTTP / HTTPS 访问
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" /> 内置在线发包模拟器，零命令行亦可联调
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" /> 完整用户会话与操作审计闭环
              </span>
            </div>
          </div>

          {/* Light Workbench Interactive-Style Preview Card */}
          <div className="card overflow-hidden border-slate-200/90 bg-white">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/90 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400/90" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400/90" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/90" />
                <span className="ml-2 font-mono text-xs font-medium text-slate-500">
                  EchoLab 实时调试面板预览
                </span>
              </div>
              <span className="badge-green">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> SSE 实时连接
              </span>
            </div>

            <div className="space-y-4 p-5">
              <div className="rounded-xl border border-blue-100 bg-blue-50/50 px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-blue-700">
                  <span>专属接收端点（支持任意 HTTP 方法）</span>
                  <span className="font-mono text-blue-600">200 OK · 11 ms</span>
                </div>
                <p className="mt-1 truncate font-mono text-xs text-slate-700">
                  POST https://localhost/hook/demo_order_webhook01?source=checkout
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="surface-muted p-3">
                  <p className="text-[11px] text-slate-500">命中 Mock 规则</p>
                  <p className="mt-1 truncate text-xs font-semibold text-slate-800">
                    P10 · 支付成功回调
                  </p>
                </div>
                <div className="surface-muted p-3">
                  <p className="text-[11px] text-slate-500">事件头 X-Event</p>
                  <p className="mt-1 font-mono text-xs font-semibold text-indigo-600">
                    order.paid
                  </p>
                </div>
                <div className="surface-muted p-3">
                  <p className="text-[11px] text-slate-500">响应状态</p>
                  <p className="mt-1 font-mono text-xs font-semibold text-emerald-600">
                    HTTP 200 JSON
                  </p>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-500">
                  <span>捕获请求载荷（自动格式化 JSON）</span>
                  <span className="font-mono text-slate-400">application/json · 58 B</span>
                </div>
                <pre className="code-block text-[11px] leading-relaxed">{`{
  "event": "order.paid",
  "orderId": 10086,
  "amount": 99.5,
  "currency": "CNY"
}`}</pre>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-emerald-200/70 bg-emerald-50/50 px-3.5 py-2 text-xs text-emerald-800">
                <span>自动返回规则预设响应：<code className="font-mono">{'{"code":0,"message":"accepted"}'}</code></span>
                <span className="font-medium text-emerald-700">已记录审计</span>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Step Workflow */}
        <section className="mt-20">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <span className="badge-indigo">
                <Layers className="h-3 w-3" /> 标准联调闭环
              </span>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
                四步走通 Webhook 接收、Mock 与重放
              </h2>
            </div>
            <p className="text-sm text-slate-500">前后端同源架构，所有操作均在浏览器内直观完成</p>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {workflowSteps.map((item) => (
              <div key={item.step} className="card p-5">
                <span className="inline-flex rounded-lg bg-blue-50 px-2.5 py-1 font-mono text-xs font-bold text-blue-600">
                  STEP {item.step}
                </span>
                <h3 className="mt-3 text-base font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Feature Grid */}
        <section className="mt-20">
          <div className="mb-8 max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              核心业务能力与安全支撑体系
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              兼顾高效 Webhook 联调体验与严谨的多用户权限、服务端会话管理及全链路审计。
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <div key={feature.title} className="card card-hover p-6">
                <span
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ring-1 ring-inset ${feature.tone}`}
                >
                  <feature.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{feature.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{feature.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Light CTA Banner */}
        <section className="mt-20 overflow-hidden rounded-3xl border border-blue-200/80 bg-gradient-to-r from-blue-50 via-indigo-50/70 to-sky-50 px-6 py-10 sm:px-10">
          <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                准备好开始调试你的 Webhook 了吗？
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                支持一键填入演示账号快速体验，也可注册独立账号创建专属端点。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {!auth && (
                <Link href="/login" className="btn-secondary">
                  登录已有账号
                </Link>
              )}
              <Link href={auth ? '/app' : '/register'} className="btn-primary px-5 py-2.5">
                {auth ? '进入我的工作台' : '免费注册账号'}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/80 bg-white/70 py-6 text-center text-xs text-slate-400">
        EchoLab · 可编程 Webhook 调试与 Mock 响应平台 · Next.js 16 · React 19 · PostgreSQL · Redis · Nginx
      </footer>
    </div>
  );
}
