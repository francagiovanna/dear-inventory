// ---------- Helpers de SVG ----------

export const r = (n) => Math.round(n * 100) / 100

export function curva(pts) {
  if (!pts || pts.length < 2) return ''
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[i + 1]
    const cx = r((x0 + x1) / 2)
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`
  }
  return d
}

// O gráfico desenha 5 linhas (0 a 4 x passo), então topo = passo * 4
export function escala(max) {
  if (!max || max <= 0) return { passo: 1, topo: 4 }
  const bruto = max / 4
  const grandeza = 10 ** Math.floor(Math.log10(bruto))
  const f = bruto / grandeza
  const fator = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10
  const passo = Math.max(1, fator * grandeza)
  return { passo, topo: passo * 4 }
}

// ---------- Datas e séries ----------

// Dia local no formato AAAA-MM-DD
const iso = (dt) =>
  `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`

// Dia (local) de uma movimentação. Timestamp vira dia local, para casar com ultimosDias().
const diaDe = (m) => {
  const v = String(m.criadoEm || m.data || '')
  return v.length <= 10 ? v : iso(new Date(v))
}

export function ultimosDias(n) {
  const hoje = new Date()
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(hoje)
    d.setDate(hoje.getDate() - (n - 1 - i))
    return iso(d)
  })
}

export function somaPorDia(movs, tipo) {
  const out = {}
  for (const m of movs || []) {
    if (m.tipo !== tipo) continue
    const d = diaDe(m)
    out[d] = (out[d] || 0) + Number(m.quantidade || 0)
  }
  return out
}

export function variacao(serie, bomSobe = true, contagem = false) {
  const ini = Number(serie[0] || 0)
  const fim = Number(serie[serie.length - 1] || 0)
  const diff = fim - ini

  if (diff === 0) return { tom: 'neu', seta: '–', txt: 'sem variação' }

  const bom = diff > 0 === bomSobe
  const sinal = diff > 0 ? '+' : '-'
  const txt = contagem || ini === 0
    ? `${sinal}${Math.abs(diff).toLocaleString('pt-BR')}`
    : `${sinal}${r((Math.abs(diff) / Math.abs(ini)) * 100).toLocaleString('pt-BR')}%`

  return { tom: bom ? 'ok' : 'bad', seta: diff > 0 ? '▲' : '▼', txt }
}

export function historico(produtos, movs, dias) {
  const itens = []
  const valor = []
  const minimo = []

  for (const d of dias) {
    const delta = {}
    for (const m of movs || []) {
      if (diaDe(m) <= d) continue
      const id = m.produtoId ?? m.produto?.id
      const q = Number(m.quantidade || 0)
      delta[id] = (delta[id] || 0) + (m.tipo === 'ENTRADA' ? q : m.tipo === 'SAIDA' ? -q : 0)
    }

    let it = 0, val = 0, abaixo = 0
    for (const p of produtos || []) {
      const saldo = Math.max(0, Number(p.estoqueAtual || 0) - (delta[p.id] || 0))
      const custo = Number(p.custoMedio ?? p.precoCusto ?? p.custo ?? 0)
      it += saldo
      val += saldo * custo
      if (saldo <= Number(p.estoqueMinimo || 0)) abaixo++
    }
    itens.push(it)
    valor.push(r(val))
    minimo.push(abaixo)
  }

  return { itens, valor, minimo }
}

export function historicoVencendo(lista, dias, janela = 30) {
  return dias.map((d) => {
    const fim = new Date(d + 'T00:00:00')
    fim.setDate(fim.getDate() + janela)
    const limite = iso(fim)
    return (lista || []).filter((v) => {
      const val = String(v.validade || v.dataValidade || v.vencimento || '').slice(0, 10)
      return val && val >= d && val <= limite
    }).length
  })
}