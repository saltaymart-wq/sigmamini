'use client';

import { useState } from 'react';
import { ImagePlus, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabaseClients';
import { apiUrl } from '@/lib/clientHelpers';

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

      const authRes = await fetch(apiUrl('/api/imagekit-auth'), {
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
      <label className="block border-2 border-dashed border-[#0ec89c]/45 hover:border-[#0ec89c] rounded-[22px] p-5 text-center cursor-pointer bg-white/55 hover:bg-white/75 transition shadow-sm">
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
              <Loader2 className="w-8 h-8 text-[#0b8d70] animate-spin" />
              <p className="text-sm font-bold text-[#141d30]">Uploading photo...</p>
            </>
          ) : (
            <>
              <div className="w-11 h-11 rounded-2xl frosted-mint-card flex items-center justify-center">
                <ImagePlus className="w-5 h-5 text-[#0b8d70]" />
              </div>
              <p className="text-sm font-bold text-[#141d30]">
                Tap karke Bot Menu Picture upload karein
              </p>
              <p className="text-xs text-[#5c708e]">JPG / PNG / WebP · Max 2.5 MB</p>
            </>
          )}
        </div>
      </label>

      {currentUrl && (
        <div className="frosted-mint-card flex items-center gap-3 p-3 rounded-2xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={currentUrl}
            alt="Menu Preview"
            className="w-14 h-14 rounded-xl object-cover border border-white/90 shadow-sm shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold text-[#0b8d70] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" /> Photo Ready
            </p>
            <p className="text-[11px] text-[#526582] truncate">{currentUrl}</p>
          </div>
        </div>
      )}

      {error && (
        <p className="text-xs font-semibold text-rose-600 flex items-center gap-1.5 bg-rose-50/80 border border-rose-200 rounded-xl px-3 py-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
