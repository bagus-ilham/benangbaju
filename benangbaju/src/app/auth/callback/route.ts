import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'
import { sanitizeSafeRedirect } from '@/lib/utils/validation'
import { safeLogError } from '@/lib/logger'

export async function GET(request: NextRequest): Promise<NextResponse<unknown>> {
  const requestUrl = new URL(request.url)
  const code = requestUrl.searchParams.get('code')
  const rawRedirect =
    requestUrl.searchParams.get('redirect') || requestUrl.searchParams.get('next') || '/'
  const redirect = sanitizeSafeRedirect(rawRedirect, requestUrl.origin)

  if (!code) {
    return NextResponse.redirect(new URL('/masuk?error=missing_code', requestUrl.origin))
  }

  try {
    const supabase = await createServerClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)

    if (error) {
      safeLogError('Error exchanging OAuth code for session:', error)
      return NextResponse.redirect(new URL('/masuk?error=oauth_failed', requestUrl.origin))
    }
  } catch (err) {
    safeLogError('Catch block OAuth code exchange error:', err)
    return NextResponse.redirect(new URL('/masuk?error=oauth_failed', requestUrl.origin))
  }

  return NextResponse.redirect(new URL(redirect, requestUrl.origin))
}
