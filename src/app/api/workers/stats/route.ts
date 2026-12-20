import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getSupabaseAnonKey, getSupabaseUrl } from '@/lib/supabaseClients';

const DEFAULT_MINI_WORKER_NODES = [
  'https://saqib-mini-1-3a919f476575.herokuapp.com',
  'https://saqib-mini-2-6449ffb53a04.herokuapp.com',
  'https://saqib-mini-3-c540db8ae8f4.herokuapp.com',
  'https://saqib-mini-4-0e8047646612.herokuapp.com',
  'https://saqib-mini-5-84b97d038858.herokuapp.com',
  'https://saqib-mini-6-930ca575b43a.herokuapp.com',
  'https://saqib-mini-7-313ddcd8cf99.herokuapp.com',
  'https://saqib-mini-8-75014adacb2a.herokuapp.com',
  'https://saqib-mini-9-ef0692a2d78d.herokuapp.com',
  'https://saqib-mini-10-1ea9f9e292e3.herokuapp.com',
  'https://saqib-mini-11-6e3172329dff.herokuapp.com',
  'https://saqib-mini-12-40af462c9eb4.herokuapp.com',
  'https://saqib-mini-13-077bba38e565.herokuapp.com',
  'https://saqib-mini-14-111844f3f29b.herokuapp.com',
  'https://saqib-mini-15-ea36a368d247.herokuapp.com',
  'https://saqib-mini-16-f351f27b05ef.herokuapp.com',
  'https://saqib-mini-17-41bec4786ff6.herokuapp.com',
  'https://saqib-mini-18-cb7f4d01d40c.herokuapp.com',
  'https://saqib-mini-19-c4f4c85ab670.herokuapp.com',
  'https://saqib-mini-20-e4326e6fba71.herokuapp.com'
].join(',');

const LEGACY_SUSPENDED_HOST_RE = /(sigmaminibot|sigmamd|sigmmd|sihmdmd|sigdmamd|saqibmd)/i;

const DEFAULT_QUOTA = {
  freeMaxBots: 1,
  proMaxBots: 8,
  proReferralsRequired: 15
};

function getFallbackEnvUrls(): string[] {
  const raw = process.env.MINI_WORKER_NODES || DEFAULT_MINI_WORKER_NODES;
  return raw
    .split(/[\s,]+/)
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter((u) => /^https?:\/\//i.test(u));
}

export async function GET() {
  try {
    const url = getSupabaseUrl();
    const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || getSupabaseAnonKey()).trim();
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const [{ data: dbNodes }, { data: quotaRow }] = await Promise.all([
      supabase
        .from('worker_nodes')
        .select('id, base_url, max_sessions, active_sessions, ram_mb, accepting_pairs, is_active, last_heartbeat_at')
        .eq('is_active', true)
        .order('active_sessions', { ascending: true })
        .limit(500),
      supabase
        .from('platform_controls')
        .select('free_max_bots, pro_max_bots, pro_referrals_required')
        .eq('id', 'global')
        .maybeSingle()
    ]);

    const dedupMap = new Map<string, {
      id: string;
      base_url: string;
      max_sessions: number;
      active_sessions: number;
      ram_mb: number;
      accepting_pairs: boolean;
    }>();

    const explicitEnvSet = new Set(
      String(process.env.MINI_WORKER_NODES || '')
        .split(/[\s,]+/)
        .map((u) => u.trim().replace(/\/+$/, ''))
        .filter(Boolean)
    );

    for (const n of Array.isArray(dbNodes) ? dbNodes : []) {
      const cleanUrl = String(n.base_url || '')
        .trim()
        .replace(/\/+$/, '')
        .replace(/^http:\/\/([^/]*\.herokuapp\.com)$/i, 'https://$1');
      if (!cleanUrl) continue;
      if (LEGACY_SUSPENDED_HOST_RE.test(cleanUrl) && !explicitEnvSet.has(cleanUrl)) continue;
      const existing = dedupMap.get(cleanUrl);
      const nextActive = Number(n.active_sessions || 0);
      if (!existing || nextActive > existing.active_sessions) {
        dedupMap.set(cleanUrl, {
          id: String(n.id || ''),
          base_url: cleanUrl,
          max_sessions: Number(n.max_sessions || 40),
          active_sessions: nextActive,
          ram_mb: Number(n.ram_mb || 0),
          accepting_pairs: n.accepting_pairs !== false
        });
      }
    }

    const nodes = Array.from(dedupMap.values());
    const known = new Set(nodes.map((n) => n.base_url));
    for (const [idx, envUrl] of getFallbackEnvUrls().entries()) {
      if (!known.has(envUrl)) {
        nodes.push({
          id: `env-mini-${idx + 1}`,
          base_url: envUrl,
          max_sessions: 40,
          active_sessions: 0,
          ram_mb: 0,
          accepting_pairs: true
        });
      }
    }

    const totalCapacity = nodes.reduce((sum, n) => sum + (n.max_sessions || 40), 0);
    const totalActive = nodes.reduce((sum, n) => sum + (n.active_sessions || 0), 0);
    const poolWorkers = nodes
      .filter((n) => n.accepting_pairs && n.active_sessions < n.max_sessions && n.base_url)
      .sort((a, b) => (a.active_sessions - b.active_sessions) || (a.ram_mb - b.ram_mb))
      .slice(0, 8)
      .map((n) => n.base_url);

    const quotaSettings = quotaRow
      ? {
          freeMaxBots: Math.max(0, Math.min(500, Number(quotaRow.free_max_bots ?? DEFAULT_QUOTA.freeMaxBots))),
          proMaxBots: Math.max(1, Math.min(500, Number(quotaRow.pro_max_bots ?? DEFAULT_QUOTA.proMaxBots))),
          proReferralsRequired: Math.max(1, Math.min(500, Number(quotaRow.pro_referrals_required ?? DEFAULT_QUOTA.proReferralsRequired)))
        }
      : { ...DEFAULT_QUOTA };

    return NextResponse.json(
      {
        success: true,
        totalNodes: nodes.length,
        totalCapacity,
        totalActive,
        quotaSettings,
        poolWorkers
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600'
        }
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Stats error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
