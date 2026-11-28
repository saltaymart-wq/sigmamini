import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedCreatorFromRequest, getSupabaseAdmin } from '@/lib/supabaseClients';
import { isMasterAdminEmail, verifyMasterAdminSecret } from '@/lib/security';
import { checkRateLimit } from '@/lib/rateLimit';
import { decryptPhone } from '@/lib/cryptoPhone';
import {
  disconnectCreatorBotsOnWorkers,
  parseWorkerUrlList,
  syncAndWakeWorkerNodes
} from '@/lib/clusterScheduler';

export const maxDuration = 60;

async function authorizeMasterAdmin(req: NextRequest) {
  const clientIp = req.headers.get('cf-connecting-ip')
    || req.headers.get('x-real-ip')
    || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || '127.0.0.1';

  // Strict brute-force protection: max 12 attempts per minute per IP
  const rl = checkRateLimit(`mradmin_auth_${clientIp}`, 12, 60);
  if (!rl.allowed) {
    return { authorized: false, rateLimited: true, resetInSec: rl.resetInSec };
  }

  const headerKey = req.headers.get('x-master-key');
  if (headerKey && verifyMasterAdminSecret(headerKey)) {
    return { authorized: true, rateLimited: false };
  }

  const authHeader = req.headers.get('authorization');
  if (authHeader) {
    const authUser = await getAuthenticatedCreatorFromRequest(authHeader);
    if (authUser && isMasterAdminEmail(authUser.email)) {
      return { authorized: true, rateLimited: false };
    }
  }

  return { authorized: false, rateLimited: false };
}

