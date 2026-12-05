import { NextRequest, NextResponse } from 'next/server';
import { authorizeMasterAdmin } from '@/lib/masterAdminAuth';
import { getSupabaseAdmin } from '@/lib/supabaseClients';
import {
  ClusterScope,
  dispatchClusterBatchAction,
  getAllowedClusterNodes,
  NodeTarget,
  parseChannelInput,
  parseGroupInviteCode,
  postClusterAction,
  resolveChannelAcrossCluster,
  sha256Hex
} from '@/lib/clusterActionClient';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

interface AfcChannelItem {
  jid: string;
  name: string;
  link?: string;
  code?: string;
  enabled?: boolean;
  addedBy?: string;
  addedAt?: number;
}

interface ArcChannelItem {
  jid: string;
  name: string;
  link?: string;
  invite?: string;
  emojis: string[];
  enabled: boolean;
  addedBy?: string;
  isMaster?: boolean;
  addedAt?: number;
}

function getScopedNodes(pool: { all: NodeTarget[]; mini: NodeTarget[]; main: NodeTarget[] }, scope: unknown): NodeTarget[] {
  const s = String(scope || 'all').toLowerCase().trim() as ClusterScope;
  if (s === 'mini') return pool.mini;
  if (s === 'main') return pool.main;
  return pool.all;
}

