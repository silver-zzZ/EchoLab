import Link from 'next/link';
import { AudioWaveform } from 'lucide-react';

export function Logo({
  href = '/',
  subtitle,
}: {
  href?: string;
  subtitle?: string;
}) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/20 transition-transform duration-200 group-hover:scale-105">
        <AudioWaveform className="h-5 w-5" />
      </span>
      <span className="flex items-center gap-2">
        <span className="text-lg font-bold tracking-tight text-slate-900">
          Echo<span className="text-blue-600">Lab</span>
        </span>
        {subtitle && (
          <span className="hidden rounded-full border border-blue-200/80 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 sm:inline-flex">
            {subtitle}
          </span>
        )}
      </span>
    </Link>
  );
}
