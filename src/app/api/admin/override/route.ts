import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedCreatorFromRequest, getSupabaseAdmin } from '@/lib/supabaseClients';
import { isMasterAdminEmail, isSafeHttpUrl, normalizeUsername, verifyClusterSecret } from '@/lib/security';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const authUser = await getAuthenticatedCreatorFromRequest(req.headers.get('authorization'));
    const hasSecret = verifyClusterSecret(body.secret || req.headers.get('x-cluster-secret'));
    const isAdmin = hasSecret || (authUser && isMasterAdminEmail(authUser.email));

    if (!isAdmin) {
      return NextResponse.json({ success: false, error: 'Master Admin access denied.' }, { status: 403 });
    }

    const admin = getSupabaseAdmin();
    const action = String(body.action || '').toLowerCase();

    if (action === 'grant_pro' || action === 'set_quota') {
      const username = normalizeUsername(body.username);
      const isUnlimited = Boolean(body.unlimited);
      const maxPairs = isUnlimited ? 9999 : Math.max(0, Math.min(9999, Number(body.maxPairs ?? 8)));
      const plan = isUnlimited || maxPairs > 1 ? 'pro' : 'free';
      const patch: Record<string, unknown> = {
        plan,
        max_pairs: maxPairs,
        is_unlimited: isUnlimited,
        updated_at: new Date().toISOString()
      };
      let { error } = await admin.from('creators').update(patch).eq('username', username);
      if (error && /column.*is_unlimited.*does not exist/i.test(error.message)) {
        delete patch.is_unlimited;
        const retry = await admin.from('creators').update(patch).eq('username', username);
        error = retry.error;
      }
      if (error) return NextResponse.json({ success: false, error: error.message }, { status: 400 });
      return NextResponse.json({ success: true, username, plan, maxPairs, isUnlimited });
    }

    if (action === 'add_worker') {
      const baseUrl = String(body.baseUrl || '').trim().replace(/\/+$/, '');
      const workerId = String(body.workerId || baseUrl.replace(/^https?:\/\//i, '').split('.')[0]).trim();
      if (!workerId || !isSafeHttpUrl(baseUrl)) {
        return NextResponse.json({ success: false, error: 'Invalid worker URL.' }, { status: 400 });
      }
      const { error } = await admin.from('worker_nodes').upsert({
        id: workerId,
        base_url: baseUrl,
        max_sessions: Number(body.maxSessions) || 40,
        is_active: true,
        accepting_pairs: true
      }, { onConflict: 'base_url' });
      if (error) return NextResponse.json({ success: false, error: error.message }, { status: 400 });
      return NextResponse.json({ success: true, workerId, baseUrl });
    }

    return NextResponse.json({ success: false, error: 'Unknown action.' }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Admin action failed';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
