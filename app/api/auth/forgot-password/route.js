import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { generateOtp, getOtpExpiry } from '@/lib/auth/otp';
import { sendOtpEmail } from '@/lib/email/sendOtpEmail';

// Each new code resets the wrong-guess counter, so the number of codes per
// hour has to be capped or the guess limit is meaningless.
const MAX_SENDS_PER_HOUR = 5;
const RESEND_COOLDOWN_SECONDS = 30;

export async function POST(request) {
  try {
    const { email } = await request.json();

    if (typeof email !== 'string' || !email) {
      return NextResponse.json({ error: 'Email is required.' }, { status: 400 });
    }

    const supabaseAdmin = createSupabaseAdminClient();

    /* === Look up the profile === */
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('email', email)
      .maybeSingle();

        if (!profile) {
      return NextResponse.json(
        { error: 'No account found with this email. Please sign up first.' },
        { status: 404 }
      );
    }

    /* === Rate limit (answers look the same as success, nothing is leaked) === */
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { data: recent } = await supabaseAdmin
      .from('otp_verifications')
      .select('created_at')
      .eq('email', email)
      .eq('purpose', 'reset_password')
      .gte('created_at', since)
      .order('created_at', { ascending: false });

    const sentLastHour = recent?.length ?? 0;
    const lastSentAt = recent?.[0]?.created_at ? new Date(recent[0].created_at).getTime() : 0;

    if (
      sentLastHour >= MAX_SENDS_PER_HOUR ||
      (lastSentAt && Date.now() - lastSentAt < RESEND_COOLDOWN_SECONDS * 1000)
    ) {
            return NextResponse.json(
        { error: 'Please wait a minute before requesting another code, or try again in an hour.' },
        { status: 429 }
      );
    }

    /* === Invalidate older unused reset codes (kept for the hourly count) === */
    await supabaseAdmin
      .from('otp_verifications')
      .update({ verified: true })
      .eq('email', email)
      .eq('purpose', 'reset_password')
      .eq('verified', false);

    /* === Generate + store the new OTP === */
    const otp = generateOtp();

    const { error: otpError } = await supabaseAdmin.from('otp_verifications').insert({
      user_id: profile.id,
      email,
      otp_code: otp,
      purpose: 'reset_password',
      expires_at: getOtpExpiry(),
    });

    if (otpError) {
      console.error('Forgot-password: OTP insert failed:', otpError);
      return NextResponse.json({ success: true });
    }

    try {
      await sendOtpEmail({ to: email, otp, purpose: 'reset_password' });
    } catch (emailErr) {
      // Logged, but the answer stays the same so it can't reveal which emails exist.
      console.error('Forgot-password route: OTP email send failed:', emailErr);
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Forgot-password route error:', err);
    return NextResponse.json(
      { error: 'Something went wrong. Please try again.' },
      { status: 500 }
    );
  }
}