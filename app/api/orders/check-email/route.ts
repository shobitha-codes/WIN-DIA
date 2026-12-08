import { NextResponse } from 'next/server';
import { getAdminClient } from '@/src/backend/config/supabase.config';
import { createErrorResponse } from '@/src/backend/types/api-response.types';

// A real shopper types their email once or twice. Anything far above that is
// someone checking which emails have bought from the store.
const MAX_REQUESTS = 20;
const WINDOW_SECONDS = 600;

function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

export async function POST(request: Request) {
  try {
    const client = getAdminClient();

    /* === Rate limit per IP (atomic counter in the database) === */
    const { data: limitData, error: limitError } = await client.rpc(
      'check_and_increment_rate_limit',
      {
        p_key: `ip:${getClientIp(request)}`,
        p_route: 'orders-check-email',
        p_max_requests: MAX_REQUESTS,
        p_window_seconds: WINDOW_SECONDS,
      }
    );

    if (limitError) {
      // Fail open so a limiter problem never blocks checkout, but log it.
      console.error('Email check: rate limit call failed:', limitError);
    } else {
      const row = Array.isArray(limitData) ? limitData[0] : limitData;
      if (row && row.allowed === false) {
        return NextResponse.json(
          {
            success: false,
            error: 'Too many requests. Please try again later.',
            errorDetails: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again later.' },
          },
          {
            status: 429,
            headers: { 'Retry-After': String(row.reset_seconds ?? WINDOW_SECONDS) },
          }
        );
      }
    }

    const body = await request.json().catch(() => ({}));
    const { email } = body;

    if (!email || typeof email !== 'string' || !email.trim()) {
      return NextResponse.json(
        createErrorResponse('VALIDATION_ERROR', 'Email is required'),
        { status: 400 }
      );
    }

    // Normalize email: trim and lowercase
    const normalizedEmail = email.trim().toLowerCase();

    // Only a confirmed paid order counts as a returning customer
    const { data, error } = await client
      .from('orders')
      .select('id')
      .eq('customer_email', normalizedEmail)
      .eq('payment_status', 'paid')
      .limit(1);

    if (error) {
      console.error('Email check failed:', error);
      return NextResponse.json(
        createErrorResponse('INTERNAL_SERVER_ERROR', 'Could not check email'),
        { status: 500 }
      );
    }

    const hasOrders = !!data && data.length > 0;

    return NextResponse.json({
      success: true,
      hasOrders,
      requiresLogin: hasOrders,
    });
  } catch (err: any) {
    console.error('Email check error:', err);
    return NextResponse.json(
      createErrorResponse('INTERNAL_SERVER_ERROR', 'An unexpected error occurred'),
      { status: 500 }
    );
  }
}