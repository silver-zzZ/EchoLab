import Link from 'next/link';
import {
  ArrowRight,
  Braces,
  KeyRound,
  Radio,
  Repeat2,
  Terminal,
  Users,
  Webhook,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { getAuth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const features = [
  {
    icon: Webhook,
    title: '任意方法 Webhook 接收',
    desc: '每个端点获得唯一地址，接受 GET/POST/PUT/PATCH/DELETE，自动记录 Header、Query 与 Body。',
  },
  {
    icon: Radio,
    title: 'SSE 实时观测',
    desc: '请求到达即刻推送到面板，无需刷新页面；Redis Pub/Sub 支撑实时分发。',
  },
  {
    icon: Braces,
    title: '可编程 Mock 规则',
    desc: '按优先级匹配 Method、Path、Header、Query、Body 子串，返回自定义状态码、响应头、响应体与延迟。',
  },
  {
    icon: Repeat2,
    title: '请求重放与响应记录',
    desc: '将历史请求一键重放到目标地址，记录响应状态码、耗时、响应头与响应体，方便联调验证。',
  },
  {
    icon: Users,
    title: '多用户与审计',
    desc: '个人端点隔离、服务端会话管理、会话踢下线、全站操作日志与管理员后台。',
  },
  {
    icon: KeyRound,
    title: '用户与会话管理',
    desc: '支持注册登录、资料维护、修改密码、会话列表与远程下线，管理员可启用、禁用或删除用户。',
  },
];

export default async function HomePage() {
  const auth = await getAuth();

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#e0f2fe_0%,_#f6f7fb_45%,_#f6f7fb_100%)]">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Logo />
        <div className="flex items-center gap-2">
          {auth ? (
            <Link href="/app" className="btn-primary">
              进入控制台
              <ArrowRight className="h-4 w-4" />
            </Link>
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
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6">
        <section className="grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <span className="badge-blue">
              <Radio className="h-3 w-3" />
              Next.js 16 · SSE 实时流 · Docker 一键部署
            </span>
            <h1 className="mt-5 text-4xl font-bold leading-tight tracking-tight text-slate-900 sm:text-5xl">
              捕获、调试、Mock
              <br />
              你的每一个 <span className="text-sky-600">Webhook</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
              EchoLab 是面向开发者的 Webhook 调试工作台：创建端点、实时查看请求、用规则声明 Mock
              响应，并一键重放验证。无需自建公网服务器，即可把第三方回调变成可观测、可复现的调试素材。
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href={auth ? '/app' : '/register'} className="btn-primary px-5 py-2.5 text-base">
                {auth ? '打开我的端点' : '立即开始调试'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/login" className="btn-secondary px-5 py-2.5 text-base">
                已有账号，去登录
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Terminal className="h-3.5 w-3.5" /> HTTP / HTTPS 双协议
              </span>
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5" /> 会话与操作日志完整审计
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" /> 多用户数据隔离
              </span>
            </div>
          </div>

          <div className="card overflow-hidden p-0">
            <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
              <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
              <span className="ml-2 font-mono text-xs text-slate-500">terminal — echolab</span>
            </div>
            <div className="space-y-4 p-5 font-mono text-xs leading-relaxed">
              <div>
                <p className="text-slate-400"># 1. 创建端点后发送任意请求</p>
                <pre className="code-block mt-2 whitespace-pre-wrap">{`curl -X POST "https://localhost/hook/your-token" \\
  -H "Content-Type: application/json" \\
  -H "X-Event: order.paid" \\
  -d '{"orderId": 10086, "amount": 99.5}'`}</pre>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex items-center justify-between">
                  <span className="badge-green">● 实时捕获</span>
                  <span className="text-slate-400">POST /hook/your-token</span>
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
                  <div className="rounded-lg bg-slate-50 p-2">
                    <dt className="text-slate-400">状态码</dt>
                    <dd className="mt-0.5 font-semibold text-emerald-600">200 OK</dd>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2">
                    <dt className="text-slate-400">命中规则</dt>
                    <dd className="mt-0.5 font-semibold text-slate-700">order.paid</dd>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2">
                    <dt className="text-slate-400">响应耗时</dt>
                    <dd className="mt-0.5 font-semibold text-slate-700">12 ms</dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-20">
          <div className="mb-8 max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">从接收到重放，一个平台闭环</h2>
            <p className="mt-2 text-sm text-slate-500">
              不需要再在多个工具之间复制粘贴日志：所有调试动作都在同一个实时面板中完成。
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <div key={feature.title} className="card p-5 transition-shadow hover:shadow-md">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <feature.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{feature.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{feature.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-20 overflow-hidden rounded-3xl bg-slate-900 px-6 py-10 text-white sm:px-10">
          <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">准备好调试下一个 Webhook 了吗？</h2>
              <p className="mt-2 text-sm text-slate-300">
                注册即可创建专属端点，支持 HTTP 与 HTTPS 访问。
              </p>
            </div>
            <Link
              href={auth ? '/app' : '/register'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-100"
            >
              {auth ? '进入控制台' : '创建账号'}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-400">
        EchoLab · 可编程 Webhook 调试与 Mock 平台 · Built with Next.js 16 · React 19 · PostgreSQL · Redis
      </footer>
    </div>
  );
}
