// Regras puras de estoque (sem banco), fáceis de testar.
import { D, dec } from './decimal.js';
import { dateParaISO, diasParaVencer, situacaoValidade } from './dates.js';

// Custo médio móvel. Se não há saldo, o custo passa a ser o da entrada.
// Para trocar o método de custeio (RF-27), altere só esta função.
export function calcularCustoMedio(saldo, custoAtual, quantidade, custoEntrada) {
  const s = dec(saldo);
  if (s.lte(0)) return dec(custoEntrada).toDecimalPlaces(2);
  const total = s.plus(dec(quantidade));
  return s
    .times(dec(custoAtual))
    .plus(dec(quantidade).times(dec(custoEntrada)))
    .div(total)
    .toDecimalPlaces(2);
}

// Situação do saldo: ZERADO, BAIXO (<= mínimo) ou OK
export function situacaoSaldo(estoqueAtual, estoqueMinimo) {
  const atual = dec(estoqueAtual);
  if (atual.lte(0)) return 'ZERADO';
  if (atual.lte(dec(estoqueMinimo))) return 'BAIXO';
  return 'OK';
}

// Descobre de quais lotes é feito o saldo atual, sem tabela de lotes (RN-08).
// Premissas: tudo que saiu = soma das entradas - saldo; produto sem validade sai primeiro;
// os com validade saem por FEFO (vence primeiro, sai primeiro). Assim, se houver lote vencido
// em estoque, ele sempre aparece (o lado seguro).
export function lotesRestantes(entradas, estoqueAtual) {
  const total = entradas.reduce((soma, e) => soma.plus(dec(e.quantidade)), dec(0));
  const semValidade = entradas
    .filter((e) => !e.validade)
    .reduce((soma, e) => soma.plus(dec(e.quantidade)), dec(0));

  let consumido = total.minus(dec(estoqueAtual));
  if (consumido.lt(0)) consumido = dec(0);
  let aConsumir = D.max(consumido.minus(semValidade), 0);

  const comValidade = entradas
    .filter((e) => e.validade)
    .sort((a, b) => a.validade - b.validade || a.id - b.id);

  const restantes = [];
  for (const e of comValidade) {
    let quantidade = dec(e.quantidade);
    if (aConsumir.gt(0)) {
      const retirado = D.min(quantidade, aConsumir);
      quantidade = quantidade.minus(retirado);
      aConsumir = aConsumir.minus(retirado);
    }
    if (quantidade.gt(0)) {
      restantes.push({
        entradaId: e.id,
        lote: e.lote ?? null,
        validade: dateParaISO(e.validade),
        quantidade: quantidade.toFixed(3),
      });
    }
  }
  return restantes;
}

// Resumo do lote que vence primeiro (null se não há lote com validade em estoque)
export function resumoValidade(restantes, diasAlerta, agora = new Date()) {
  if (restantes.length === 0) return null;
  const { validade } = restantes[0];
  return {
    proximaValidade: validade,
    diasParaVencer: diasParaVencer(validade, agora),
    situacao: situacaoValidade(validade, diasAlerta, agora),
  };
}