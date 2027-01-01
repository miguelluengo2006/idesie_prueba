import { initials } from '@/components/portal/Avatar';
import { WINDOW_MS } from '@/lib/chatView';

const COLORS = ['#2767d8', '#0f7f86', '#6d55c9', '#b04a72', '#a3611a', '#3d6b8f'];
const colorOf = (name: string) => COLORS[[...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % COLORS.length];

/** Iniciales con el color de cada persona. Con `until`, un anillo enseña cuánto queda de las 24 horas para contestarle. */
export default function ChatAvatar({ name, size = 48, until }: { name: string; size?: number; until?: number | null }) {
  const face = <span className="ch-avatar" style={{ width: size, height: size, fontSize: Math.round(size / 2.9), background: colorOf(name) }}>{initials(name)}</span>;
  if (until === undefined) return <span aria-hidden="true" className="shrink-0">{face}</span>;
  const left = until ? Math.max(0.03, Math.min(1, (until - Date.now()) / WINDOW_MS)) : 0;
  return <span aria-hidden="true" className="ch-ring" style={{ '--left': left, '--ring': left < 0.25 ? 'var(--ch-soon)' : 'var(--signal)' } as React.CSSProperties}>{face}</span>;
}