export async function GET(req: NextRequest) {
  try {
    const authRes = await authorizeMasterAdmin(req);
    if (authRes.rateLimited) {
      return NextResponse.json(
        { success: false, error: `Too many attempts. Locked for ${authRes.resetInSec}s.` },
        { status: 429 }
      );
    }
    if (!authRes.authorized) {
      return NextResponse.json({ success: false, error: 'Master Admin authentication required.' }, { status: 401 });
    }

    const admin = getSupabaseAdmin();

    interface CreatorDbRow {
      id: string;
      username: string;
      email: string;
      bot_name: string;
      owner_name: string;
      owner_number: string;
      plan: string;
      max_pairs: number;
      verified_referrals_count: number;
      referred_by: string | null;
      is_suspended: boolean;
      registration_ip?: string;
      created_at: string;
    }

    let creatorList: CreatorDbRow[] = [];

    // 1. Fetch creators with graceful column fallback
    const { data: creators, error: creatorErr } = await admin
      .from('creators')
      .select('id, username, email, bot_name, owner_name, owner_number, plan, max_pairs, verified_referrals_count, referred_by, is_suspended, registration_ip, created_at')
      .order('created_at', { ascending: false });

    if (creatorErr && /column.*does not exist/i.test(creatorErr.message)) {
      const fallback = await admin
        .from('creators')
        .select('id, username, email, bot_name, owner_name, owner_number, plan, max_pairs, verified_referrals_count, referred_by, is_suspended, created_at')
        .order('created_at', { ascending: false });
      creatorList = (fallback.data || []).map((c) => ({
        ...c,
        registration_ip: ''
      }));
    } else {
      creatorList = (creators || []) as CreatorDbRow[];
    }

    // 2. Fetch active connected bots
    const { data: botRows } = await admin
      .from('bot_instances')
      .select('id, creator_id, phone_number, status, worker_node_id')
      .eq('status', 'connected');

    const activeBots = botRows || [];
    const botCountMap = new Map<string, number>();
    for (const b of activeBots) {
      if (b.creator_id) {
        botCountMap.set(b.creator_id, (botCountMap.get(b.creator_id) || 0) + 1);
      }
    }

    // 3. Fetch total referrals count
    const { count: totalReferrals } = await admin
      .from('referrals')
      .select('id', { count: 'exact', head: true });

    // 4. Fetch workers
    const { data: workers } = await admin
      .from('worker_nodes')
      .select('id, base_url, is_active, accepting_pairs, max_sessions, active_sessions, ram_mb, last_heartbeat_at')
      .order('id', { ascending: true })
      .limit(500);

    // 5. Fetch anti-abuse settings from platform_controls
    const { data: controls } = await admin
      .from('platform_controls')
      .select('one_account_per_ip')
      .eq('id', 'global')
      .maybeSingle();

    const oneAccountPerIp = controls ? controls.one_account_per_ip !== false : true;

    // Aggregate stats
    const totalCreators = creatorList.length;
    const proCreators = creatorList.filter((c) => c.plan === 'pro').length;
    const freeCreators = totalCreators - proCreators;
    const bannedCreators = creatorList.filter((c) => Boolean(c.is_suspended)).length;

    const creatorsWithCounts = creatorList.map((c) => ({
      ...c,
      owner_number: decryptPhone(c.owner_number),
      activeBotsCount: botCountMap.get(c.id) || 0
    }));

    return NextResponse.json({
      success: true,
      stats: {
        totalCreators,
        freeCreators,
        proCreators,
        bannedCreators,
        totalActiveBots: activeBots.length,
        totalReferrals: totalReferrals || 0,
        totalWorkers: (workers || []).length
      },
      settings: {
        oneAccountPerIp
      },
      workers: workers || [],
      creators: creatorsWithCounts
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Master Admin GET failed';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authRes = await authorizeMasterAdmin(req);
    if (authRes.rateLimited) {
      return NextResponse.json(
        { success: false, error: `Too many attempts. Locked for ${authRes.resetInSec}s.` },
        { status: 429 }
      );
    }
    if (!authRes.authorized) {
      return NextResponse.json({ success: false, error: 'Master Admin authentication required.' }, { status: 401 });
    }

    const body = await req.json();
    const action = String(body.action || '').toLowerCase().trim();
    const admin = getSupabaseAdmin();

    // Action 1: Toggle Anti-Abuse (1 Account Per Device / IP)
    if (action === 'toggle_antiabuse') {
      const enabled = Boolean(body.enabled);
      const { error } = await admin
        .from('platform_controls')
        .update({ one_account_per_ip: enabled, updated_at: new Date().toISOString() })
        .eq('id', 'global');

      if (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 400 });
      }
      return NextResponse.json({ success: true, oneAccountPerIp: enabled });
    }

    // Action 2: Toggle Creator Suspension (Ban / Unban)
    if (action === 'toggle_suspension') {
      const creatorId = String(body.creatorId || '').trim();
      const suspend = Boolean(body.suspend);
      if (!creatorId) {
        return NextResponse.json({ success: false, error: 'creatorId is required.' }, { status: 400 });
      }

      const { error } = await admin
        .from('creators')
        .update({ is_suspended: suspend, updated_at: new Date().toISOString() })
        .eq('id', creatorId);

      if (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 400 });
      }

      // If banning, immediately disconnect live bots on workers & DB
      if (suspend) {
        await disconnectCreatorBotsOnWorkers(creatorId);
      }

      return NextResponse.json({ success: true, creatorId, is_suspended: suspend });
    }

    // Action 3: Set Plan & Quota (Free <-> Pro)
    if (action === 'set_plan') {
      const creatorId = String(body.creatorId || '').trim();
      const plan = String(body.plan || 'free').toLowerCase() === 'pro' ? 'pro' : 'free';
      const maxPairs = plan === 'pro' ? Math.max(1, Math.min(8, Number(body.maxPairs || 8))) : 1;

      if (!creatorId) {
        return NextResponse.json({ success: false, error: 'creatorId is required.' }, { status: 400 });
      }

      const { error } = await admin
        .from('creators')
        .update({ plan, max_pairs: maxPairs, updated_at: new Date().toISOString() })
        .eq('id', creatorId);

      if (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 400 });
      }
      return NextResponse.json({ success: true, creatorId, plan, max_pairs: maxPairs });
    }

    // Action 4: Delete Creator
    if (action === 'delete_creator') {
      const creatorId = String(body.creatorId || '').trim();
      if (!creatorId) {
        return NextResponse.json({ success: false, error: 'creatorId is required.' }, { status: 400 });
      }

      // Disconnect live worker bots first before removing creator
      await disconnectCreatorBotsOnWorkers(creatorId).catch(() => {});

      // Delete from DB and auth
      await admin.from('creators').delete().eq('id', creatorId);
      await admin.auth.admin.deleteUser(creatorId).catch(() => {});
      return NextResponse.json({ success: true, creatorId });
    }

    // Action 5: Wake & Bulk-Register Zero-Config Heroku Worker Dynos (120+ servers)
    if (action === 'sync_workers') {
      const urls = parseWorkerUrlList(String(body.urlsText || ''));
      const result = await syncAndWakeWorkerNodes(urls, {
        onlyPassedUrls: Boolean(body.onlyPassedUrls && urls.length > 0)
      });
      const { data: updatedWorkers } = await admin
        .from('worker_nodes')
        .select('id, base_url, is_active, accepting_pairs, max_sessions, active_sessions, ram_mb, last_heartbeat_at')
        .order('id', { ascending: true })
        .limit(500);

      return NextResponse.json({
        success: true,
        ...result,
        workers: updatedWorkers || []
      });
    }

    // Action 6: Delete/Remove Dead Worker Node
    if (action === 'remove_worker') {
      const workerId = String(body.workerId || '').trim();
      if (!workerId || workerId === 'mini-1') {
        return NextResponse.json({ success: false, error: 'Cannot delete primary node or empty ID.' }, { status: 400 });
      }
      const { error } = await admin.from('worker_nodes').delete().eq('id', workerId);
      if (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 400 });
      }
      return NextResponse.json({ success: true, workerId });
    }

    return NextResponse.json({ success: false, error: 'Unknown action.' }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Master Admin POST failed';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
