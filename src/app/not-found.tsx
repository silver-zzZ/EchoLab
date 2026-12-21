import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="card max-w-md p-8 text-center">
        <p className="text-5xl font-bold text-slate-900">404</p>
        <p className="mt-3 text-sm text-slate-500">页面不存在，或该资源已被删除。</p>
        <Link href="/" className="btn-primary mt-6">
          返回首页
        </Link>
      </div>
    </div>
  );
}
