'use client';

import { useState } from 'react';
import { ImagePlus, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabaseClients';

export function ImageKitUploader({
  currentUrl,
  onUploaded
}: {
  currentUrl: string;
  onUploaded: (cdnUrl: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');

    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
      setError('Sirf JPG, PNG ya WebP image upload karein.');
      return;
    }
    if (file.size > 2.5 * 1024 * 1024) {
      setError('Image size 2.5 MB se kam hona zaroori hai.');
      return;
    }

    setUploading(true);
    try {
      const supabase = getSupabaseBrowser();
      const { data: sessData } = await supabase.auth.getSession();
      const token = sessData.session?.access_token;
      if (!token) throw new Error('Session expired — please sign in again.');

      const authRes = await fetch('/api/imagekit-auth', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const authJson = await authRes.json();
      if (!authRes.ok || !authJson.signature) {
        throw new Error(authJson.error || 'ImageKit auth failed.');
      }

      const form = new FormData();
      form.append('file', file);
      form.append('fileName', `menu_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '')}`);
      form.append('folder', '/sigma-mini-menus');
      form.append('publicKey', authJson.publicKey);
      form.append('signature', authJson.signature);
      form.append('expire', String(authJson.expire));
      form.append('token', authJson.token);
      form.append('useUniqueFileName', 'true');

      const uploadRes = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
        method: 'POST',
        body: form
      });
      const uploaded = await uploadRes.json();
      if (!uploadRes.ok || !uploaded?.url) {
        throw new Error(uploaded?.message || 'ImageKit upload failed.');
      }

      onUploaded(uploaded.url);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-3">
      <label className="block border-2 border-dashed border-sky-500/35 hover:border-sky-400/70 rounded-2xl p-5 text-center cursor-pointer bg-slate-900/50 transition">
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleFileChange}
          disabled={uploading}
          className="hidden"
        />
        <div className="flex flex-col items-center gap-2">
          {uploading ? (
            <>
              <Loader2 className="w-8 h-8 text-sky-400 animate-spin" />
              <p className="text-sm font-semibold text-sky-300">Uploading to ImageKit CDN...</p>
            </>
          ) : (
            <>
              <ImagePlus className="w-8 h-8 text-sky-400" />
              <p className="text-sm font-semibold text-slate-200">
                Click karke Bot Menu Picture upload karein (Max 2.5 MB)
              </p>
              <p className="text-xs text-slate-400">JPG / PNG / WebP • Powered by ImageKit CDN</p>
            </>
          )}
        </div>
      </label>

      {currentUrl && (
        <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={currentUrl}
            alt="Menu Preview"
            className="w-16 h-16 rounded-xl object-cover border border-emerald-400/40"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> ImageKit CDN Active
            </p>
            <p className="text-[11px] text-slate-400 truncate">{currentUrl}</p>
          </div>
        </div>
      )}

      {error && (
        <p className="text-xs text-rose-400 flex items-center gap-1.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
