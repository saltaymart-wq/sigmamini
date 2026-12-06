import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseClients';
import { normalizePhone, verifyClusterSecret } from '@/lib/security';
import { getPhoneLookupValues } from '@/lib/cryptoPhone';

const ALLOWED_STATUSES = new Set(['connected', 'disconnected', 'logged_out']);
const recentStatusCache = new Map<string, { status: string; ts: number }>();

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const secret = body.secret || req.headers.get('x-cluster-secret');
    if (!verifyClusterSecret(secret)) {
      return NextResponse.json({ success: false, error: 'Unauthorized cluster secret' }, { status: 401 });
    }

    const phone = normalizePhone(body.phone);
    const rawStatus = String(body.status || 'disconnected').toLowerCase().trim();
    const status = ALLOWED_STATUSES.has(rawStatus) ? rawStatus : 'disconnected';

    if (!phone || phone.length < 10) {
      return NextResponse.json({ success: false, error: 'Invalid phone number' }, { status: 400 });
    }

    // Deduplicate rapid flicker callbacks on warm instances (0 DB work for repeat events within 25s)
    const now = Date.now();
    const cached = recentStatusCache.get(phone);
    if (cached && cached.status === status && now - cached.ts < 25_000) {
      return NextResponse.json({ success: true, phone, status, skipped: 'deduped' });
    }
    if (recentStatusCache.size > 4000) recentStatusCache.clear();
    recentStatusCache.set(phone, { status, ts: now });

    const admin = getSupabaseAdmin();
    const lookupPhones = getPhoneLookupValues(phone);
    await admin
      .from('bot_instances')
      .update({
        status,
        updated_at: new Date().toISOString()
      })
      .in('phone_number', lookupPhones);

    return NextResponse.json({ success: true, phone, status });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Session status sync failed';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
