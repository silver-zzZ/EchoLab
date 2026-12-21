import Link from 'next/link';
import { ArrowLeft, Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="card max-w-md p-8 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
          <Compass className="h-6 w-6" />
        </span>
        <p className="mt-4 text-4xl font-extrabold tracking-tight text-slate-900">404</p>
        <p className="mt-2 text-sm text-slate-500">请求的页面不存在，或该资源已被移除。</p>
        <div className="mt-6 flex justify-center gap-2.5">
          <Link href="/" className="btn-secondary">
            <ArrowLeft className="h-4 w-4" /> 返回首页
          </Link>
          <Link href="/app" className="btn-primary">
            前往工作台
          </Link>
        </div>
      </div>
    </div>
  );
}
