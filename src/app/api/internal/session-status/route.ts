import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseClients';
import { getEffectiveClusterSecret, normalizePhone, verifyClusterSecret } from '@/lib/security';
import { getPhoneLookupValues } from '@/lib/cryptoPhone';

const ALLOWED_STATUSES = new Set(['connected', 'disconnected', 'logged_out']);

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

    const admin = getSupabaseAdmin();
    const lookupPhones = getPhoneLookupValues(phone);
    await admin
      .from('bot_instances')
      .update({
        status,
        updated_at: new Date().toISOString()
      })
      .in('phone_number', lookupPhones);

    const giveawayWebhook = (
      process.env.GIVEAWAY_WEBHOOK_URL || 'https://www.mrsaqib.me/api/internal/giveaway-verified'
    ).trim();
    if (/^https?:\/\//i.test(giveawayWebhook)) {
      const clusterSecret = getEffectiveClusterSecret();
      await fetch(giveawayWebhook, {
        method: 'POST',
        signal: AbortSignal.timeout(3000),
        headers: {
          'Content-Type': 'application/json',
          'x-cluster-secret': clusterSecret
        },
        body: JSON.stringify({
          secret: clusterSecret,
          phone,
          status,
          source: 'mini',
          workerNodeId: body.workerNodeId || ''
        })
      }).catch(() => null);
    }

    return NextResponse.json({ success: true, phone, status });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Session status sync failed';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
