import { z } from 'zod';
import { booleanQuery, decimalNaoNegativo, textoLimpavel } from './common.validator.js';

// Campos base (sem valor padrão). A criação aplica os padrões; a edição torna tudo opcional.
// O saldo (estoqueAtual) NÃO existe aqui de propósito: ele só muda por entrada e saída.
const campos = {
  codigo: z
    .string()
    .trim()
    .min(1, 'Informe o código')
    .max(50, 'O código deve ter no máximo 50 caracteres')
    .regex(/^[\w.\-/]+$/, 'Use apenas letras, números, ponto, hífen, barra e sublinhado no código')
    .transform((v) => v.toUpperCase()),

  nome: z
    .string()
    .trim()
    .min(2, 'O nome deve ter no mínimo 2 caracteres')
    .max(150, 'O nome deve ter no máximo 150 caracteres'),

  descricao: textoLimpavel(255, 'A descrição'),

  categoriaId: z.coerce
    .number({ message: 'Informe a categoria' })
    .int('Categoria inválida')
    .positive('Informe a categoria'),

  unidade: z
    .string()
    .trim()
    .min(1, 'Informe a unidade de medida')
    .max(10, 'A unidade deve ter no máximo 10 caracteres')
    .transform((v) => v.toUpperCase()),

  custo: decimalNaoNegativo({ campo: 'O custo', casas: 2, maxInteiros: 10 }),
  precoVenda: decimalNaoNegativo({ campo: 'O preço de venda', casas: 2, maxInteiros: 10 }),
  estoqueMinimo: decimalNaoNegativo({ campo: 'O estoque mínimo', casas: 3, maxInteiros: 9 }),

  controlaValidade: z.boolean({ message: 'O campo controlaValidade deve ser true ou false' }),
};

export const criarProdutoSchema = z.object({
  codigo: campos.codigo,
  nome: campos.nome,
  descricao: campos.descricao.optional(),
  categoriaId: campos.categoriaId,
  unidade: campos.unidade.default('UN'),
  custo: campos.custo.default('0'),
  precoVenda: campos.precoVenda.default('0'),
  estoqueMinimo: campos.estoqueMinimo.default('0'),
  controlaValidade: campos.controlaValidade.default(false),
});

export const atualizarProdutoSchema = z
  .object({
    ...campos,
    ativo: z.boolean({ message: 'O campo ativo deve ser true ou false' }),
  })
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Informe ao menos um campo para atualizar',
  });

export const ORDENAVEIS = ['nome', 'codigo', 'estoqueAtual', 'custo', 'precoVenda', 'criadoEm'];

export const listarProdutosQuerySchema = z.object({
  busca: z.string().trim().max(80).optional(),
  categoriaId: z.coerce.number().int().positive().optional(),
  ativo: booleanQuery.optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(200).default(50),
  ordenarPor: z.enum(ORDENAVEIS).default('nome'),
  ordem: z.enum(['asc', 'desc']).default('asc'),
});
