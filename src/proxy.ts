import { NextResponse, type NextRequest } from 'next/server';

const SESSION_COOKIE = 'echolab_session';

/**
 * Next.js 16 Proxy (formerly Middleware).
 * This is only an optimistic UX redirect for anonymous visitors; real authorization
 * is always enforced in the data layer via requirePageUser/requirePageAdmin.
 */
export function proxy(request: NextRequest) {
  const hasCookie = request.cookies.has(SESSION_COOKIE);
  const { pathname } = request.nextUrl;
  const needsAuth = pathname === '/app' || pathname.startsWith('/app/') || pathname === '/admin' || pathname.startsWith('/admin/');

  if (needsAuth && !hasCookie) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.search = '';
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/app/:path*', '/admin/:path*'],
};
