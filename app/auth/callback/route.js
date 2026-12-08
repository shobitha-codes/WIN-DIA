import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

// Where to send the user after sign-in.
// Set NEXT_PUBLIC_SITE_URL in Vercel (e.g. your live domain) so redirects never
// depend on an internal host address. If it is not set, fall back to the
// address the request actually came from. There is no domain written in code.
function getSiteUrl(request) {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (process.env.NODE_ENV === 'production' && configured) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    console.warn('[auth/callback] NEXT_PUBLIC_SITE_URL is not set; using the request origin');
  }
  return new URL(request.url).origin;
}

export async function GET(request) {
  const SITE_URL = getSiteUrl(request);
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const requestedNext = searchParams.get('next') ?? '/';

  // Allow only a local path, not a different website.
  const next =
    requestedNext.startsWith('/') &&
    !requestedNext.startsWith('//') &&
    !requestedNext.startsWith('/\\')
      ? requestedNext
      : '/';

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const supabaseAdmin = createSupabaseAdminClient();

        // ignoreDuplicates: an existing profile (and its role) is never overwritten.
        await supabaseAdmin.from('profiles').upsert(
          {
            id: user.id,
            email: user.email,
            full_name:
              user.user_metadata?.full_name ||
              user.user_metadata?.name ||
              '',
            avatar_url: user.user_metadata?.avatar_url || null,
          },
          { onConflict: 'id', ignoreDuplicates: true }
        );
      }

      return NextResponse.redirect(new URL(next, SITE_URL));
    }

    console.error('OAuth exchange error:', error.message);
  }

  return NextResponse.redirect(
    new URL('/login?error=auth_failed', SITE_URL)
  );
}