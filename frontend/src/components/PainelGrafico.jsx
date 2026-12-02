import { r, curva, escala } from '../utils/painel'

export default function PainelGrafico({ dias, ent, sai }) {
  const n = dias.length
  if (n < 2) return null
  const W = 640, H = 250, L = 38, R = 14, T = 14, B = 30
  const base = H - B
  const { passo, topo } = escala(Math.max(...ent, ...sai))
  const x = (i) => r(L + (i * (W - L - R)) / (n - 1))
  const y = (v) => r(T + (1 - v / topo) * (H - T - B))
  const pe = ent.map((v, i) => [x(i), y(v)])
  const ps = sai.map((v, i) => [x(i), y(v)])
  const marca = n <= 7 ? 1 : n <= 30 ? 5 : 15
  const mostra = (i) => (n - 1 - i) % marca === 0
  const larg = (W - L - R) / (n - 1)
  const rotulo = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Gráfico de entradas e saídas">
      <defs>
        <linearGradient id="g-ent" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--ln-in)', stopOpacity: 0.18 }} />
          <stop offset="1" style={{ stopColor: 'var(--ln-in)', stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      {[0, 1, 2, 3, 4].map((k) => (
        <g key={k}>
          <line className="gl" x1={L} x2={W - R} y1={y(k * passo)} y2={y(k * passo)} />
          <text x={L - 8} y={y(k * passo) + 4} textAnchor="end">{k * passo}</text>
        </g>
      ))}
      <path d={`${curva(pe)} L${pe[n - 1][0]},${base} L${pe[0][0]},${base} Z`} fill="url(#g-ent)" />
      <path d={curva(ps)} fill="none" style={{ stroke: 'var(--ln-out)' }} strokeWidth="2.5" strokeLinecap="round" />
      <path d={curva(pe)} fill="none" style={{ stroke: 'var(--ln-in)' }} strokeWidth="2.5" strokeLinecap="round" />
      {n <= 7 && pe.map(([cx, cy], i) => <circle key={'e' + i} cx={cx} cy={cy} r="4" style={{ fill: 'var(--ln-in)' }} />)}
      {n <= 7 && ps.map(([cx, cy], i) => <circle key={'s' + i} cx={cx} cy={cy} r="4" style={{ fill: 'var(--ln-out)' }} />)}
      {dias.map((d, i) => (
        <rect key={d} x={x(i) - larg / 2} y={T} width={larg} height={base - T} fill="transparent">
          <title>{`${rotulo(d)} · Entradas: ${ent[i]} · Saídas: ${sai[i]}`}</title>
        </rect>
      ))}
      {dias.map((d, i) => mostra(i) && (
        <text key={'t' + d} x={x(i)} y={H - 8} textAnchor="middle">{rotulo(d)}</text>
      ))}
    </svg>
  )
}