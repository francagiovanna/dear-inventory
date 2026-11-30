import { z } from 'zod';
import { booleanQuery, decimalNaoNegativo } from './common.validator.js';

const quantidadePositiva = (campo) =>
  decimalNaoNegativo({ campo, casas: 3, maxInteiros: 9 }).refine((v) => Number(v) > 0, {
    message: `${campo} deve ser maior que zero`,
  });

const produtoId = z.coerce
  .number({ message: 'Informe o produto' })
  .int('Produto inválido')
  .positive('Informe o produto');

// "AAAA-MM-DD", rejeitando datas impossíveis como 2026-02-31
const dataISO = (campo) =>
  z
    .string({ message: `${campo} deve ser uma data (AAAA-MM-DD)` })
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${campo} deve estar no formato AAAA-MM-DD`)
    .refine(
      (v) => {
        const d = new Date(`${v}T00:00:00Z`);
        return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
      },
      { message: `${campo} não é uma data válida` }
    );

// Texto opcional: vazio vira "ausente"
const textoOpcional = (max, campo) =>
  z
    .string()
    .trim()
    .max(max, `${campo} deve ter no máximo ${max} caracteres`)
    .optional()
    .transform((v) => (v === '' ? undefined : v));

const justificativa = (min, max = 255) =>
  z
    .string({ message: 'Informe a justificativa' })
    .trim()
    .min(min, `A justificativa deve ter no mínimo ${min} caracteres`)
    .max(max, `A justificativa deve ter no máximo ${max} caracteres`);

const TIPOS_SAIDA = ['VENDA', 'DESCARTE', 'PERDA', 'DEVOLUCAO'];

// RF-14
export const criarEntradaSchema = z.object({
  produtoId,
  quantidade: quantidadePositiva('A quantidade'),
  custoUnitario: decimalNaoNegativo({ campo: 'O custo unitário', casas: 2, maxInteiros: 10 }),
  lote: textoOpcional(50, 'O lote'),
  validade: dataISO('A validade').optional(),
  dataEntrada: dataISO('A data da entrada').optional(),
  observacao: textoOpcional(255, 'A observação'),
});

// RF-15. O tipo AJUSTE não é aceito aqui: ajuste só pelo inventário (RF-24).
export const criarSaidaSchema = z
  .object({
    produtoId,
    quantidade: quantidadePositiva('A quantidade'),
    valorUnitario: decimalNaoNegativo({ campo: 'O valor unitário', casas: 2, maxInteiros: 10 }).optional(),
    tipo: z.enum(TIPOS_SAIDA, { message: `O tipo deve ser: ${TIPOS_SAIDA.join(', ')}` }).default('VENDA'),
    motivo: textoOpcional(255, 'O motivo'),
  })
  .refine((d) => d.tipo === 'VENDA' || (d.motivo && d.motivo.length >= 5), {
    path: ['motivo'],
    message: 'Informe o motivo (mínimo 5 caracteres) para saídas que não são venda',
  })
  .refine((d) => d.tipo === 'VENDA' || d.valorUnitario === undefined || Number(d.valorUnitario) === 0, {
    path: ['valorUnitario'],
    message: 'O valor unitário só se aplica a vendas',
  });

// RF-23
export const estornoSchema = z.object({ justificativa: justificativa(10) });

export const recusarSaidaSchema = z.object({
  motivo: z
    .string({ message: 'Informe o motivo' })
    .trim()
    .min(5, 'O motivo deve ter no mínimo 5 caracteres')
    .max(255, 'O motivo deve ter no máximo 255 caracteres'),
});

// RF-24: informa a quantidade CONTADA; o sistema calcula a diferença
export const ajusteSchema = z.object({
  produtoId,
  quantidadeContada: decimalNaoNegativo({ campo: 'A quantidade contada', casas: 3, maxInteiros: 9 }),
  justificativa: justificativa(10, 200),
});

const idOpcional = z.coerce.number().int().positive().optional();

// RF-18 / RF-20
export const listarSaldosQuerySchema = z.object({
  busca: z.string().trim().max(80).optional(),
  categoriaId: idOpcional,
  ativo: booleanQuery.default(true),
  situacao: z.enum(['OK', 'BAIXO', 'ZERADO']).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(200).default(50),
  ordenarPor: z.enum(['nome', 'codigo', 'estoqueAtual', 'custo']).default('nome'),
  ordem: z.enum(['asc', 'desc']).default('asc'),
});

// RF-19: histórico por produto, período e usuário
export const movimentacoesQuerySchema = z
  .object({
    produtoId: idOpcional,
    usuarioId: idOpcional,
    categoriaId: idOpcional,
    tipo: z.enum(['ENTRADA', 'SAIDA']).optional(),
    tipoSaida: z.enum([...TIPOS_SAIDA, 'AJUSTE']).optional(),
    status: z.enum(['PENDENTE', 'CONCLUIDA', 'ESTORNADA', 'RECUSADA']).optional(),
    inicio: dataISO('O início').optional(),
    fim: dataISO('O fim').optional(),
    pagina: z.coerce.number().int().min(1).default(1),
    limite: z.coerce.number().int().min(1).max(100).default(50),
  })
  .refine((q) => !q.inicio || !q.fim || q.inicio <= q.fim, {
    path: ['fim'],
    message: 'O fim deve ser igual ou posterior ao início',
  })
  .refine((q) => q.pagina * q.limite <= 5000, {
    path: ['pagina'],
    message: 'Use filtros (produto, período) para consultar páginas mais profundas',
  });