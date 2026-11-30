import { AppError } from '../errors/AppError.js';
import { CODIGOS } from '../errors/codigos.js';
import { diasEntre, hojeISO } from './dates.js';

// Período máximo aceito em relatórios e resumos (RNF-02: consultas leves)
export const MAX_DIAS_PERIODO = 366;

// "AAAA-MM-DD" + n dias
export function somarDias(iso, dias) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// Primeiro e último dia do mês de "hoje" (São Paulo)
export function mesAtual(hoje = hojeISO()) {
  const [ano, mes] = hoje.split('-');
  const ultimo = new Date(Date.UTC(Number(ano), Number(mes), 0)).getUTCDate();
  return { inicio: `${ano}-${mes}-01`, fim: `${ano}-${mes}-${String(ultimo).padStart(2, '0')}` };
}

// Sem início e fim = mês atual. Informar só um dos dois é erro.
// Valida a ordem e o tamanho (contando os dois extremos).
export function resolverPeriodo({ inicio, fim } = {}, { hoje = hojeISO(), maxDias = MAX_DIAS_PERIODO } = {}) {
  if (!inicio && !fim) return mesAtual(hoje);
  if (!inicio || !fim) {
    throw new AppError('Informe o início e o fim do período', 400, null, CODIGOS.PERIODO_INVALIDO);
  }
  if (fim < inicio) {
    throw new AppError('O fim deve ser igual ou posterior ao início', 400, null, CODIGOS.PERIODO_INVALIDO);
  }
  if (diasEntre(inicio, fim) + 1 > maxDias) {
    throw new AppError(`O período não pode passar de ${maxDias} dias`, 400, null, CODIGOS.PERIODO_MUITO_LONGO);
  }
  return { inicio, fim };
}