import { cn } from '@/lib/utils';

export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '·';

export default function Avatar({ name, on, size = 44, className }: { name: string; on?: boolean; size?: number; className?: string }) {
  return <span aria-hidden="true" className={cn('pn-avatar shrink-0', on && 'pn-avatar-alert', className)} style={{ width: size, height: size, fontSize: Math.round(size / 2.8) }}>{initials(name)}</span>;
}
