'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import type { Lead } from '@/app/portal/leads/context';
import type { Cohort } from '@/lib/admissions';
import { statusMeta, leadInterest, timeAgo } from '@/components/portal/leadMeta';
import { PHASES, URGENT_RING, buildGraph, type GraphNode, type GroupBy, type LeadNode, type Range } from './buildGraph';

// El lienzo usa canvas y window: solo en el navegador
const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), { ssr: false });

const GROUPS: { id: GroupBy; label: string }[] = [
  { id: 'country', label: 'País' },
  { id: 'program', label: 'Programa' },
  { id: 'origin', label: 'Origen' },
  { id: 'cohort', label: 'Convocatoria' },
];
const RANGES: { id: Range; label: string }[] = [
  { id: 7, label: '7 días' },
  { id: 30, label: '30 días' },
  { id: 90, label: '90 días' },
  { id: 0, label: 'Todo' },
];

const INK = '#0d1522';
const INK_2 = '#5b6575';
const LINE = 'rgba(13,21,34,0.10)';
const PERSON_LINE = '#1b64be';
const R = 5; // radio del punto: 10 px de diámetro (≥ 8 px)

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function tooltip(n: GraphNode): string {
  if (n.kind === 'hub') return `<b>${esc(n.label)}</b><br/>${n.count} ${n.count === 1 ? 'lead' : 'leads'}`;
  const l = n.lead;
  const stage = statusMeta(l.status, l.kind).label;
  return [
    `<b>${esc(l.name)}</b>`,
    `${esc(stage)}${n.urgent ? ' · <span style="color:#dc3c3d;font-weight:600">con retraso</span>' : ''}`,
    esc(leadInterest(l) || 'Sin programa'),
    `Entró ${esc(timeAgo(l.created_at))}`,
  ].join('<br/>');
}

/**
 * «Constelación»: todos los leads como una nube de puntos en un lienzo infinito (arrastrar para moverse,
 * rueda o pellizco para acercar). Se agrupan alrededor de anclas (país, programa, origen o convocatoria),
 * las solicitudes de la misma persona se unen con una línea, y al pulsar un punto se abre su ficha.
 */
