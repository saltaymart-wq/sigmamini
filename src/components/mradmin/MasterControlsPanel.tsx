'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { apiUrl } from '@/lib/clientHelpers';
import {
  AlertTriangle,
  CheckCircle2,
  Heart,
  Link2,
  LogOut as LeaveIcon,
  MessageSquarePlus,
  Plus,
  Power,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  Vote,
  Zap
} from 'lucide-react';

interface MasterControlsPanelProps {
  getAuthHeaders: (includeJson?: boolean) => Promise<Record<string, string>>;
  onOpenPingTab?: () => void;
}

type ClusterScope = 'all' | 'mini' | 'main';
type SubSection = 'follow' | 'afc' | 'react' | 'poll' | 'group';

interface AfcChannelItem {
  jid: string;
  name: string;
  link?: string;
  code?: string;
  enabled?: boolean;
  addedBy?: string;
}

interface ArcChannelItem {
  jid: string;
  name: string;
  link?: string;
  invite?: string;
  emojis: string[];
  enabled: boolean;
}

export default function MasterControlsPanel({ getAuthHeaders, onOpenPingTab }: MasterControlsPanelProps) {
  const [scope, setScope] = useState<ClusterScope>('all');
  const [subTab, setSubTab] = useState<SubSection>('follow');

  const [loadingInit, setLoadingInit] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyItemJid, setBusyItemJid] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const [nodesSummary, setNodesSummary] = useState({ miniCount: 0, mainCount: 0, totalCount: 0 });
  const [afcChannels, setAfcChannels] = useState<AfcChannelItem[]>([]);
  const [arcChannels, setArcChannels] = useState<ArcChannelItem[]>([]);

  // Follow / Unfollow state
  const [channelInput, setChannelInput] = useState('');
  const [resolvedInfo, setResolvedInfo] = useState<{ jid: string | null; name: string; code: string | null } | null>(null);

  // AFC state
  const [afcInput, setAfcInput] = useState('');
  const [afcName, setAfcName] = useState('');

  // ARC & Instant React state
  const [arcInput, setArcInput] = useState('');
  const [arcEmojis, setArcEmojis] = useState('❤️ 🔥 👍 💯 🚀');
  const [reactPostUrl, setReactPostUrl] = useState('');
  const [reactEmojis, setReactEmojis] = useState('❤️ 🔥 👍 😍 👏');

  // Poll & Post state
  const [pollPostUrl, setPollPostUrl] = useState('');
  const [pollInfo, setPollInfo] = useState<{ jid: string; name: string; serverId: string; options: string[] } | null>(null);
  const [selectedPollOpt, setSelectedPollOpt] = useState('');
  const [postChannelInput, setPostChannelInput] = useState('');
  const [postText, setPostText] = useState('');

  // Group Join / Leave state
  const [groupInput, setGroupInput] = useState('');

  const loadControls = useCallback(async () => {
    setLoadingInit(true);
    try {
      const headers = await getAuthHeaders(false);
      const res = await fetch(apiUrl('/api/admin/master-controls'), { headers, cache: 'no-store' });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        if (data.nodesSummary) setNodesSummary(data.nodesSummary);
        setAfcChannels(Array.isArray(data.afcChannels) ? data.afcChannels : []);
        setArcChannels(Array.isArray(data.arcChannels) ? data.arcChannels : []);
      }
    } catch {
      // ignore transient error
    } finally {
      setLoadingInit(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    loadControls();
  }, [loadControls]);

  const callMasterApi = async (payload: Record<string, unknown>) => {
    setBusy(true);
    setError('');
    setStatusMsg('');
    try {
      const headers = await getAuthHeaders(true);
      const res = await fetch(apiUrl('/api/admin/master-controls'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ scope, ...payload })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setError(json?.error || `Operation failed (HTTP ${res.status})`);
        return null;
      }
      return json;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Network error');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleResolveChannel = async () => {
    if (!channelInput.trim()) return;
    const data = await callMasterApi({ action: 'resolve_channel', channelInput });
    if (data) {
      setResolvedInfo({ jid: data.jid || null, name: data.name || 'WhatsApp Channel', code: data.code || null });
      setStatusMsg(
        data.jid
          ? `Resolved: ${data.name} (${data.jid})`
          : `Parsed Invite Code: ${data.code} (JID resolve failed — direct code still works!)`
      );
    }
  };

  const handleMassFollow = async (kind: 'chfollow' | 'chunfollow') => {
    if (!channelInput.trim()) {
      setError('Channel URL ya @newsletter JID daalein.');
      return;
    }
    const data = await callMasterApi({ action: kind, channelInput });
    if (data) {
      setStatusMsg(
        `${kind === 'chfollow' ? 'Mass Follow' : 'Mass Unfollow'} Complete [${scope.toUpperCase()}]: ${data.successTotal} followed/done, ${data.alreadyTotal} already, ${data.failedTotal} failed across ${data.nodesOnline}/${data.nodesChecked} online servers (${data.sessionsProcessed} sessions).`
      );
    }
  };

  const handleAfcAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!afcInput.trim()) return;
    const data = await callMasterApi({ action: 'afc_add', channelInput: afcInput, name: afcName });
    if (data) {
      setAfcChannels(Array.isArray(data.afcChannels) ? data.afcChannels : []);
      setAfcInput('');
      setAfcName('');
      setStatusMsg(`Auto-Follow Channel added & synced across ${data.nodesSynced}/${data.nodesChecked} cluster nodes!`);
    }
  };

  const handleAfcToggle = async (jid: string) => {
    const prevList = afcChannels;
    const nextList = prevList.map((c) => (c.jid === jid ? { ...c, enabled: c.enabled === false } : c));
    setAfcChannels(nextList);
    setBusyItemJid(jid);
    setError('');
    setStatusMsg('');
    try {
      const headers = await getAuthHeaders(true);
      const res = await fetch(apiUrl('/api/admin/master-controls'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ scope, action: 'afc_toggle', jid })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setAfcChannels(prevList);
        setError(json?.error || `Failed to update channel status (HTTP ${res.status})`);
        return;
      }
      if (Array.isArray(json.afcChannels)) setAfcChannels(json.afcChannels);
      const updated = (json.afcChannels as AfcChannelItem[] | undefined)?.find((c) => c.jid === jid);
      setStatusMsg(
        `Auto-Follow ${updated?.enabled === false ? 'PAUSED' : 'ACTIVATED'} for ${jid} (${json.nodesSynced}/${json.nodesChecked} nodes synced).`
      );
    } catch (err: unknown) {
      setAfcChannels(prevList);
      setError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setBusyItemJid(null);
    }
  };

  const handleAfcDelete = async (jid: string) => {
    const prevList = afcChannels;
    setAfcChannels(prevList.filter((c) => c.jid !== jid));
    setBusyItemJid(jid);
    setError('');
    setStatusMsg('');
    try {
      const headers = await getAuthHeaders(true);
      const res = await fetch(apiUrl('/api/admin/master-controls'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ scope, action: 'afc_del', jid })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setAfcChannels(prevList);
        setError(json?.error || `Failed to delete Auto-Follow channel (HTTP ${res.status})`);
        return;
      }
      if (Array.isArray(json.afcChannels)) setAfcChannels(json.afcChannels);
      setStatusMsg(`Deleted ${jid} from Auto-Follow list (${json.nodesSynced}/${json.nodesChecked} nodes synced).`);
    } catch (err: unknown) {
      setAfcChannels(prevList);
      setError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setBusyItemJid(null);
    }
  };

  const handleAfcSyncAll = async () => {
    const data = await callMasterApi({ action: 'afc_sync_all' });
    if (data) {
      setStatusMsg(`Force Synced active Auto-Follow channels across ${data.nodesSynced}/${data.nodesChecked} nodes!`);
    }
  };

  const handleArcAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!arcInput.trim()) return;
    const data = await callMasterApi({ action: 'arc_add', channelInput: arcInput, emojis: arcEmojis });
    if (data) {
      setArcChannels(Array.isArray(data.arcChannels) ? data.arcChannels : []);
      setArcInput('');
      setStatusMsg(`Auto-React Channel saved & synced across ${data.nodesSynced}/${data.nodesChecked} nodes!`);
    }
  };

  const handleArcToggle = async (jid: string) => {
    const prevList = arcChannels;
    setArcChannels(prevList.map((c) => (c.jid === jid ? { ...c, enabled: !c.enabled } : c)));
    setBusyItemJid(jid);
    setError('');
    setStatusMsg('');
    try {
      const headers = await getAuthHeaders(true);
      const res = await fetch(apiUrl('/api/admin/master-controls'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ scope, action: 'arc_toggle', jid })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setArcChannels(prevList);
        setError(json?.error || `Failed to toggle Auto-React (HTTP ${res.status})`);
        return;
      }
      if (Array.isArray(json.arcChannels)) setArcChannels(json.arcChannels);
      const updated = (json.arcChannels as ArcChannelItem[] | undefined)?.find((c) => c.jid === jid);
      setStatusMsg(
        `Auto-React ${updated?.enabled ? 'ACTIVATED' : 'PAUSED'} for ${jid} (${json.nodesSynced}/${json.nodesChecked} nodes synced).`
      );
    } catch (err: unknown) {
      setArcChannels(prevList);
      setError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setBusyItemJid(null);
    }
  };

  const handleArcDelete = async (jid: string) => {
    const prevList = arcChannels;
    setArcChannels(prevList.filter((c) => c.jid !== jid));
    setBusyItemJid(jid);
    setError('');
    setStatusMsg('');
    try {
      const headers = await getAuthHeaders(true);
      const res = await fetch(apiUrl('/api/admin/master-controls'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ scope, action: 'arc_del', jid })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setArcChannels(prevList);
        setError(json?.error || `Failed to delete Auto-React channel (HTTP ${res.status})`);
        return;
      }
      if (Array.isArray(json.arcChannels)) setArcChannels(json.arcChannels);
      setStatusMsg(`Deleted ${jid} from Auto-React list (${json.nodesSynced}/${json.nodesChecked} nodes synced).`);
    } catch (err: unknown) {
      setArcChannels(prevList);
      setError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setBusyItemJid(null);
    }
  };

  const handleInstantReact = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = await callMasterApi({ action: 'chreact', postUrl: reactPostUrl, emojis: reactEmojis });
    if (data) {
      setStatusMsg(`Post Reaction dispatched to ${data.target}: ${data.reactedTotal} immediate reactions + queued across ${data.nodesOnline}/${data.nodesChecked} nodes!`);
    }
  };

  const handleFetchPoll = async () => {
    setPollInfo(null);
    setSelectedPollOpt('');
    const data = await callMasterApi({ action: 'resolve_poll', postUrl: pollPostUrl });
    if (data && Array.isArray(data.options)) {
      setPollInfo({
        jid: data.jid || '',
        name: data.name || 'Channel Poll',
        serverId: data.serverId || '',
        options: data.options
      });
      setSelectedPollOpt(data.options[0] || '');
      setStatusMsg(`Poll loaded: "${data.name}" (${data.options.length} options)`);
    }
  };

  const handleCastVote = async () => {
    if (!selectedPollOpt) return;
    const data = await callMasterApi({
      action: 'chvote',
      postUrl: pollPostUrl,
      selectedOptionName: selectedPollOpt
    });
    if (data) {
      setStatusMsg(`Vote cast for "${selectedPollOpt}": ${data.votedTotal} Mini + Main queued across ${data.nodesOnline}/${data.nodesChecked} nodes!`);
    }
  };

  const handleChannelPost = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = await callMasterApi({
      action: 'channel_post',
      channelInput: postChannelInput,
      text: postText
    });
    if (data) {
      setPostText('');
      setStatusMsg(`Message posted to ${data.jid} via admin session +${data.account} on node ${data.nodeId}!`);
    }
  };

  const handleGroupAction = async (kind: 'gcjoin' | 'gcleave') => {
    if (!groupInput.trim()) {
      setError('WhatsApp Group invite link ya @g.us JID daalein.');
      return;
    }
    const data = await callMasterApi({ action: kind, groupInput });
    if (data) {
      setStatusMsg(
        `${kind === 'gcjoin' ? 'Mass Group Join' : 'Mass Group Leave'} [${scope.toUpperCase()}]: ${data.successTotal} success, ${data.alreadyTotal} already, ${data.requestedTotal || 0} requested, ${data.failedTotal} failed (${data.sessionsProcessed} sessions across ${data.nodesOnline}/${data.nodesChecked} nodes).`
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Banner */}
      <div className="frosted-ios-card rounded-[28px] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500 to-[#226bff] text-white flex items-center justify-center shadow-md shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-black text-[#141d30]">
                Master Owner Command Center
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-extrabold">
                No Paired Phone Needed
              </span>
            </div>
            <p className="text-xs text-[#5c708e]">
              Follow/Unfollow, Auto-Follow, Auto-React, Post React, Poll Vote &amp; Group Join — Master number pair kiye baghair direct website se run karein ({nodesSummary.miniCount} Mini + {nodesSummary.mainCount} Main nodes).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as ClusterScope)}
            className="h-9 px-3 rounded-xl bg-white/90 border border-[#d6e4f2] text-xs font-extrabold text-[#141d30]"
          >
            <option value="all">Scope: ALL ({nodesSummary.totalCount} Nodes)</option>
            <option value="mini">Scope: Mini Only ({nodesSummary.miniCount} Nodes)</option>
            <option value="main">Scope: Main Only ({nodesSummary.mainCount} Nodes)</option>
          </select>

          {onOpenPingTab && (
            <button
              type="button"
              onClick={onOpenPingTab}
              className="frosted-pill h-9 px-3.5 rounded-xl text-xs font-extrabold text-[#226bff] inline-flex items-center gap-1.5 cursor-pointer hover:bg-white"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Ping &amp; Quote</span>
            </button>
          )}
        </div>
      </div>

      {/* Status & Error Banners */}
      {statusMsg && (
        <div className="frosted-mint-card rounded-2xl p-3.5 text-xs font-bold text-[#0b8d70] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {error && (
        <div className="frosted-blush-card rounded-2xl p-3.5 text-xs font-bold text-rose-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Sub-Navigation Pills */}
      <div className="frosted-ios-card rounded-2xl p-2 flex flex-wrap gap-2">
        {[
          { id: 'follow' as SubSection, label: 'Follow / Unfollow', icon: UserPlus },
          { id: 'afc' as SubSection, label: `Auto-Follow (${afcChannels.length})`, icon: Sparkles },
          { id: 'react' as SubSection, label: `Auto-React & Post (${arcChannels.length})`, icon: Heart },
          { id: 'poll' as SubSection, label: 'Poll Vote & Post', icon: Vote },
          { id: 'group' as SubSection, label: 'Group Join / Leave', icon: Users }
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`flex-1 min-w-[140px] h-9 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                active ? 'cta-liquid-btn text-white shadow-sm' : 'text-[#3d506b] hover:bg-white/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. FOLLOW / UNFOLLOW */}
      {subTab === 'follow' && (
        <div className="frosted-ios-card rounded-[28px] p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-sm font-black text-[#141d30]">Mass Channel Follow / Unfollow</h3>
            <p className="text-xs text-[#5c708e]">
              WhatsApp Channel invite link (`https://whatsapp.com/channel/0029Vb...`) ya `120363...@newsletter` JID daalein — sab online paired bots is channel ko follow/unfollow karenge.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={channelInput}
              onChange={(e) => setChannelInput(e.target.value)}
              placeholder="https://whatsapp.com/channel/0029Vb... ya 120363...@newsletter"
              className="flex-1 h-11 px-4 rounded-xl bg-white/90 border border-[#d6e4f2] text-xs font-bold text-[#141d30]"
            />
            <button
              type="button"
              disabled={busy}
              onClick={handleResolveChannel}
              className="h-11 px-4 rounded-xl bg-white border border-[#d6e4f2] text-xs font-extrabold text-[#141d30] hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-[#226bff]" />
              <span>Resolve JID</span>
            </button>
          </div>

          {resolvedInfo && (
            <div className="p-3 rounded-xl bg-emerald-50/90 border border-emerald-200 text-xs text-emerald-900 font-semibold">
              <strong>Channel:</strong> {resolvedInfo.name} · <strong>JID:</strong> {resolvedInfo.jid || 'Via Invite Code'}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleMassFollow('chfollow')}
              className="cta-liquid-btn h-10 px-5 rounded-xl text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {busy ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
              <span>Mass Follow All Bots</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => handleMassFollow('chunfollow')}
              className="h-10 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <UserMinus className="w-3.5 h-3.5" />
              <span>Mass Unfollow All Bots</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. AUTO-FOLLOW (AFC) */}
      {subTab === 'afc' && (
        <div className="frosted-ios-card rounded-[28px] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-[#141d30]">Mandatory Auto-Follow Channels (`.afc`)</h3>
              <p className="text-xs text-[#5c708e]">
                Yahan add hone wale channels sab existing aur naye pair hone wale Main + Mini bots khud follow karenge.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleAfcSyncAll}
              className="frosted-pill h-9 px-3.5 rounded-xl text-xs font-extrabold text-[#141d30] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#226bff] ${busy ? 'animate-spin' : ''}`} />
              <span>Force Sync All Nodes</span>
            </button>
          </div>

          <form onSubmit={handleAfcAdd} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={afcInput}
              onChange={(e) => setAfcInput(e.target.value)}
              placeholder="Channel link or 120363...@newsletter"
              required
              className="sm:col-span-2 h-11 px-3.5 rounded-xl bg-white/90 border border-[#d6e4f2] text-xs font-bold text-[#141d30]"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={afcName}
                onChange={(e) => setAfcName(e.target.value)}
                placeholder="Label (optional)"
                className="flex-1 h-11 px-3 rounded-xl bg-white/90 border border-[#d6e4f2] text-xs font-bold text-[#141d30]"
              />
              <button
                type="submit"
                disabled={busy}
                className="cta-liquid-btn h-11 px-4 rounded-xl text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {loadingInit ? (
              <p className="text-xs text-[#5c708e]">Loading saved Auto-Follow channels...</p>
            ) : afcChannels.length === 0 ? (
              <p className="text-xs text-[#5c708e]">No Auto-Follow channels saved yet.</p>
            ) : (
              afcChannels.map((ch) => {
                const isActive = ch.enabled !== false;
                const isRowBusy = busyItemJid === ch.jid;
                return (
                  <div
                    key={ch.jid}
                    className={`p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs transition ${
                      isActive ? 'bg-white/80 border-white' : 'bg-slate-100/75 border-slate-200/80 opacity-80'
                    }`}
                  >
                    <div>
                      <p className="font-black text-[#141d30] flex items-center gap-2">
                        <span>{ch.name || 'WhatsApp Channel'}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {isActive ? 'Active' : 'Paused'}
                        </span>
                      </p>
                      <p className="font-mono text-[11px] text-[#5c708e]">{ch.jid}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isRowBusy}
                        onClick={() => handleAfcToggle(ch.jid)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition ${
                          isActive
                            ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800'
                            : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                        }`}
                        title={isActive ? 'Pause Auto-Follow' : 'Activate Auto-Follow'}
                      >
                        <Power className={`w-3 h-3 ${isRowBusy ? 'animate-spin' : ''}`} />
                        {isActive ? 'Active' : 'Deactive'}
                      </button>
                      {ch.link && (
                        <a
                          href={ch.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                          title="Open Channel"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        disabled={isRowBusy}
                        onClick={() => handleAfcDelete(ch.jid)}
                        className="p-2 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 cursor-pointer"
                        title="Delete Channel"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 3. AUTO-REACT (ARC) & INSTANT POST REACT */}
      {subTab === 'react' && (
        <div className="space-y-5">
          {/* Instant Post Reaction */}
          <form onSubmit={handleInstantReact} className="frosted-ios-card rounded-[28px] p-5 sm:p-6 space-y-4">
            <div>
              <h3 className="text-sm font-black text-[#141d30]">Instant Channel Post React (`.chreact`)</h3>
              <p className="text-xs text-[#5c708e]">
                Kisi bhi channel post ki link paste karein (`https://whatsapp.com/channel/0029Vb.../123`) aur custom emojis ke sath sab bots se react karein.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={reactPostUrl}
                onChange={(e) => setReactPostUrl(e.target.value)}
                placeholder="https://whatsapp.com/channel/0029Vb.../123"
                required
                className="sm:col-span-2 h-11 px-3.5 rounded-xl bg-white/90 border border-[#d6e4f2] text-xs font-bold text-[#141d30]"
              />
              <input
                type="text"
                value={reactEmojis}
                onChange={(e) => setReactEmojis(e.target.value)}
                placeholder="❤️ 🔥 👍"
                className="h-11 px-3.5 rounded-xl bg-white/90 border border-[#d6e4f2] text-xs font-bold text-[#141d30]"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="cta-liquid-btn h-10 px-5 rounded-xl text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer"
            >
              <Heart className="w-3.5 h-3.5" />
              <span>React From All Bots</span>
            </button>
          </form>

          {/* Persistent Auto-React Channels */}
          <div className="frosted-ios-card rounded-[28px] p-5 sm:p-6 space-y-4">
            <div>
              <h3 className="text-sm font-black text-[#141d30]">Persistent Auto-React Channels (`.achr`)</h3>
              <p className="text-xs text-[#5c708e]">
                Jab bhi in channels par koi nayi post aayegi, online Main + Mini bots automatic react karenge.
              </p>
            </div>

            <form onSubmit={handleArcAdd} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={arcInput}
                onChange={(e) => setArcInput(e.target.value)}
                placeholder="Channel URL or @newsletter JID"
                required
                className="sm:col-span-2 h-11 px-3.5 rounded-xl bg-white/90 border border-[#d6e4f2] text-xs font-bold text-[#141d30]"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={arcEmojis}
                  onChange={(e) => setArcEmojis(e.target.value)}
                  placeholder="❤️ 🔥 👍"
                  className="flex-1 h-11 px-3 rounded-xl bg-white/90 border border-[#d6e4f2] text-xs font-bold text-[#141d30]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="cta-liquid-btn h-11 px-4 rounded-xl text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add</span>
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {arcChannels.length === 0 ? (
                <p className="text-xs text-[#5c708e]">No Auto-React channels configured.</p>
              ) : (
                arcChannels.map((ch) => {
                  const isRowBusy = busyItemJid === ch.jid;
                  return (
                    <div
                      key={ch.jid}
                      className={`p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs transition ${
                        ch.enabled ? 'bg-white/80 border-white' : 'bg-slate-100/75 border-slate-200/80 opacity-80'
                      }`}
                    >
                      <div>
                        <p className="font-black text-[#141d30]">
                          {ch.name || 'WhatsApp Channel'} · <span className="text-[#226bff]">{(ch.emojis || []).join(' ')}</span>
                        </p>
                        <p className="font-mono text-[11px] text-[#5c708e]">{ch.jid}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => handleArcToggle(ch.jid)}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition ${
                            ch.enabled ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800' : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                          }`}
                        >
                          <Power className={`w-3 h-3 ${isRowBusy ? 'animate-spin' : ''}`} />
                          {ch.enabled ? 'Active' : 'Deactive'}
                        </button>
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => handleArcDelete(ch.jid)}
                          className="p-2 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. POLL VOTE & CHANNEL POST */}
      {subTab === 'poll' && (
        <div className="space-y-5">
          <div className="frosted-ios-card rounded-[28px] p-5 sm:p-6 space-y-4">
            <div>
              <h3 className="text-sm font-black text-[#141d30]">Mass Channel Poll Vote (`.chvote`)</h3>
              <p className="text-xs text-[#5c708e]">
                Channel poll post link daalein, options load karein, aur sab Main + Mini bots se vote cast karein.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={pollPostUrl}
                onChange={(e) => setPollPostUrl(e.target.value)}
                placeholder="https://whatsapp.com/channel/0029Vb.../123"
                className="flex-1 h-11 px-3.5 rounded-xl bg-white/90 border border-[#d6e4f2] text-xs font-bold text-[#141d30]"
              />
              <button
                type="button"
                disabled={busy || !pollPostUrl.trim()}
                onClick={handleFetchPoll}
                className="h-11 px-4 rounded-xl bg-white border border-[#d6e4f2] text-xs font-extrabold text-[#141d30] hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5 text-[#226bff]" />
                <span>Load Poll Options</span>
              </button>
            </div>

            {pollInfo && (
              <div className="p-4 rounded-2xl bg-white/85 border border-[#d6e4f2] space-y-3">
                <p className="text-xs font-black text-[#141d30]">{pollInfo.name}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {pollInfo.options.map((opt) => (
                    <label
                      key={opt}
                      className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer ${
                        selectedPollOpt === opt ? 'border-[#226bff] bg-[#226bff]/10 text-[#141d30]' : 'border-slate-200 bg-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="pollOpt"
                        checked={selectedPollOpt === opt}
                        onChange={() => setSelectedPollOpt(opt)}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={busy || !selectedPollOpt}
                  onClick={handleCastVote}
                  className="cta-liquid-btn h-10 px-5 rounded-xl text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer"
                >
                  <Vote className="w-3.5 h-3.5" />
                  <span>Vote All Bots</span>
                </button>
              </div>
            )}
          </div>

          <form onSubmit={handleChannelPost} className="frosted-ios-card rounded-[28px] p-5 sm:p-6 space-y-4">
            <div>
              <h3 className="text-sm font-black text-[#141d30] flex items-center gap-2">
                <MessageSquarePlus className="w-4 h-4 text-[#226bff]" />
                <span>Post Announcement to Owned/Admin Channel</span>
              </h3>
              <p className="text-xs text-[#5c708e]">
                Cluster par kisi bhi paired number mein jis channel ke Owner/Admin rights hon us par direct website se message post karein.
              </p>
            </div>
            <input
              type="text"
              value={postChannelInput}
              onChange={(e) => setPostChannelInput(e.target.value)}
              placeholder="Channel link or 120363...@newsletter JID"
              required
              className="w-full h-11 px-3.5 rounded-xl bg-white/90 border border-[#d6e4f2] text-xs font-bold text-[#141d30]"
            />
            <textarea
              rows={3}
              value={postText}
              onChange={(e) => setPostText(e.target.value)}
              placeholder="Write channel post / announcement..."
              required
              className="w-full p-3.5 rounded-2xl bg-white/90 border border-[#d6e4f2] text-xs font-semibold text-[#141d30]"
            />
            <button
              type="submit"
              disabled={busy}
              className="cta-liquid-btn h-10 px-5 rounded-xl text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send Post to Channel</span>
            </button>
          </form>
        </div>
      )}

      {/* 5. MASS GROUP JOIN / LEAVE */}
      {subTab === 'group' && (
        <div className="frosted-ios-card rounded-[28px] p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-sm font-black text-[#141d30]">Mass WhatsApp Group Join / Leave (`.gcjoin` / `.gcleave`)</h3>
            <p className="text-xs text-[#5c708e]">
              Group invite link (`https://chat.whatsapp.com/...`) paste karein — cluster nodes staggered safe timing ke sath join ya leave karenge.
            </p>
          </div>
          <input
            type="text"
            value={groupInput}
            onChange={(e) => setGroupInput(e.target.value)}
            placeholder="https://chat.whatsapp.com/..."
            className="w-full h-11 px-4 rounded-xl bg-white/90 border border-[#d6e4f2] text-xs font-bold text-[#141d30]"
          />
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleGroupAction('gcjoin')}
              className="cta-liquid-btn h-10 px-5 rounded-xl text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Mass Join Group</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleGroupAction('gcleave')}
              className="h-10 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <LeaveIcon className="w-3.5 h-3.5" />
              <span>Mass Leave Group</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
