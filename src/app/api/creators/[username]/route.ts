import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedCreatorFromRequest, getSupabaseAdmin } from '@/lib/supabaseClients';
import {
  extractChannelCodeOrJid,
  isMasterAdminEmail,
  isValidPhone,
  normalizePhone,
  normalizeUsername,
  sanitizeExternalHttpUrl,
  sanitizeMenuPicUrl
} from '@/lib/security';
import { encryptPhone, decryptPhone, computePhoneHmac, maskPhone } from '@/lib/cryptoPhone';
import {
  getEffectiveCreatorQuota,
  getPlatformQuotaConfig,
  notifyWorkersRefreshTenant,
  reconcileCreatorBotInstances
} from '@/lib/clusterScheduler';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ username: string }> }
) {
  try {
    const { username: rawUsername } = await params;
    const username = normalizeUsername(rawUsername);
    if (!username) {
      return NextResponse.json({ success: false, error: 'Invalid username.' }, { status: 400 });
    }

    const admin = getSupabaseAdmin();
    let { data: creator, error: creatorErr } = await admin
      .from('creators')
      .select('id, username, email, bot_name, owner_name, owner_number, menu_pic_url, channel_link, channel_jid, channel_name, plan, max_pairs, is_unlimited, verified_referrals_count, is_suspended, created_at, social_platform, social_link, social_label, wallpaper_url')
      .eq('username', username)
      .maybeSingle();

    if (creatorErr && /column.*does not exist/i.test(creatorErr.message)) {
      const fallbackRes = await admin
        .from('creators')
        .select('id, username, email, bot_name, owner_name, owner_number, menu_pic_url, channel_link, channel_jid, channel_name, plan, max_pairs, verified_referrals_count, is_suspended, created_at')
        .eq('username', username)
        .maybeSingle();
      creator = fallbackRes.data ? {
        ...fallbackRes.data,
        is_unlimited: false,
        social_platform: 'website',
        social_link: '',
        social_label: '',
        wallpaper_url: ''
      } : null;
    }

    if (!creator || creator.is_suspended) {
      return NextResponse.json({ success: false, error: 'Bot page not found.' }, { status: 404 });
    }

    const wantsPrivate = req.nextUrl.searchParams.get('private') === '1';

    if (wantsPrivate) {
      const authUser = await getAuthenticatedCreatorFromRequest(req.headers.get('authorization'));
      const isAuthorized = Boolean(
        authUser && (authUser.id === creator.id || isMasterAdminEmail(authUser.email))
      );
      if (!isAuthorized) {
        return NextResponse.json({ success: false, error: 'Unauthorized dashboard access.' }, { status: 403 });
      }

      const [liveBots, quotaSettings, { data: bots }, { data: refs }] = await Promise.all([
        reconcileCreatorBotInstances(creator.id),
        getPlatformQuotaConfig(),
        admin
          .from('bot_instances')
          .select('id, phone_number, worker_node_id, status, last_connected_at, created_at')
          .eq('creator_id', creator.id)
          .order('created_at', { ascending: false }),
        admin
          .from('referrals')
          .select('id, referred_phone, bot_source, verified_at')
          .eq('referrer_id', creator.id)
          .order('verified_at', { ascending: false })
          .limit(30)
      ]);
      const activeCount = liveBots.length;
      const { isPro, isUnlimited, maxPairs: effectiveMaxPairs } = getEffectiveCreatorQuota(creator, quotaSettings);

      return NextResponse.json(
        {
          success: true,
          quotaSettings,
          creator: {
            ...creator,
            owner_number: decryptPhone(creator.owner_number),
            social_platform: creator.social_platform || 'website',
            social_link: creator.social_link || '',
            social_label: creator.social_label || '',
            wallpaper_url: creator.wallpaper_url || '',
            plan: isPro ? 'pro' : creator.plan,
            is_unlimited: isUnlimited,
            max_pairs: effectiveMaxPairs,
            activePairs: activeCount || 0
          },
          bots: (bots || []).map((b) => ({
            ...b,
            maskedPhone: maskPhone(b.phone_number)
          })),
          referrals: (refs || []).map((r) => ({
            id: r.id,
            maskedPhone: maskPhone(r.referred_phone),
            botSource: r.bot_source,
            verifiedAt: r.verified_at
          }))
        },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    // Fast DB-only projection for public CSR view (zero external Heroku probes + CDN cached 60s)
    const [{ data: publicBotRows }, quotaSettings] = await Promise.all([
      admin
        .from('bot_instances')
        .select('id, phone_number, status, updated_at')
        .eq('creator_id', creator.id)
        .in('status', ['pairing', 'connected']),
      getPlatformQuotaConfig()
    ]);

    const staleCutoffMs = Date.now() - 75 * 1000;
    const liveBots = (publicBotRows || []).filter(
      (b) => b.status !== 'pairing' || new Date(b.updated_at).getTime() >= staleCutoffMs
    );
    const activeCount = liveBots.length;
    const { isPro, isUnlimited, maxPairs: effectiveMaxPairs } = getEffectiveCreatorQuota(creator, quotaSettings);

    // Strict public projection (cached at Vercel Edge CDN for 60s to prevent Fluid Compute CPU consumption)
    return NextResponse.json(
      {
        success: true,
        creator: {
          username: creator.username,
          bot_name: creator.bot_name,
          owner_name: creator.owner_name,
          menu_pic_url: creator.menu_pic_url,
          channel_link: creator.channel_link,
          channel_name: creator.channel_name,
          social_platform: creator.social_platform || 'website',
          social_link: creator.social_link || '',
          social_label: creator.social_label || '',
          wallpaper_url: creator.wallpaper_url || '',
          plan: isPro ? 'pro' : creator.plan,
          is_unlimited: isUnlimited,
          max_pairs: effectiveMaxPairs,
          verified_referrals_count: creator.verified_referrals_count,
          activePairs: activeCount || 0
        },
        liveBots: liveBots.map((b) => ({
          id: b.id,
          maskedPhone: maskPhone(b.phone_number),
          status: b.status
        })),
        quotaSettings
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300'
        }
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to fetch creator';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ username: string }> }
) {
  try {
    const authUser = await getAuthenticatedCreatorFromRequest(req.headers.get('authorization'));
    if (!authUser) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }

    const { username: rawUsername } = await params;
    const username = normalizeUsername(rawUsername);
    const admin = getSupabaseAdmin();

    const { data: creator } = await admin
      .from('creators')
      .select('id, email')
      .eq('username', username)
      .maybeSingle();

    if (!creator) {
      return NextResponse.json({ success: false, error: 'Creator not found.' }, { status: 404 });
    }

    if (authUser.id !== creator.id && !isMasterAdminEmail(authUser.email)) {
      return NextResponse.json({ success: false, error: 'Access denied.' }, { status: 403 });
    }

    const body = await req.json();
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (body.botName !== undefined) {
      const cleanedBotName = String(body.botName || '').trim().slice(0, 48);
      if (cleanedBotName) updates.bot_name = cleanedBotName;
    }
    if (body.ownerName !== undefined) {
      updates.owner_name = String(body.ownerName || 'Bot Owner').trim().slice(0, 48) || 'Bot Owner';
    }
    if (body.ownerNumber !== undefined) {
      const normalized = normalizePhone(body.ownerNumber);
      if (!isValidPhone(normalized)) {
        return NextResponse.json({ success: false, error: 'Invalid owner phone number.' }, { status: 400 });
      }
      updates.owner_number = encryptPhone(normalized);
      updates.phone_hmac = computePhoneHmac(normalized);
    }
    if (body.menuPicUrl !== undefined) {
      updates.menu_pic_url = sanitizeMenuPicUrl(body.menuPicUrl);
    }
    if (body.channelLink !== undefined) {
      const parsed = extractChannelCodeOrJid(body.channelLink);
      updates.channel_link = parsed.canonicalUrl || '';
      if (parsed.jid) updates.channel_jid = parsed.jid;
    }
    if (body.channelJid !== undefined && /^\d{10,}@newsletter$/.test(String(body.channelJid))) {
      updates.channel_jid = String(body.channelJid).trim();
    }
    if (body.channelName !== undefined) {
      updates.channel_name = String(body.channelName || '').trim().slice(0, 64);
    }
    if (body.socialPlatform !== undefined) {
      const p = String(body.socialPlatform || 'website').toLowerCase().trim();
      updates.social_platform = ['facebook', 'tiktok', 'instagram', 'youtube', 'website'].includes(p) ? p : 'website';
    }
    if (body.socialLink !== undefined) {
      updates.social_link = sanitizeExternalHttpUrl(body.socialLink);
    }
    if (body.socialLabel !== undefined) {
      updates.social_label = String(body.socialLabel || '').trim().slice(0, 60);
    }
    if (body.wallpaperUrl !== undefined) {
      updates.wallpaper_url = sanitizeExternalHttpUrl(body.wallpaperUrl);
    }

    let { data: updatedCreator, error } = await admin
      .from('creators')
      .update(updates)
      .eq('id', creator.id)
      .select('id, username, bot_name, owner_name, owner_number, menu_pic_url, channel_link, channel_jid')
      .single();

    if (error && /column.*does not exist/i.test(error.message)) {
      const safeUpdates = { ...updates };
      delete safeUpdates.phone_hmac;
      delete safeUpdates.social_platform;
      delete safeUpdates.social_link;
      delete safeUpdates.social_label;
      delete safeUpdates.wallpaper_url;
      const retry = await admin
        .from('creators')
        .update(safeUpdates)
        .eq('id', creator.id)
        .select('id, username, bot_name, owner_name, owner_number, menu_pic_url, channel_link, channel_jid')
        .single();
      updatedCreator = retry.data;
      error = retry.error;
    }

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    }

    // Push instant live reload to any worker hosting this creator's bots
    notifyWorkersRefreshTenant(
      creator.id,
      updatedCreator
        ? {
            creatorId: updatedCreator.id,
            username: updatedCreator.username,
            botName: updatedCreator.bot_name,
            ownerName: updatedCreator.owner_name,
            ownerNumber: decryptPhone(updatedCreator.owner_number),
            menuPicUrl: updatedCreator.menu_pic_url,
            channelLink: updatedCreator.channel_link,
            channelJid: updatedCreator.channel_jid,
            channelName: updatedCreator.bot_name
          }
        : null
    ).catch(() => {});

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Update failed';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
