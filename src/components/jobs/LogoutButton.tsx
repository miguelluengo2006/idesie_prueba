'use client';

import { LogOut } from 'lucide-react';
import { JOB_BOARD_PATH } from '@/lib/jobBoard';

export default function LogoutButton() {
  return (
    <button
      type="button"
      onClick={async () => {
        await fetch('/api/alumni/logout', { method: 'POST' }).catch(() => null);
        window.location.replace(JOB_BOARD_PATH);
      }}
      className="inline-flex items-center gap-2 rounded-full border border-[#fff]/30 px-4 min-h-10 text-sm font-semibold hover:bg-[#fff] hover:text-[#0a1f44] transition-colors cursor-pointer"
    >
      <LogOut className="w-4 h-4" aria-hidden="true" /> Salir
    </button>
  );
}
