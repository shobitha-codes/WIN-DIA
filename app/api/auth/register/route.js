import { NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { generateOtp, getOtpExpiry } from '@/lib/auth/otp';
import { sendOtpEmail } from '@/lib/email/sendOtpEmail';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Indian mobile numbers: exactly 10 digits, starting with 6-9.
const PHONE_REGEX = /^[6-9]\d{9}$/;
const PASSWORD_HAS_LETTER = /[A-Za-z]/;
const PASSWORD_HAS_DIGIT = /\d/;

const MAX_NAME_LENGTH = 100;
// Every call issues a fresh code with a fresh guess counter, so cap them.
const MAX_SENDS_PER_HOUR = 5;

export async function POST(request) {
  try {
    const body = await request.json();
    const { full_name, email, phone, password } = body ?? {};

    /* === Basic input validation === */
    if (typeof full_name !== 'string' || !full_name.trim()) {
      return NextResponse.json({ error: 'Full name is required.' }, { status: 400 });
    }
    if (full_name.trim().length > MAX_NAME_LENGTH) {
      return NextResponse.json({ error: 'Name is too long.' }, { status: 400 });
    }
    if (typeof email !== 'string' || !EMAIL_REGEX.test(email)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }
    const normalizedPhone = String(phone ?? '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
    if (!PHONE_REGEX.test(normalizedPhone)) {
      return NextResponse.json({ error: 'Enter a valid 10-digit mobile number.' }, { status: 400 });
    }
    if (typeof password !== 'string' || password.length < 8) {
      return NextResponse.json({ error: 'Password must be at least 8 characters.' }, { status: 400 });
    }
    if (!PASSWORD_HAS_LETTER.test(password) || !PASSWORD_HAS_DIGIT.test(password)) {
      return NextResponse.json({ error: 'Password must contain both letters and numbers.' }, { status: 400 });
    }

    const cleanName = full_name.trim();

    // NOTE: admin client is used on purpose. admin.createUser() never touches
    // request cookies, so no session is created before OTP verification.
    const supabaseAdmin = createSupabaseAdminClient();

    /* === Cap how many codes can be issued per email per hour === */
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count: sentLastHour } = await supabaseAdmin
      .from('otp_verifications')
      .select('id', { count: 'exact', head: true })
      .eq('email', email)
      .eq('purpose', 'register')
      .gte('created_at', since);

    if ((sentLastHour ?? 0) >= MAX_SENDS_PER_HOUR) {
      return NextResponse.json(
        { error: 'Too many attempts. Please try again in an hour.' },
        { status: 429 }
      );
    }

    /* === Existing profile with this email? (exact match, no filter strings) === */
    const { data: byEmail } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('email', email)
      .limit(1)
      .maybeSingle();

    /* A phone number that belongs to a DIFFERENT account is never reused. */
    if (!byEmail) {
      const { data: byPhone } = await supabaseAdmin
        .from('profiles')
        .select('id')
        .eq('phone', normalizedPhone)
        .limit(1)
        .maybeSingle();

      if (byPhone) {
        return NextResponse.json(
          { error: 'An account with this email or phone already exists.' },
          { status: 409 }
        );
      }
    }

    let userId;

    if (byEmail) {
      const { data: existingAuthUser } = await supabaseAdmin.auth.admin.getUserById(byEmail.id);

      if (existingAuthUser?.user?.email_confirmed_at) {
        return NextResponse.json(
          { error: 'An account with this email or phone already exists.' },
          { status: 409 }
        );
      }

      userId = byEmail.id;
      await supabaseAdmin.auth.admin.updateUserById(userId, { password });
    } else {
      /* === No profile row: fresh signup via the ADMIN API (stays unconfirmed until OTP) === */
      const { data: createData, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: false,
      });

      if (createError) {
        const isDuplicateError =
          createError.message?.toLowerCase().includes('already registered') ||
          createError.code === 'email_exists' ||
          createError.code === 'user_already_exists';

        if (!isDuplicateError) {
          console.error('Register: createUser failed:', createError);
          return NextResponse.json(
            { error: 'Could not create the account. Please try again.' },
            { status: 400 }
          );
        }

        const { data: listData } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
        const orphanedUser = listData?.users?.find((u) => u.email === email);

        if (orphanedUser && !orphanedUser.email_confirmed_at) {
          /* === Unconfirmed orphan: reuse it, no profile row exists yet === */
          userId = orphanedUser.id;
          await supabaseAdmin.auth.admin.updateUserById(userId, { password });
        } else {
          return NextResponse.json(
            { error: 'An account with this email already exists.' },
            { status: 409 }
          );
        }
      } else {
        userId = createData.user?.id;
      }
    }

    if (!userId) {
      return NextResponse.json(
        { error: 'Could not create the account. Please try again.' },
        { status: 400 }
      );
    }

    /* === Create/update the profile row ===
       The role is never sent here: new rows get the database default and an
       existing row's role is left untouched. */
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .upsert(
        { id: userId, full_name: cleanName, email, phone: normalizedPhone },
        { onConflict: 'id' }
      );

    if (profileError) {
      console.error('Register: profile upsert failed:', profileError);
      return NextResponse.json(
        { error: 'Could not create the account. Please try again.' },
        { status: 400 }
      );
    }

    /* === Generate + store OTP === */
    const otp = generateOtp();

    const { error: otpError } = await supabaseAdmin.from('otp_verifications').insert({
      user_id: userId,
      email,
      otp_code: otp,
      purpose: 'register',
      expires_at: getOtpExpiry(),
    });

    if (otpError) {
      console.error('Register: OTP insert failed:', otpError);
      return NextResponse.json(
        { error: 'Could not start verification. Please try again.' },
        { status: 400 }
      );
    }

    /* === Send the OTP email. The account and code are already saved, so a
       failure here is reported separately instead of as a failed signup. === */
    try {
      await sendOtpEmail({ to: email, otp, purpose: 'register' });
    } catch (emailErr) {
      console.error('Register route: OTP email send failed:', emailErr);
      return NextResponse.json(
        {
          error:
            'Your account was created, but we could not send the verification email. ' +
            'Please try "Resend OTP" in a moment, or contact support if this keeps happening.',
          userId,
          email,
          emailFailed: true,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ userId, email });
  } catch (err) {
    console.error('Register route error:', err);
    return NextResponse.json(
      { error: 'Something went wrong. Please try again.' },
      { status: 500 }
    );
  }
}