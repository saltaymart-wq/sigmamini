'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { PortalShell } from '@/components/PortalShell';
import { MasterAdminGate } from '@/components/mradmin/MasterAdminGate';
import { Loader2 } from 'lucide-react';

/**
 * Zero-Knowledge Master Admin Page
 *
 * Uses React dynamic code-splitting so that the entire MasterAdminDashboard
 * (components, tables, schemas, metrics, controls) is compiled into a
 * completely isolated chunk.
 *
 * The client browser NEVER downloads the MasterAdminDashboard chunk until
 * the user has authenticated with the verified master password.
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
    // Check if a valid master key was previously saved in this browser
    const saved = typeof window !== 'undefined' ? localStorage.getItem('sigma_mradmin_key') || '' : '';
    if (!saved) {
      setCheckingSaved(false);
      return;
    }

    // Verify key with backend before loading the chunk
    fetch('/api/admin/mradmin', {
      headers: { 'x-master-key': saved }
    })
      .then((res) => res.json())
      .then((data) => {
        if (data && data.success) {
          setMasterKey(saved);
          setIsAuthed(true);
        } else {
          localStorage.removeItem('sigma_mradmin_key');
        }
      })
      .catch(() => {
        localStorage.removeItem('sigma_mradmin_key');
      })
      .finally(() => {
        setCheckingSaved(false);
      });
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
