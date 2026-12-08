import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { generateOtp, getOtpExpiry } from '@/lib/auth/otp';
import { sendOtpEmail } from '@/lib/email/sendOtpEmail';

const RESEND_COOLDOWN_SECONDS = 30;
// Without a cap, an attacker could keep requesting fresh codes (each one resets
// the wrong-guess counter) and brute-force the 6 digits over time.
const MAX_SENDS_PER_HOUR = 5;
const ALLOWED_PURPOSES = ['register', 'reset_password'];

export async function POST(request) {
  try {
    const { email, purpose } = await request.json();

    if (!email || typeof email !== 'string') {
      return NextResponse.json({ error: 'Email is required.' }, { status: 400 });
    }
    if (!ALLOWED_PURPOSES.includes(purpose)) {
      return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
    }

    if (typeof new_password !== 'string' || new_password.length < 8 || !/[A-Za-z]/.test(new_password) || !/\d/.test(new_password)) {
      return NextResponse.json({ error: 'Password must be at least 8 characters with letters and numbers.' }, { status: 400 });
    }

    const supabaseAdmin = createSupabaseAdminClient();

    /* === Hourly cap per email + purpose === */
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count: sentLastHour } = await supabaseAdmin
      .from('otp_verifications')
      .select('id', { count: 'exact', head: true })
      .eq('email', email)
      .eq('purpose', purpose)
      .gte('created_at', since);

    if ((sentLastHour ?? 0) >= MAX_SENDS_PER_HOUR) {
      return NextResponse.json(
        { error: 'Too many codes requested. Please try again in an hour.' },
        { status: 429 }
      );
    }

    /* === Cooldown: block spamming resend === */
    const { data: last } = await supabaseAdmin
      .from('otp_verifications')
      .select('created_at, user_id')
      .eq('email', email)
      .eq('purpose', purpose)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (last) {
      const secondsSince = (Date.now() - new Date(last.created_at).getTime()) / 1000;
      if (secondsSince < RESEND_COOLDOWN_SECONDS) {
        return NextResponse.json(
          { error: `Please wait ${Math.ceil(RESEND_COOLDOWN_SECONDS - secondsSince)}s before resending.` },
          { status: 429 }
        );
      }
    }

    /* === Resolve the actual user_id — fall back to profiles lookup if no prior OTP record === */
    let userId = last?.user_id ?? null;

    if (!userId) {
      const { data: profile } = await supabaseAdmin
        .from('profiles')
        .select('id')
        .eq('email', email)
        .maybeSingle();
      userId = profile?.id ?? null;
    }

    if (!userId) {
      return NextResponse.json({ error: 'No account found for this email.' }, { status: 404 });
    }

    const otp = generateOtp();

    const { error: otpError } = await supabaseAdmin.from('otp_verifications').insert({
      user_id: userId,
      email,
      otp_code: otp,
      purpose,
      expires_at: getOtpExpiry(),
    });

    if (otpError) {
      return NextResponse.json({ error: otpError.message }, { status: 400 });
    }

    try {
      await sendOtpEmail({ to: email, otp, purpose });
    } catch (emailErr) {
      console.error('Resend-otp route: OTP email send failed:', emailErr);
      return NextResponse.json(
        { error: 'Could not send the verification email. Please try again shortly.' },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Resend-otp route error:', err);
    return NextResponse.json(
      { error: (err && err.message) || 'Something went wrong. Please try again.' },
      { status: 500 }
    );
  }
}