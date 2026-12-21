import Link from 'next/link';
import { AudioWaveform } from 'lucide-react';

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm transition-transform group-hover:-rotate-6">
        <AudioWaveform className="h-5 w-5" />
      </span>
      <span className="text-lg font-semibold tracking-tight text-slate-900">
        Echo<span className="text-sky-600">Lab</span>
      </span>
    </Link>
  );
}
