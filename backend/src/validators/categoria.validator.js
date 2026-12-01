import { z } from 'zod';
import { booleanQuery, textoLimpavel } from './common.validator.js';

const nome = z
  .string()
  .trim()
  .min(2, 'O nome deve ter no mínimo 2 caracteres')
  .max(80, 'O nome deve ter no máximo 80 caracteres');

const descricao = textoLimpavel(255, 'A descrição');

export const criarCategoriaSchema = z.object({
  nome,
  descricao: descricao.optional(),
});

export const atualizarCategoriaSchema = z
  .object({
    nome,
    descricao,
    ativa: z.boolean({ message: 'O campo ativa deve ser true ou false' }),
  })
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Informe ao menos um campo para atualizar',
  });

export const listarCategoriasQuerySchema = z.object({
  busca: z.string().trim().max(80).optional(),
  ativa: booleanQuery.optional(),
});
