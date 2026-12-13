import { Download, FileText } from 'lucide-react';
import type { TeachingGuide } from '@/lib/guides';

/** Lista de guías docentes descargables: código, título, créditos y dedicación. Sirve en campo blanco o tintado. */
export default function TeachingGuides({ guides, showProgram = false }: { guides: TeachingGuide[]; showProgram?: boolean }) {
  return (
    <ul className="grid gap-3">
      {guides.map((g) => (
        <li key={g.code}>
          <a
            href={g.href}
            download
            className="group flex items-center gap-4 rounded-2xl bg-[var(--card,#eef3fc)] px-5 py-4 ring-1 ring-transparent hover:ring-[#0063e6] transition-shadow"
          >
            <FileText className="w-6 h-6 shrink-0 text-[#0063e6]" strokeWidth={1.7} aria-hidden="true" />
            <span className="flex-1 min-w-0">
              <span className="block text-xs font-semibold tracking-[0.12em] uppercase text-[#0d1522]/55">
                {g.code}
                {showProgram ? ` · ${g.program}` : ''}
              </span>
              <span className="block font-semibold text-[#0a1f44] leading-snug mt-0.5">{g.title}</span>
              <span className="block text-sm text-[#0d1522]/65 mt-1">
                {g.ects} ECTS · {g.character} · {g.hours}
              </span>
            </span>
            <span className="hidden sm:inline text-xs text-[#0d1522]/55 shrink-0">PDF · {g.sizeKb} KB</span>
            <Download className="w-5 h-5 shrink-0 text-[#0d1522]/45 group-hover:text-[#0063e6] transition-colors" aria-hidden="true" />
            <span className="sr-only">Descargar guía docente en PDF</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
