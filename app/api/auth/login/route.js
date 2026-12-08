import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { rateLimit } from '@/src/backend/utils/rate-limit.util';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MINUTES = 15;

export async function POST(request) {
  try {
        const limited = await rateLimit(request, 'auth-login', 30, 600);
    if (limited) return limited;
    const { email, password } = await request.json();

    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }

    const supabase = await createSupabaseServerClient();
    const supabaseAdmin = createSupabaseAdminClient();

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('id, failed_login_count, locked_until')
      .eq('email', email)
      .maybeSingle();

    /* Same answer whether or not the account exists, so emails can't be probed. */
        if (!profile) {
      return NextResponse.json(
        { error: 'No account found with this email. Please sign up first.', accountNotFound: true },
        { status: 404 }
      );
    }

    /* === Lockout check === */
    const now = new Date();
    const lockedUntil = profile.locked_until ? new Date(profile.locked_until) : null;

    if (lockedUntil && lockedUntil > now) {
      const minutesLeft = Math.ceil((lockedUntil - now) / 60000);
      return NextResponse.json(
        { error: `Account locked. Try again in ${minutesLeft} minute(s).` },
        { status: 423 }
      );
    }

    /* === Count this attempt BEFORE checking the password ===
       The update only succeeds if the counter is still the value we read, so
       parallel guesses lose the race and cannot skip the limit. A finished
       lock starts a fresh count. */
    const baseCount = lockedUntil ? 0 : profile.failed_login_count ?? 0;
    const newCount = baseCount + 1;

    let reserve = supabaseAdmin
      .from('profiles')
      .update({
        failed_login_count: newCount,
        locked_until:
          newCount >= MAX_FAILED_ATTEMPTS
            ? new Date(Date.now() + LOCK_DURATION_MINUTES * 60000).toISOString()
            : null,
      })
      .eq('id', profile.id);

    reserve =
      profile.failed_login_count == null
        ? reserve.is('failed_login_count', null)
        : reserve.eq('failed_login_count', profile.failed_login_count);

    const { data: reserved } = await reserve.select('id');

    if (!reserved || reserved.length === 0) {
      return NextResponse.json({ error: 'Please try again.' }, { status: 429 });
    }

    /* === Attempt sign-in === */
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    /* === Success: reset failed attempts === */
    await supabaseAdmin
      .from('profiles')
      .update({ failed_login_count: 0, locked_until: null })
      .eq('id', profile.id);

    /* === Link any eligible guest orders (silent, non-blocking) === */
    try {
      await supabaseAdmin.rpc('link_guest_orders_to_account', {
        p_user_id: data.user.id,
        p_user_email: email,
      });
    } catch (linkErr) {
      console.error('Guest order linking failed (non-critical):', linkErr);
    }

    return NextResponse.json({ session: data.session });
  } catch (err) {
    console.error('Login route error:', err);
    return NextResponse.json(
      { error: 'Something went wrong. Please try again.' },
      { status: 500 }
    );
  }
}