import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseClients';
import {
  getEffectiveClusterSecret,
  normalizePhone,
  normalizeUsername,
  verifyClusterSecret
} from '@/lib/security';
import {
  computePhoneHmac,
  decryptPhone,
  encryptPhoneDeterministic,
  getPhoneLookupValues
} from '@/lib/cryptoPhone';
import { getPlatformQuotaConfig } from '@/lib/clusterScheduler';

async function forwardGiveawayWebhook(payload: {
  phone: string;
  refCode?: string | null;
  source: 'main' | 'mini';
  workerNodeId?: string | null;
  status: 'connected' | 'disconnected' | 'logged_out';
}) {
  const targetUrl = (
    process.env.GIVEAWAY_WEBHOOK_URL || 'https://www.mrsaqib.me/api/internal/giveaway-verified'
  ).trim();
  if (!/^https?:\/\//i.test(targetUrl)) return;
  try {
    const clusterSecret = getEffectiveClusterSecret();
    await fetch(targetUrl, {
      method: 'POST',
      signal: AbortSignal.timeout(3500),
      headers: {
        'Content-Type': 'application/json',
        'x-cluster-secret': clusterSecret
      },
      body: JSON.stringify({
        secret: clusterSecret,
        phone: payload.phone,
        refCode: payload.refCode || null,
        source: payload.source,
        workerNodeId: payload.workerNodeId || '',
        status: payload.status
      })
    });
  } catch {
    // Non-blocking giveaway telemetry forward
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const secret = body.secret || req.headers.get('x-cluster-secret');
    if (!verifyClusterSecret(secret)) {
      return NextResponse.json({ success: false, error: 'Unauthorized cluster secret' }, { status: 401 });
    }

    const phone = normalizePhone(body.phone);
    const botSource = String(body.source || 'mini').toLowerCase() === 'main' ? 'main' : 'mini';
    const workerNodeId = body.workerNodeId ? String(body.workerNodeId).slice(0, 64) : null;
    let refCode = normalizeUsername(body.refCode);

    if (!phone || phone.length < 10) {
      return NextResponse.json({ success: false, error: 'Invalid phone number' }, { status: 400 });
    }

    const admin = getSupabaseAdmin();
    const encPhone = encryptPhoneDeterministic(phone);
    const phoneHmac = computePhoneHmac(phone);
    const lookupPhones = getPhoneLookupValues(phone);

    // Resolve workerNodeId safely against worker_nodes FK (prevents silent upsert rejection)
    let resolvedWorkerNodeId: string | null = null;
    if (workerNodeId) {
      const candidateId = workerNodeId === 'sigmaminibot-8fdafb0f00ef' ? 'mini-1' : workerNodeId;
      const { data: nodeMatch } = await admin
        .from('worker_nodes')
        .select('id')
        .in('id', workerNodeId === candidateId ? [candidateId] : [workerNodeId, candidateId])
        .limit(1)
        .maybeSingle();
      resolvedWorkerNodeId = nodeMatch?.id || null;
    }

    // Mark session live connected in bot_instances (supports encrypted & legacy plaintext rows)
    const { data: existingInstance } = await admin
      .from('bot_instances')
      .select('id, phone_number, pending_referral, creator_id, worker_node_id')
      .in('phone_number', lookupPhones)
      .maybeSingle();

    if (!refCode && existingInstance?.pending_referral) {
      refCode = normalizeUsername(existingInstance.pending_referral);
    }

    if (existingInstance?.id && existingInstance.phone_number !== encPhone) {
      await admin.from('bot_instances').delete().eq('id', existingInstance.id);
    }

    const instanceUpsert: Record<string, unknown> = {
      phone_number: encPhone,
      phone_hmac: phoneHmac,
      creator_id: body.creatorId || existingInstance?.creator_id || null,
      worker_node_id: resolvedWorkerNodeId || existingInstance?.worker_node_id || null,
      status: 'connected',
      last_connected_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    const { error: upsertErr } = await admin.from('bot_instances').upsert(instanceUpsert, { onConflict: 'phone_number' });
    if (upsertErr && /column.*phone_hmac.*does not exist/i.test(upsertErr.message)) {
      delete instanceUpsert.phone_hmac;
      await admin.from('bot_instances').upsert(instanceUpsert, { onConflict: 'phone_number' });
    }

    if (!refCode) {
      await forwardGiveawayWebhook({
        phone,
        refCode: null,
        source: botSource,
        workerNodeId,
        status: 'connected'
      });
      return NextResponse.json({ success: true, verified: false, reason: 'no_referral_attached' });
    }

    await forwardGiveawayWebhook({
      phone,
      refCode,
      source: botSource,
      workerNodeId,
      status: 'connected'
    });

    const { data: referrer } = await admin
      .from('creators')
      .select('id, username, owner_number, plan, max_pairs, verified_referrals_count')
      .eq('username', refCode)
      .maybeSingle();

    if (!referrer) {
      return NextResponse.json({ success: true, verified: false, reason: 'referrer_not_found' });
    }

    // Anti-fraud check #1: Creator cannot refer their own WhatsApp owner number
    const decryptedOwner = decryptPhone(referrer.owner_number);
    if (normalizePhone(decryptedOwner) === phone) {
      return NextResponse.json({ success: true, verified: false, reason: 'self_referral_blocked' });
    }

    // Anti-fraud check #2: Unique referred_phone enforces 1 lifetime referral per WhatsApp number
    const { data: alreadyVerified } = await admin
      .from('referrals')
      .select('id')
      .in('referred_phone', lookupPhones)
      .maybeSingle();

    if (alreadyVerified) {
      return NextResponse.json({ success: true, verified: false, reason: 'phone_already_counted' });
    }

    const refInsertPayload: Record<string, unknown> = {
      referrer_id: referrer.id,
      referrer_username: referrer.username,
      referred_phone: encPhone,
      phone_hmac: phoneHmac,
      bot_source: botSource,
      worker_node_id: workerNodeId
    };

    let { error: refInsertErr } = await admin.from('referrals').insert(refInsertPayload);
    if (refInsertErr && /column.*phone_hmac.*does not exist/i.test(refInsertErr.message)) {
      delete refInsertPayload.phone_hmac;
      const retry = await admin.from('referrals').insert(refInsertPayload);
      refInsertErr = retry.error;
    }

    if (refInsertErr) {
      // Unique race condition or duplicate handled cleanly
      return NextResponse.json({ success: true, verified: false, reason: refInsertErr.message });
    }

    // Read post-trigger creator totals and apply dynamic pro_referrals_required / pro_max_bots fallback
    const quotaSettings = await getPlatformQuotaConfig();
    const { data: updatedCreator } = await admin
      .from('creators')
      .select('plan, max_pairs, verified_referrals_count')
      .eq('id', referrer.id)
      .single();

    const finalRefs = updatedCreator?.verified_referrals_count ?? referrer.verified_referrals_count + 1;
    let finalPlan = updatedCreator?.plan || referrer.plan;
    let finalMaxPairs = updatedCreator?.max_pairs ?? referrer.max_pairs;

    if (finalRefs >= quotaSettings.proReferralsRequired && (finalPlan !== 'pro' || finalMaxPairs < quotaSettings.proMaxBots)) {
      finalPlan = 'pro';
      finalMaxPairs = Math.max(quotaSettings.proMaxBots, Number(finalMaxPairs || 0));
      await admin
        .from('creators')
        .update({ plan: 'pro', max_pairs: finalMaxPairs, updated_at: new Date().toISOString() })
        .eq('id', referrer.id);
    }

    return NextResponse.json({
      success: true,
      verified: true,
      referrer: referrer.username,
      verifiedReferrals: finalRefs,
      plan: finalPlan,
      maxPairs: finalMaxPairs,
      upgradedToPro: finalPlan === 'pro' && referrer.plan !== 'pro'
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Referral verification error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
