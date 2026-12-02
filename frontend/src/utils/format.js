export const brl = (n) =>
  (n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

// '2026-11-18' -> '18/11/2026'
export const fd = (s) => (s ? s.split('-').reverse().join('/') : '—')

// Data de hoje (ou deslocada em n dias) no formato AAAA-MM-DD, no fuso local
export const hoje = (n = 0) => {
  const x = new Date()
  x.setDate(x.getDate() + n)
  return x.toLocaleDateString('sv-SE')
}

// 'AAAA-MM-DD' -> milissegundos em UTC (independe do fuso do navegador)
const utc = (s) => {
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

// Dias entre hoje e uma data (negativo = já passou)
export const diffDias = (iso) => Math.round((utc(iso) - utc(hoje())) / 864e5)

// true se a data existe de verdade (rejeita 2026-02-31)
export const dataValida = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false
  const [y, m, d] = s.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}

// true se a data é anterior a hoje
export const jaPassou = (s) => utc(s) < utc(hoje())