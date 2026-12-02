import { r, curva } from '../utils/painel'

export default function PainelSpark({ dados, cor, id }) {
  if (!dados || dados.length < 2) return null
  const W = 110
  const H = 46
  const max = Math.max(...dados)
  const min = Math.min(...dados)
  const amp = max - min
  // Série constante: linha reta no meio, em vez de colada na borda de baixo
  const pts = dados.map((v, i) => [
    r((i / (dados.length - 1)) * W),
    amp === 0 ? H / 2 : r(H - 5 - ((v - min) / amp) * (H - 14)),
  ])
  const linha = curva(pts)
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: cor, stopOpacity: 0.25 }} />
          <stop offset="1" style={{ stopColor: cor, stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <path d={`${linha} L${W},${H} L0,${H} Z`} fill={`url(#${id})`} />
      <path d={linha} fill="none" style={{ stroke: cor }} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}