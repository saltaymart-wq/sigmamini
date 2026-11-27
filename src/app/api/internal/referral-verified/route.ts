import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseClients';
import { normalizePhone, normalizeUsername, verifyClusterSecret } from '@/lib/security';
import { decryptPhone, computePhoneHmac } from '@/lib/cryptoPhone';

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

    // Mark session live connected in bot_instances
    const { data: existingInstance } = await admin
      .from('bot_instances')
      .select('id, pending_referral, creator_id')
      .eq('phone_number', phone)
      .maybeSingle();

    if (!refCode && existingInstance?.pending_referral) {
      refCode = normalizeUsername(existingInstance.pending_referral);
    }

    await admin.from('bot_instances').upsert({
      phone_number: phone,
      creator_id: body.creatorId || existingInstance?.creator_id || null,
      worker_node_id: workerNodeId,
      status: 'connected',
      last_connected_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }, { onConflict: 'phone_number' });

    if (!refCode) {
      return NextResponse.json({ success: true, verified: false, reason: 'no_referral_attached' });
    }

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
      .eq('referred_phone', phone)
      .maybeSingle();

    if (alreadyVerified) {
      return NextResponse.json({ success: true, verified: false, reason: 'phone_already_counted' });
    }

    const { error: refInsertErr } = await admin.from('referrals').insert({
      referrer_id: referrer.id,
      referrer_username: referrer.username,
      referred_phone: phone,
      bot_source: botSource,
      worker_node_id: workerNodeId
    });

    if (refInsertErr) {
      // Unique race condition or duplicate handled cleanly
      return NextResponse.json({ success: true, verified: false, reason: refInsertErr.message });
    }

    // Read post-trigger creator totals (auto-upgraded to PRO=8 at >=15)
    const { data: updatedCreator } = await admin
      .from('creators')
      .select('plan, max_pairs, verified_referrals_count')
      .eq('id', referrer.id)
      .single();

    return NextResponse.json({
      success: true,
      verified: true,
      referrer: referrer.username,
      verifiedReferrals: updatedCreator?.verified_referrals_count ?? referrer.verified_referrals_count + 1,
      plan: updatedCreator?.plan || referrer.plan,
      maxPairs: updatedCreator?.max_pairs ?? referrer.max_pairs,
      upgradedToPro: updatedCreator?.plan === 'pro' && referrer.plan !== 'pro'
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Referral verification error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
