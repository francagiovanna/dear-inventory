// Datas de negócio sempre no fuso de São Paulo (o Brasil não tem mais horário de verão).
const FUSO = 'America/Sao_Paulo';
const formatador = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const MS_DIA = 86400000;

// "AAAA-MM-DD" de hoje em São Paulo
export const hojeISO = (agora = new Date()) => formatador.format(agora);

// Coluna DATE do MySQL chega do Prisma como Date à meia-noite UTC
export const dateParaISO = (data) => data.toISOString().slice(0, 10);

// "AAAA-MM-DD" -> Date à meia-noite UTC (formato correto para coluna DATE)
export const isoParaDate = (iso) => new Date(`${iso}T00:00:00.000Z`);

export const diasEntre = (deISO, ateISO) =>
  Math.round((Date.parse(`${ateISO}T00:00:00Z`) - Date.parse(`${deISO}T00:00:00Z`)) / MS_DIA);

// Negativo = já venceu. Zero = vence hoje (ainda vale hoje).
export function diasParaVencer(validade, agora = new Date()) {
  const iso = typeof validade === 'string' ? validade.slice(0, 10) : dateParaISO(validade);
  return diasEntre(hojeISO(agora), iso);
}

// 'VENCIDA' | 'PROXIMA' (vence em até diasAlerta dias) | 'OK'
export function situacaoValidade(validade, diasAlerta, agora = new Date()) {
  const dias = diasParaVencer(validade, agora);
  if (dias < 0) return 'VENCIDA';
  if (dias <= diasAlerta) return 'PROXIMA';
  return 'OK';
}

// Início e fim do dia (São Paulo) para filtros de período
export const inicioDoDia = (iso) => new Date(`${iso}T00:00:00-03:00`);
export const fimDoDia = (iso) => new Date(`${iso}T23:59:59.999-03:00`);

// Data informada pelo usuário -> Date. Hoje vira "agora"; passado vira meio-dia daquele dia.
export function dataInformadaParaDate(iso, agora = new Date()) {
  if (!iso || iso === hojeISO(agora)) return agora;
  return new Date(`${iso}T12:00:00-03:00`);
}