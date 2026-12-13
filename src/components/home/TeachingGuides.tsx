import { ChevronDown, Download, FileText } from 'lucide-react';
import { formatSize, subjectCount, type GuideBook } from '@/lib/guides';

/**
 * Las guías docentes de un máster en un único PDF: botón de descarga y, desplegable, el índice por módulos.
 * Cada asignatura abre el mismo PDF en la página de su guía (#page=N), así no hay decenas de archivos sueltos.
 */
export default function TeachingGuides({ book }: { book: GuideBook }) {
  const subjects = subjectCount(book);
  return (
    <div className="rounded-2xl bg-[var(--card,#eef3fc)] overflow-hidden">
      <a href={book.href} download className="group flex items-center gap-4 p-5 md:p-6 hover:bg-[#0063e6]/5 transition-colors">
        <span className="w-12 h-12 shrink-0 rounded-xl bg-[#0063e6] text-[#fff] grid place-items-center" aria-hidden="true">
          <FileText className="w-6 h-6" strokeWidth={1.7} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block font-kinetic font-bold text-lg text-[#0a1f44] leading-snug">Guías docentes · {book.program}</span>
          <span className="block text-sm text-[#0d1522]/65 mt-1">
            {subjects} asignaturas en {book.modules.length} módulos · {book.pages} páginas · PDF {formatSize(book.sizeKb)}
          </span>
        </span>
        <span className="hidden sm:inline-flex items-center gap-2 rounded-full bg-[#0a1f44] text-[#fff] px-4 py-2.5 text-sm font-semibold group-hover:bg-[#0063e6] transition-colors">
          Descargar <Download className="w-4 h-4" aria-hidden="true" />
        </span>
        <Download className="sm:hidden w-5 h-5 shrink-0 text-[#0063e6]" aria-hidden="true" />
      </a>

      <details className="group border-t border-[#0a1f44]/10 [&_summary::-webkit-details-marker]:hidden">
        <summary className="flex items-center justify-between gap-3 cursor-pointer px-5 md:px-6 py-3.5 text-sm font-semibold text-[#0052cc]">
          Ver el índice y abrir una asignatura
          <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="px-5 md:px-6 pb-5 grid sm:grid-cols-2 gap-x-8 gap-y-4">
          {book.modules.map((m) => (
            <div key={m.code}>
              <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#0063e6]">
                {m.code} · {m.name}
              </p>
              <ul className="mt-1.5 space-y-0.5">
                {m.subjects.map((s) => (
                  <li key={s.code}>
                    <a
                      href={`${book.href}#page=${s.page}`}
                      target="_blank"
                      rel="noopener"
                      className="flex gap-2 rounded-md px-2 py-1 -mx-2 text-sm text-[#0d1522]/80 hover:bg-[#fff] hover:text-[#0a1f44]"
                    >
                      <span className="flex-1">{s.title}</span>
                      <span className="text-xs text-[#0d1522]/50 tabular-nums shrink-0 pt-0.5">{s.ects} ECTS</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
