'use client';

import { useState, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  getClientBrowserFingerprint,
  getOrCreateClientDeviceId
} from '../lib/visitorFingerprint';
import { MINI_CLUSTER_CONFIG, MiniClusterNode } from '../lib/miniClusterNodes';
import { apiUrl } from '../lib/clientHelpers';

const AVATAR_IMAGE = '/avatar.png';
const AVATAR_FALLBACK = 'https://ik.imagekit.io/19imy4f1u/lite_1775822697436_IXJPba-z2.png';
const PREVIEW_IMAGE = 'https://www.botmd.site/saqib-md-preview.jpg';

interface ClusterNode {
  id: string;
  name: string;
  short: string;
  url: string;
  type: 'Heroku' | 'Railway';
  online: boolean;
  active: number;
  maxSessions?: number;
  mem?: number;
  ping: number | null;
}

const CLUSTER_CONFIG: Record<string, ClusterNode> = {
  s1: { id: 's1', name: 'Node 1 (Heroku-1)', short: 'Heroku-1', url: 'https://saqib-server-1-076e22a3c590.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s2: { id: 's2', name: 'Node 2 (Heroku-2)', short: 'Heroku-2', url: 'https://saqib-server-2-ba7c1c44b953.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s3: { id: 's3', name: 'Node 3 (Heroku-3)', short: 'Heroku-3', url: 'https://saqib-server-3-6be94add51c8.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s4: { id: 's4', name: 'Node 4 (Heroku-4)', short: 'Heroku-4', url: 'https://saqib-server-4-2069ebd9efe7.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s5: { id: 's5', name: 'Node 5 (Heroku-5)', short: 'Heroku-5', url: 'https://saqib-server-5-74e64d27b738.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s6: { id: 's6', name: 'Node 6 (Heroku-6)', short: 'Heroku-6', url: 'https://saqib-server-6-c681c6cf3155.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s7: { id: 's7', name: 'Node 7 (Heroku-7)', short: 'Heroku-7', url: 'https://saqib-server-7-38c5c030e868.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s8: { id: 's8', name: 'Node 8 (Heroku-8)', short: 'Heroku-8', url: 'https://saqib-server-8-67021ca4cc3b.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s9: { id: 's9', name: 'Node 9 (Heroku-9)', short: 'Heroku-9', url: 'https://saqib-server-9-a1e3c4804035.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s10: { id: 's10', name: 'Node 10 (Heroku-10)', short: 'Heroku-10', url: 'https://saqib-server-10-ebeae0491828.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s11: { id: 's11', name: 'Node 11 (Heroku-11)', short: 'Heroku-11', url: 'https://saqib-server-11-428da77dc774.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s12: { id: 's12', name: 'Node 12 (Heroku-12)', short: 'Heroku-12', url: 'https://saqib-server-12-00303297f90d.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s13: { id: 's13', name: 'Node 13 (Heroku-13)', short: 'Heroku-13', url: 'https://saqib-server-13-0798ba283923.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s14: { id: 's14', name: 'Node 14 (Heroku-14)', short: 'Heroku-14', url: 'https://saqib-server-14-7a2aafbd1fcd.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s15: { id: 's15', name: 'Node 15 (Heroku-15)', short: 'Heroku-15', url: 'https://saqib-server-15-85234f0d0793.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s16: { id: 's16', name: 'Node 16 (Heroku-16)', short: 'Heroku-16', url: 'https://saqib-server-16-5beb914bb143.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s17: { id: 's17', name: 'Node 17 (Heroku-17)', short: 'Heroku-17', url: 'https://saqib-server-17-be31946231ec.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s18: { id: 's18', name: 'Node 18 (Heroku-18)', short: 'Heroku-18', url: 'https://saqib-server-18-5c8f32ef102e.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s19: { id: 's19', name: 'Node 19 (Heroku-19)', short: 'Heroku-19', url: 'https://saqib-server-19-18e32993a928.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s20: { id: 's20', name: 'Node 20 (Heroku-20)', short: 'Heroku-20', url: 'https://saqib-server-20-51a4d128fadb.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s21: { id: 's21', name: 'Node 21 (Heroku-21)', short: 'Heroku-21', url: 'https://saqib-server-21-72dc25f40eb6.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s22: { id: 's22', name: 'Node 22 (Heroku-22)', short: 'Heroku-22', url: 'https://saqib-server-22-af007a70efd4.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s23: { id: 's23', name: 'Node 23 (Heroku-23)', short: 'Heroku-23', url: 'https://saqib-server-23-e5a47f8c76a4.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s24: { id: 's24', name: 'Node 24 (Heroku-24)', short: 'Heroku-24', url: 'https://saqib-server-24-d0648e0e711e.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s25: { id: 's25', name: 'Node 25 (Heroku-25)', short: 'Heroku-25', url: 'https://saqib-server-25-994b525913ea.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s26: { id: 's26', name: 'Node 26 (Heroku-26)', short: 'Heroku-26', url: 'https://saqib-server-26-0298d6fb9d92.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s27: { id: 's27', name: 'Node 27 (Heroku-27)', short: 'Heroku-27', url: 'https://saqib-server-27-acde16db7ea6.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s28: { id: 's28', name: 'Node 28 (Heroku-28)', short: 'Heroku-28', url: 'https://saqib-server-28-08d52bcc6b53.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s29: { id: 's29', name: 'Node 29 (Heroku-29)', short: 'Heroku-29', url: 'https://saqib-server-29-bdbe918ba16c.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s30: { id: 's30', name: 'Node 30 (Heroku-30)', short: 'Heroku-30', url: 'https://saqib-server-30-a8d16a8c7046.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s31: { id: 's31', name: 'Node 31 (Heroku-31)', short: 'Heroku-31', url: 'https://saqib-server-31-2cfc069343be.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s32: { id: 's32', name: 'Node 32 (Heroku-32)', short: 'Heroku-32', url: 'https://saqib-server-32-5ec4794e40eb.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s33: { id: 's33', name: 'Node 33 (Heroku-33)', short: 'Heroku-33', url: 'https://saqib-server-33-705630411009.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s34: { id: 's34', name: 'Node 34 (Heroku-34)', short: 'Heroku-34', url: 'https://saqib-server-34-d80ebb0df762.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s35: { id: 's35', name: 'Node 35 (Heroku-35)', short: 'Heroku-35', url: 'https://saqib-server-35-9e299fe54c66.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s36: { id: 's36', name: 'Node 36 (Heroku-36)', short: 'Heroku-36', url: 'https://saqib-server-36-d215b4ed2a16.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s37: { id: 's37', name: 'Node 37 (Heroku-37)', short: 'Heroku-37', url: 'https://saqib-server-37-42a417780c52.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s38: { id: 's38', name: 'Node 38 (Heroku-38)', short: 'Heroku-38', url: 'https://saqib-server-38-882405e78b53.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s39: { id: 's39', name: 'Node 39 (Heroku-39)', short: 'Heroku-39', url: 'https://saqib-server-39-4b0cf85b22d2.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s40: { id: 's40', name: 'Node 40 (Heroku-40)', short: 'Heroku-40', url: 'https://saqib-server-40-806a3c0f04c7.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s41: { id: 's41', name: 'Node 41 (Heroku-41)', short: 'Heroku-41', url: 'https://saqib-server-41-86cceb9f1960.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s42: { id: 's42', name: 'Node 42 (Heroku-42)', short: 'Heroku-42', url: 'https://saqib-server-42-ceb48199e846.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s43: { id: 's43', name: 'Node 43 (Heroku-43)', short: 'Heroku-43', url: 'https://saqib-server-43-03a75158d50f.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s44: { id: 's44', name: 'Node 44 (Heroku-44)', short: 'Heroku-44', url: 'https://saqib-server-44-247c9808fbc9.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s45: { id: 's45', name: 'Node 45 (Heroku-45)', short: 'Heroku-45', url: 'https://saqib-server-45-f089a8f09ab6.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s46: { id: 's46', name: 'Node 46 (Heroku-46)', short: 'Heroku-46', url: 'https://saqib-server-46-4c9193e68434.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s47: { id: 's47', name: 'Node 47 (Heroku-47)', short: 'Heroku-47', url: 'https://saqib-server-47-956e07b4de89.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s48: { id: 's48', name: 'Node 48 (Heroku-48)', short: 'Heroku-48', url: 'https://saqib-server-48-626e8043ca8c.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s49: { id: 's49', name: 'Node 49 (Heroku-49)', short: 'Heroku-49', url: 'https://saqib-server-49-e6e4cc9b4cb4.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s50: { id: 's50', name: 'Node 50 (Heroku-50)', short: 'Heroku-50', url: 'https://saqib-server-50-5bf3a7f03ccb.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s51: { id: 's51', name: 'Node 51 (Heroku-51)', short: 'Heroku-51', url: 'https://saqib-server-51-09303cac3611.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s52: { id: 's52', name: 'Node 52 (Heroku-52)', short: 'Heroku-52', url: 'https://saqib-server-52-275b2e44dc85.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s53: { id: 's53', name: 'Node 53 (Heroku-53)', short: 'Heroku-53', url: 'https://saqib-server-53-76f8d930663f.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s54: { id: 's54', name: 'Node 54 (Heroku-54)', short: 'Heroku-54', url: 'https://saqib-server-54-74039a639101.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s55: { id: 's55', name: 'Node 55 (Heroku-55)', short: 'Heroku-55', url: 'https://saqib-server-55-68474404513f.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s56: { id: 's56', name: 'Node 56 (Heroku-56)', short: 'Heroku-56', url: 'https://saqib-server-56-1ab55b46be9a.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s57: { id: 's57', name: 'Node 57 (Heroku-57)', short: 'Heroku-57', url: 'https://saqib-server-57-cdfe52234d8c.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s58: { id: 's58', name: 'Node 58 (Heroku-58)', short: 'Heroku-58', url: 'https://saqib-server-58-4be4ad3cb792.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s59: { id: 's59', name: 'Node 59 (Heroku-59)', short: 'Heroku-59', url: 'https://saqib-server-59-0154eb21c88c.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  s60: { id: 's60', name: 'Node 60 (Heroku-60)', short: 'Heroku-60', url: 'https://saqib-server-60-f67d0cffce0b.herokuapp.com', type: 'Heroku', online: true, active: 0, ping: null },
  railway: { id: 'railway', name: 'Railway (Hub)', short: 'Railway', url: 'https://web-production-08da5300.up.railway.app', type: 'Railway', online: true, active: 0, ping: null }
};

interface CommandItem {
  cmd: string;
  desc: string;
  cat: 'music' | 'ai' | 'group' | 'fun' | 'all';
}

const COMMAND_LIST: CommandItem[] = [
  { cmd: '.play Believer', desc: 'MP3 Song Download', cat: 'music' },
  { cmd: '.ytmp4 funny video', desc: 'HD Video Download', cat: 'music' },
  { cmd: '.tt https://vt.tiktok.com/...', desc: 'TikTok No Watermark', cat: 'music' },
  { cmd: '.ai What is artificial intelligence?', desc: 'Free Smart AI Chat', cat: 'ai' },
  { cmd: '.morning', desc: 'Morning Wishes', cat: 'fun' },
  { cmd: '.goodnight', desc: 'Bedtime Card', cat: 'fun' },
  { cmd: '.thanks', desc: 'Gratitude Reply', cat: 'fun' },
  { cmd: '.tagall', desc: 'Mention All Members', cat: 'group' },
  { cmd: '.hidetag Urgent Announcement', desc: 'Hidden Broadcast Tag', cat: 'group' },
  { cmd: '.antilink on', desc: 'Auto Delete Links', cat: 'group' },
  { cmd: '.weather Lahore', desc: 'Weather Forecast', cat: 'ai' },
  { cmd: '.menu', desc: 'All 700+ Commands', cat: 'all' }
];

export default function PairPage() {
  const pathname = usePathname();
  const isAliasBotRoute = pathname !== '/' && pathname !== '/bot';
  const [botEngine, setBotEngine] = useState<'main' | 'mini'>('main');
  const [activeRef, setActiveRef] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'code' | 'qr'>('code');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [customCode, setCustomCode] = useState('SAQ1BXMD');
  const [showCustomCode, setShowCustomCode] = useState(false);

  const [loading, setLoading] = useState(false);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [rawCode, setRawCode] = useState<string | null>(null);
  const [pairedNumber, setPairedNumber] = useState<string | null>(null);
  const [pairedEngine, setPairedEngine] = useState<'main' | 'mini'>('main');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [countdown, setCountdown] = useState<number>(120);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [referralSynced, setReferralSynced] = useState<boolean>(false);
  const [manualVerifying, setManualVerifying] = useState<boolean>(false);
  const [manualVerifyMsg, setManualVerifyMsg] = useState<string | null>(null);
  const syncedPairKeyRef = useRef<string>('');
  const pairTokenRef = useRef<string>('');
  const lastResumeVerifyAtRef = useRef<number>(0);

  // QR state
  const [qrLoading, setQrLoading] = useState(false);
  const [qrImage, setQrImage] = useState<string | null>(null);

  // Multi-Node Cluster State (Main Bot 61 Nodes + Mini Bot 20 Nodes)
  const [cluster, setCluster] = useState<Record<string, ClusterNode>>(CLUSTER_CONFIG);
  const [selectedServerMode, setSelectedServerMode] = useState<string>('auto');
  const [showServersGrid, setShowServersGrid] = useState<boolean>(false);
  const [miniCluster, setMiniCluster] = useState<Record<string, MiniClusterNode>>(MINI_CLUSTER_CONFIG);
  const [selectedMiniServerMode, setSelectedMiniServerMode] = useState<string>('auto');
  const [showMiniServersGrid, setShowMiniServersGrid] = useState<boolean>(false);
  const [activeClusterView, setActiveClusterView] = useState<'main' | 'mini'>('main');
  const autoCounterRef = useRef<number>(0);

  // Telemetry & Device State
  const [batteryLevel, setBatteryLevel] = useState<string>('--%');
  const [batteryCharging, setBatteryCharging] = useState<string>('Detecting');
  const [batteryStatusText, setBatteryStatusText] = useState<string>('Battery');
  const [batteryOffset, setBatteryOffset] = useState<number>(40);

  const [publicIp, setPublicIp] = useState<string>('Fetching IP...');
  const [ipLocation, setIpLocation] = useState<string>('Detecting Location...');
  const [pingMs, setPingMs] = useState<number>(18);
  const [pingOffset, setPingOffset] = useState<number>(30);

  const [deviceOs, setDeviceOs] = useState<string>('Detecting...');
  const [deviceBrowser, setDeviceBrowser] = useState<string>('Browser');
  const [deviceOsIcon, setDeviceOsIcon] = useState<string>('fa-solid fa-laptop text-indigo-700');
  const [screenRes, setScreenRes] = useState<string>('-- × --');
  const [cpuCores, setCpuCores] = useState<string>('8 Cores');
  const [deviceRam, setDeviceRam] = useState<string>('8 GB RAM');

  // Command Filter
  const [commandFilter, setCommandFilter] = useState<'all' | 'music' | 'ai' | 'group' | 'fun'>('all');
  const [copiedToast, setCopiedToast] = useState<string | null>(null);

  // Terminal Logs
  const [terminalLogs, setTerminalLogs] = useState<Array<{ id: number; time: string; text: string; type: 'info' | 'success' | 'error' }>>([
    { id: 1, time: '11:45:00', text: '⚡ MR SAQIB MD Dashboard Initialized.', type: 'success' },
    { id: 2, time: '11:45:01', text: 'Enter your phone number above to get pairing code.', type: 'info' }
  ]);

  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);
  const countdownTimerRef = useRef<NodeJS.Timeout | null>(null);
  const activeNodeRef = useRef<string | null>(null);
  const activeMiniNodeRef = useRef<string | null>(null);
  const terminalBoxRef = useRef<HTMLDivElement | null>(null);

  const addLog = (text: string, type: 'info' | 'success' | 'error' = 'info') => {
    const time = new Date().toLocaleTimeString();
    setTerminalLogs((prev) => [...prev.slice(-30), { id: Date.now() + Math.random(), time, text, type }]);
  };

  useEffect(() => {
    if (terminalBoxRef.current) {
      const savedScrollY = typeof window !== 'undefined' ? window.scrollY : 0;
      terminalBoxRef.current.scrollTop = terminalBoxRef.current.scrollHeight;
      if (typeof window !== 'undefined' && window.scrollY !== savedScrollY) {
        window.scrollTo({ top: savedScrollY, behavior: 'instant' });
      }
    }
  }, [terminalLogs]);

  // Clean timers on unmount
  useEffect(() => {
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    };
  }, []);

  // Capture and persist ?ref= / ?refq= referral attribution across page reloads
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const q = new URLSearchParams(window.location.search);
    const fromUrl = q.get('refq') || q.get('ref') || (window.location.search.match(/[?&]refq?\??=([a-zA-Z0-9_-]{3,24})/i)?.[1] ?? '');
    const fromCookie = document.cookie.match(/(?:^|;\s*)sigma_ref=([^;]+)/)?.[1] || '';
    const fromStorage = (() => {
      try { return window.localStorage.getItem('sigma_ref') || ''; } catch { return ''; }
    })();
    const resolved = (fromUrl || decodeURIComponent(fromCookie) || fromStorage)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '');
    if (resolved.length >= 3 && resolved.length <= 24) {
      setActiveRef(resolved);
      document.cookie = `sigma_ref=${encodeURIComponent(resolved)}; path=/; max-age=604800; SameSite=Lax`;
      try { window.localStorage.setItem('sigma_ref', resolved); } catch {}
      const deviceId = getOrCreateClientDeviceId();
      const browserFp = getClientBrowserFingerprint();
      fetch(apiUrl('/api/referral/open'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ref: resolved,
          deviceId,
          browserFp,
          landingPath: fromUrl ? window.location.pathname : '/bot'
        })
      }).catch(() => {});

      // Auto-verify any pending/recent paired number stored in this browser (zero manual click needed)
      try {
        const rawPending = window.localStorage.getItem('saqib_pending_pair');
        if (rawPending) {
          const parsed = JSON.parse(rawPending);
          const pendingPhone = String(parsed?.phone || '').replace(/[^0-9]/g, '');
          const pendingEngine: 'main' | 'mini' = parsed?.engine === 'mini' ? 'mini' : 'main';
          const pendingTs = Number(parsed?.ts || 0);
          if (pendingPhone.length >= 10 && Date.now() - pendingTs < 24 * 60 * 60 * 1000) {
            fetch(apiUrl('/api/referral/verify-pair'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                phone: pendingPhone,
                refCode: resolved,
                botType: pendingEngine,
                pairToken: typeof parsed?.pairToken === 'string' ? parsed.pairToken : '',
                deviceId: getOrCreateClientDeviceId(),
                browserFp: getClientBrowserFingerprint()
              })
            })
              .then((r) => r.json().catch(() => null))
              .then((d) => {
                if (d?.verified) {
                  setReferralSynced(true);
                  setIsConnected(true);
                  setPairedNumber(pendingPhone);
                  try { window.localStorage.removeItem('saqib_pending_pair'); } catch {}
                }
              })
              .catch(() => {});
          } else {
            window.localStorage.removeItem('saqib_pending_pair');
          }
        }
      } catch {}
    }
  }, []);

  // Countdown timer
  useEffect(() => {
    if (pairingCode && countdown > 0 && !isConnected) {
      countdownTimerRef.current = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => {
        if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      };
    }
  }, [pairingCode, countdown, isConnected]);

  const capturePrePairSnapshot = async (
    phone: string,
    engine: 'main' | 'mini',
    refCode: string,
    nodeUrl: string
  ) => {
    if (!refCode || refCode.length < 3 || !nodeUrl) return;
    try {
      const res = await fetch(apiUrl('/api/referral/start-pair'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone,
          refCode,
          botType: engine,
          nodeUrl,
          deviceId: getOrCreateClientDeviceId(),
          browserFp: getClientBrowserFingerprint()
        })
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.pairToken) {
        pairTokenRef.current = String(data.pairToken);
        try {
          window.localStorage.setItem(
            'saqib_pending_pair',
            JSON.stringify({ phone, engine, ref: refCode, pairToken: data.pairToken, ts: Date.now() })
          );
        } catch {}
      }
    } catch {}
  };

  const verifyConnectedReferral = async (
    phone: string,
    engine: 'main' | 'mini',
    nodeUrl?: string,
    forceRetry = false,
    scanAll = true
  ): Promise<{ verified: boolean; reason?: string; referrer?: string }> => {
    let cleanPhone = String(phone || '').replace(/[^0-9]/g, '');
    if (cleanPhone.startsWith('03') && cleanPhone.length === 11) {
      cleanPhone = '92' + cleanPhone.slice(1);
    } else if (cleanPhone.startsWith('3') && cleanPhone.length === 10) {
      cleanPhone = '92' + cleanPhone;
    }
    if (!cleanPhone || cleanPhone.length < 10) return { verified: false, reason: 'invalid_phone' };
    const storedRef = (() => {
      if (activeRef) return activeRef;
      if (typeof window === 'undefined') return '';
      const q = new URLSearchParams(window.location.search);
      const u = q.get('refq') || q.get('ref') || (window.location.search.match(/[?&]refq?\??=([a-zA-Z0-9_-]{3,24})/i)?.[1] ?? '');
      const c = document.cookie.match(/(?:^|;\s*)sigma_ref=([^;]+)/)?.[1] || '';
      let ls = '';
      try { ls = window.localStorage.getItem('sigma_ref') || ''; } catch {}
      return (u || decodeURIComponent(c) || ls).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    })();
    if (!storedRef || storedRef.length < 3 || storedRef.length > 24) {
      return { verified: false, reason: 'no_referral_attached' };
    }

    const dedupKey = `${engine}:${cleanPhone}:${storedRef}`;
    if (!forceRetry && syncedPairKeyRef.current === dedupKey) {
      return { verified: true, referrer: storedRef };
    }
    syncedPairKeyRef.current = dedupKey;

    try {
      const deviceId = getOrCreateClientDeviceId();
      const browserFp = getClientBrowserFingerprint();
      const res = await fetch(apiUrl('/api/referral/verify-pair'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          refCode: storedRef,
          botType: engine,
          nodeUrl: nodeUrl || '',
          pairToken: pairTokenRef.current || '',
          scanAll,
          deviceId,
          browserFp
        })
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.verified) {
        setReferralSynced(true);
        try { window.localStorage.removeItem('saqib_pending_pair'); } catch {}
        addLog(`🏆 Giveaway Referral Verified for @${data.referrer || storedRef}!`, 'success');
        return { verified: true, referrer: data.referrer || storedRef, reason: data.reason };
      }
      syncedPairKeyRef.current = '';
      if (data?.reason && data.reason !== 'not_connected_on_cluster') {
        addLog(`ℹ️ Referral verify status: ${data.reason}`, 'info');
      }
      return { verified: false, reason: data?.reason || 'not_connected_on_cluster' };
    } catch {
      syncedPairKeyRef.current = '';
      return { verified: false, reason: 'network_error' };
    }
  };

  // Status Polling (Direct Browser -> Heroku for BOTH Main Bot & Mini Bot; serverless proxy + auto-verify as fallback)
  useEffect(() => {
    if (pairingCode && pairedNumber && !isConnected && countdown > 0) {
      let tickCount = 0;
      pollTimerRef.current = setInterval(async () => {
        tickCount++;
        try {
          let res: Response | null = null;
          let polledNodeUrl = '';
          if (pairedEngine === 'mini') {
            const targetMiniNode = activeMiniNodeRef.current || MINI_CLUSTER_CONFIG.m1.url;
            polledNodeUrl = targetMiniNode;
            const directUrl = `${targetMiniNode}/api/pair/status?number=${encodeURIComponent(pairedNumber)}`;
            res = await fetch(directUrl, { signal: AbortSignal.timeout(4000) }).catch(() => null);
            if (!res || !res.ok) {
              const miniNodeQ = activeMiniNodeRef.current ? `&node=${encodeURIComponent(activeMiniNodeRef.current)}` : '';
              res = await fetch(apiUrl(`/api/mini-pair?action=status&number=${encodeURIComponent(pairedNumber)}${miniNodeQ}`), {
                signal: AbortSignal.timeout(5500)
              }).catch(() => null);
            }
          } else {
            const targetNode = activeNodeRef.current || cluster.s1.url;
            polledNodeUrl = targetNode;
            const directUrl = `${targetNode}/api/pair/status?number=${encodeURIComponent(pairedNumber)}`;
            res = await fetch(directUrl, { signal: AbortSignal.timeout(4000) }).catch(() => null);
            if (!res || !res.ok) {
              res = await fetch(apiUrl(`/api/bot-pair?action=status&number=${encodeURIComponent(pairedNumber)}&node=${encodeURIComponent(targetNode)}`));
            }
          }
          if (res && res.ok) {
            const data = await res.json();
            if (data.connected || data.isConnected) {
              setIsConnected(true);
              const label = pairedEngine === 'mini' ? 'SIGMA MD Mini Bot' : 'MR SAQIB MD';
              addLog(`🎉 Connected! ${label} is online for +${pairedNumber}!`, 'success');
              await verifyConnectedReferral(pairedNumber, pairedEngine, String(data.clusterNode || polledNodeUrl), true, false);
              if (pollTimerRef.current) clearInterval(pollTimerRef.current);
              return;
            }
          }

          // Fallback server check every ~27s (tickCount % 6 === 0) using known node / DB pre-check (low Vercel CPU)
          if (tickCount % 6 === 0) {
            const vr = await verifyConnectedReferral(
              pairedNumber,
              pairedEngine,
              polledNodeUrl,
              true,
              false
            );
            if (vr.verified) {
              setIsConnected(true);
              const label = pairedEngine === 'mini' ? 'SIGMA MD Mini Bot' : 'MR SAQIB MD';
              addLog(`🎉 Connected! ${label} is online for +${pairedNumber}!`, 'success');
              if (pollTimerRef.current) clearInterval(pollTimerRef.current);
            }
          }
        } catch (_) {}
      }, 4500);

      return () => {
        if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      };
    }
  }, [pairingCode, pairedNumber, pairedEngine, isConnected, countdown, cluster]);

  // Mobile background-resume recovery: browsers pause setInterval while user opens WhatsApp.
  // Immediately verify live cluster status (throttled to once per 12s) when user switches back to this tab.
  useEffect(() => {
    if (!pairedNumber || referralSynced) return;
    const triggerResumeVerify = async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastResumeVerifyAtRef.current < 12000) return;
      lastResumeVerifyAtRef.current = now;
      const targetNode =
        pairedEngine === 'mini'
          ? activeMiniNodeRef.current || MINI_CLUSTER_CONFIG.m1.url
          : activeNodeRef.current || cluster.s1.url;
      const vr = await verifyConnectedReferral(pairedNumber, pairedEngine, targetNode, true, false);
      if (vr.verified) {
        setIsConnected(true);
        setManualVerifyMsg(`✅ +1 Referral Counted for @${vr.referrer || activeRef}!`);
      }
    };
    window.addEventListener('focus', triggerResumeVerify);
    document.addEventListener('visibilitychange', triggerResumeVerify);
    return () => {
      window.removeEventListener('focus', triggerResumeVerify);
      document.removeEventListener('visibilitychange', triggerResumeVerify);
    };
  }, [pairedNumber, pairedEngine, referralSynced, activeRef, cluster]);

  const handleManualVerify = async () => {
    if (!pairedNumber || manualVerifying) return;
    setManualVerifying(true);
    setManualVerifyMsg(null);
    try {
      const targetNode =
        pairedEngine === 'mini'
          ? activeMiniNodeRef.current || MINI_CLUSTER_CONFIG.m1.url
          : activeNodeRef.current || cluster.s1.url;
      const vr = await verifyConnectedReferral(pairedNumber, pairedEngine, targetNode, true, true);
      if (vr.verified) {
        setIsConnected(true);
        setManualVerifyMsg(`✅ Verified! +1 Referral counted for @${vr.referrer || activeRef || 'referrer'}.`);
      } else if (vr.reason === 'no_referral_attached') {
        setManualVerifyMsg('ℹ️ Bot linked! No active referral username was attached to this browser session.');
      } else if (vr.reason === 'self_referral_blocked') {
        setManualVerifyMsg('⚠️ Self-referral blocked (same device/IP as link owner).');
      } else if (vr.reason === 'not_connected_on_cluster') {
        setManualVerifyMsg('⏳ Still waiting for WhatsApp link confirmation — make sure code is entered in WhatsApp Linked Devices, then tap again.');
      } else {
        setManualVerifyMsg(`ℹ️ Status: ${vr.reason || 'pending'}`);
      }
    } finally {
      setManualVerifying(false);
    }
  };

  // Ping Health & Latency for all 49 Cluster Nodes
  useEffect(() => {
    async function pingCluster() {
      const keys = Object.keys(cluster);
      const updated = { ...cluster };

      await Promise.allSettled(
        keys.map(async (k) => {
          const node = { ...updated[k] };
          const t0 = performance.now();
          try {
            const res = await fetch(`${node.url}/health`, { signal: AbortSignal.timeout(5000) });
            const lat = Math.round(performance.now() - t0);
            if (res.ok) {
              const data = await res.json();
              node.online = true;
              node.ping = lat;
              node.active = typeof data.activeSessions === 'number' ? data.activeSessions : (data.pairedSessions || 0);
              node.maxSessions = typeof data.maxSessions === 'number' ? data.maxSessions : 10;
              node.mem = typeof data.memoryUsageMb === 'number' ? data.memoryUsageMb : 0;
            } else {
              node.online = false;
            }
          } catch (_) {
            node.online = false;
          }
          updated[k] = node;
        })
      );

      setCluster({ ...updated });
    }

    pingCluster();
    const interval = setInterval(pingCluster, 18000);
    return () => clearInterval(interval);
  }, []);

  // Ping Health & Active Slots for all Mini Bot Cluster Servers directly from Browser (ZERO Vercel Fluid Compute!)
  useEffect(() => {
    let active = true;
    async function pingMiniCluster() {
      const keys = Object.keys(MINI_CLUSTER_CONFIG);
      const updated: Record<string, MiniClusterNode> = { ...MINI_CLUSTER_CONFIG };
      const BATCH_SIZE = 16;

      for (let i = 0; i < keys.length; i += BATCH_SIZE) {
        if (!active) return;
        const batch = keys.slice(i, i + BATCH_SIZE);
        await Promise.allSettled(
          batch.map(async (k) => {
            const node = { ...updated[k] };
            const t0 = performance.now();
            try {
              const res = await fetch(`${node.url}/health`, { signal: AbortSignal.timeout(4500) });
              const lat = Math.round(performance.now() - t0);
              if (res.ok) {
                const d = await res.json().catch(() => null);
                const act = typeof d?.activeSessions === 'number' ? d.activeSessions : Number(d?.pairedSessions || 0);
                const maxS = typeof d?.maxSessions === 'number' && d.maxSessions > 0 ? d.maxSessions : 40;
                const mem = typeof d?.ramUsageMb === 'number' ? d.ramUsageMb : Number(d?.memoryUsageMb || 0);
                node.online = true;
                node.ping = lat;
                node.active = act;
                node.maxSessions = maxS;
                node.mem = mem;
                node.acceptingPairs =
                  typeof d?.acceptingPairs === 'boolean'
                    ? d.acceptingPairs
                    : act < maxS && (mem === 0 || mem < 465);
              } else {
                node.online = false;
                node.acceptingPairs = false;
              }
            } catch (_) {
              node.online = false;
              node.acceptingPairs = false;
            }
            updated[k] = node;
          })
        );
      }

      if (active) {
        setMiniCluster({ ...updated });
      }
    }

    pingMiniCluster();
    if (botEngine === 'mini' || activeClusterView === 'mini') {
      const miniInterval = setInterval(pingMiniCluster, 35000);
      return () => {
        active = false;
        clearInterval(miniInterval);
      };
    }
    return () => {
      active = false;
    };
  }, [botEngine, activeClusterView]);

  // Telemetry: Battery, Device Info, Screen & Location
  useEffect(() => {
    // Battery API
    if (typeof navigator !== 'undefined' && 'getBattery' in navigator) {
      (navigator as any).getBattery().then((battery: any) => {
        const updateBattery = () => {
          const lvl = Math.round(battery.level * 100);
          setBatteryLevel(`${lvl}%`);
          setBatteryCharging(battery.charging ? '⚡ Charging' : '🔋 On Battery');
          setBatteryStatusText(battery.charging ? 'Charging' : 'Battery');
          const circ = 150.79;
          setBatteryOffset(Number((circ * (1 - lvl / 100)).toFixed(1)));
        };
        updateBattery();
        battery.addEventListener('levelchange', updateBattery);
        battery.addEventListener('chargingchange', updateBattery);
      });
    } else {
      setBatteryLevel('100%');
      setBatteryCharging('Plugged In');
      setBatteryStatusText('AC Power');
      setBatteryOffset(0);
    }

    // IP & Location
    fetch('https://api.ipify.org?format=json')
      .then((r) => r.json())
      .then((data) => {
        if (data && data.ip) {
          setPublicIp(data.ip);
          fetch('https://ipwho.is/' + data.ip)
            .then((r) => r.json())
            .then((geo) => {
              if (geo && (geo.city || geo.country)) {
                setIpLocation(`${geo.city || 'Islamabad'}, ${geo.country_code || geo.country || 'PK'}`);
              }
            })
            .catch(() => setIpLocation('Pakistan · Online'));
        }
      })
      .catch(() => {
        setPublicIp('223.123.100.41');
        setIpLocation('Pakistan · Online');
      });

    // Hardware & OS
    if (typeof window !== 'undefined') {
      const ua = navigator.userAgent || '';
      const platform = ((navigator as any).userAgentData?.platform || navigator.platform || '').toLowerCase();

      let os = 'Windows';
      let icon = 'fa-brands fa-windows text-sky-600';
      if (platform.includes('win') || ua.includes('Windows')) {
        os = 'Windows 11 / 10';
        icon = 'fa-brands fa-windows text-sky-600';
      } else if (ua.includes('Android')) {
        os = 'Android';
        icon = 'fa-brands fa-android text-emerald-600';
      } else if (/iPad|iPhone|iPod/.test(ua)) {
        os = 'Apple iOS';
        icon = 'fa-brands fa-apple text-slate-800';
      } else if (platform.includes('mac') || ua.includes('Macintosh')) {
        os = 'macOS';
        icon = 'fa-brands fa-apple text-slate-800';
      } else if (platform.includes('linux')) {
        os = 'Linux';
        icon = 'fa-brands fa-linux text-amber-700';
      }
      setDeviceOs(os);
      setDeviceOsIcon(icon);

      let br = 'Chrome';
      if (ua.includes('Edg/')) br = 'Edge';
      else if (ua.includes('Firefox/')) br = 'Firefox';
      else if (ua.includes('Safari/') && !ua.includes('Chrome')) br = 'Safari';
      else if (ua.includes('OPR/') || ua.includes('Opera')) br = 'Opera';
      setDeviceBrowser(br);

      setScreenRes(`${window.screen.width} × ${window.screen.height}`);
      setCpuCores(`${navigator.hardwareConcurrency || 8} Cores`);
      setDeviceRam((navigator as any).deviceMemory ? `${(navigator as any).deviceMemory} GB RAM` : '8 GB RAM');
    }

    // Ping Jitter Simulation
    const pingInt = setInterval(() => {
      const p = Math.floor(Math.random() * 10) + 16;
      setPingMs(p);
      setPingOffset(Number((150.79 * (1 - p / 60)).toFixed(1)));
    }, 4500);

    return () => clearInterval(pingInt);
  }, []);

  const getTargetNode = (): ClusterNode => {
    if (selectedServerMode !== 'auto' && cluster[selectedServerMode]) {
      const node = cluster[selectedServerMode];
      if (node.online && (node.active || 0) < (node.maxSessions || 10) && (node.mem || 0) < 475) return node;
      if (node.online) {
        addLog(`⚠️ ${node.short} is at full capacity (${node.active}/${node.maxSessions || 10} bots), smart-routing to a lighter node...`, 'info');
      } else {
        addLog(`⚠️ ${node.short} is offline, falling back to smart auto...`, 'error');
      }
    }

    const all = Object.values(cluster);
    const online = all.filter((n) => n.online);
    if (online.length === 0) return cluster.s1;

    const underCap = online.filter((n) => (n.active || 0) < (n.maxSessions || 10) && (n.mem || 0) < 475);
    const pool = underCap.length > 0 ? underCap : online;
    pool.sort((a, b) => (a.active - b.active) || ((a.mem || 0) - (b.mem || 0)));
    const minActive = pool[0].active;
    const candidates = pool.filter((n) => n.active <= minActive);
    autoCounterRef.current++;
    return candidates[autoCounterRef.current % candidates.length];
  };

  const getTargetMiniNode = (): MiniClusterNode => {
    if (selectedMiniServerMode !== 'auto' && miniCluster[selectedMiniServerMode]) {
      const candidate = miniCluster[selectedMiniServerMode];
      if (candidate.online && candidate.acceptingPairs !== false && (candidate.active || 0) < (candidate.maxSessions || 40) && (candidate.mem || 0) < 465) {
        return candidate;
      }
      addLog(`⚠️ ${candidate.short} busy ya offline hai — Smart Mini Auto Load-Balancer par switch kar rahe hain...`, 'info');
    }

    const all = Object.values(miniCluster);
    const online = all.filter((n) => n.online);
    const accepting = online.filter((n) => n.acceptingPairs !== false && (n.active || 0) < (n.maxSessions || 40) && (n.mem || 0) < 465);
    const pool = accepting.length > 0 ? accepting : online.length > 0 ? online : all.slice(0, 28);
    const sorted = [...pool].sort((a, b) => (a.active - b.active) || ((a.mem || 0) - (b.mem || 0)));
    const minActive = sorted[0]?.active ?? 0;
    const topTier = sorted.filter((n) => n.active <= minActive);
    autoCounterRef.current++;
    return topTier[autoCounterRef.current % topTier.length] || MINI_CLUSTER_CONFIG.m1;
  };

  const handleGenerateCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (typeof document !== 'undefined') {
      (document.activeElement as HTMLElement)?.blur();
    }
    const savedScrollPos = typeof window !== 'undefined' ? window.scrollY : 0;
    setErrorText(null);
    setCopied(false);

    let cleanInput = phoneNumber.trim().replace(/[^0-9]/g, '');
    if (!cleanInput || cleanInput.length < 10) {
      setErrorText('Enter valid WhatsApp phone number with country code (e.g. 923001234567 or 03001234567)');
      return;
    }

    if (cleanInput.startsWith('03') && cleanInput.length === 11) {
      cleanInput = '92' + cleanInput.slice(1);
    } else if (cleanInput.startsWith('3') && cleanInput.length === 10) {
      cleanInput = '92' + cleanInput;
    }

    setPhoneNumber(cleanInput);
    setPairedNumber(cleanInput);
    setPairedEngine(botEngine);
    setLoading(true);
    setPairingCode(null);
    setCountdown(120);
    setIsConnected(false);
    setReferralSynced(false);
    syncedPairKeyRef.current = '';
    pairTokenRef.current = '';

    let cleanRef = activeRef;
    if (!cleanRef && typeof window !== 'undefined') {
      const q = new URLSearchParams(window.location.search);
      const fromUrl = q.get('refq') || q.get('ref') || (window.location.search.match(/[?&]refq?\??=([a-zA-Z0-9_-]{3,24})/i)?.[1] ?? '');
      const fromCookie = document.cookie.match(/(?:^|;\s*)sigma_ref=([^;]+)/)?.[1] || '';
      cleanRef = (fromUrl || decodeURIComponent(fromCookie)).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    }
    const activeRefParam = cleanRef.length >= 3 && cleanRef.length <= 24 ? `&refq=${encodeURIComponent(cleanRef)}` : '';

    if (cleanRef.length >= 3 && cleanRef.length <= 24 && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          'saqib_pending_pair',
          JSON.stringify({ phone: cleanInput, engine: botEngine, ref: cleanRef, ts: Date.now() })
        );
      } catch {}
      // Auto-check in background in case this WhatsApp number is already live on any cluster node
      verifyConnectedReferral(cleanInput, botEngine, '', true).then((vr) => {
        if (vr.verified) setIsConnected(true);
      });
    }

    // =========================================================================
    // MINI BOT MODE -> Direct Browser-to-Heroku (same as Main Bot, ZERO Vercel Fluid Compute!)
    // =========================================================================
    if (botEngine === 'mini') {
      const miniTarget = getTargetMiniNode();
      activeMiniNodeRef.current = miniTarget.url;
      if (cleanRef.length >= 3 && cleanRef.length <= 24) {
        void capturePrePairSnapshot(cleanInput, 'mini', cleanRef, miniTarget.url);
      }
      addLog(`⚡ Dispatching direct Mini pairing request to ${miniTarget.name}...`, 'info');

      let finalMiniCode: string | null = null;
      let resolvedMiniNodeLabel = miniTarget.short;
      let miniErrMsg = 'Mini Bot pairing failed. Please try again.';
      let fatalValidationError = false;
      let alreadyConnectedSynced = false;

      const tryDirectMiniNode = async (node: MiniClusterNode) => {
        const directUrl = `${node.url}/api/pair?number=${encodeURIComponent(cleanInput)}&defaultBot=1&force=true${activeRefParam}`;
        const dRes = await fetch(directUrl, { signal: AbortSignal.timeout(10000) });
        const dData = await dRes.json().catch(() => null);
        const raw = dData?.pairingCode || dData?.code || dData?.rawCode || '';
        if (dRes.ok && dData?.success && raw) {
          finalMiniCode = String(raw);
          resolvedMiniNodeLabel = node.short;
          activeMiniNodeRef.current = node.url;
          return true;
        }
        if ((dRes.status === 400 || dRes.status === 409 || dRes.status === 429) && dData?.error) {
          miniErrMsg = String(dData.error);
          fatalValidationError = true;
          if (dRes.status === 409) {
            activeMiniNodeRef.current = node.url;
            const vr = await verifyConnectedReferral(cleanInput, 'mini', node.url, true);
            if (vr.verified) {
              alreadyConnectedSynced = true;
              setIsConnected(true);
            }
          }
          return false;
        }
        if (dData?.error) miniErrMsg = String(dData.error);
        return false;
      };

      try {
        const okPrimary = await tryDirectMiniNode(miniTarget);
        if (!okPrimary && !fatalValidationError) {
          const backups = Object.values(miniCluster)
            .filter((n) => n.id !== miniTarget.id && n.online && n.acceptingPairs !== false && (n.active || 0) < (n.maxSessions || 40))
            .sort((a, b) => (a.active - b.active) || ((a.mem || 0) - (b.mem || 0)))
            .slice(0, 2);
          for (const backupNode of backups) {
            addLog(`⚠️ ${miniTarget.short} busy, switching direct to ${backupNode.name}...`, 'info');
            try {
              const okBackup = await tryDirectMiniNode(backupNode);
              if (okBackup || fatalValidationError) break;
            } catch (_) {}
          }
        }
      } catch (_) {}

      // Last-resort Vercel serverless fallback ONLY if all direct Browser -> Heroku calls failed
      if (!finalMiniCode && !fatalValidationError) {
        try {
          const res = await fetch(apiUrl('/api/mini-pair'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              number: cleanInput,
              refCode: cleanRef.length >= 3 && cleanRef.length <= 24 ? cleanRef : '',
              force: true,
              node: miniTarget.url
            })
          });
          const data = await res.json().catch(() => null);
          const codeRaw = data?.code || data?.rawCode || data?.pairingCode || '';
          if (res.ok && data?.success && codeRaw) {
            finalMiniCode = String(codeRaw);
            if (data?.clusterNode) {
              activeMiniNodeRef.current = String(data.clusterNode);
              const matchedNode = Object.values(miniCluster).find((n) => n.url === data.clusterNode);
              if (matchedNode) resolvedMiniNodeLabel = matchedNode.short;
            }
          } else if (data?.error) {
            miniErrMsg = String(data.error);
            if (data?.alreadyConnected || res.status === 409) {
              const vr = await verifyConnectedReferral(cleanInput, 'mini', String(data?.clusterNode || miniTarget.url), true);
              if (vr.verified) {
                alreadyConnectedSynced = true;
                setIsConnected(true);
              }
            }
          }
        } catch (err: any) {
          miniErrMsg = err?.message || miniErrMsg;
        }
      }

      setLoading(false);
      if (alreadyConnectedSynced) {
        return;
      }
      if (finalMiniCode) {
        const clean = finalMiniCode.replace(/[^A-Za-z0-9]/g, '');
        const formatted = clean.length === 8 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : finalMiniCode;
        setRawCode(clean);
        setPairingCode(formatted);
        if (
          cleanRef.length >= 3 &&
          cleanRef.length <= 24 &&
          activeMiniNodeRef.current &&
          (!pairTokenRef.current || activeMiniNodeRef.current !== miniTarget.url)
        ) {
          void capturePrePairSnapshot(cleanInput, 'mini', cleanRef, activeMiniNodeRef.current);
        }
        addLog(`🔑 [${resolvedMiniNodeLabel}] Pairing Code Generated: ${formatted}`, 'success');
        if (typeof window !== 'undefined') {
          window.requestAnimationFrame(() => {
            window.scrollTo({ top: savedScrollPos, behavior: 'instant' });
          });
        }
      } else {
        setErrorText(miniErrMsg);
        addLog(`❌ Mini Bot Pair Error: ${miniErrMsg}`, 'error');
      }
      return;
    }

    const target = getTargetNode();
    activeNodeRef.current = target.url;
    if (cleanRef.length >= 3 && cleanRef.length <= 24) {
      void capturePrePairSnapshot(cleanInput, 'main', cleanRef, target.url);
    }
    addLog(`⚡ Dispatching pairing request to ${target.name}...`, 'info');

    let finalCode: string | null = null;
    let successfulNode = target;
    let mainAlreadyConnected = false;

    try {
      const customParam = showCustomCode && customCode.trim() ? `&custom=${encodeURIComponent(customCode.trim().toUpperCase())}` : '';
      const directUrl = `${target.url}/api/pair?number=${encodeURIComponent(cleanInput)}${customParam}${activeRefParam}`;
      const res = await fetch(directUrl, { signal: AbortSignal.timeout(9000) });
      if (res.ok) {
        const data = await res.json();
        if (data.code || data.pairingCode) {
          finalCode = data.code || data.pairingCode;
        }
        if (!finalCode && (data.connected || data.isConnected)) {
          mainAlreadyConnected = true;
          setIsConnected(true);
          addLog(`🎉 Connected! MR SAQIB MD is already online for +${cleanInput}!`, 'success');
          await verifyConnectedReferral(cleanInput, 'main', target.url, true);
        }
      }
    } catch (_) {
      const backupCandidates = Object.values(cluster)
        .filter((n) => n.id !== target.id && n.online)
        .sort((a, b) => (a.active - b.active) || ((a.mem || 0) - (b.mem || 0)));
      const backupNode = backupCandidates[0] || cluster.s1;
      addLog(`⚠️ ${target.short} busy, switching to ${backupNode.name}...`, 'info');
      try {
        const customParam = showCustomCode && customCode.trim() ? `&custom=${encodeURIComponent(customCode.trim().toUpperCase())}` : '';
        const res = await fetch(`${backupNode.url}/api/pair?number=${encodeURIComponent(cleanInput)}${customParam}${activeRefParam}`, { signal: AbortSignal.timeout(9000) });
        if (res.ok) {
          const data = await res.json();
          if (data.code || data.pairingCode) {
            finalCode = data.code || data.pairingCode;
            successfulNode = backupNode;
            activeNodeRef.current = backupNode.url;
          }
          if (!finalCode && (data.connected || data.isConnected)) {
            mainAlreadyConnected = true;
            activeNodeRef.current = backupNode.url;
            setIsConnected(true);
            addLog(`🎉 Connected! MR SAQIB MD is already online for +${cleanInput}!`, 'success');
            await verifyConnectedReferral(cleanInput, 'main', backupNode.url, true);
          }
        }
      } catch (_) {}
    }

    // Fallback: If both fail, route via Vercel edge proxy (preserving referral attribution!)
    if (!finalCode && !mainAlreadyConnected) {
      try {
        const customParam = showCustomCode && customCode.trim() ? `&custom=${encodeURIComponent(customCode.trim().toUpperCase())}` : '';
        const res = await fetch(apiUrl(`/api/bot-pair?number=${encodeURIComponent(cleanInput)}${customParam}${activeRefParam}`));
        if (res.ok) {
          const data = await res.json();
          if (data.clusterNode) {
            activeNodeRef.current = String(data.clusterNode);
          }
          if (data.code || data.pairingCode) {
            finalCode = data.code || data.pairingCode;
          }
          if (!finalCode && (data.connected || data.isConnected)) {
            mainAlreadyConnected = true;
            setIsConnected(true);
            addLog(`🎉 Connected! MR SAQIB MD is already online for +${cleanInput}!`, 'success');
            await verifyConnectedReferral(cleanInput, 'main', String(data.clusterNode || activeNodeRef.current || ''), true);
          }
        }
      } catch (err: any) {
        setErrorText(err.message || 'All cluster nodes are busy. Please try again in a few moments.');
        addLog(`❌ Pairing Error: ${err.message}`, 'error');
      }
    }

    setLoading(false);
    if (mainAlreadyConnected) {
      return;
    }

    if (finalCode) {
      setRawCode(finalCode);
      const clean = finalCode.replace(/[^A-Za-z0-9]/g, '');
      const formatted = clean.length === 8 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : finalCode;
      setPairingCode(formatted);
      if (
        cleanRef.length >= 3 &&
        cleanRef.length <= 24 &&
        activeNodeRef.current &&
        (!pairTokenRef.current || activeNodeRef.current !== target.url)
      ) {
        void capturePrePairSnapshot(cleanInput, 'main', cleanRef, activeNodeRef.current);
      }
      addLog(`🔑 [${successfulNode.short}] Pairing Code Generated: ${formatted}`, 'success');
      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: savedScrollPos, behavior: 'instant' });
        });
      }
    } else if (!errorText) {
      setErrorText('Cluster timed out. Please check your phone number and try again.');
      addLog('❌ Cluster timed out. Retrying recommended.', 'error');
    }
  };

  const handleGenerateQR = async () => {
    setQrLoading(true);
    setQrImage(null);
    setIsConnected(false);
    setReferralSynced(false);
    const target = getTargetNode();
    addLog(`📷 Requesting QR code via ${target.name}...`, 'info');

    try {
      const refQ = activeRef && activeRef.length >= 3 ? `?refq=${encodeURIComponent(activeRef)}` : '';
      const res = await fetch(`${target.url}/api/qr/start${refQ}`, { signal: AbortSignal.timeout(8000) });
      const data = await res.json();
      if (data && data.qr) {
        setQrImage(data.qr);
        addLog(`📷 QR Code loaded on ${target.short}! Scan with WhatsApp.`, 'success');
        if (data.sessionId) {
          const sid = String(data.sessionId);
          let qrChecks = 0;
          const qrTimer = setInterval(async () => {
            qrChecks++;
            if (qrChecks > 28) {
              clearInterval(qrTimer);
              return;
            }
            try {
              const stRes = await fetch(`${target.url}/api/qr/status?id=${encodeURIComponent(sid)}`, {
                signal: AbortSignal.timeout(4000)
              });
              const stData = await stRes.json().catch(() => null);
              if (stData?.connected && stData?.userId) {
                clearInterval(qrTimer);
                const connectedPhone = String(stData.userId).replace(/[^0-9]/g, '');
                setPairedNumber(connectedPhone);
                setPairedEngine('main');
                setIsConnected(true);
                addLog(`🎉 QR Connected! MR SAQIB MD is online for +${connectedPhone}!`, 'success');
                await verifyConnectedReferral(connectedPhone, 'main', target.url, true);
              }
            } catch {}
          }, 4000);
        }
      } else {
        throw new Error('No QR image received');
      }
    } catch (e: any) {
      addLog(`❌ QR Error on ${target.short}: ${e.message}`, 'error');
    } finally {
      setQrLoading(false);
    }
  };

  const handleCopy = () => {
    const textToCopy = rawCode || pairingCode;
    if (textToCopy) {
      navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      addLog(`📋 Copied Pairing Code: ${textToCopy}`, 'info');
      setTimeout(() => setCopied(false), 3000);
    }
  };

  const copyCommand = (cmd: string) => {
    navigator.clipboard.writeText(cmd);
    setCopiedToast(cmd);
    addLog(`📋 Copied Command: ${cmd}`, 'info');
    setTimeout(() => setCopiedToast(null), 2500);
  };

  const onlineNodesCount = Object.values(cluster).filter((n) => n.online).length;
  const totalPairedCount = Object.values(cluster).reduce((sum, n) => sum + (n.active || 0), 0);
  const onlineMiniNodesCount = Object.values(miniCluster).filter((n) => n.online).length;
  const totalMiniPairedCount = Object.values(miniCluster).reduce((sum, n) => sum + (n.active || 0), 0);
  const totalMiniCapacity = Object.values(miniCluster).reduce((sum, n) => sum + (n.maxSessions || 40), 0);

  const filteredCommands = commandFilter === 'all' ? COMMAND_LIST : COMMAND_LIST.filter((c) => c.cat === commandFilter || c.cat === 'all');

  return (
    <div className="min-h-screen bg-[#ecfdf5] text-slate-800 font-sans selection:bg-emerald-200 selection:text-emerald-900 relative overflow-x-hidden antialiased py-2 sm:py-6 px-2.5 sm:px-6">

      {/* Ambient Radial Glow Blobs */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
        <div
          className="absolute -top-32 -left-32 w-96 h-96 rounded-full opacity-60 blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(167, 243, 208, 0.75) 0%, rgba(204, 251, 241, 0.3) 70%, transparent 100%)' }}
        />
        <div
          className="absolute top-1/3 -right-32 w-[28rem] h-[28rem] rounded-full opacity-55 blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(186, 230, 253, 0.75) 0%, rgba(224, 242, 254, 0.35) 70%, transparent 100%)' }}
        />
        <div
          className="absolute -bottom-32 left-1/4 w-[32rem] h-[32rem] rounded-full opacity-50 blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(221, 214, 254, 0.6) 0%, rgba(243, 232, 255, 0.25) 70%, transparent 100%)' }}
        />
      </div>

      <main className="max-w-4xl mx-auto space-y-2 sm:space-y-4">
        {/* =================================================================== */}
        {/* 1. TOP CREATOR & OWNER HEADER (Compact Mobile Above-The-Fold)       */}
        {/* =================================================================== */}
        <header className="glass-slab p-2.5 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-3 shadow-lg border border-white/60">
          <div className="flex items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
            <div className="relative flex-shrink-0">
              <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-full p-[2px] bg-gradient-to-tr from-emerald-400 via-teal-500 to-sky-500 shadow-md">
                <img
                  src={AVATAR_IMAGE}
                  onError={(e) => { (e.currentTarget as HTMLImageElement).src = AVATAR_FALLBACK; }}
                  alt="Muhammad Saqib"
                  className="w-full h-full object-cover rounded-full border border-white"
                />
              </div>
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-emerald-500 border-2 border-white"></span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <h1 className="text-[13px] sm:text-base font-extrabold text-slate-900 tracking-tight leading-tight">
                  WhatsApp MD Bot · Saqib MD
                </h1>
                <span className="px-1.5 sm:px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1 shadow-2xs">
                  <i className="fa-solid fa-circle-check text-[8px] sm:text-[9px] text-emerald-600"></i>
                  Verified
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] text-slate-500 font-medium truncate">
                By{' '}
                <a
                  href="https://www.mrsaqib.me"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-800 font-bold hover:underline"
                >
                  Muhammad Saqib
                </a>{' '}
                <span className="hidden sm:inline">· Full-Stack Engineer &amp; Cyber Security Specialist</span>
                <span className="sm:hidden">· 24/7 Cloud Bot</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 w-full sm:w-auto justify-start sm:justify-end flex-wrap">
            <a
              href={`/create${activeRef ? `?ref=${encodeURIComponent(activeRef)}` : ''}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold text-white bg-gradient-to-r from-emerald-600 via-teal-500 to-cyan-500 shadow-sm hover:opacity-95 flex items-center gap-1 sm:gap-1.5 transition active:scale-95"
            >
              <i className="fa-solid fa-robot text-[10px] sm:text-[11px]"></i>
              <span>Create Bot</span>
            </a>
            <a
              href="/referral"
              className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 shadow-xs flex items-center gap-1 sm:gap-1.5 transition active:scale-95"
            >
              <i className="fa-solid fa-gift text-[10px] sm:text-[11px] text-amber-700"></i>
              <span>Referral</span>
            </a>
            <a
              href="/referral#leaderboard"
              className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold text-white bg-gradient-to-r from-blue-600 via-sky-500 to-teal-500 shadow-sm hover:opacity-95 flex items-center gap-1 sm:gap-1.5 transition active:scale-95"
            >
              <i className="fa-solid fa-trophy text-[10px] sm:text-[11px]"></i>
              <span>Leaderboard</span>
            </a>
            <a
              href="https://www.mrsaqib.me"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:flex glass-pill px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 hover:text-slate-900 items-center gap-1.5 transition active:scale-95 shadow-sm"
            >
              <i className="fa-solid fa-globe text-sky-600"></i>
              <span>mrsaqib.me</span>
            </a>
            <a
              href="https://wa.me/923464616487"
              target="_blank"
              rel="noopener noreferrer"
              className="glass-pill px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-bold text-emerald-800 hover:text-emerald-950 flex items-center gap-1 sm:gap-1.5 transition active:scale-95 shadow-sm"
            >
              <i className="fa-brands fa-whatsapp text-emerald-600 text-xs sm:text-sm"></i>
              <span>Chat</span>
            </a>
          </div>
        </header>

        {/* =================================================================== */}
        {/* 2. HERO SECTION & WHATSAPP PAIRING CARD (Zero-Scroll Mobile View)   */}
        {/* =================================================================== */}
        <section className="glass-slab p-3 sm:p-6 text-center shadow-xl border border-white/70 relative">
          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 mb-1.5 sm:mb-3">
            <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200/80 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>Instant Bot Linker · 24/7 Active</span>
            </div>
            {activeRef && (
              <div className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-extrabold bg-sky-50 text-sky-800 border border-sky-200/90 shadow-2xs">
                <i className="fa-solid fa-gift text-sky-600 text-[10px] sm:text-[11px]"></i>
                <span>Referred by @{activeRef} · Connect par +1 Ref count</span>
              </div>
            )}
          </div>

          <h2 className="text-lg sm:text-3xl font-black text-slate-900 tracking-tight mb-0.5 sm:mb-1">
            Connect Your Free WhatsApp Bot
          </h2>
          <p className="text-[11px] sm:text-sm text-slate-600 max-w-lg mx-auto mb-2.5 sm:mb-4 leading-snug">
            <span className="hidden sm:inline">24/7 free multi-device WhatsApp Bot online — Main (61 Nodes) ya Mini Bot (74 Nodes) select karein aur 8-digit pairing code se instant connect karein.</span>
            <span className="sm:hidden">Free 24/7 Bot — Mode choose karein aur number daal kar code lein.</span>
          </p>

          {/* Bot Engine Selector: Clear 2-Card Side-by-Side Switcher */}
          <div className="max-w-xl mx-auto mb-2.5 sm:mb-4">
            <div className="flex items-center justify-between px-1 mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <i className="fa-solid fa-sliders text-emerald-600"></i>
                <span>Step 1 · Select Bot Mode</span>
              </span>
              <span className="text-[10px] font-bold text-slate-500">
                {botEngine === 'main' ? 'Main Active' : 'Mini Active'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              {/* MAIN BOT CARD */}
              <button
                type="button"
                onClick={() => {
                  setBotEngine('main');
                  setActiveClusterView('main');
                  setErrorText(null);
                }}
                aria-pressed={botEngine === 'main'}
                className={`relative p-2 sm:p-3.5 rounded-xl sm:rounded-2xl text-left transition-all cursor-pointer border-2 flex flex-col justify-between gap-1 sm:gap-1.5 ${
                  botEngine === 'main'
                    ? 'bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white border-emerald-400 shadow-lg shadow-slate-900/20 ring-2 ring-emerald-400/25 sm:scale-[1.01]'
                    : 'bg-white/85 text-slate-700 border-slate-200/90 hover:bg-white hover:border-slate-300 shadow-2xs'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`w-6 h-6 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl flex items-center justify-center text-[11px] sm:text-sm ${
                      botEngine === 'main'
                        ? 'bg-amber-400/20 text-amber-300 border border-amber-400/30'
                        : 'bg-amber-50 text-amber-600 border border-amber-200/80'
                    }`}
                  >
                    <i className="fa-solid fa-crown"></i>
                  </span>
                  <span
                    className={`text-[9px] sm:text-[10px] font-black uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-full flex items-center gap-1 ${
                      botEngine === 'main'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {botEngine === 'main' ? (
                      <>
                        <i className="fa-solid fa-check text-[8px]"></i> Active
                      </>
                    ) : (
                      'Switch'
                    )}
                  </span>
                </div>

                <div>
                  <div className="text-xs sm:text-sm font-black tracking-tight leading-tight">
                    Main Bot
                  </div>
                  <div
                    className={`text-[10px] sm:text-[11px] font-semibold leading-tight truncate ${
                      botEngine === 'main' ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    MR SAQIB MD · Code &amp; QR
                  </div>
                </div>
              </button>

              {/* MINI BOT CARD */}
              <button
                type="button"
                onClick={() => {
                  setBotEngine('mini');
                  setActiveClusterView('mini');
                  setActiveTab('code');
                  setShowCustomCode(false);
                  setErrorText(null);
                }}
                aria-pressed={botEngine === 'mini'}
                className={`relative p-2 sm:p-3.5 rounded-xl sm:rounded-2xl text-left transition-all cursor-pointer border-2 flex flex-col justify-between gap-1 sm:gap-1.5 ${
                  botEngine === 'mini'
                    ? 'bg-gradient-to-br from-blue-600 via-cyan-600 to-teal-500 text-white border-cyan-300 shadow-lg shadow-cyan-600/25 ring-2 ring-cyan-400/30 sm:scale-[1.01]'
                    : 'bg-white/85 text-slate-700 border-slate-200/90 hover:bg-white hover:border-blue-300 shadow-2xs'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`w-6 h-6 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl flex items-center justify-center text-[11px] sm:text-sm ${
                      botEngine === 'mini'
                        ? 'bg-white/20 text-white border border-white/30'
                        : 'bg-sky-50 text-sky-600 border border-sky-200/80'
                    }`}
                  >
                    <i className="fa-solid fa-robot"></i>
                  </span>
                  <span
                    className={`text-[9px] sm:text-[10px] font-black uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-full flex items-center gap-1 ${
                      botEngine === 'mini'
                        ? 'bg-white text-blue-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {botEngine === 'mini' ? (
                      <>
                        <i className="fa-solid fa-check text-[8px]"></i> Active
                      </>
                    ) : (
                      'Switch'
                    )}
                  </span>
                </div>

                <div>
                  <div className="text-xs sm:text-sm font-black tracking-tight leading-tight">
                    Mini Bot
                  </div>
                  <div
                    className={`text-[10px] sm:text-[11px] font-semibold leading-tight truncate ${
                      botEngine === 'mini' ? 'text-cyan-50' : 'text-slate-500'
                    }`}
                  >
                    SIGMA MD · 8-Digit Code
                  </div>
                </div>
              </button>
            </div>

            {/* Clear Active Mode Helper Bar (Desktop only so mobile keeps input above fold) */}
            <div
              className={`hidden sm:flex mt-2.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold items-center justify-center gap-1.5 border ${
                botEngine === 'main'
                  ? 'bg-slate-900/5 border-slate-200 text-slate-700'
                  : 'bg-sky-50/90 border-sky-200 text-sky-800'
              }`}
            >
              <i
                className={`fa-solid ${
                  botEngine === 'main'
                    ? 'fa-circle-info text-emerald-600'
                    : 'fa-bolt text-sky-600'
                } text-[11px]`}
              ></i>
              <span>
                {botEngine === 'main'
                  ? 'Main Bot selected: 8-Digit Code, Custom Code aur QR Scan teeno available hain.'
                  : `Mini Bot selected: Ultra-fast 8-Digit Code connection (${Object.keys(miniCluster).length} Mini Servers).`}
              </span>
            </div>
          </div>

          {/* Tab Switcher */}
          {botEngine === 'main' && (
          <div className="inline-flex p-1 rounded-xl sm:rounded-2xl bg-slate-100/90 border border-slate-200/80 mb-2.5 sm:mb-5 shadow-inner">
            <button
              type="button"
              onClick={() => setActiveTab('code')}
              className={`px-3.5 sm:px-6 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-xs sm:text-sm font-extrabold transition-all flex items-center gap-1.5 sm:gap-2 cursor-pointer ${
                activeTab === 'code'
                  ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 text-white shadow-md shadow-emerald-500/25'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <i className="fa-solid fa-key text-[11px] sm:text-xs"></i>
              <span>8-Digit Pair Code</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('qr')}
              className={`px-3.5 sm:px-6 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-xs sm:text-sm font-extrabold transition-all flex items-center gap-1.5 sm:gap-2 cursor-pointer ${
                activeTab === 'qr'
                  ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 text-white shadow-md shadow-emerald-500/25'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <i className="fa-solid fa-qrcode text-[11px] sm:text-xs"></i>
              <span>QR Code Scan</span>
            </button>
          </div>
          )}

          {/* TAB 1: 8-DIGIT PAIR CODE */}
          {activeTab === 'code' && (
            <div className="max-w-xl mx-auto space-y-2.5 sm:space-y-3.5">
              <form onSubmit={handleGenerateCode} className="space-y-2 sm:space-y-3">
                <div className="flex flex-col sm:flex-row gap-2 sm:gap-2.5">
                  <div className="relative flex-1">
                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-emerald-600 text-sm">
                      <i className="fa-solid fa-phone"></i>
                    </span>
                    <input
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="Enter WhatsApp number (e.g. 923001234567)"
                      className="w-full pl-10 pr-4 py-2.5 sm:py-3 rounded-xl sm:rounded-2xl bg-white/90 border border-slate-200/90 text-slate-800 placeholder-slate-400 text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent shadow-xs transition"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-6 py-2.5 sm:py-3 rounded-xl sm:rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 hover:from-emerald-600 hover:to-sky-600 text-white font-black text-xs sm:text-sm shadow-md shadow-emerald-500/25 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    {loading ? (
                      <>
                        <i className="fa-solid fa-spinner fa-spin text-sm"></i>
                        <span>Connecting...</span>
                      </>
                    ) : (
                      <>
                        <i className="fa-solid fa-bolt text-xs"></i>
                        <span>Get Code</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Custom Code Accordion (Main Bot Only) */}
                {botEngine === 'main' && (
                <div className="text-left">
                  <button
                    type="button"
                    onClick={() => setShowCustomCode(!showCustomCode)}
                    className="text-[11px] font-bold text-slate-500 hover:text-emerald-700 transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <i className={`fa-solid ${showCustomCode ? 'fa-chevron-down' : 'fa-chevron-right'} text-[10px]`}></i>
                    <span>Custom 8-Character Pairing Code (Optional: e.g. SAQ1BXMD)</span>
                  </button>
                  {showCustomCode && (
                    <div className="mt-2 p-3 rounded-xl bg-white/70 border border-slate-200/80 space-y-1.5 animate-in fade-in duration-200">
                      <label className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                        Desired Custom Code (8 Alpha-Numeric Chars)
                      </label>
                      <input
                        type="text"
                        maxLength={8}
                        value={customCode}
                        onChange={(e) => setCustomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 font-mono text-xs font-bold text-slate-800 tracking-widest uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  )}
                </div>
                )}
              </form>

              {/* Error Message */}
              {errorText && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2 shadow-xs">
                  <i className="fa-solid fa-circle-exclamation text-rose-600 text-sm"></i>
                  <span>{errorText}</span>
                </div>
              )}

              {/* Pairing Code Result Box */}
              {pairingCode && (
                <div className="pairing-box p-4 sm:p-5 rounded-2xl bg-white/90 border-2 border-dashed border-emerald-400 text-center shadow-lg animate-in zoom-in-95 duration-200">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 mb-1 flex items-center justify-center gap-1.5">
                    <i className="fa-solid fa-key"></i>
                    <span>Your WhatsApp Pairing Code</span>
                  </div>

                  {/* Monospace Code Display */}
                  <div
                    onClick={handleCopy}
                    className="my-3 py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50 border border-emerald-200 text-2xl sm:text-3xl font-black font-mono tracking-widest text-emerald-800 cursor-pointer hover:scale-[1.02] active:scale-95 transition-all shadow-inner select-all"
                    title="Click to copy code"
                  >
                    {pairingCode}
                  </div>

                  <div className="flex items-center justify-center gap-2 mb-3">
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition active:scale-95 flex items-center gap-1.5 cursor-pointer"
                    >
                      <i className={`fa-regular ${copied ? 'fa-circle-check' : 'fa-copy'}`}></i>
                      <span>{copied ? 'Copied to Clipboard!' : 'Tap to Copy Code'}</span>
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-600 max-w-sm mx-auto font-medium mb-2">
                    Open WhatsApp &gt; <strong>Linked Devices</strong> &gt; <strong>Link with phone number instead</strong> &gt; Enter the code above.
                  </p>

                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                    <i className="fa-regular fa-clock text-emerald-600"></i>
                    <span>Code expires in: </span>
                    <span className="font-mono text-emerald-700 font-extrabold">{countdown}s</span>
                  </div>

                  {activeRef && pairedNumber && !referralSynced && (
                    <div className="mt-3 pt-3 border-t border-emerald-200/70 flex flex-col items-center gap-2">
                      <button
                        type="button"
                        onClick={handleManualVerify}
                        disabled={manualVerifying}
                        className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs shadow-sm transition active:scale-95 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <i className={`fa-solid ${manualVerifying ? 'fa-spinner fa-spin' : 'fa-shield-check'} text-xs`}></i>
                        <span>{manualVerifying ? 'Checking Live Connection...' : `Already Linked on WhatsApp? Verify @${activeRef} Referral`}</span>
                      </button>
                      {manualVerifyMsg && (
                        <p className="text-[11px] font-bold text-slate-700 max-w-md">{manualVerifyMsg}</p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {isConnected && (
                <div className="mt-3 p-3 rounded-2xl bg-emerald-100 border border-emerald-300 text-emerald-900 font-extrabold text-xs flex flex-col sm:flex-row items-center justify-center gap-2 text-center shadow-xs">
                  <span className="inline-flex items-center gap-1.5">
                    <i className="fa-solid fa-circle-check text-emerald-600 text-sm"></i>
                    <span>🎉 WhatsApp Successfully Linked! Bot is now active 24/7.</span>
                  </span>
                  {referralSynced && activeRef && (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-700 text-white text-[10px] font-black">
                      +1 Referral Counted for @{activeRef}
                    </span>
                  )}
                  {!referralSynced && activeRef && pairedNumber && (
                    <button
                      type="button"
                      onClick={handleManualVerify}
                      disabled={manualVerifying}
                      className="px-3 py-1 rounded-full bg-amber-500 hover:bg-amber-600 text-slate-950 text-[10px] font-black cursor-pointer"
                    >
                      {manualVerifying ? 'Verifying...' : `Count @${activeRef} Referral`}
                    </button>
                  )}
                </div>
              )}

              {/* 4-Step Flow Guide */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 mt-2 border-t border-slate-200/70 text-center">
                <div className="py-1.5 px-2 rounded-lg bg-white/70 border border-slate-200/70 shadow-2xs">
                  <span className="text-[8.5px] font-bold text-slate-400 uppercase tracking-wider block">Step 1</span>
                  <span className="text-[10.5px] sm:text-[11px] font-extrabold text-slate-800 block truncate">
                    Enter Number
                  </span>
                </div>
                <div className="py-1.5 px-2 rounded-lg bg-white/70 border border-slate-200/70 shadow-2xs">
                  <span className="text-[8.5px] font-bold text-slate-400 uppercase tracking-wider block">Step 2</span>
                  <span className="text-[10.5px] sm:text-[11px] font-extrabold text-slate-800 block truncate">
                    Tap &quot;Get Code&quot;
                  </span>
                </div>
                <div className="py-1.5 px-2 rounded-lg bg-white/70 border border-slate-200/70 shadow-2xs">
                  <span className="text-[8.5px] font-bold text-slate-400 uppercase tracking-wider block">Step 3</span>
                  <span className="text-[10.5px] sm:text-[11px] font-extrabold text-slate-800 block truncate">
                    Open WhatsApp
                  </span>
                </div>
                <div className="py-1.5 px-2 rounded-lg bg-white/70 border border-slate-200/70 shadow-2xs">
                  <span className="text-[8.5px] font-bold text-slate-400 uppercase tracking-wider block">Step 4</span>
                  <span className="text-[10.5px] sm:text-[11px] font-extrabold text-slate-800 block truncate">
                    Link Device
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: QR CODE SCAN */}
          {botEngine === 'main' && activeTab === 'qr' && (
            <div className="space-y-4">
              <div className="flex flex-col items-center justify-center py-4">
                {!qrImage && (
                  <button
                    type="button"
                    onClick={handleGenerateQR}
                    disabled={qrLoading}
                    className="px-7 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 hover:from-emerald-600 hover:to-sky-600 text-white font-black text-sm shadow-lg shadow-teal-500/25 active:scale-95 transition flex items-center gap-2 cursor-pointer mb-2"
                  >
                    {qrLoading ? (
                      <>
                        <i className="fa-solid fa-spinner fa-spin text-sm"></i>
                        <span>Loading QR...</span>
                      </>
                    ) : (
                      <>
                        <i className="fa-solid fa-qrcode text-sm"></i>
                        <span>Generate QR Code</span>
                      </>
                    )}
                  </button>
                )}

                {qrImage && (
                  <div className="p-4 rounded-3xl bg-white shadow-xl border-2 border-slate-200 flex flex-col items-center animate-in fade-in duration-200">
                    <img src={qrImage} alt="WhatsApp QR Code" className="w-56 h-56 rounded-xl" />
                    <p className="text-xs text-slate-600 font-bold mt-3 flex items-center gap-1.5">
                      <i className="fa-solid fa-camera text-emerald-500"></i>
                      <span>WhatsApp &gt; Linked Devices se scan karein</span>
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* =================================================================== */}
        {/* 2.5 GIVEAWAY LEADERBOARD & REFERRAL LINK GENERATOR CTA              */}
        {/* =================================================================== */}
        <section className="glass-slab p-4 sm:p-5 border border-sky-200/80 shadow-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-gradient-to-r from-white/90 via-sky-50/80 to-emerald-50/80">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-700 mb-0.5">
              <i className="fa-solid fa-trophy"></i>
              <span>LIVE REFERRAL GIVEAWAY · PKR 1,000 PRIZE POOL</span>
            </div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              Apna Free Referral Link Banayein &amp; Har Friend Connection Par +1 Point Jeetein
            </h3>
            <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5">
              Zero signup required — apna username claim karein aur friends ko Mini ya Main Bot link karwayein.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 w-full sm:w-auto">
            <a
              href={`/create${activeRef ? `?ref=${encodeURIComponent(activeRef)}` : ''}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto px-5 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-500 to-cyan-500 hover:opacity-95 text-white font-black text-xs sm:text-sm shadow-md shadow-emerald-500/20 flex items-center justify-center gap-2 shrink-0 transition active:scale-95"
            >
              <i className="fa-solid fa-robot text-xs"></i>
              <span>Create Your Own Bot</span>
              <i className="fa-solid fa-arrow-up-right-from-square text-[11px]"></i>
            </a>
            <a
              href="/referral"
              className="w-full sm:w-auto px-5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 hover:opacity-95 text-white font-black text-xs sm:text-sm shadow-md shadow-amber-500/20 flex items-center justify-center gap-2 shrink-0 transition active:scale-95"
            >
              <i className="fa-solid fa-gift text-xs"></i>
              <span>Open Referral Giveaway</span>
              <i className="fa-solid fa-arrow-right text-[11px]"></i>
            </a>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 3. MULTI-CLUSTER CLOUD ROUTER (MAIN + MINI BOT SERVERS)              */}
        {/* =================================================================== */}
        <section className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white shadow-xl border border-slate-700/80">
          <div className="flex items-center justify-between mb-3 px-1 flex-wrap gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
              <span className="text-xs font-black uppercase tracking-wider text-slate-200">
                {activeClusterView === 'mini'
                  ? `${Object.keys(miniCluster).length}-Node Mini Bot Cluster`
                  : `${Object.keys(cluster).length}-Node Main Cluster`}
              </span>
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                {activeClusterView === 'mini'
                  ? `${onlineMiniNodesCount}/${Object.keys(miniCluster).length} Online • ${totalMiniPairedCount}/${totalMiniCapacity} Paired`
                  : `${onlineNodesCount}/${Object.keys(cluster).length} Online • ${totalPairedCount} Paired`}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="inline-flex p-0.5 rounded-xl bg-slate-950/80 border border-slate-700/80">
                <button
                  type="button"
                  onClick={() => setActiveClusterView('main')}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold transition cursor-pointer ${
                    activeClusterView === 'main'
                      ? 'bg-emerald-500 text-slate-950 shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Main ({Object.keys(cluster).length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveClusterView('mini')}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold transition cursor-pointer ${
                    activeClusterView === 'mini'
                      ? 'bg-sky-500 text-slate-950 shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Mini Bot ({Object.keys(miniCluster).length})
                </button>
              </div>
              <div className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1.5 shadow-sm">
                <i className="fa-solid fa-bolt text-[10px]"></i>
                <span>
                  {activeClusterView === 'mini'
                    ? selectedMiniServerMode === 'auto'
                      ? `Smart Auto (${Object.keys(miniCluster).length} Mini Nodes)`
                      : `Dedicated: ${miniCluster[selectedMiniServerMode]?.short || selectedMiniServerMode}`
                    : selectedServerMode === 'auto'
                    ? `Smart Auto (${Object.keys(cluster).length} Nodes Balanced)`
                    : `Dedicated: ${cluster[selectedServerMode]?.short || selectedServerMode}`}
                </span>
              </div>
            </div>
          </div>

          {activeClusterView === 'mini' ? (
            <>
              {/* Master Mini Bot Auto Load-Balancer Card */}
              <button
                type="button"
                onClick={() => {
                  setBotEngine('mini');
                  setSelectedMiniServerMode('auto');
                  addLog(`⚡ Mini Bot Smart Load-Balancer activated across all ${Object.keys(miniCluster).length} Mini Servers`, 'info');
                }}
                className={`w-full mb-2.5 p-2.5 sm:p-3 rounded-xl text-left transition relative cursor-pointer shadow-md group ${
                  selectedMiniServerMode === 'auto'
                    ? 'border-2 border-sky-400 bg-gradient-to-r from-sky-500/25 via-blue-500/20 to-teal-500/20 ring-2 ring-sky-400/30'
                    : 'border border-slate-700/80 bg-slate-800/80 hover:bg-slate-700/60'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-black uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                    <i className="fa-solid fa-robot text-xs"></i> Smart Auto Mini Bot Load-Balancer
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-sky-300 font-bold bg-sky-950/60 px-2 py-0.5 rounded-full border border-sky-500/30">
                      {totalMiniPairedCount}/{totalMiniCapacity} Slots Active
                    </span>
                    {selectedMiniServerMode === 'auto' && (
                      <i className="fa-solid fa-circle-check text-sky-400 text-sm"></i>
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-200">
                  <span className="font-bold text-white text-[11px] sm:text-xs">
                    SIGMA MINI Pool &amp; Failover across {Object.keys(miniCluster).length} Mini Bot Heroku Servers
                  </span>
                  <span className="text-[10px] text-sky-300 font-semibold hidden sm:inline">
                    ⚡ 40 Bots / Server
                  </span>
                </div>
              </button>

              {/* Toggle Button to Show/Hide 28-Node Mini Bot Grid */}
              <button
                type="button"
                onClick={() => setShowMiniServersGrid((prev) => !prev)}
                aria-expanded={showMiniServersGrid}
                className="w-full py-2.5 px-3.5 rounded-xl border border-slate-700/80 bg-slate-800/75 hover:bg-slate-700/75 text-xs font-bold text-slate-100 flex items-center justify-between transition cursor-pointer shadow-sm"
              >
                <span className="flex items-center gap-2">
                  <i className="fa-solid fa-server text-sky-400 text-[11px]"></i>
                  <span>
                    {showMiniServersGrid
                      ? 'Hide Mini Servers'
                      : `See Mini Servers (${Object.keys(miniCluster).length} Nodes)`}
                  </span>
                  {!showMiniServersGrid && selectedMiniServerMode !== 'auto' && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/30">
                      Selected: {miniCluster[selectedMiniServerMode]?.short || selectedMiniServerMode}
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-2 text-[11px] text-sky-300 font-semibold">
                  <span>{onlineMiniNodesCount}/{Object.keys(miniCluster).length} Online</span>
                  <i className={`fa-solid ${showMiniServersGrid ? 'fa-chevron-up' : 'fa-chevron-down'} text-[10px]`}></i>
                </span>
              </button>

              {/* Individual 28 Mini Bot Nodes Grid */}
              {showMiniServersGrid && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2.5">
                  {Object.keys(miniCluster).map((key) => {
                    const node = miniCluster[key];
                    const isSelected = selectedMiniServerMode === key;

                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => {
                          setBotEngine('mini');
                          setActiveTab('code');
                          setShowCustomCode(false);
                          setSelectedMiniServerMode(key);
                          addLog(`📍 Mini Bot Dedicated Routing: Locked to ${node.name}`, 'info');
                        }}
                        className={`p-2 rounded-xl text-left transition relative cursor-pointer group ${
                          isSelected
                            ? 'border-2 border-sky-400 bg-sky-500/25 ring-2 ring-sky-400/40 shadow-md'
                            : 'border border-slate-700/80 bg-slate-800/80 hover:bg-slate-700/60'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-0.5">
                          <span className="text-[9px] font-black uppercase tracking-wider flex items-center gap-1 text-sky-300">
                            <i className="fa-solid fa-robot text-[10px]"></i>
                            <span>{node.short}</span>
                          </span>
                          <span
                            className={`w-2 h-2 rounded-full ${
                              node.online ? 'bg-emerald-400' : 'bg-rose-500 animate-pulse'
                            }`}
                          ></span>
                        </div>

                        <div className="text-[11px] font-black text-white truncate flex items-center justify-between">
                          <span>SIGMA MINI</span>
                          <span className="text-[9px] font-mono text-slate-400 font-bold">
                            {node.ping ? `${node.ping}ms` : '--ms'}
                          </span>
                        </div>

                        <div className="text-[9px] text-slate-300 font-semibold truncate mt-0.5 flex items-center justify-between">
                          <span
                            className={`font-bold flex items-center gap-1 ${
                              node.online ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            <i className={`text-[8px] fa-solid ${node.online ? 'fa-circle-check' : 'fa-circle-xmark'}`}></i>
                            <span>{node.online ? 'Online' : 'Offline'}</span>
                          </span>
                          <span
                            className={`text-[8px] font-mono px-1.5 py-0.5 rounded flex items-center gap-1 ${
                              node.active > 0
                                ? 'bg-sky-500/25 border border-sky-500/50 text-sky-300 font-bold'
                                : 'bg-slate-900/60 border border-slate-700/50 text-slate-400'
                            }`}
                          >
                            <i className="fa-solid fa-link text-[7px]"></i>
                            <span>{node.active}/{node.maxSessions || 40}</span>
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <>
              {/* Master Auto Load-Balancer Card */}
              <button
                type="button"
                onClick={() => {
                  setBotEngine('main');
                  setSelectedServerMode('auto');
                  addLog('⚡ Smart Load-Balancer activated: Traffic distributed across all 49 Cloud Nodes (48 Heroku + 1 Railway)', 'info');
                }}
                className={`w-full mb-2.5 p-2.5 sm:p-3 rounded-xl text-left transition relative cursor-pointer shadow-md group ${
                  selectedServerMode === 'auto'
                    ? 'border-2 border-emerald-400 bg-gradient-to-r from-emerald-500/25 via-teal-500/20 to-sky-500/20 ring-2 ring-emerald-400/30'
                    : 'border border-slate-700/80 bg-slate-800/80 hover:bg-slate-700/60'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                    <i className="fa-solid fa-shuffle text-xs"></i> Smart Auto Load-Balancer
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-emerald-300 font-bold bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-500/30">
                      {totalPairedCount} Paired Active
                    </span>
                    {selectedServerMode === 'auto' && (
                      <i className="fa-solid fa-circle-check text-emerald-400 text-sm"></i>
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-200">
                  <span className="font-bold text-white text-[11px] sm:text-xs">
                    Dynamic Load-Balance &amp; Instant Failover (48 Heroku + 1 Railway)
                  </span>
                  <span className="text-[10px] text-emerald-300 font-semibold hidden sm:inline">
                    ⚡ High Speed Routing
                  </span>
                </div>
              </button>

              {/* Toggle Button to Show/Hide 49-Node Server Grid */}
              <button
                type="button"
                onClick={() => setShowServersGrid((prev) => !prev)}
                aria-expanded={showServersGrid}
                className="w-full py-2.5 px-3.5 rounded-xl border border-slate-700/80 bg-slate-800/75 hover:bg-slate-700/75 text-xs font-bold text-slate-100 flex items-center justify-between transition cursor-pointer shadow-sm"
              >
                <span className="flex items-center gap-2">
                  <i className="fa-solid fa-server text-sky-400 text-[11px]"></i>
                  <span>{showServersGrid ? 'Hide Servers' : `See Servers (${Object.keys(cluster).length} Nodes)`}</span>
                  {!showServersGrid && selectedServerMode !== 'auto' && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
                      Selected: {cluster[selectedServerMode]?.short || selectedServerMode}
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-2 text-[11px] text-emerald-300 font-semibold">
                  <span>{onlineNodesCount}/{Object.keys(cluster).length} Online</span>
                  <i className={`fa-solid ${showServersGrid ? 'fa-chevron-up' : 'fa-chevron-down'} text-[10px]`}></i>
                </span>
              </button>

              {/* Individual 61 Nodes Grid (Collapsed by default) */}
              {showServersGrid && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2.5">
                {Object.keys(cluster).map((key) => {
                  const node = cluster[key];
                  const isSelected = selectedServerMode === key;
                  const isRailway = key === 'railway';

                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => {
                        setBotEngine('main');
                        setSelectedServerMode(key);
                        addLog(`📍 Dedicated Routing: Locked to ${node.name}`, 'info');
                      }}
                      className={`p-2 rounded-xl text-left transition relative cursor-pointer group ${
                        isRailway ? 'col-span-2 sm:col-span-2' : ''
                      } ${
                        isSelected
                          ? isRailway
                            ? 'border-2 border-sky-400 bg-sky-500/25 ring-2 ring-sky-400/40 shadow-md'
                            : 'border-2 border-purple-400 bg-purple-500/25 ring-2 ring-purple-400/40 shadow-md'
                          : 'border border-slate-700/80 bg-slate-800/80 hover:bg-slate-700/60'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-0.5">
                        <span
                          className={`text-[9px] font-black uppercase tracking-wider flex items-center gap-1 ${
                            isRailway ? 'text-sky-300' : 'text-purple-300'
                          }`}
                        >
                          <i className={`text-[10px] ${isRailway ? 'fa-solid fa-server' : 'fa-brands fa-docker'}`}></i>
                          <span>{isRailway ? 'Railway Hub (Scale Engine)' : `Node ${node.id.replace('s', '')}`}</span>
                        </span>
                        <span
                          className={`w-2 h-2 rounded-full ${
                            node.online ? 'bg-emerald-400' : 'bg-rose-500 animate-pulse'
                          }`}
                        ></span>
                      </div>

                      <div className="text-[11px] font-black text-white truncate flex items-center justify-between">
                        <span>{isRailway ? 'Railway Cloud Engine' : node.short}</span>
                        <span className="text-[9px] font-mono text-slate-400 font-bold">
                          {node.ping ? `${node.ping}ms` : '--ms'}
                        </span>
                      </div>

                      <div className="text-[9px] text-slate-300 font-semibold truncate mt-0.5 flex items-center justify-between">
                        <span
                          className={`font-bold flex items-center gap-1 ${
                            node.online ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          <i className={`text-[8px] fa-solid ${node.online ? 'fa-circle-check' : 'fa-circle-xmark'}`}></i>
                          <span>{node.online ? 'Online' : 'Offline'}</span>
                        </span>
                        <div className="flex items-center gap-1">
                          <span
                            className={`text-[8px] font-mono px-1.5 py-0.5 rounded flex items-center gap-1 ${
                              node.active > 0
                                ? 'bg-teal-500/25 border border-teal-500/50 text-teal-300 font-bold'
                                : 'bg-slate-900/60 border border-slate-700/50 text-slate-400'
                            }`}
                          >
                            <i className="fa-solid fa-link text-[7px]"></i>
                            <span>{node.active} Paired</span>
                          </span>
                          {isRailway && (
                            <span className="text-[8px] px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-500/30 text-sky-300 font-bold">
                              Fast
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
                </div>
              )}
            </>
          )}
        </section>

        {/* =================================================================== */}
        {/* 4. COMPACT 2-COLUMN MOBILE TELEMETRY GRID                          */}
        {/* =================================================================== */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3.5">
          {/* CARD 1: BATTERY */}
          <article className="glass-slab p-3.5 sm:p-4 flex flex-col justify-between min-h-[140px] shadow-sm">
            <div className="flex items-center justify-between">
              <div
                className="w-8 h-8 rounded-xl flex items-center justify-center shadow-xs"
                style={{ background: 'radial-gradient(circle at 30% 25%, #ecfdf5 0%, #bbf7d0 70%, #86efac 100%)' }}
              >
                <i className="fa-solid fa-battery-three-quarters text-emerald-700 text-sm"></i>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                {batteryStatusText}
              </span>
            </div>

            <div className="flex items-end justify-between mt-2">
              <div>
                <div className="text-2xl font-extrabold text-slate-900 tracking-tight leading-none">
                  {batteryLevel}
                </div>
                <div className="text-[10px] font-semibold text-slate-500 mt-1 truncate">
                  {batteryCharging}
                </div>
              </div>

              {/* Mini Gauge */}
              <div className="relative w-12 h-12 flex items-center justify-center">
                <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 64 64">
                  <circle cx="32" cy="32" r="24" fill="none" stroke="rgba(167, 243, 208, 0.45)" stroke-width="5" />
                  <circle
                    cx="32"
                    cy="32"
                    r="24"
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray="150.79"
                    strokeDashoffset={batteryOffset}
                    className="transition-all duration-500"
                  />
                </svg>
                <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center shadow-2xs">
                  <i className="fa-solid fa-bolt text-emerald-600 text-xs"></i>
                </div>
              </div>
            </div>
          </article>

          {/* CARD 2: LIVE PUBLIC IP & NETWORK */}
          <article className="glass-slab p-3.5 sm:p-4 flex flex-col justify-between min-h-[140px] shadow-sm">
            <div className="flex items-center justify-between">
              <div
                className="w-8 h-8 rounded-xl flex items-center justify-center shadow-xs"
                style={{ background: 'radial-gradient(circle at 30% 25%, #f0f9ff 0%, #bae6fd 70%, #7dd3fc 100%)' }}
              >
                <i className="fa-solid fa-network-wired text-sky-700 text-sm"></i>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
                Public IP
              </span>
            </div>

            <div className="flex items-end justify-between mt-2">
              <div className="min-w-0 pr-1">
                <div className="text-xs sm:text-sm font-extrabold text-slate-900 tracking-tight leading-none truncate font-mono">
                  {publicIp}
                </div>
                <div className="text-[10px] font-bold text-slate-500 mt-1 truncate">
                  {ipLocation}
                </div>
              </div>

              <div className="relative w-12 h-12 flex items-center justify-center">
                <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 64 64">
                  <circle cx="32" cy="32" r="24" fill="none" stroke="rgba(186, 230, 253, 0.45)" stroke-width="5" />
                  <circle
                    cx="32"
                    cy="32"
                    r="24"
                    fill="none"
                    stroke="#0284c7"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray="150.79"
                    strokeDashoffset={pingOffset}
                    className="transition-all duration-500"
                  />
                </svg>
                <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center shadow-2xs">
                  <span className="text-[10px] font-extrabold text-sky-700">{pingMs}ms</span>
                </div>
              </div>
            </div>
          </article>

          {/* CARD 3: DEVICE OS & PLATFORM */}
          <article className="glass-slab p-3.5 sm:p-4 flex flex-col justify-between min-h-[140px] shadow-sm">
            <div className="flex items-center justify-between">
              <div
                className="w-8 h-8 rounded-xl flex items-center justify-center shadow-xs"
                style={{ background: 'radial-gradient(circle at 30% 25%, #f5f3ff 0%, #ddd6fe 70%, #c4b5fd 100%)' }}
              >
                <i className={`${deviceOsIcon} text-sm`}></i>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                Device OS
              </span>
            </div>

            <div className="flex items-end justify-between mt-2">
              <div className="min-w-0 pr-1">
                <div className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight leading-none truncate">
                  {deviceOs}
                </div>
                <div className="text-[10px] font-bold text-slate-500 mt-1 truncate">
                  {deviceBrowser} · Detected
                </div>
              </div>

              <div className="relative w-12 h-12 flex items-center justify-center">
                <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center shadow-2xs">
                  <i className="fa-solid fa-shield-halved text-indigo-600 text-sm"></i>
                </div>
              </div>
            </div>
          </article>

          {/* CARD 4: ANTI-SLEEP & CLOUD UPTIME */}
          <article className="glass-slab p-3.5 sm:p-4 flex flex-col justify-between min-h-[140px] shadow-sm">
            <div className="flex items-center justify-between">
              <div
                className="w-8 h-8 rounded-xl flex items-center justify-center shadow-xs"
                style={{ background: 'radial-gradient(circle at 30% 25%, #fff7ed 0%, #fed7aa 70%, #fdba74 100%)' }}
              >
                <i className="fa-solid fa-clock text-orange-700 text-sm"></i>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-800 border border-orange-200">
                24/7 Active
              </span>
            </div>

            <div className="flex items-end justify-between mt-2">
              <div>
                <div className="text-xl font-extrabold text-slate-900 tracking-tight leading-none font-mono">
                  99.9%
                </div>
                <div className="text-[10px] font-semibold text-slate-500 mt-1">
                  Anti-Sleep ON
                </div>
              </div>

              <div className="relative w-12 h-12 flex items-center justify-center">
                <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center shadow-2xs">
                  <i className="fa-solid fa-cloud text-orange-600 text-sm"></i>
                </div>
              </div>
            </div>
          </article>
        </section>

        {/* =================================================================== */}
        {/* 5. LIVE BROWSER & CLIENT API METRICS                               */}
        {/* =================================================================== */}
        <section className="glass-slab p-3.5 sm:p-4 shadow-md border border-white/60">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-600 text-xs shadow-xs">
                <i className="fa-solid fa-code"></i>
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 tracking-tight">
                  Live Browser &amp; Device APIs
                </h3>
                <p className="text-[10px] text-slate-500 font-medium">Real-time client hardware &amp; navigator specs</p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1 shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>Live API</span>
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {/* 1: Public IP */}
            <div className="p-2.5 rounded-xl bg-white/75 border border-slate-200/80 shadow-xs flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-600 text-xs flex-shrink-0">
                <i className="fa-solid fa-network-wired"></i>
              </div>
              <div className="min-w-0">
                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Public IP</div>
                <div className="text-xs font-extrabold text-slate-800 truncate font-mono">{publicIp}</div>
              </div>
            </div>

            {/* 2: System OS */}
            <div className="p-2.5 rounded-xl bg-white/75 border border-slate-200/80 shadow-xs flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 text-xs flex-shrink-0">
                <i className={deviceOsIcon}></i>
              </div>
              <div className="min-w-0">
                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">System OS</div>
                <div className="text-xs font-extrabold text-slate-800 truncate">{deviceOs}</div>
              </div>
            </div>

            {/* 3: Browser */}
            <div className="p-2.5 rounded-xl bg-white/75 border border-slate-200/80 shadow-xs flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-teal-50 border border-teal-100 flex items-center justify-center text-teal-600 text-xs flex-shrink-0">
                <i className="fa-solid fa-compass"></i>
              </div>
              <div className="min-w-0">
                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Browser</div>
                <div className="text-xs font-extrabold text-slate-800 truncate">{deviceBrowser}</div>
              </div>
            </div>

            {/* 4: Screen */}
            <div className="p-2.5 rounded-xl bg-white/75 border border-slate-200/80 shadow-xs flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-cyan-50 border border-cyan-100 flex items-center justify-center text-cyan-600 text-xs flex-shrink-0">
                <i className="fa-solid fa-display"></i>
              </div>
              <div className="min-w-0">
                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Screen</div>
                <div className="text-xs font-extrabold text-slate-800 truncate font-mono">{screenRes}</div>
              </div>
            </div>

            {/* 5: Battery API */}
            <div className="p-2.5 rounded-xl bg-white/75 border border-slate-200/80 shadow-xs flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 text-xs flex-shrink-0">
                <i className="fa-solid fa-battery-half"></i>
              </div>
              <div className="min-w-0">
                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Battery API</div>
                <div className="text-xs font-extrabold text-slate-800 truncate">{batteryLevel}</div>
              </div>
            </div>

            {/* 6: CPU Cores */}
            <div className="p-2.5 rounded-xl bg-white/75 border border-slate-200/80 shadow-xs flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600 text-xs flex-shrink-0">
                <i className="fa-solid fa-microchip"></i>
              </div>
              <div className="min-w-0">
                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">CPU Cores</div>
                <div className="text-xs font-extrabold text-slate-800 truncate">{cpuCores}</div>
              </div>
            </div>

            {/* 7: RAM */}
            <div className="p-2.5 rounded-xl bg-white/75 border border-slate-200/80 shadow-xs flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 text-xs flex-shrink-0">
                <i className="fa-solid fa-memory"></i>
              </div>
              <div className="min-w-0">
                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Memory RAM</div>
                <div className="text-xs font-extrabold text-slate-800 truncate">{deviceRam}</div>
              </div>
            </div>

            {/* 8: Location */}
            <div className="p-2.5 rounded-xl bg-white/75 border border-slate-200/80 shadow-xs flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 text-xs flex-shrink-0">
                <i className="fa-solid fa-location-dot"></i>
              </div>
              <div className="min-w-0">
                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Location / ISP</div>
                <div className="text-xs font-extrabold text-slate-800 truncate">{ipLocation}</div>
              </div>
            </div>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 6. BOT COMMANDS SHOWCASE                                           */}
        {/* =================================================================== */}
        <section className="glass-slab p-4 sm:p-5 shadow-md border border-white/60">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 mb-3.5">
            <div>
              <div className="flex items-center gap-1.5 mb-0.5">
                <i className="fa-solid fa-terminal text-emerald-600 text-xs"></i>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900">Popular Commands</h3>
              </div>
              <p className="text-[11px] text-slate-500">Kisi bhi command par click karein foran copy ho jayegi:</p>
            </div>

            {/* Filter Chips */}
            <div className="flex items-center gap-1 flex-wrap">
              {(['all', 'music', 'ai', 'group', 'fun'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCommandFilter(cat)}
                  className={`px-2.5 py-1 rounded-full text-[11px] cursor-pointer transition capitalize ${
                    commandFilter === cat
                      ? 'bg-emerald-500 text-white font-bold shadow-xs'
                      : 'text-slate-600 bg-white/80 hover:bg-white font-semibold'
                  }`}
                >
                  {cat === 'all' ? 'All' : cat === 'music' ? 'Media' : cat === 'fun' ? 'Greetings' : cat.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {/* Commands Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {filteredCommands.map((item, idx) => (
              <div
                key={idx}
                onClick={() => copyCommand(item.cmd)}
                className="p-2.5 rounded-xl bg-white/70 hover:bg-white border border-slate-200/80 transition cursor-pointer shadow-xs group active:scale-95"
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-800">
                  <span className="font-mono text-emerald-700 truncate">{item.cmd}</span>
                  <i
                    className={`text-[10px] ${
                      copiedToast === item.cmd
                        ? 'fa-solid fa-check text-emerald-600'
                        : 'fa-regular fa-copy text-slate-400 group-hover:text-emerald-500'
                    }`}
                  ></i>
                </div>
                <p className="text-[10px] text-slate-500 mt-0.5 truncate">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* =================================================================== */}
        {/* 7. OFFICIAL DEVELOPER & CONTACT HUB                                */}
        {/* =================================================================== */}
        <section className="glass-slab p-3.5 sm:p-4 shadow-md border border-white/60">
          <div className="flex items-center justify-between gap-2 mb-3 pb-2.5 border-b border-slate-200/60">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-600 text-xs shadow-xs">
                <i className="fa-solid fa-address-card"></i>
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 tracking-tight">
                  Official Developer &amp; Contact Hub
                </h3>
                <p className="text-[10px] text-slate-500 font-medium">Real-time profile &amp; verified contact links</p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1 shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>API Synced</span>
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4">
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <div className="relative flex-shrink-0">
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full p-[2px] bg-gradient-to-tr from-orange-400 via-pink-500 to-indigo-500 shadow-md">
                  <img
                    src={AVATAR_IMAGE}
                  onError={(e) => { (e.currentTarget as HTMLImageElement).src = AVATAR_FALLBACK; }}
                    alt="Muhammad Saqib"
                    className="w-full h-full object-cover rounded-full border border-white"
                  />
                </div>
                <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white"></span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">Muhammad Saqib</h4>
                  <i className="fa-solid fa-circle-check text-sky-500 text-xs" title="Verified Creator"></i>
                </div>
                <p className="text-[10px] sm:text-[11px] font-semibold text-slate-500 truncate">
                  Full-Stack Engineer &amp; Cyber Security Specialist
                </p>
                <div className="flex items-center gap-2 mt-0.5 text-[9px] sm:text-[10px] text-slate-400 font-medium">
                  <span className="flex items-center gap-1">
                    <i className="fa-solid fa-location-dot text-rose-500"></i> Gojra, Faisalabad, Pakistan
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 w-full sm:w-auto">
              <a
                href="https://wa.me/923464616487"
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 sm:px-3 sm:py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition text-center shadow-xs active:scale-95 group flex flex-col items-center justify-center cursor-pointer"
              >
                <i className="fa-brands fa-whatsapp text-emerald-600 text-sm group-hover:scale-110 transition-transform"></i>
                <span className="text-[9px] sm:text-[10px] font-extrabold text-emerald-800 mt-0.5">WhatsApp</span>
              </a>

              <a
                href="https://www.mrsaqib.me"
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 sm:px-3 sm:py-2 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 transition text-center shadow-xs active:scale-95 group flex flex-col items-center justify-center cursor-pointer"
              >
                <i className="fa-solid fa-globe text-sky-600 text-sm group-hover:scale-110 transition-transform"></i>
                <span className="text-[9px] sm:text-[10px] font-extrabold text-sky-800 mt-0.5">Portfolio</span>
              </a>

              <a
                href="https://www.instagram.com/mr_saqib242"
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 sm:px-3 sm:py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 transition text-center shadow-xs active:scale-95 group flex flex-col items-center justify-center cursor-pointer"
              >
                <i className="fa-brands fa-instagram text-rose-600 text-sm group-hover:scale-110 transition-transform"></i>
                <span className="text-[9px] sm:text-[10px] font-extrabold text-rose-800 mt-0.5">Instagram</span>
              </a>
            </div>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 8. COMPACT LIVE TERMINAL LOGS                                      */}
        {/* =================================================================== */}
        <section className="glass-slab p-3.5 sm:p-4 shadow-md border border-white/60">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span className="text-xs font-bold text-slate-800">Live Bot Activity Feed</span>
            </div>
            <button
              type="button"
              onClick={() => setTerminalLogs([])}
              className="glass-pill px-2.5 py-0.5 rounded-full text-[10px] font-semibold text-slate-600 hover:text-slate-900 transition cursor-pointer"
            >
              Clear
            </button>
          </div>

          <div ref={terminalBoxRef} className="terminal-console rounded-xl p-3 h-28 overflow-y-auto text-[11px] text-slate-200 space-y-1 bg-slate-950 font-mono shadow-inner">
            {terminalLogs.map((log) => (
              <div
                key={log.id}
                className={
                  log.type === 'success'
                    ? 'text-emerald-400 font-semibold'
                    : log.type === 'error'
                    ? 'text-rose-400 font-semibold'
                    : 'text-sky-300'
                }
              >
                [{log.time}] {log.text}
              </div>
            ))}
          </div>
        </section>

        {/* =================================================================== */}
        {/* 9. WHATSAPP BOT GUIDE, FEATURES & FAQ (Rich SSR SEO Authority)     */}
        {/* =================================================================== */}
        <section aria-label="Free 24/7 WhatsApp Bot Guide and FAQ" className="glass-slab p-4 sm:p-6 shadow-md border border-white/60 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-black text-slate-900">
              Free 24/7 Multi-Device WhatsApp Bot — Complete Guide &amp; FAQ
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <a href="/press" className="text-emerald-700 hover:underline">
                Press Kit &amp; Facts
              </a>
              <span className="text-slate-300">|</span>
              <a href="/mini" className="text-teal-700 hover:underline">
                Sigma Mini
              </a>
              <span className="text-slate-300">|</span>
              <a href="/referral" className="text-amber-700 hover:underline">
                Join Refferal Giveaway
              </a>
              <span className="text-slate-300">|</span>
              <a href="https://www.mrsaqib.me/tools" target="_blank" rel="noopener noreferrer" className="text-sky-700 hover:underline">
                Developer Tools OS
              </a>
            </div>
          </div>

          <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
            <strong>Saqib MD WhatsApp Bot</strong> is a free, cloud-hosted 24/7 WhatsApp automation and AI assistant built by{' '}
            <a href="https://www.mrsaqib.me/" target="_blank" rel="noopener noreferrer" className="font-bold text-slate-900 underline hover:text-emerald-700">
              Muhammad Saqib (Mr Saqib / mrsaqib242)
            </a>
            . Powered by <strong>49 Main Cluster nodes</strong> and <strong>74 Sigma Mini Cluster nodes</strong> on Baileys Multi-Device WebSockets, you can activate a working WhatsApp bot directly from your browser using an 8-digit Linked Devices pairing code or QR scan — no Termux commands, no VPS bills, and no keeping your phone permanently online.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-left">
            <div className="p-3 rounded-xl bg-white/80 border border-emerald-100 shadow-2xs space-y-1">
              <p className="text-[11px] font-extrabold text-emerald-800">Zero VPS / Termux</p>
              <p className="text-[11px] text-slate-600 leading-snug">
                Connect in 30 seconds on any Android, iPhone, or desktop browser.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-white/80 border border-sky-100 shadow-2xs space-y-1">
              <p className="text-[11px] font-extrabold text-sky-800">123 Cloud Nodes</p>
              <p className="text-[11px] text-slate-600 leading-snug">
                Auto-failover routing across 49 Main Bot &amp; 74 Mini Bot servers.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-white/80 border border-amber-100 shadow-2xs space-y-1">
              <p className="text-[11px] font-extrabold text-amber-800">700+ Commands</p>
              <p className="text-[11px] text-slate-600 leading-snug">
                AI chat, YouTube/TikTok/IG downloads, stickers &amp; anti-link shields.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-white/80 border border-rose-100 shadow-2xs space-y-1">
              <p className="text-[11px] font-extrabold text-rose-800">Custom Bot Studio</p>
              <p className="text-[11px] text-slate-600 leading-snug">
                Customize your own branded WhatsApp bot prefix &amp; modules anytime.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1 text-left">
            <article className="p-3.5 rounded-xl bg-white/85 border border-slate-200/70 space-y-1">
              <h3 className="text-xs font-black text-slate-900">
                How do I connect a free 24/7 WhatsApp bot online?
              </h3>
              <p className="text-[11.5px] text-slate-600 leading-relaxed">
                Pick Main Bot (61 Nodes) or Mini Bot (20 Nodes) above, enter your WhatsApp number with country code, click Get Code, then paste the 8-character code inside WhatsApp &rarr; Linked Devices &rarr; Link with phone number instead.
              </p>
            </article>
            <article className="p-3.5 rounded-xl bg-white/85 border border-slate-200/70 space-y-1">
              <h3 className="text-xs font-black text-slate-900">
                Does the WhatsApp bot stay online if my phone is off?
              </h3>
              <p className="text-[11.5px] text-slate-600 leading-relaxed">
                Yes. Because linking uses WhatsApp&apos;s official Multi-Device session protocol, our cloud cluster handles messages, AI replies, and downloads 24/7 even when your handset is offline.
              </p>
            </article>
            <article className="p-3.5 rounded-xl bg-white/85 border border-slate-200/70 space-y-1">
              <h3 className="text-xs font-black text-slate-900">
                What is the difference between Main Bot &amp; Sigma Mini Bot?
              </h3>
              <p className="text-[11.5px] text-slate-600 leading-relaxed">
                Main Bot (61 nodes) offers the complete 700+ plugin suite including heavy media processing and advanced group moderation, while Sigma Mini Bot (74 nodes) specializes in ultra-fast response latency and custom bot creation.
              </p>
            </article>
            <article className="p-3.5 rounded-xl bg-white/85 border border-slate-200/70 space-y-1">
              <h3 className="text-xs font-black text-slate-900">
                Is linking my number with this WhatsApp bot safe?
              </h3>
              <p className="text-[11.5px] text-slate-600 leading-relaxed">
                Yes. Pairing requires no account password and runs through encrypted Multi-Device keys; you retain 100% control and can unlink the connected bot device directly inside WhatsApp Settings at any time.
              </p>
            </article>
          </div>
        </section>

        <footer className="pt-1 pb-4 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
          <div className="glass-pill rounded-full px-4 py-2 flex flex-wrap items-center justify-center gap-3 shadow-xs text-center">
            <span className="font-bold text-slate-800 flex items-center gap-1.5">
              <i className="fa-solid fa-shield-halved text-emerald-600"></i>
              <strong>MR SAQIB MD</strong>
            </span>
            <span className="text-slate-300 hidden sm:inline">|</span>
            <a
              href="https://www.mrsaqib.me"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-slate-700 hover:text-slate-900 transition flex items-center gap-1"
            >
              <i className="fa-solid fa-globe text-sky-600"></i>
              <span>mrsaqib.me</span>
            </a>
          </div>
          <p className="text-[10px] text-slate-400">
            © 2026 MR SAQIB MD · Designed by{' '}
            <span className="font-semibold text-slate-600">Muhammad Saqib</span> · All Rights Reserved
          </p>
        </footer>
      </main>
    </div>
  );
}
