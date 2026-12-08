import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { MAX_OTP_ATTEMPTS } from '@/lib/auth/otp';

const ALLOWED_PURPOSES = ['register', 'reset_password'];

export async function POST(request) {
  try {
    const { email, otp_code, purpose } = await request.json();

    if (
      typeof email !== 'string' ||
      typeof otp_code !== 'string' ||
      !ALLOWED_PURPOSES.includes(purpose)
    ) {
      return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
    }

    const supabase = await createSupabaseServerClient();
    const supabaseAdmin = createSupabaseAdminClient();

    /* === Fetch the latest unverified OTP for this email + purpose (admin client, bypasses RLS) === */
    const { data: record } = await supabaseAdmin
      .from('otp_verifications')
      .select('*')
      .eq('email', email)
      .eq('purpose', purpose)
      .eq('verified', false)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!record) {
      return NextResponse.json({ error: 'No OTP request found. Please request a new one.' }, { status: 400 });
    }

    if (new Date(record.expires_at) < new Date()) {
      return NextResponse.json({ error: 'This OTP has expired. Please request a new one.' }, { status: 400 });
    }

    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      return NextResponse.json({ error: 'Too many incorrect attempts. Please request a new OTP.' }, { status: 429 });
    }

    /* === Count this attempt FIRST, atomically ===
       The update only succeeds if attempts is still the value we read. Parallel
       guesses lose the race and are rejected, so they cannot skip the limit. */
    const { data: counted } = await supabaseAdmin
      .from('otp_verifications')
      .update({ attempts: record.attempts + 1 })
      .eq('id', record.id)
      .eq('attempts', record.attempts)
      .select('id');

    if (!counted || counted.length === 0) {
      return NextResponse.json({ error: 'Please try again.' }, { status: 429 });
    }

    if (record.otp_code !== otp_code) {
      return NextResponse.json({ error: 'Incorrect code. Please try again.' }, { status: 400 });
    }

    /* === Correct: mark verified (only once, a code can't be used twice) === */
    const { data: marked } = await supabaseAdmin
      .from('otp_verifications')
      .update({ verified: true })
      .eq('id', record.id)
      .eq('verified', false)
      .select('id');

    if (!marked || marked.length === 0) {
      return NextResponse.json({ error: 'This code was already used.' }, { status: 400 });
    }

    /* === Register flow: confirm the auth user, then log them in === */
    if (purpose === 'register' && record.user_id) {
      /* Only log in accounts that were NOT already confirmed. A "register" code
         must never be a way into an existing account. */
      const { data: existing } = await supabaseAdmin.auth.admin.getUserById(record.user_id);
      if (existing?.user?.email_confirmed_at) {
        return NextResponse.json({ success: true, user_id: record.user_id, auto_login: false });
      }

      await supabaseAdmin.auth.admin.updateUserById(record.user_id, { email_confirm: true });

      const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
        type: 'magiclink',
        email,
      });

      if (linkError) {
        console.error('generateLink error:', linkError);
        return NextResponse.json({ success: true, user_id: record.user_id, auto_login: false });
      }

      const { error: sessionError } = await supabase.auth.verifyOtp({
        token_hash: linkData.properties.hashed_token,
        type: 'email',
      });

      if (sessionError) {
        console.error('verifyOtp (session) error:', sessionError);
        return NextResponse.json({ success: true, user_id: record.user_id, auto_login: false });
      }

      /* === Link any eligible guest orders (silent, non-blocking) === */
      try {
        await supabaseAdmin.rpc('link_guest_orders_to_account', {
          p_user_id: record.user_id,
          p_user_email: email,
        });
      } catch (linkErr) {
        console.error('Guest order linking failed (non-critical):', linkErr);
      }

      return NextResponse.json({ success: true, user_id: record.user_id, auto_login: true });
    }

    /* === Non-register purposes (e.g. reset_password) === */
    return NextResponse.json({ success: true, user_id: record.user_id });
  } catch (err) {
    console.error('Verify-otp route error:', err);
    return NextResponse.json(
      { error: 'Something went wrong. Please try again.' },
      { status: 500 }
    );
  }
}