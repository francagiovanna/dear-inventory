import { z } from 'zod';

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive({ message: 'Id inválido' }),
});

// Aceita número (12.5) ou texto numérico ("12.5" ou "12,5") e devolve uma STRING normalizada.
// O Prisma converte a string em Decimal sem perder precisão.
// Rejeita negativos, vazio, notação científica e mais casas decimais do que a coluna comporta.
export function decimalNaoNegativo({ campo, casas, maxInteiros }) {
  const regex = new RegExp(`^\\d{1,${maxInteiros}}(\\.\\d{1,${casas}})?$`);

  return z
    .union([z.number(), z.string()], { error: `${campo} deve ser um número` })
    .transform((valor, ctx) => {
      const texto = String(valor).trim().replace(',', '.');
      if (!regex.test(texto)) {
        ctx.issues.push({
          code: 'custom',
          message: `${campo} deve ser um número maior ou igual a zero, com até ${casas} casa(s) decimal(is) e no máximo ${maxInteiros} dígitos inteiros`,
          input: valor,
        });
        return z.NEVER;
      }
      return texto;
    });
}

// "true" / "false" vindos da query string viram boolean
export const booleanQuery = z.enum(['true', 'false']).transform((v) => v === 'true');

// Texto opcional que pode ser limpo: "" e null viram null; ausente continua ausente
export const textoLimpavel = (max, campo) =>
  z
    .string()
    .trim()
    .max(max, `${campo} deve ter no máximo ${max} caracteres`)
    .nullable()
    .transform((v) => (v === '' ? null : v));

// "AAAA-MM-DD", rejeitando datas impossíveis como 2026-02-31
export const dataISO = (campo) =>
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