export default function LeadConstellation({ leads, cohorts, onOpen }: { leads: Lead[]; cohorts: Cohort[]; onOpen: (id: string) => void }) {
  const [groupBy, setGroupBy] = useState<GroupBy>('country');
  const [range, setRange] = useState<Range>(0);
  const [size, setSize] = useState({ w: 800, h: 620 });
  const boxRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<any>(null);

  const data = useMemo(() => buildGraph(leads, { groupBy, range, cohorts }), [leads, groupBy, range, cohorts]);
  const leadCount = data.nodes.filter((n) => n.kind === 'lead').length;
  const urgentCount = data.nodes.filter((n) => n.kind === 'lead' && (n as LeadNode).urgent).length;

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.floor(e.contentRect.width), h: Math.max(480, Math.min(760, Math.floor(window.innerHeight * 0.7))) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Las anclas se separan más que los puntos entre sí; al cambiar de agrupación se reencuadra todo
  useEffect(() => {
    const fg = fgRef.current;
    if (!fg) return;
    fg.d3Force('charge')?.strength((n: GraphNode) => (n.kind === 'hub' ? -260 : -18));
    fg.d3Force('link')?.distance((l: any) => (l.kind === 'person' ? 14 : 62)).strength((l: any) => (l.kind === 'person' ? 0.9 : 0.35));
    fg.d3ReheatSimulation?.();
    const t = setTimeout(() => fg.zoomToFit?.(600, 60), 900);
    return () => clearTimeout(t);
  }, [data]);

  // El estilo de seleccionado lo da aria-pressed (igual que el resto de chips del panel)
  const chip = (_active: boolean) => 'pn-chip';

  return (
    <section aria-label="Constelación de leads" className="card-liquid rounded-3xl overflow-hidden">
      {/* Filtros en una sola fila, encima del lienzo */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-1.5" role="group" aria-label="Agrupar por">
          <span className="text-xs text-white/50 mr-1">Agrupar por</span>
          {GROUPS.map((g) => (
            <button key={g.id} onClick={() => setGroupBy(g.id)} aria-pressed={groupBy === g.id} className={chip(groupBy === g.id)}>
              {g.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5" role="group" aria-label="Periodo">
          <span className="text-xs text-white/50 mr-1">Entraron en</span>
          {RANGES.map((r) => (
            <button key={r.id} onClick={() => setRange(r.id)} aria-pressed={range === r.id} className={chip(range === r.id)}>
              {r.label}
            </button>
          ))}
        </div>
        <button onClick={() => fgRef.current?.zoomToFit?.(500, 60)} className="ml-auto inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs border border-white/15 hover:border-[var(--portal-line-strong)] cursor-pointer">
          <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" /> Encuadrar
        </button>
      </div>

      {/* Leyenda: siempre visible; el color nunca va solo (la etapa exacta sale al pasar por encima) */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5 text-xs text-white/65 border-b border-white/10">
        {PHASES.map((p) => (
          <span key={p.id} className="inline-flex items-center gap-1.5">
            <svg width="12" height="12" aria-hidden="true">
              {p.id === 'lost' ? <circle cx="6" cy="6" r="4.5" fill="none" stroke={p.color} strokeWidth="2" /> : <circle cx="6" cy="6" r="5" fill={p.color} />}
            </svg>
            {p.label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="4" fill="#338ced" /><circle cx="7" cy="7" r="6" fill="none" stroke={URGENT_RING} strokeWidth="2" /></svg>
          Con retraso ({urgentCount})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="22" height="8" aria-hidden="true"><line x1="1" y1="4" x2="21" y2="4" stroke={PERSON_LINE} strokeWidth="2" strokeDasharray="3 3" /></svg>
          Misma persona
        </span>
        <span className="ml-auto text-white/45">{leadCount} leads · arrastra para moverte, rueda para acercar, pulsa un punto para abrir su ficha</span>
      </div>

      <div ref={boxRef} className="relative bg-white" style={{ height: size.h }}>
        {leadCount === 0 ? (
          <p className="absolute inset-0 grid place-items-center text-sm text-white/50">No hay leads en este periodo.</p>
        ) : (
          <ForceGraph2D
            ref={fgRef}
            width={size.w}
            height={size.h}
            graphData={data as any}
            backgroundColor="#ffffff"
            cooldownTicks={180}
            minZoom={0.2}
            maxZoom={12}
            nodeLabel={(n: any) => tooltip(n)}
            linkColor={(l: any) => (l.kind === 'person' ? PERSON_LINE : LINE)}
            linkWidth={(l: any) => (l.kind === 'person' ? 2 : 1)}
            linkLineDash={(l: any) => (l.kind === 'person' ? [3, 3] : null)}
            onNodeClick={(n: any) => {
              if (n.kind === 'lead') onOpen(n.id);
              else {
                fgRef.current?.centerAt?.(n.x, n.y, 500);
                fgRef.current?.zoom?.(3, 500);
              }
            }}
            nodePointerAreaPaint={(n: any, color: string, ctx: CanvasRenderingContext2D) => {
              // Zona de clic más grande que el punto
              ctx.fillStyle = color;
              ctx.beginPath();
              ctx.arc(n.x, n.y, n.kind === 'hub' ? 16 : R + 5, 0, 2 * Math.PI);
              ctx.fill();
            }}
            nodeCanvasObject={(n: any, ctx: CanvasRenderingContext2D, scale: number) => {
              if (n.kind === 'hub') {
                // Etiqueta del grupo en una pastilla blanca, centrada en el ancla: se lee encima de puntos y líneas
                const fs = Math.max(12 / scale, 3);
                const text = `${n.label} · ${n.count}`;
                ctx.font = `600 ${fs}px Inter, system-ui, sans-serif`;
                const w = ctx.measureText(text).width + fs * 1.4;
                const h = fs * 1.9;
                const x = n.x - w / 2;
                const y = n.y - h / 2;
                ctx.beginPath();
                ctx.roundRect(x, y, w, h, h / 2);
                ctx.fillStyle = '#ffffff';
                ctx.fill();
                ctx.lineWidth = 1 / scale;
                ctx.strokeStyle = 'rgba(13,21,34,0.22)';
                ctx.stroke();
                ctx.fillStyle = INK;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(text, n.x, n.y + fs * 0.05);
                return;
              }
              const phase = PHASES.find((p) => p.id === n.phase)!;
              ctx.beginPath();
              ctx.arc(n.x, n.y, R, 0, 2 * Math.PI);
              if (n.phase === 'lost') {
                ctx.lineWidth = 2;
                ctx.strokeStyle = phase.color;
                ctx.stroke();
              } else {
                ctx.fillStyle = phase.color;
                ctx.fill();
                // Anillo de superficie de 2 px para separar puntos que se solapan
                ctx.lineWidth = 2 / Math.max(scale, 1);
                ctx.strokeStyle = '#ffffff';
                ctx.stroke();
              }
              if (n.urgent) {
                ctx.beginPath();
                ctx.arc(n.x, n.y, R + 3, 0, 2 * Math.PI);
                ctx.lineWidth = 2;
                ctx.strokeStyle = URGENT_RING;
                ctx.stroke();
              }
              // De cerca, el nombre junto al punto (texto en tinta, nunca en el color de la serie)
              if (scale > 2.2) {
                ctx.font = `500 ${11 / scale}px Inter, system-ui, sans-serif`;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = INK_2;
                ctx.fillText(n.lead.name, n.x + R + 4, n.y);
              }
            }}
          />
        )}
      </div>
    </section>
  );
}
