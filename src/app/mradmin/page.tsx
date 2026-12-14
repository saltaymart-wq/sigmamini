'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { PortalShell } from '@/components/PortalShell';
import { MasterAdminGate } from '@/components/mradmin/MasterAdminGate';
import { getSupabaseBrowser } from '@/lib/supabaseClients';
import { apiUrl } from '@/lib/clientHelpers';
import { Loader2 } from 'lucide-react';

/**
 * Zero-Knowledge Master Admin Page
 *
 * Uses React dynamic code-splitting so that the entire MasterAdminDashboard
 * (components, tables, schemas, metrics, controls) is compiled into a
 * completely isolated chunk.
 *
 * The client browser NEVER downloads the MasterAdminDashboard chunk until
 * the backend confirms authentication (via Master Key OR Superadmin Email).
 */
const MasterAdminDashboard = dynamic(
  () => import('@/components/mradmin/MasterAdminDashboard'),
  {
    ssr: false,
    loading: () => (
      <div className="py-24 text-center">
        <Loader2 className="w-8 h-8 text-[#0b8d70] animate-spin mx-auto mb-3" />
        <p className="text-xs font-semibold text-[#5c708e]">Decrypting Master Terminal...</p>
      </div>
    )
  }
);

export default function MasterAdminPage() {
  const [masterKey, setMasterKey] = useState('');
  const [isAuthed, setIsAuthed] = useState(false);
  const [checkingSaved, setCheckingSaved] = useState(true);

  useEffect(() => {
    let active = true;

    async function verifyExistingSession() {
      const headers: Record<string, string> = {};
      const savedKey = typeof window !== 'undefined' ? localStorage.getItem('sigma_mradmin_key') || '' : '';
      if (savedKey) headers['x-master-key'] = savedKey;

      try {
        const supabase = getSupabaseBrowser();
        const { data: sess } = await supabase.auth.getSession();
        if (sess.session?.access_token) {
          headers['Authorization'] = `Bearer ${sess.session.access_token}`;
        }
      } catch {
        // ignore if no supabase session
      }

      if (!headers['x-master-key'] && !headers['Authorization']) {
        if (active) setCheckingSaved(false);
        return;
      }

      try {
        const res = await fetch(apiUrl('/api/admin/mradmin'), { headers });
        const data = await res.json();
        if (active && res.ok && data?.success) {
          if (savedKey) setMasterKey(savedKey);
          setIsAuthed(true);
        } else if (savedKey) {
          localStorage.removeItem('sigma_mradmin_key');
        }
      } catch {
        if (savedKey) localStorage.removeItem('sigma_mradmin_key');
      } finally {
        if (active) setCheckingSaved(false);
      }
    }

    void verifyExistingSession();
    return () => {
      active = false;
    };
  }, []);

  function handleLogout() {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('sigma_mradmin_key');
    }
    setMasterKey('');
    setIsAuthed(false);
  }

  function handleAuthSuccess(key: string) {
    setMasterKey(key);
    setIsAuthed(true);
  }

  return (
    <PortalShell brandName="Master Admin" showCreateCta={false}>
      {checkingSaved ? (
        <div className="py-24 text-center">
          <Loader2 className="w-8 h-8 text-[#0b8d70] animate-spin mx-auto mb-3" />
          <p className="text-xs font-semibold text-[#5c708e]">Verifying Zero-Knowledge Credentials...</p>
        </div>
      ) : !isAuthed ? (
        <MasterAdminGate onAuthSuccess={handleAuthSuccess} />
      ) : (
        <MasterAdminDashboard masterKey={masterKey} onLogout={handleLogout} />
      )}
    </PortalShell>
  );
}
