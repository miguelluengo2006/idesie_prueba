/**
 * El edificio de la candidatura: una planta por documento obligatorio, más la revisión y la decisión.
 * Lo pendiente se ve en líneas, como en un modelo BIM; lo hecho, construido. Es decorativo: el estado va siempre escrito al lado.
 */
const W = 112;
const D = 52;
const H = 26;
const STEP = 33;
const pts = (...p: [number, number][]) => p.map(([x, y]) => `${x},${y}`).join(' ');

function Floor({ y, state }: { y: number; state: 'done' | 'now' | 'todo' }) {
  const left: [number, number][] = [[-W, y], [0, y + D], [0, y + D + H], [-W, y + H]];
  const right: [number, number][] = [[W, y], [0, y + D], [0, y + D + H], [W, y + H]];
  const top: [number, number][] = [[0, y - D], [W, y], [0, y + D], [-W, y]];
  // Montantes de la fachada
  const cuts = [1, 2, 3, 4, 5].map((i) => i / 6);
  const mullions = (side: -1 | 1) => cuts.map((t) => <line key={t} x1={side * W * (1 - t)} y1={y + D * t} x2={side * W * (1 - t)} y2={y + D * t + H} />);
  if (state === 'done') {
    return (
      <g>
        <polygon points={pts(...left)} fill="#7db4ff" />
        <polygon points={pts(...right)} fill="#0063e6" />
        <polygon points={pts(...top)} fill="#e9f0fc" />
        <g stroke="#0a1f44" strokeOpacity="0.28" strokeWidth="1.5">{mullions(-1)}{mullions(1)}</g>
      </g>
    );
  }
  const now = state === 'now';
  return (
    <g fill={now ? '#ffba08' : 'none'} fillOpacity={now ? 0.14 : undefined} stroke={now ? '#ffba08' : '#7db4ff'} strokeOpacity={now ? 1 : 0.45} strokeWidth={now ? 2 : 1.25} strokeLinejoin="round">
      <polygon points={pts(...left)} /><polygon points={pts(...right)} /><polygon points={pts(...top)} />
      <g strokeOpacity={now ? 0.45 : 0.25}>{mullions(-1)}{mullions(1)}</g>
    </g>
  );
}

export default function AdmissionBuilding({ floors, done, className }: { floors: number; done: number; className?: string }) {
  const height = (floors - 1) * STEP;
  return (
    <svg viewBox={`-150 ${-height - D - 10} 300 ${height + 2 * D + H + 34}`} className={className} aria-hidden="true" focusable="false">
      <polygon points={pts([0, H - D - 14], [W + 32, H], [0, H + D + 14], [-W - 32, H])} fill="none" stroke="#7db4ff" strokeOpacity="0.35" strokeDasharray="3 5" />
      {Array.from({ length: floors }, (_, i) => <Floor key={i} y={-i * STEP} state={i < done ? 'done' : i === done ? 'now' : 'todo'} />)}
    </svg>
  );
}
