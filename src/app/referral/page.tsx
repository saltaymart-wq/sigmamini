'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { apiUrl } from '@/lib/clientHelpers';
import {
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Gift,
  Link2,
  MousePointerClick,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  Wifi,
  AlertCircle
} from 'lucide-react';
import {
  getClientBrowserFingerprint,
  getOrCreateClientDeviceId,
  persistCachedReferralSession,
  persistClientDeviceId,
  readCachedReferralSession
} from '@/lib/visitorFingerprint';

interface GiveawayConfigDTO {
  roundNumber: number;
  title: string;
  subtitle: string;
  prizeText: string;
  rulesText: string;
  isActive: boolean;
  startsAt: string;
  endsAt: string;
}

interface ParticipantDTO {
  username: string;
  opensCount: number;
  verifiedReferralsCount: number;
  liveConnectedCount: number;
  isBanned: boolean;
  banReason?: string;
  createdAt: string;
}

interface LeaderboardEntry {
  rank: number;
  username: string;
  opensCount: number;
  verifiedReferralsCount: number;
  liveConnectedCount: number;
  createdAt: string;
  isMe?: boolean;
}

interface SummaryDTO {
  totalParticipants: number;
  totalOpens: number;
  totalVerifiedReferrals: number;
  totalLiveConnected: number;
}

