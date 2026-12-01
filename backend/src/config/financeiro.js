import { dec } from '../utils/decimal.js';

// RF-25 / RF-31: lista padrão de categorias de despesa
// DECISÃO DO CLIENTE: ajuste esta lista se o cliente quiser outras categorias.
export const CATEGORIAS_DESPESA = Object.freeze([
  'Aluguel',
  'Fornecedores',
  'Impostos',
  'Salários',
  'Energia/Água/Internet',
  'Manutenção',
  'Outros',
]);

// Compara sem acento e sem diferença de maiúsculas: "salarios" -> "Salários"
const chave = (texto) =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ');

export function normalizarCategoriaDespesa(texto) {
  const k = chave(String(texto));
  return CATEGORIAS_DESPESA.find((c) => chave(c) === k) ?? null;
}

// DECISÃO DO CLIENTE (5): dias para alertar cobrança. Pode ser trocado na tabela configuracoes.
export const CHAVE_DIAS_ALERTA_COBRANCA = 'DIAS_ALERTA_COBRANCA';
export const DIAS_ALERTA_COBRANCA_PADRAO = 7;

// DECISÃO DO CLIENTE (1) - RF-27: fórmula do lucro. É o ÚNICO lugar que a define.
// lucro = vendas - custo das mercadorias vendidas - despesas do período
// Despesas do período = não canceladas, por data de vencimento dentro do período (ver financeiro.repository).
export function calcularLucro({ vendas, custoMercadoriaVendida, despesas }) {
  return dec(vendas).minus(dec(custoMercadoriaVendida)).minus(dec(despesas));
}

// DECISÃO DO CLIENTE (1): perdas e descartes ficam separados do lucro; este é o lucro depois delas.
export function calcularLucroAposPerdas({ lucro, perdas }) {
  return dec(lucro).minus(dec(perdas));
}