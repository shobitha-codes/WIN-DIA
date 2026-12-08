import { NextResponse } from 'next/server';
import { getAdminClient } from '@/src/backend/config/supabase.config';

function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

/**
 * Per-IP limit using the atomic counter in the database.
 * Returns a 429 response when the limit is hit, or null when the request may continue.
 * If the limiter itself fails, the request is allowed (and the error is logged).
 */
export async function rateLimit(
  request: Request,
  route: string,
  maxRequests: number,
  windowSeconds: number
): Promise<NextResponse | null> {
  try {
    const { data, error } = await getAdminClient().rpc('check_and_increment_rate_limit', {
      p_key: `ip:${getClientIp(request)}`,
      p_route: route,
      p_max_requests: maxRequests,
      p_window_seconds: windowSeconds,
    });

    if (error) {
      console.error(`[rateLimit:${route}] limiter failed:`, error);
      return null;
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (row && row.allowed === false) {
      return NextResponse.json(
        { success: false, error: 'Too many requests. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(row.reset_seconds ?? windowSeconds) } }
      );
    }
  } catch (err) {
    console.error(`[rateLimit:${route}] unexpected error:`, err);
  }
  return null;
}