function formatTimeRemaining(endsAtIso: string): string {
  const diff = new Date(endsAtIso).getTime() - Date.now();
  if (isNaN(diff) || diff <= 0) return 'Round Ended';
  const totalHours = Math.floor(diff / (60 * 60 * 1000));
  const mins = Math.floor((diff % (60 * 60 * 1000)) / (60 * 1000));
  const secs = Math.floor((diff % (60 * 1000)) / 1000);
  if (totalHours > 48) {
    const days = Math.floor(diff / (24 * 60 * 60 * 1000));
    const hours = Math.floor((diff % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
    return `${days}d ${hours}h ${mins}m left`;
  }
  return `${totalHours.toString().padStart(2, '0')}h ${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s left`;
}

export default function ReferralGiveawayPage() {
  const pathname = usePathname();
  const isGiveawayAlias = pathname === '/giveaway';

  const [deviceId, setDeviceId] = useState('');
  const [browserFp, setBrowserFp] = useState('');
  const [loadingMe, setLoadingMe] = useState(true);
  const [loadingBoard, setLoadingBoard] = useState(true);

  const [participant, setParticipant] = useState<ParticipantDTO | null>(null);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [config, setConfig] = useState<GiveawayConfigDTO>({
    roundNumber: 1,
    title: 'Saqib Bot Official Channel Giveaway',
    subtitle: 'Share your Refferal link — visitors open & pair Saqib WhatsApp Bot and you climb the live leaderboard!',
    prizeText: 'Official WhatsApp Channel + VIP Bot Access',
    rulesText: 'Zero signup required. One username per IP & device. Self-opens and duplicate hits are automatically blocked.',
    isActive: true,
    startsAt: '',
    endsAt: new Date(Date.now() + (3 * 24 + 23) * 60 * 60 * 1000).toISOString()
  });

  const [summary, setSummary] = useState<SummaryDTO>({
    totalParticipants: 0,
    totalOpens: 0,
    totalVerifiedReferrals: 0,
    totalLiveConnected: 0
  });
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Claim flow state
  const [usernameInput, setUsernameInput] = useState('');
  const [checkingAvail, setCheckingAvail] = useState(false);
  const [availState, setAvailState] = useState<{
    checkedFor: string;
    valid: boolean;
    available: boolean;
    error?: string;
  } | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [copiedType, setCopiedType] = useState<'short' | 'pair' | null>(null);
  const [countdownLabel, setCountdownLabel] = useState('Loading timer...');
  const recordedOpenRef = useRef(false);

  const loadIdentityAndConfig = useCallback(async (did: string, bfp: string): Promise<string> => {
    try {
      const qs = new URLSearchParams();
      if (did) qs.set('deviceId', did);
      if (bfp) qs.set('browserFp', bfp);
      const res = await fetch(apiUrl(`/api/referral/me?${qs.toString()}`), { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.success) {
        const resolvedDid = data.deviceId || did;
        if (resolvedDid) {
          persistClientDeviceId(resolvedDid);
          setDeviceId(resolvedDid);
        }
        if (data.config) setConfig(data.config);
        if (data.participant) {
          setParticipant(data.participant);
          persistCachedReferralSession({
            roundNumber: data.config?.roundNumber || 1,
            deviceId: resolvedDid,
            participant: data.participant
          });
        } else {
          setParticipant(null);
          persistCachedReferralSession(null);
        }
        return resolvedDid;
      }
    } catch {
      // Keep cached session if offline/transient hiccup
    } finally {
      setLoadingMe(false);
    }
    return did;
  }, []);

  const loadLeaderboard = useCallback(async (_did: string, _bfp: string, search = '') => {
    setLoadingBoard(true);
    try {
      const qs = new URLSearchParams({ limit: '50' });
      const trimmedSearch = search.trim();
      if (trimmedSearch) qs.set('search', trimmedSearch);
      const res = await fetch(apiUrl(`/api/referral/leaderboard?${qs.toString()}`));
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.config) setConfig(data.config);
        if (data.summary) setSummary(data.summary);
        const rawEntries: LeaderboardEntry[] = Array.isArray(data.entries) ? data.entries : [];
        const myUsername = participant?.username || '';
        const mergedEntries = myUsername
          ? rawEntries.map((entry) => ({
              ...entry,
              isMe: entry.username === myUsername
            }))
          : rawEntries;
        const foundMe = myUsername ? mergedEntries.find((e) => e.username === myUsername) : null;
        setMyRank(foundMe ? foundMe.rank : (data.myRank ?? null));
        setEntries(mergedEntries);
      }
    } catch {
      // Ignore transient refresh failure
    } finally {
      setLoadingBoard(false);
    }
  }, [participant?.username]);

  // Boot device ID + browser fingerprint + instant cached login + live refresh
  useEffect(() => {
    let did = getOrCreateClientDeviceId();
    const bfp = getClientBrowserFingerprint();
    const cached = readCachedReferralSession();
    if (cached && cached.participant) {
      if (!did && cached.deviceId) {
        did = cached.deviceId;
        persistClientDeviceId(did);
      }
      setParticipant(cached.participant);
      setLoadingMe(false);
    } else {
      setLoadingMe(true);
    }
    setDeviceId(did);
    setBrowserFp(bfp);

    (async () => {
      const canonicalDid = await loadIdentityAndConfig(did, bfp);
      await loadLeaderboard(canonicalDid || did, bfp, '');
    })();
  }, [loadIdentityAndConfig, loadLeaderboard]);

  // Capture ?ref= on /referral directly and track open
  useEffect(() => {
    if (typeof window === 'undefined' || !deviceId || recordedOpenRef.current) return;
    const q = new URLSearchParams(window.location.search);
    const ref = (q.get('ref') || q.get('refq') || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (ref.length >= 3 && ref.length <= 24) {
      recordedOpenRef.current = true;
      document.cookie = `sigma_ref=${encodeURIComponent(ref)}; path=/; max-age=604800; SameSite=Lax`;
      try { window.localStorage.setItem('sigma_ref', ref); } catch {}
      fetch(apiUrl('/api/referral/open'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ref,
          deviceId,
          browserFp,
          landingPath: window.location.pathname
        })
      })
        .then(() => loadLeaderboard(deviceId, browserFp, searchQuery))
        .catch(() => {});
    }
  }, [deviceId, browserFp, loadLeaderboard, searchQuery]);

  // Countdown tick
  useEffect(() => {
    setCountdownLabel(formatTimeRemaining(config.endsAt));
    const timer = setInterval(() => {
      setCountdownLabel(formatTimeRemaining(config.endsAt));
    }, 1000);
    return () => clearInterval(timer);
  }, [config.endsAt]);

  // Live 45s polling only while tab is visible (Vercel Edge CDN cached)
  useEffect(() => {
    const poll = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (deviceId) {
        loadLeaderboard(deviceId, browserFp, searchQuery);
      }
    }, 45000);
    return () => clearInterval(poll);
  }, [deviceId, browserFp, searchQuery, loadLeaderboard]);

  // Debounced availability verification as user types username
  useEffect(() => {
    const cleaned = usernameInput.trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9_-]/g, '');
    if (!cleaned || cleaned.length < 3 || participant) {
      setAvailState(null);
      setCheckingAvail(false);
      return;
    }

    setCheckingAvail(true);
    const t = setTimeout(async () => {
      try {
        const qs = new URLSearchParams({ check: cleaned });
        if (deviceId) qs.set('deviceId', deviceId);
        if (browserFp) qs.set('browserFp', browserFp);
        const res = await fetch(apiUrl(`/api/referral/me?${qs.toString()}`), { cache: 'no-store' });
        const data = await res.json();
        if (data?.checkResult) {
          setAvailState({
            checkedFor: cleaned,
            valid: Boolean(data.checkResult.valid),
            available: Boolean(data.checkResult.available),
            error: data.checkResult.error
          });
        }
      } catch {
        setAvailState(null);
      } finally {
        setCheckingAvail(false);
      }
    }, 550);

    return () => clearTimeout(t);
  }, [usernameInput, deviceId, browserFp, participant]);

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimError('');
    const cleaned = usernameInput.trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9_-]/g, '');
    if (cleaned.length < 3) {
      setClaimError('Enter a username between 3 and 20 characters.');
      return;
    }

    setClaiming(true);
    try {
      const res = await fetch(apiUrl('/api/referral/claim'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: cleaned,
          deviceId,
          browserFp
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setClaimError(data.error || 'Could not claim username.');
        return;
      }
      const nextDid = data.deviceId || deviceId;
      if (data.deviceId) {
        persistClientDeviceId(data.deviceId);
        setDeviceId(data.deviceId);
      }
      setParticipant(data.participant);
      persistCachedReferralSession({
        roundNumber: config.roundNumber,
        deviceId: nextDid,
        participant: data.participant
      });
      await loadLeaderboard(nextDid, browserFp, searchQuery);
    } catch {
      setClaimError('Network error while claiming username. Please try again.');
    } finally {
      setClaiming(false);
    }
  };

  const shareShortUrl = useMemo(() => {
    if (!participant) return '';
    return `https://www.botmd.site/r/${participant.username}`;
  }, [participant]);

  const sharePairUrl = useMemo(() => {
    if (!participant) return '';
    return `https://www.botmd.site/?ref=${participant.username}`;
  }, [participant]);

  const copyLink = async (text: string, type: 'short' | 'pair') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2200);
    } catch {
      // Ignore clipboard permission failure
    }
  };

  const whatsappShareUrl = useMemo(() => {
    if (!participant) return '#';
    const msg = `Connect your WhatsApp with Saqib Bot (24/7 Main & Mini Cloud) using my direct link:\n${sharePairUrl}\n\n#SaqibBot #WhatsAppBot`;
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }, [participant, sharePairUrl]);

  const referralSchema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': 'https://www.botmd.site/referral#webpage',
        url: 'https://www.botmd.site/referral',
        name: 'Refferal · Saqib Bot Official Channel Giveaway Leaderboard',
        description:
          'Zero-signup Saqib Bot channel giveaway & Refferal portal. Verify your username, generate your unique link, and track opens, verified pairs, and live connected WhatsApp bots.',
        inLanguage: 'en-US'
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.mrsaqib.me/' },
          { '@type': 'ListItem', position: 2, name: 'Saqib Bot', item: 'https://www.mrsaqib.me/saqib-bot' },
          { '@type': 'ListItem', position: 3, name: 'Refferal Giveaway', item: 'https://www.botmd.site/referral' }
        ]
      }
    ]
  };

  return (
    <div className="min-h-screen bg-[#ecfdf5] text-slate-800 font-sans selection:bg-emerald-200 selection:text-emerald-900 relative overflow-x-hidden antialiased py-4 sm:py-6 px-3 sm:px-6">

      {/* Ambient Glow Background */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
        <div
          className="absolute -top-32 -left-32 w-96 h-96 rounded-full opacity-60 blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(167, 243, 208, 0.75) 0%, transparent 70%)' }}
        />
        <div
          className="absolute top-1/3 -right-32 w-[28rem] h-[28rem] rounded-full opacity-55 blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(186, 230, 253, 0.75) 0%, transparent 70%)' }}
        />
      </div>

      <main className="max-w-5xl mx-auto space-y-5">
        {/* Top Bar */}
        <header className="bg-white/80 backdrop-blur-xl rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-sm border border-emerald-200/70">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md shrink-0">
              <Gift size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-base sm:text-lg font-black tracking-tight text-slate-900">
                  REFFERAL
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  Round #{config.roundNumber} · Zero Signup
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium">
                Saqib Bot Official Giveaway · Instant IP &amp; Device Verification
              </p>
            </div>
          </div>

          <nav aria-label="Primary Navigation" className="flex items-center gap-2 flex-wrap justify-start sm:justify-end w-full sm:w-auto">
            <Link
              href="/"
              className="px-3.5 py-2 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-emerald-600 to-teal-500 hover:opacity-95 shadow-sm inline-flex items-center gap-1.5"
            >
              <Sparkles size={14} />
              WhatsApp Bot
            </Link>
            <Link
              href="/saqib-bot"
              className="px-3 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50"
            >
              About Saqib Bot
            </Link>
            <Link
              href="/"
              className="px-3 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50"
            >
              Home
            </Link>
          </nav>
        </header>

        {/* Giveaway Hero & Prize Banner */}
        <section className="bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 text-white rounded-3xl p-4 sm:p-7 shadow-xl border border-emerald-500/30 relative overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-5">
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10.5px] sm:text-[11px] font-extrabold uppercase tracking-wider">
                <Trophy size={13} />
                <span>Prize: {config.prizeText}</span>
              </div>
              <h1 className="text-xl sm:text-3xl font-black tracking-tight leading-tight">
                {config.title}
              </h1>
              <p className="text-xs sm:text-sm text-emerald-100/85 leading-relaxed">
                {config.subtitle}
              </p>
            </div>

            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-3.5 sm:p-4 border border-white/15 w-full lg:w-auto lg:min-w-[220px] text-center lg:text-right shrink-0">
              <div className="flex items-center justify-center lg:justify-end gap-1.5 text-[11px] font-bold text-emerald-300 uppercase tracking-wider">
                <Clock size={13} />
                <span>{config.isActive ? 'Giveaway Countdown' : 'Status'}</span>
              </div>
              <p className="text-xl sm:text-2xl font-black mt-1 text-white">
                {config.isActive ? countdownLabel : 'Paused'}
              </p>
              <p className="text-[11px] text-emerald-200/75 mt-1">
                Auto-Logged In via Browser ID
              </p>
            </div>
          </div>
        </section>

        {/* Zero-Signup Username Claim OR Active Share Card */}
        <section className="bg-white/85 backdrop-blur-xl rounded-3xl p-4 sm:p-6 shadow-md border border-emerald-200/80">
          {loadingMe ? (
            <div className="py-8 text-center text-sm font-semibold text-slate-500 flex items-center justify-center gap-2">
              <RefreshCw size={16} className="animate-spin text-emerald-600" />
              Checking your Browser ID &amp; profile...
            </div>
          ) : participant ? (
            <div className="space-y-4 sm:space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-emerald-100">
                <div className="flex items-start sm:items-center gap-3">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-emerald-100 text-emerald-700 border border-emerald-300 flex items-center justify-center font-black text-base sm:text-lg shrink-0">
                    #{myRank || '-'}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                      <h2 className="text-lg sm:text-xl font-black text-slate-900 break-all">
                        @{participant.username}
                      </h2>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10.5px] sm:text-[11px] font-extrabold">
                        <ShieldCheck size={12} /> Browser ID Logged In
                      </span>
                      {deviceId && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-mono text-slate-600">
                          ID: {deviceId.slice(0, 8)}…
                        </span>
                      )}
                    </div>
                    <p className="text-[11.5px] sm:text-xs text-slate-500 mt-1">
                      Saved to your Browser ID — har baar wapas aane par aapki details aur live stats khud show hongi.
                    </p>
                  </div>
                </div>

                {participant.isBanned && (
                  <div className="px-3 py-2 rounded-xl bg-rose-100 text-rose-800 border border-rose-300 text-xs font-bold flex items-center gap-1.5">
                    <AlertCircle size={14} />
                    <span>Disqualified: {participant.banReason || 'Removed by admin'}</span>
                  </div>
                )}
              </div>

              {/* Personal Score Row (Mobile-Tuned 3 Cols) */}
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <div className="p-2.5 sm:p-3.5 rounded-2xl bg-sky-50/80 border border-sky-200/70">
                  <p className="text-[9.5px] sm:text-[11px] font-bold text-sky-700 uppercase leading-tight">Link Opens</p>
                  <p className="text-lg sm:text-2xl font-black text-slate-900 mt-0.5">{participant.opensCount}</p>
                </div>
                <div className="p-2.5 sm:p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200/80">
                  <p className="text-[9.5px] sm:text-[11px] font-bold text-emerald-700 uppercase leading-tight">Verified Pairs</p>
                  <p className="text-lg sm:text-2xl font-black text-emerald-700 mt-0.5">{participant.verifiedReferralsCount}</p>
                </div>
                <div className="p-2.5 sm:p-3.5 rounded-2xl bg-teal-50/80 border border-teal-200/80">
                  <p className="text-[9.5px] sm:text-[11px] font-bold text-teal-700 uppercase leading-tight">Live Connected</p>
                  <p className="text-lg sm:text-2xl font-black text-teal-700 mt-0.5 flex items-center gap-1.5">
                    {participant.liveConnectedCount}
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  </p>
                </div>
              </div>

              {/* Shareable Links (Direct Pairing First) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 sm:p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-600 flex-wrap">
                    <span className="flex items-center gap-1.5">
                      <ExternalLink size={14} className="text-emerald-600 shrink-0" />
                      Direct Pairing Site Link
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">Recommended</span>
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="text"
                      readOnly
                      value={sharePairUrl}
                      className="min-w-0 flex-1 px-2.5 sm:px-3 py-2 rounded-xl bg-white border border-slate-200 text-[11px] sm:text-xs font-mono text-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => copyLink(sharePairUrl, 'pair')}
                      className="px-3 sm:px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      {copiedType === 'pair' ? <CheckCircle2 size={14} /> : <Copy size={14} />}
                      {copiedType === 'pair' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <div className="p-3 sm:p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-600 flex-wrap">
                    <span className="flex items-center gap-1.5">
                      <Link2 size={14} className="text-sky-600 shrink-0" />
                      Short Auto-Direct Link
                    </span>
                    <span className="text-[10px] text-slate-500">Auto-opens /bot</span>
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="text"
                      readOnly
                      value={shareShortUrl}
                      className="min-w-0 flex-1 px-2.5 sm:px-3 py-2 rounded-xl bg-white border border-slate-200 text-[11px] sm:text-xs font-mono text-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => copyLink(shareShortUrl, 'short')}
                      className="px-3 sm:px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      {copiedType === 'short' ? <CheckCircle2 size={14} /> : <Copy size={14} />}
                      {copiedType === 'short' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-sm"
                >
                  <Share2 size={15} />
                  Share on WhatsApp
                </a>
                <p className="text-[11px] text-slate-500 font-medium">
                  Anyone opening your link &amp; connecting Saqib Main Bot (49 Nodes) or Mini Bot (74 Nodes) automatically counts here.
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleClaimSubmit} className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 flex items-center gap-2">
                    <Sparkles size={19} className="text-emerald-600" />
                    Generate Your Instant Refferal Link
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    No email or password needed. Type a username — if available, your IP &amp; device locks it right away.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-600 self-start">
                  <ShieldCheck size={13} className="text-emerald-600" /> Anti-Cheat Active
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">@</span>
                  <input
                    type="text"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20))}
                    placeholder="Pick your giveaway username (e.g. ali_king)"
                    minLength={3}
                    maxLength={20}
                    required
                    className="w-full pl-9 pr-4 py-3.5 rounded-2xl bg-slate-50 border border-slate-300 text-sm font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 focus:bg-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={claiming || (availState !== null && (!availState.valid || !availState.available))}
                  className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:opacity-95 text-white text-sm font-black shadow-md disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {claiming ? 'Verifying & Claiming...' : 'Get Refferal Link'}
                </button>
              </div>

              {/* Availability Feedback */}
              <div className="min-h-[22px] flex items-center justify-between gap-3 flex-wrap text-xs">
                <div>
                  {checkingAvail && (
                    <span className="text-slate-500 font-semibold inline-flex items-center gap-1.5">
                      <RefreshCw size={12} className="animate-spin" /> Checking username availability...
                    </span>
                  )}
                  {!checkingAvail && availState && availState.valid && availState.available && (
                    <span className="text-emerald-700 font-bold inline-flex items-center gap-1.5">
                      <CheckCircle2 size={14} /> @{availState.checkedFor} is available! Ready to claim.
                    </span>
                  )}
                  {!checkingAvail && availState && (!availState.valid || !availState.available) && (
                    <span className="text-rose-600 font-bold inline-flex items-center gap-1.5">
                      <AlertCircle size={14} /> {availState.error || `@${availState.checkedFor} is already taken.`}
                    </span>
                  )}
                  {claimError && (
                    <span className="text-rose-600 font-bold inline-flex items-center gap-1.5 ml-2">
                      <AlertCircle size={14} /> {claimError}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-slate-400 font-medium">
                  3-20 chars · Letters, numbers, _ or -
                </span>
              </div>
            </form>
          )}
        </section>

        {/* Global Live Summary Cards */}
        <section aria-label="Giveaway Live Statistics" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <article className="bg-white/85 backdrop-blur-lg rounded-2xl p-4 border border-emerald-200/70 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500">
              <span>Participants</span>
              <Users size={16} className="text-sky-600" />
            </div>
            <p className="text-2xl sm:text-3xl font-black text-slate-900 mt-1.5">{summary.totalParticipants}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Joined Round #{config.roundNumber}</p>
          </article>

          <article className="bg-white/85 backdrop-blur-lg rounded-2xl p-4 border border-emerald-200/70 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500">
              <span>Link Opens</span>
              <MousePointerClick size={16} className="text-amber-600" />
            </div>
            <p className="text-2xl sm:text-3xl font-black text-slate-900 mt-1.5">{summary.totalOpens}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Unique visitors verified</p>
          </article>

          <article className="bg-white/85 backdrop-blur-lg rounded-2xl p-4 border border-emerald-200/70 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500">
              <span>Verified Referrals</span>
              <Trophy size={16} className="text-emerald-600" />
            </div>
            <p className="text-2xl sm:text-3xl font-black text-emerald-700 mt-1.5">{summary.totalVerifiedReferrals}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Paired via referral links</p>
          </article>

          <article className="bg-white/85 backdrop-blur-lg rounded-2xl p-4 border border-emerald-200/70 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500">
              <span>Live Connected</span>
              <Wifi size={16} className="text-teal-600" />
            </div>
            <p className="text-2xl sm:text-3xl font-black text-teal-700 mt-1.5 flex items-center gap-2">
              {summary.totalLiveConnected}
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">Main &amp; Mini online now</p>
          </article>
        </section>

        {/* Live Leaderboard */}
        <section className="bg-white/90 backdrop-blur-xl rounded-3xl p-4 sm:p-6 shadow-md border border-emerald-200/80 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                <Trophy size={18} className="text-amber-500 shrink-0" />
                Live Refferal Leaderboard
              </h2>
              <p className="text-[11.5px] sm:text-xs text-slate-500">
                Ranked by Verified Bot Referrals, Live Connected Bots, then Unique Link Opens.
              </p>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 min-w-0 sm:flex-initial">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSearchQuery(val);
                    loadLeaderboard(deviceId, browserFp, val);
                  }}
                  placeholder="Find username..."
                  className="pl-8 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-500 w-full sm:w-56"
                />
              </div>
              <button
                type="button"
                onClick={() => loadLeaderboard(deviceId, browserFp, searchQuery)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer shrink-0"
                title="Refresh leaderboard"
              >
                <RefreshCw size={15} className={loadingBoard ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>

          {/* Mobile Responsive Leaderboard Cards */}
          <div className="grid grid-cols-1 gap-2.5 md:hidden">
            {entries.length === 0 ? (
              <div className="py-8 text-center text-slate-500 text-xs">
                {loadingBoard ? 'Loading leaderboard...' : 'No participants yet — claim the #1 spot above!'}
              </div>
            ) : (
              entries.map((row) => (
                <div
                  key={row.username}
                  className={`rounded-2xl border p-3.5 space-y-2.5 ${
                    row.isMe
                      ? 'bg-emerald-50/90 border-emerald-300 shadow-xs'
                      : 'bg-slate-50/60 border-slate-200/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-lg text-xs font-black shrink-0 ${
                          row.rank === 1
                            ? 'bg-amber-100 text-amber-800'
                            : row.rank === 2
                              ? 'bg-slate-200 text-slate-800'
                              : row.rank === 3
                                ? 'bg-orange-100 text-orange-800'
                                : 'bg-white border border-slate-200 text-slate-600'
                        }`}
                      >
                        #{row.rank}
                      </span>
                      <span className="font-extrabold text-sm text-slate-900 truncate">
                        @{row.username}
                      </span>
                    </div>
                    {row.isMe && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-600 text-white shrink-0">
                        YOU
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-white border border-slate-200/70 py-1.5 px-2">
                      <p className="text-[9.5px] font-bold text-slate-400 uppercase">Opens</p>
                      <p className="text-xs font-extrabold text-slate-800">{row.opensCount}</p>
                    </div>
                    <div className="rounded-xl bg-white border border-emerald-200/70 py-1.5 px-2">
                      <p className="text-[9.5px] font-bold text-emerald-700 uppercase">Verified</p>
                      <p className="text-xs font-black text-emerald-700">{row.verifiedReferralsCount}</p>
                    </div>
                    <div className="rounded-xl bg-white border border-teal-200/70 py-1.5 px-2">
                      <p className="text-[9.5px] font-bold text-teal-700 uppercase">Live</p>
                      <p className="text-xs font-black text-teal-700 inline-flex items-center gap-1">
                        <span className={`w-1.5 h-1.5 rounded-full ${row.liveConnectedCount > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
                        {row.liveConnectedCount}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Full Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-3">Rank</th>
                  <th className="py-3 px-3">Participant</th>
                  <th className="py-3 px-3 text-right">Unique Opens</th>
                  <th className="py-3 px-3 text-right">Verified Referrals</th>
                  <th className="py-3 px-3 text-right">Live Connected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500 text-xs">
                      {loadingBoard ? 'Loading leaderboard...' : 'No participants yet — claim the #1 spot above!'}
                    </td>
                  </tr>
                ) : (
                  entries.map((row) => (
                    <tr
                      key={row.username}
                      className={row.isMe ? 'bg-emerald-50/90 font-bold' : 'hover:bg-slate-50/80'}
                    >
                      <td className="py-3 px-3 font-black">
                        {row.rank === 1 ? (
                          <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 text-xs">#1</span>
                        ) : row.rank === 2 ? (
                          <span className="px-2 py-0.5 rounded-lg bg-slate-200 text-slate-800 text-xs">#2</span>
                        ) : row.rank === 3 ? (
                          <span className="px-2 py-0.5 rounded-lg bg-orange-100 text-orange-800 text-xs">#3</span>
                        ) : (
                          <span className="text-slate-500">#{row.rank}</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-slate-900">@{row.username}</span>
                          {row.isMe && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-600 text-white">
                              YOU
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-slate-700">{row.opensCount}</td>
                      <td className="py-3 px-3 text-right font-black text-emerald-700">
                        {row.verifiedReferralsCount}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-50 text-teal-800 border border-teal-200">
                          <span className={`w-1.5 h-1.5 rounded-full ${row.liveConnectedCount > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
                          {row.liveConnectedCount}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
            <strong>Anti-Cheat Rules:</strong> {config.rulesText}
          </p>
        </section>

        <footer className="pt-1 pb-4 text-center text-xs text-slate-500">
          Powered by{' '}
          <Link href="/saqib-bot" className="font-bold text-emerald-700 hover:underline">
            Saqib Bot (MR SAQIB MD)
          </Link>{' '}
          ·{' '}
          <Link href="/" className="font-semibold text-slate-700 hover:underline">
            WhatsApp Pairing Portal
          </Link>
        </footer>
      </main>
    </div>
  );
}
