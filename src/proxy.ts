import { NextResponse, type NextRequest } from 'next/server'
export function proxy(request: NextRequest) {
  const part = request.nextUrl.pathname.split('/')[1]
  const headers = new Headers(request.headers)
  headers.set('x-studio-lang', ['hu', 'en'].includes(part) ? part : 'sr')
  return NextResponse.next({ request: { headers } })
}
export const config = {
  matcher: ['/((?!api|media|_next|images|brand|animations|videos|.*\\..*).*)'],
}
