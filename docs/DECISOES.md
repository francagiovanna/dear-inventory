# Decisões em aberto (adotadas com o padrão, fáceis de trocar)

Cada decisão está isolada em UM lugar do código, marcada com `// DECISÃO DO CLIENTE`.

| # | Decisão | Padrão adotado | Onde trocar |
|---|---|---|---|
| 1 | Fórmula do lucro (RF-27) | lucro = vendas (saídas VENDA concluídas: qtd x valor unitário) − custo das mercadorias vendidas (qtd x custo gravado na saída) − despesas do período (não canceladas, por vencimento dentro do período). Perdas/descartes (DESCARTE e PERDA, a custo) vêm separados e em `lucroAposPerdas`. | `src/config/financeiro.js` (`calcularLucro`, `calcularLucroAposPerdas`); critério de "despesas do período" em `financeiro.repository.js` (`somasDoPeriodo`) |
| 2 | Gerente no financeiro (RF-29) | Só consulta (GET). Escrita só ADMIN e FINANCEIRO; reabrir só ADMIN. | `src/config/permissoes.js` (`financeiro`) |
| 3 | "Vendas" | Saída do tipo VENDA com valor. Não há cliente, pedido nem fornecedor. | `estoque.service.js` |
| 4 | Duplicidade de produto | Código OU nome. | `produto.service.js` |
| 5 | Alerta de cobrança | `DIAS_ALERTA_COBRANCA = 7` (tabela `configuracoes`, também no seed). | tabela `configuracoes`; padrão em `src/config/financeiro.js` |
| 6 | Estoque | Único (sem filiais), sem código de barras. | — |
| 7 | Alertas por perfil | ADMIN e GERENTE recebem todos; FINANCEIRO só cobrança. | `src/config/permissoes.js` (`ALERTAS_POR_PERFIL`) |
| 8 | Categorias de despesa | Aluguel, Fornecedores, Impostos, Salários, Energia/Água/Internet, Manutenção, Outros. | `src/config/financeiro.js` (`CATEGORIAS_DESPESA`) |
| 9 | Período do resumo | Sem datas = mês atual completo; máximo 366 dias. | `src/utils/periodo.js` |