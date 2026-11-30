import { z } from 'zod';
import { CATEGORIAS_DESPESA, normalizarCategoriaDespesa } from '../config/financeiro.js';
import { hojeISO, diasEntre } from '../utils/dates.js';
import { MAX_DIAS_PERIODO, somarDias } from '../utils/periodo.js';
import { booleanQuery, dataISO, decimalNaoNegativo } from './common.validator.js';

const valorPositivo = (campo) =>
  decimalNaoNegativo({ campo, casas: 2, maxInteiros: 10 }).refine((v) => Number(v) > 0, {
    message: `${campo} deve ser maior que zero`,
  });

// Aceita "aluguel", "Salarios", "energia/agua/internet"... e devolve o nome padrão da lista
const categoriaDespesa = z
  .string({ message: 'Informe a categoria' })
  .transform((valor, ctx) => {
    const categoria = normalizarCategoriaDespesa(valor);
    if (!categoria) {
      ctx.issues.push({
        code: 'custom',
        message: `Categoria inválida. Use: ${CATEGORIAS_DESPESA.join(', ')}`,
        input: valor,
      });
      return z.NEVER;
    }
    return categoria;
  });

// Vencimento: aceita contas já vencidas (lançamento atrasado), mas dentro de limites razoáveis
const vencimento = dataISO('O vencimento').refine((v) => v >= '2000-01-01' && v <= somarDias(hojeISO(), 3650), {
  message: 'O vencimento deve estar entre 2000 e os próximos 10 anos',
});

const textoOpcional = (max, campo) =>
  z
    .string()
    .trim()
    .max(max, `${campo} deve ter no máximo ${max} caracteres`)
    .optional()
    .transform((v) => (v === '' ? undefined : v));

const descricao = z
  .string({ message: 'Informe a descrição' })
  .trim()
  .min(3, 'A descrição deve ter no mínimo 3 caracteres')
  .max(150, 'A descrição deve ter no máximo 150 caracteres');

const justificativa = z
  .string({ message: 'Informe a justificativa' })
  .trim()
  .min(10, 'A justificativa deve ter no mínimo 10 caracteres')
  .max(255, 'A justificativa deve ter no máximo 255 caracteres');

// RF-25
export const criarDespesaSchema = z.object({
  descricao,
  categoria: categoriaDespesa,
  valor: valorPositivo('O valor'),
  vencimento,
  observacao: textoOpcional(255, 'A observação'),
});

// RF-30: o service ainda confere a situação (paga não edita nada)
export const atualizarDespesaSchema = z
  .object({
    descricao,
    categoria: categoriaDespesa,
    valor: valorPositivo('O valor'),
    vencimento,
    observacao: z
      .string()
      .trim()
      .max(255, 'A observação deve ter no máximo 255 caracteres')
      .nullable()
      .transform((v) => (v === '' ? null : v)),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, { message: 'Informe ao menos um campo para atualizar' });

// Body opcional: sem body = pagou hoje. Nunca no futuro (conferido no service com a data de São Paulo).
export const pagarDespesaSchema = z.object({ dataPagamento: dataISO('A data do pagamento').optional() }).optional();

export const justificativaSchema = z.object({ justificativa });

const periodoOk = (q) => !q.inicio || !q.fim || (q.inicio <= q.fim && diasEntre(q.inicio, q.fim) + 1 <= MAX_DIAS_PERIODO);

export const listarDespesasQuerySchema = z
  .object({
    situacao: z.enum(['PENDENTE', 'PAGA']).optional(),
    categoria: categoriaDespesa.optional(),
    inicio: dataISO('O início').optional(),
    fim: dataISO('O fim').optional(),
    busca: z.string().trim().max(80).optional(),
    vencidas: booleanQuery.optional(),
    incluirCanceladas: booleanQuery.default(false),
    pagina: z.coerce.number().int().min(1).default(1),
    limite: z.coerce.number().int().min(1).max(100).default(50),
    ordenarPor: z
      .enum(['vencimento', 'valor', 'descricao', 'dataLancamento', 'dataPagamento', 'situacao', 'categoria'])
      .default('vencimento'),
    ordem: z.enum(['asc', 'desc']).default('asc'),
  })
  .refine(periodoOk, {
    path: ['fim'],
    message: `O fim deve ser igual ou posterior ao início, com no máximo ${MAX_DIAS_PERIODO} dias`,
  })
  .refine((q) => q.pagina * q.limite <= 5000, {
    path: ['pagina'],
    message: 'Use filtros (situação, período) para consultar páginas mais profundas',
  });

// RF-26 / RF-27: início e fim juntos (ou nenhum = mês atual)
export const resumoQuerySchema = z
  .object({ inicio: dataISO('O início').optional(), fim: dataISO('O fim').optional() })
  .refine((q) => Boolean(q.inicio) === Boolean(q.fim), {
    path: ['fim'],
    message: 'Informe o início e o fim do período (ou nenhum dos dois para o mês atual)',
  })
  .refine(periodoOk, {
    path: ['fim'],
    message: `O fim deve ser igual ou posterior ao início, com no máximo ${MAX_DIAS_PERIODO} dias`,
  });