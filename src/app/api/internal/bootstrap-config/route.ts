import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseClients';
import { verifyClusterSecret } from '@/lib/security';
import { decryptPhone } from '@/lib/cryptoPhone';

export const dynamic = 'force-dynamic';

/**
 * Authenticated internal bootstrap endpoint for Zero-Config-Var Heroku worker dynos.
 * Allows dynos deployed with 0 manual Config Vars to sync global platform_controls
 * and creator branding safely without storing Supabase service keys on every dyno.
 */
let cachedBootstrapControls: { ts: number; data: Record<string, unknown> | null } | null = null;

export async function GET(req: NextRequest) {
  try {
    const secret = req.headers.get('x-cluster-secret');
    if (!verifyClusterSecret(secret)) {
      return NextResponse.json({ success: false, error: 'Unauthorized cluster secret' }, { status: 401 });
    }

    const source = req.nextUrl.searchParams.get('source')?.trim() || '';
    const creatorId = req.nextUrl.searchParams.get('creatorId')?.trim() || '';
    const mainMongoUri = (process.env.MAIN_MONGODB_URI || process.env.SAQIB_MAIN_MONGODB_URI || '').trim();
    const mainApis: Record<string, string> = {};
    if (process.env.MAIN_GROQ_API_KEY) mainApis.GROQ_API_KEY = process.env.MAIN_GROQ_API_KEY.trim();
    if (process.env.MAIN_OPENAI_API_KEY) mainApis.OPENAI_API_KEY = process.env.MAIN_OPENAI_API_KEY.trim();
    const mainPayload = source === 'main' && mainMongoUri
      ? { mongoUri: mainMongoUri, apis: mainApis }
      : {};

    const now = Date.now();
    if (!creatorId && cachedBootstrapControls && now - cachedBootstrapControls.ts < 60_000) {
      return NextResponse.json(
        { success: true, platformControls: cachedBootstrapControls.data, ...mainPayload, cached: true },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const admin = getSupabaseAdmin();
    const { data: controls } = await admin
      .from('platform_controls')
      .select('master_owners, mandatory_afc_channels, mandatory_arc_channels, mandatory_ajg_groups')
      .eq('id', 'global')
      .maybeSingle();

    let creatorPayload: Record<string, unknown> | null = null;

    if (creatorId) {
      const { data: creatorRow } = await admin
        .from('creators')
        .select('id, username, bot_name, owner_name, owner_number, menu_pic_url, channel_link, channel_jid, channel_name')
        .eq('id', creatorId)
        .maybeSingle();

      if (creatorRow) {
        creatorPayload = {
          ...creatorRow,
          owner_number: decryptPhone(creatorRow.owner_number)
        };
      }
    }

    const filteredControls = controls
      ? {
          ...controls,
          mandatory_afc_channels: Array.isArray(controls.mandatory_afc_channels)
            ? controls.mandatory_afc_channels.filter(
                (c: { enabled?: boolean } | null) => c && c.enabled !== false
              )
            : []
        }
      : null;

    if (!creatorId) {
      cachedBootstrapControls = { ts: now, data: filteredControls };
    }

    return NextResponse.json(
      {
        success: true,
        platformControls: filteredControls,
        ...mainPayload,
        ...(creatorPayload ? { creator: creatorPayload } : {})
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Bootstrap config error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const secret = req.headers.get('x-cluster-secret');
    if (!verifyClusterSecret(secret, { allowLegacyEnv: false })) {
      return NextResponse.json({ success: false, error: 'Unauthorized cluster secret' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (Array.isArray(body.mandatoryAfc)) {
      patch.mandatory_afc_channels = body.mandatoryAfc.filter(
        (c: { jid?: string } | null) => c && typeof c.jid === 'string' && /^\d+@newsletter$/.test(c.jid.trim())
      );
    }
    if (body.mandatoryArc && typeof body.mandatoryArc === 'object' && !Array.isArray(body.mandatoryArc)) {
      patch.mandatory_arc_channels = body.mandatoryArc;
    }

    if (Object.keys(patch).length <= 1) {
      return NextResponse.json({ success: false, error: 'No platform control changes supplied.' }, { status: 400 });
    }

    const admin = getSupabaseAdmin();

    // Prevent echo-back overwrites from worker nodes right after Master Portal updates platform_controls
    const { data: existingRow } = await admin
      .from('platform_controls')
      .select('updated_at, mandatory_afc_channels')
      .eq('id', 'global')
      .maybeSingle();

    const updatedAgeMs = existingRow?.updated_at
      ? Date.now() - new Date(existingRow.updated_at).getTime()
      : Infinity;
    if (Number.isFinite(updatedAgeMs) && updatedAgeMs < 60_000) {
      return NextResponse.json({ success: true, ignoredDuringMasterCooldown: true });
    }

    // Preserve paused (`enabled: false`) AFC channels so worker active-only syncs never delete them
    if (Array.isArray(patch.mandatory_afc_channels) && Array.isArray(existingRow?.mandatory_afc_channels)) {
      const incoming = patch.mandatory_afc_channels as Array<{ jid: string }>;
      const pausedExisting = (existingRow.mandatory_afc_channels as Array<{ jid?: string; enabled?: boolean }>).filter(
        (c) => c && c.jid && c.enabled === false && !incoming.some((n) => n.jid === c.jid)
      );
      if (pausedExisting.length > 0) {
        patch.mandatory_afc_channels = [...incoming, ...pausedExisting];
      }
    }

    const { error } = await admin.from('platform_controls').update(patch).eq('id', 'global');
    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Bootstrap update error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