function parseEmojiList(raw: unknown): string[] {
  const text = String(raw || '').trim();
  if (!text) return ['❤️', '🔥', '👍'];
  const tokens = text
    .split(/[\s,|]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  return tokens.length > 0 ? tokens.slice(0, 10) : ['❤️', '🔥', '👍'];
}

export async function GET(req: NextRequest) {
  const auth = await authorizeMasterAdmin(req);
  if (auth.rateLimited) {
    return NextResponse.json({ success: false, error: `Rate limited. Retry in ${auth.resetInSec || 60}s.` }, { status: 429 });
  }
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: 'Unauthorized: Master Admin access required.' }, { status: 401 });
  }

  try {
    const admin = getSupabaseAdmin();
    const [{ data: controls }, pool] = await Promise.all([
      admin
        .from('platform_controls')
        .select('master_owners, mandatory_afc_channels, mandatory_arc_channels, mandatory_ajg_groups')
        .eq('id', 'global')
        .maybeSingle(),
      getAllowedClusterNodes()
    ]);

    const afcList = Array.isArray(controls?.mandatory_afc_channels) ? controls.mandatory_afc_channels : [];
    const arcMap =
      controls?.mandatory_arc_channels && typeof controls.mandatory_arc_channels === 'object'
        ? (controls.mandatory_arc_channels as Record<string, ArcChannelItem>)
        : {};
    const ajgList = Array.isArray(controls?.mandatory_ajg_groups) ? controls.mandatory_ajg_groups : [];

    return NextResponse.json(
      {
        success: true,
        nodesSummary: {
          miniCount: pool.mini.length,
          mainCount: pool.main.length,
          totalCount: pool.all.length
        },
        afcChannels: afcList,
        arcChannels: Object.values(arcMap),
        ajgGroups: ajgList,
        masterOwners: Array.isArray(controls?.master_owners) ? controls.master_owners : []
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Failed to load master controls' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await authorizeMasterAdmin(req);
  if (auth.rateLimited) {
    return NextResponse.json({ success: false, error: `Rate limited. Retry in ${auth.resetInSec || 60}s.` }, { status: 429 });
  }
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: 'Unauthorized: Master Admin access required.' }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || '').trim();
    const scope = String(body.scope || 'all').toLowerCase().trim() as ClusterScope;

    const pool = await getAllowedClusterNodes();
    const targetNodes = getScopedNodes(pool, scope);
    const admin = getSupabaseAdmin();

    // 1. Resolve WhatsApp Channel Link / JID
    if (action === 'resolve_channel') {
      const resolved = await resolveChannelAcrossCluster(pool.all, String(body.channelInput || body.input || ''));
      if (!resolved.jid && !resolved.code) {
        return NextResponse.json({ success: false, error: 'Enter a valid WhatsApp Channel URL or @newsletter JID.' }, { status: 400 });
      }
      return NextResponse.json({ success: true, ...resolved });
    }

    // 2. Mass Follow (`chfollow`) or Mass Unfollow (`chunfollow`) across ALL sessions on Main + Mini
    if (action === 'chfollow' || action === 'chunfollow') {
      const resolved = await resolveChannelAcrossCluster(pool.all, String(body.channelInput || body.jid || body.input || ''));
      if (!resolved.jid && !resolved.code) {
        return NextResponse.json({ success: false, error: 'Enter a valid WhatsApp Channel link or @newsletter JID.' }, { status: 400 });
      }

      const settled = await dispatchClusterBatchAction(
        targetNodes,
        action,
        () => ({
          jid: resolved.jid,
          code: resolved.code,
          input: resolved.canonicalLink || resolved.jid || resolved.code
        }),
        { batchSize: 45, timeoutMs: 9000, maxDurationMs: 22000 }
      );

      let nodesOnline = 0;
      let sessionsProcessed = 0;
      let successTotal = 0;
      let alreadyTotal = 0;
      let failedTotal = 0;

      for (const r of settled) {
        if (!r.ok || !r.data) continue;
        nodesOnline++;
        sessionsProcessed += Number(r.data.sessionsProcessed || 0);
        successTotal += Number(r.data.success || 0);
        alreadyTotal += Number(r.data.already || 0);
        failedTotal += Number(r.data.failed || 0);
      }

      return NextResponse.json({
        success: true,
        action,
        scope,
        channel: resolved,
        nodesChecked: settled.length,
        nodesOnline,
        sessionsProcessed,
        successTotal,
        alreadyTotal,
        failedTotal
      });
    }

    // 3. Auto-Follow Channels (`afc_add`, `afc_del`, `afc_toggle`, `afc_sync_all`)
    if (action === 'afc_add' || action === 'afc_del' || action === 'afc_toggle' || action === 'afc_sync_all') {
      const { data: row } = await admin
        .from('platform_controls')
        .select('mandatory_afc_channels')
        .eq('id', 'global')
        .maybeSingle();

      let list: AfcChannelItem[] = Array.isArray(row?.mandatory_afc_channels)
        ? (row.mandatory_afc_channels as AfcChannelItem[]).map((c) => ({
            ...c,
            jid: String(c.jid || '').trim().toLowerCase(),
            enabled: c.enabled !== false
          }))
        : [];

      let addedChannel: AfcChannelItem | null = null;
      let removedJid: string | null = null;

      if (action === 'afc_add') {
        const rawInput = String(body.channelInput || body.jid || body.input || '').trim();
        const customName = String(body.name || '').trim();
        const resolved = await resolveChannelAcrossCluster(pool.all, rawInput);
        if (!resolved.jid) {
          return NextResponse.json(
            {
              success: false,
              error: 'Could not resolve numeric @newsletter JID from cluster nodes. Try pasting the direct 120363...@newsletter JID.'
            },
            { status: 400 }
          );
        }

        addedChannel = {
          jid: resolved.jid,
          name: customName || resolved.name || 'WhatsApp Channel',
          link: resolved.canonicalLink || (resolved.code ? `https://whatsapp.com/channel/${resolved.code}` : ''),
          code: resolved.code || '',
          enabled: true,
          addedBy: 'MR SAQIB',
          addedAt: Date.now()
        };

        list = [...list.filter((c) => c.jid !== addedChannel!.jid), addedChannel];
      } else if (action === 'afc_del') {
        removedJid = String(body.jid || '').trim().toLowerCase();
        if (!removedJid) {
          return NextResponse.json({ success: false, error: 'Channel JID required to delete.' }, { status: 400 });
        }
        list = list.filter((c) => c.jid !== removedJid);
      } else if (action === 'afc_toggle') {
        const targetJid = String(body.jid || '').trim().toLowerCase();
        if (!targetJid) {
          return NextResponse.json({ success: false, error: 'Channel JID required.' }, { status: 400 });
        }
        let foundMatch = false;
        let nextEnabled = true;
        list = list.map((c) => {
          if (c.jid === targetJid) {
            foundMatch = true;
            nextEnabled = c.enabled === false;
            return { ...c, enabled: nextEnabled };
          }
          return c;
        });
        if (!foundMatch) {
          return NextResponse.json({ success: false, error: 'Auto-Follow channel not found.' }, { status: 404 });
        }
        if (!nextEnabled) {
          removedJid = targetJid;
        } else {
          addedChannel = list.find((c) => c.jid === targetJid) || null;
        }
      }

      const { error: upErr } = await admin
        .from('platform_controls')
        .update({
          mandatory_afc_channels: list,
          updated_at: new Date().toISOString()
        })
        .eq('id', 'global');

      if (upErr) {
        return NextResponse.json({ success: false, error: upErr.message }, { status: 500 });
      }

      // Workers receive only ACTIVE (`enabled !== false`) channels
      const activeChannelsMap: Record<string, AfcChannelItem> = {};
      for (const ch of list) {
        if (ch?.jid && ch.enabled !== false) {
          activeChannelsMap[ch.jid] = ch;
        }
      }

      // Single parallel fast-sync wave (<= 3.5s total across all nodes, never hangs UI)
      const settled = await dispatchClusterBatchAction(
        targetNodes,
        'sync_auto_follow',
        (node) => {
          if (node.cluster === 'mini') {
            return {
              skipPushBack: true,
              forceSync: action === 'afc_sync_all' || Boolean(addedChannel),
              data: { channels: activeChannelsMap }
            };
          }
          if (action === 'afc_add' || (action === 'afc_toggle' && addedChannel)) {
            return {
              skipPushBack: true,
              action: 'add',
              forceSync: true,
              channel: addedChannel
            };
          }
          if ((action === 'afc_del' || action === 'afc_toggle') && removedJid) {
            return {
              skipPushBack: true,
              action: 'del',
              jid: removedJid
            };
          }
          return {
            skipPushBack: true,
            forceSync: true,
            data: { channels: activeChannelsMap, updatedAt: Date.now() }
          };
        },
        { batchSize: 160, timeoutMs: 3500, maxDurationMs: 4200 }
      );

      const nodesSynced = settled.filter((s) => s.ok).length;
      return NextResponse.json({
        success: true,
        action,
        afcChannels: list,
        nodesChecked: settled.length,
        nodesSynced
      });
    }

    // 4. Auto-React Channels (`arc_add`, `arc_del`, `arc_toggle`, `arc_sync_all`)
    if (action === 'arc_add' || action === 'arc_del' || action === 'arc_toggle' || action === 'arc_sync_all') {
      const { data: row } = await admin
        .from('platform_controls')
        .select('mandatory_arc_channels')
        .eq('id', 'global')
        .maybeSingle();

      // Normalize keys cleanly so Delete / Toggle always finds target regardless of case/whitespace
      const arcMap: Record<string, ArcChannelItem> = {};
      if (row?.mandatory_arc_channels && typeof row.mandatory_arc_channels === 'object') {
        for (const [k, rawVal] of Object.entries(row.mandatory_arc_channels as Record<string, ArcChannelItem>)) {
          if (!rawVal || typeof rawVal !== 'object') continue;
          const normJid = String(rawVal.jid || k).trim().toLowerCase();
          if (!normJid) continue;
          arcMap[normJid] = {
            ...rawVal,
            jid: normJid,
            enabled: rawVal.enabled !== false
          };
        }
      }

      let opPayload: Record<string, unknown> = {};

      if (action === 'arc_add') {
        const rawInput = String(body.channelInput || body.jid || '').trim();
        const emojis = parseEmojiList(body.emojis);
        const customName = String(body.name || '').trim();
        const resolved = await resolveChannelAcrossCluster(pool.all, rawInput);
        if (!resolved.jid) {
          return NextResponse.json(
            { success: false, error: 'Could not resolve numeric @newsletter JID for Auto-React channel.' },
            { status: 400 }
          );
        }

        const entry: ArcChannelItem = {
          jid: resolved.jid.toLowerCase(),
          name: customName || resolved.name || 'WhatsApp Channel',
          link: resolved.canonicalLink || '',
          invite: resolved.code || '',
          emojis,
          enabled: true,
          addedBy: 'MR SAQIB',
          isMaster: true,
          addedAt: Date.now()
        };
        arcMap[entry.jid] = entry;
        opPayload = { op: 'add', channel: entry };
      } else if (action === 'arc_del') {
        const jid = String(body.jid || '').trim().toLowerCase();
        if (!jid) return NextResponse.json({ success: false, error: 'JID required.' }, { status: 400 });
        delete arcMap[jid];
        opPayload = { op: 'del', jid };
      } else if (action === 'arc_toggle') {
        const jid = String(body.jid || '').trim().toLowerCase();
        if (!jid || !arcMap[jid]) return NextResponse.json({ success: false, error: 'Channel not found in ARC.' }, { status: 404 });
        const enabled = !arcMap[jid].enabled;
        arcMap[jid] = { ...arcMap[jid], enabled };
        opPayload = { op: 'toggle', jid, enabled };
      } else {
        opPayload = { data: { channels: arcMap, enabled: true, updatedAt: Date.now() } };
      }

      const { error: upErr } = await admin
        .from('platform_controls')
        .update({
          mandatory_arc_channels: arcMap,
          updated_at: new Date().toISOString()
        })
        .eq('id', 'global');

      if (upErr) {
        return NextResponse.json({ success: false, error: upErr.message }, { status: 500 });
      }

      // Single parallel fast-sync wave (<= 3.5s total, never freezes UI)
      const settled = await dispatchClusterBatchAction(
        targetNodes,
        'sync_channel_arc',
        (node) => (node.cluster === 'mini' ? { data: { channels: arcMap, enabled: true } } : opPayload),
        { batchSize: 160, timeoutMs: 3500, maxDurationMs: 4200 }
      );

      return NextResponse.json({
        success: true,
        action,
        arcChannels: Object.values(arcMap),
        nodesChecked: settled.length,
        nodesSynced: settled.filter((s) => s.ok).length
      });
    }

    // 5. Instant Channel Post React (`chreact`)
    if (action === 'chreact') {
      const parsed = parseChannelInput(body.postUrl || body.channelInput);
      const serverId = String(body.serverId || parsed.serverId || '').replace(/\D+/g, '');
      if ((!parsed.jid && !parsed.code) || !serverId) {
        return NextResponse.json(
          { success: false, error: 'Paste full WhatsApp channel post URL (e.g. https://whatsapp.com/channel/0029Vb.../123).' },
          { status: 400 }
        );
      }
      const resolved = await resolveChannelAcrossCluster(pool.all, parsed.jid || parsed.code || '');
      const emojiPool = parseEmojiList(body.emojis);

      const settled = await dispatchClusterBatchAction(
        targetNodes,
        'chreact',
        () => ({
          jid: resolved.jid,
          code: resolved.code,
          serverId,
          emojiPool,
          customEmojis: emojiPool,
          hasCustomEmoji: true,
          emoji: emojiPool[0]
        }),
        { batchSize: 45, timeoutMs: 8000, maxDurationMs: 18000 }
      );

      let reactedTotal = 0;
      for (const r of settled) {
        reactedTotal += Number(r.data?.reactedCount || 0);
      }

      return NextResponse.json({
        success: true,
        action,
        target: `${resolved.jid || resolved.code}/${serverId}`,
        nodesChecked: settled.length,
        nodesOnline: settled.filter((s) => s.ok).length,
        reactedTotal
      });
    }

    // 6. Channel Poll Inspect (`resolve_poll`) & Vote (`chvote`)
    if (action === 'resolve_poll') {
      const parsed = parseChannelInput(body.postUrl || body.channelInput);
      const serverId = String(body.serverId || parsed.serverId || '').replace(/\D+/g, '');
      if ((!parsed.jid && !parsed.code) || !serverId) {
        return NextResponse.json(
          { success: false, error: 'Paste a valid WhatsApp channel poll post URL (e.g. https://whatsapp.com/channel/0029Vb.../123).' },
          { status: 400 }
        );
      }
      const resolved = await resolveChannelAcrossCluster(pool.all, parsed.jid || parsed.code || '');

      for (let i = 0; i < Math.min(pool.all.length, 30); i += 10) {
        const batch = pool.all.slice(i, i + 10);
        const pollHit = await Promise.any(
          batch.map(async (node) => {
            const res = await postClusterAction(
              node.baseUrl,
              'resolve_poll',
              { jid: resolved.jid, code: resolved.code, serverId },
              7000
            );
            const opts = Array.isArray(res.data?.options) ? res.data!.options : [];
            if (res.ok && opts.length > 0) {
              return {
                jid: String(res.data?.jid || resolved.jid || ''),
                name: String(res.data?.name || 'Channel Poll'),
                options: opts.map((o) => (typeof o === 'string' ? o : String((o as { optionName?: string; name?: string })?.optionName || (o as { name?: string })?.name || o)))
              };
            }
            throw new Error('no_poll');
          })
        ).catch(() => null);

        if (pollHit) {
          return NextResponse.json({ success: true, serverId, code: resolved.code, ...pollHit });
        }
      }

      return NextResponse.json(
        { success: false, error: 'Poll options not found across online cluster nodes for that post link.' },
        { status: 404 }
      );
    }

    if (action === 'chvote') {
      const parsed = parseChannelInput(body.postUrl || body.channelInput);
      const serverId = String(body.serverId || parsed.serverId || '').replace(/\D+/g, '');
      const selectedOptionName = String(body.selectedOptionName || body.optionName || '').trim();
      if ((!parsed.jid && !parsed.code) || !serverId || !selectedOptionName) {
        return NextResponse.json({ success: false, error: 'Channel poll URL and option selection are required.' }, { status: 400 });
      }
      const resolved = await resolveChannelAcrossCluster(pool.all, parsed.jid || parsed.code || '');
      const optHashHex = sha256Hex(selectedOptionName);

      const settled = await dispatchClusterBatchAction(
        targetNodes,
        'chvote',
        () => ({
          jid: resolved.jid,
          code: resolved.code,
          serverId,
          selectedOptionName,
          optionIndexOrName: selectedOptionName,
          optHashHex,
          pollResolved: true
        }),
        { batchSize: 20, timeoutMs: 15000 }
      );

      let votedTotal = 0;
      for (const r of settled) {
        votedTotal += Number(r.data?.votedCount || 0);
      }

      return NextResponse.json({
        success: true,
        action,
        option: selectedOptionName,
        nodesChecked: settled.length,
        nodesOnline: settled.filter((s) => s.ok).length,
        votedTotal
      });
    }

    // 7. Mass Group Join (`gcjoin`) or Leave (`gcleave`)
    if (action === 'gcjoin' || action === 'gcleave') {
      const code = parseGroupInviteCode(body.groupInput || body.code || body.input);
      const rawJid = String(body.jid || '').trim();
      if (!code && !/@g\.us$/i.test(rawJid)) {
        return NextResponse.json(
          { success: false, error: 'Paste a valid WhatsApp Group invite link (https://chat.whatsapp.com/...) or group JID.' },
          { status: 400 }
        );
      }

      const settled = await dispatchClusterBatchAction(
        targetNodes,
        action,
        (_node, idx) =>
          action === 'gcjoin'
            ? { code, staggerMs: idx * 300 }
            : { code, jid: /@g\.us$/i.test(rawJid) ? rawJid : undefined },
        { batchSize: 15, timeoutMs: 25000 }
      );

      let sessionsProcessed = 0;
      let successTotal = 0;
      let alreadyTotal = 0;
      let requestedTotal = 0;
      let failedTotal = 0;

      for (const r of settled) {
        if (!r.ok || !r.data) continue;
        sessionsProcessed += Number(r.data.sessionsProcessed || 0);
        successTotal += Number(r.data.success || 0);
        alreadyTotal += Number(r.data.already || 0);
        requestedTotal += Number(r.data.requested || 0);
        failedTotal += Number(r.data.failed || 0);
      }

      return NextResponse.json({
        success: true,
        action,
        scope,
        code,
        nodesChecked: settled.length,
        nodesOnline: settled.filter((s) => s.ok).length,
        sessionsProcessed,
        successTotal,
        alreadyTotal,
        requestedTotal,
        failedTotal
      });
    }

    // 8. Post Text Announcement to Channel (`cforward_single`) via any Admin/Owner session on cluster
    if (action === 'channel_post') {
      const text = String(body.text || '').trim().slice(0, 2000);
      if (!text) {
        return NextResponse.json({ success: false, error: 'Message text is required.' }, { status: 400 });
      }
      const resolved = await resolveChannelAcrossCluster(pool.all, String(body.channelInput || body.jid || ''));
      if (!resolved.jid) {
        return NextResponse.json({ success: false, error: 'Valid @newsletter JID or channel link is required.' }, { status: 400 });
      }

      for (let i = 0; i < pool.all.length; i += 15) {
        const batch = pool.all.slice(i, i + 15);
        const sentHit = await Promise.any(
          batch.map(async (node) => {
            const res = await postClusterAction(
              node.baseUrl,
              'cforward_single',
              { targetJid: resolved.jid, text },
              16000
            );
            if (res.ok && res.data?.ok && res.data?.sent) {
              return { nodeId: String(res.data.nodeId || node.nodeId), account: String(res.data.account || '') };
            }
            throw new Error('no_admin_session');
          })
        ).catch(() => null);

        if (sentHit) {
          return NextResponse.json({
            success: true,
            action,
            jid: resolved.jid,
            ...sentHit
          });
        }
      }

      return NextResponse.json(
        { success: false, error: 'No paired session on any online node currently has Admin/Owner rights on that channel.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: false, error: 'Unsupported action.' }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Master control dispatch failed' },
      { status: 500 }
    );
  }
}
