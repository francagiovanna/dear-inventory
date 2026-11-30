import Decimal from 'decimal.js';

// Aritmética decimal exata (mesma biblioteca que o Prisma usa por baixo), arredondando "meio para cima".
export const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });


export const dec = (valor) => new D(String(valor));