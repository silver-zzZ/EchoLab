import type { NextRequest } from 'next/server';
import { handleHookRequest } from '@/lib/hook-processing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ token: string; subpath: string[] }> };

async function handle(request: NextRequest, context: Ctx) {
  const { token } = await context.params;
  return handleHookRequest(request, token);
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const HEAD = handle;
export const OPTIONS = handle;
