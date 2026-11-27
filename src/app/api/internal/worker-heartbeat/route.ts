import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseClients';
import { isSafeHttpUrl, verifyClusterSecret } from '@/lib/security';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const secret = body.secret || req.headers.get('x-cluster-secret');
    if (!verifyClusterSecret(secret)) {
      return NextResponse.json({ success: false, error: 'Unauthorized cluster secret' }, { status: 401 });
    }

    const baseUrl = String(body.baseUrl || '').trim().replace(/\/+$/, '');
    const id = String(body.workerId || baseUrl.replace(/^https?:\/\//i, '').split('.')[0] || '').trim().slice(0, 48);
    if (!id || !isSafeHttpUrl(baseUrl)) {
      return NextResponse.json({ success: false, error: 'Valid workerId and baseUrl required.' }, { status: 400 });
    }

    const admin = getSupabaseAdmin();
    await admin.from('worker_nodes').upsert({
      id,
      base_url: baseUrl,
      max_sessions: Math.max(1, Math.min(80, Number(body.maxSessions) || 40)),
      active_sessions: Math.max(0, Number(body.activeSessions) || 0),
      ram_mb: Math.max(0, Number(body.ramUsageMb) || 0),
      accepting_pairs: body.acceptingPairs !== false,
      is_active: true,
      last_heartbeat_at: new Date().toISOString()
    }, { onConflict: 'base_url' });

    return NextResponse.json({ success: true, workerId: id });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Heartbeat error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
