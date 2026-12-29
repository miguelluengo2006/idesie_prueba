'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileUp, Loader2, RefreshCw } from 'lucide-react';

export const dateLabel = (iso: string) => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));

/** Sube el archivo directamente al almacenamiento privado con un permiso de un solo uso. Informa del progreso. */
async function uploadFile(file: File, kind: 'doc' | 'receipt', onProgress: (pct: number) => void): Promise<string> {
  const res = await fetch('/api/students/uploads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, name: file.name, type: file.type, size: file.size }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'No se pudo preparar la subida.');
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', json.url);
    xhr.setRequestHeader('Content-Type', file.type);
    xhr.setRequestHeader('x-upsert', 'false');
    // La pasarela de Supabase pide la clave pública; el permiso real va en el token firmado de la URL
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (anon) {
      xhr.setRequestHeader('apikey', anon);
      xhr.setRequestHeader('Authorization', `Bearer ${anon}`);
    }
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('La subida ha fallado. Inténtalo de nuevo.')));
    xhr.onerror = () => reject(new Error('Se ha cortado la conexión. Inténtalo de nuevo.'));
    xhr.send(file);
  });
  return json.path as string;
}

export function StatusPill({ tone, children }: { tone: 'ok' | 'warn' | 'wait' | 'muted'; children: React.ReactNode }) {
  const cls = {
    ok: 'bg-[#e6f4ea] text-[#1e6b34]',
    warn: 'bg-[#fdecea] text-[#b42318]',
    wait: 'bg-[#e8f0ff] text-[#0052cc]',
    muted: 'bg-[#0a1f44]/[0.06] text-[#0d1522]/65',
  }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${cls}`}>{children}</span>;
}

export function FilePicker({ label, about, busy, progress, onFile, variant = 'primary' }: { label: string; /** Qué documento es, para el lector de pantalla */ about?: string; busy: boolean; progress: number; onFile: (f: File) => void; variant?: 'primary' | 'ghost' }) {
  const ref = useRef<HTMLInputElement>(null);
  const cls =
    variant === 'primary'
      ? 'bg-[#0063e6] text-[#fff] hover:bg-[#0052cc]'
      : 'bg-[#fff] text-[#0a1f44] ring-1 ring-[#0a1f44]/15 hover:ring-[#0063e6]/50';
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onFile(f);
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => ref.current?.click()}
        className={`inline-flex items-center justify-center gap-2 rounded-full min-h-11 px-4 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-80 disabled:cursor-wait ${cls}`}
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : variant === 'primary' ? <FileUp className="w-4 h-4" aria-hidden="true" /> : label === 'Subir' ? <FileUp className="w-4 h-4" aria-hidden="true" /> : <RefreshCw className="w-4 h-4" aria-hidden="true" />}
        {busy ? `Subiendo ${progress}%` : label}{about && <span className="sr-only"> {about}</span>}
      </button>
    </>
  );
}

export const post = (url: string, body: unknown) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** Subir un archivo y registrarlo: qué se está subiendo, cuánto lleva y el error de cada uno. */
export function useUpload() {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  async function upload(key: string, file: File, kind: 'doc' | 'receipt', register: (path: string) => Promise<Response>) {
    setBusyId(key);
    setProgress(0);
    setErrors((e) => ({ ...e, [key]: '' }));
    try {
      const path = await uploadFile(file, kind, setProgress);
      const res = await register(path);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'No se pudo guardar.');
      router.refresh();
    } catch (err) {
      setErrors((e) => ({ ...e, [key]: err instanceof Error ? err.message : 'No se pudo subir.' }));
    } finally {
      setBusyId(null);
    }
  }
  return { busyId, progress, errors, setErrors, upload };
}
