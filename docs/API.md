# Contrato da API DEAR Inventory (para o front)

Base: `/api` (ex.: `http://localhost:3333/api`). Todas as rotas, exceto `POST /auth/login` e `GET /health`, exigem `Authorization: Bearer <token>`.

## Regras gerais
- Erro sempre no formato `{ "erro": "texto para o usuário", "detalhes"?: [{ "campo", "mensagem" }], "codigo": "CODIGO" }`.
  O front deve decidir pelo `codigo`, não pelo texto.
- 401 -> voltar ao login (exceto `CREDENCIAIS_INVALIDAS`, que é só erro de formulário).
- 403 -> sem permissão (`SEM_PERMISSAO`). 423 -> conta bloqueada (`CONTA_BLOQUEADA`).
- Valores de dinheiro e quantidade chegam como STRING (`"12.50"`, `"3.000"`). Datas em ISO.
- Listas paginadas: `{ "dados": [], "paginacao": { "pagina", "limite", "total", "totalPaginas" } }`.

## Códigos de erro
| codigo | status | quando |
|---|---|---|
| VALIDACAO | 400 | body/query/params inválidos (veja `detalhes`) |
| REQUISICAO_INVALIDA | 400 | regra violada sem detalhes por campo |
| JSON_INVALIDO | 400 | corpo não é JSON válido |
| NAO_AUTENTICADO | 401 | token ausente, inválido ou expirado |
| CREDENCIAIS_INVALIDAS | 401 | login ou senha errados (mesma resposta para usuário inexistente) |
| SEM_PERMISSAO | 403 | perfil sem acesso |
| AUTORIZACAO_PROPRIA | 403 | quem pediu a saída tentou liberar a própria (só ADMIN pode) |
| NAO_ENCONTRADO | 404 | registro ou rota inexistente |
| CONFLITO / REGISTRO_DUPLICADO | 409 | conflito genérico / duplicidade |
| SALDO_INSUFICIENTE | 409 | saída maior que o saldo |
| LOTE_VENCIDO | 409 | há lote vencido: vender bloqueado, registre DESCARTE |
| PRODUTO_INATIVO | 409 | produto desativado |
| SAIDA_NAO_PENDENTE | 409 | autorizar/recusar saída que não está pendente |
| MOVIMENTACAO_JA_PROCESSADA | 409 | outra pessoa processou primeiro (tentar atualizar a tela) |
| MOVIMENTACAO_NAO_ESTORNAVEL | 409 | estorno de algo que não está concluído |
| ENTRADA_JA_CONSUMIDA | 409 | estorno de entrada cuja quantidade já saiu |
| VALIDADE_OBRIGATORIA / VALIDADE_NAO_APLICAVEL / VALIDADE_VENCIDA | 400 | regras de validade na entrada |
| DATA_FUTURA | 400 | data da entrada no futuro |
| AJUSTE_SEM_DIFERENCA | 400 | contagem igual ao saldo |
| SENHA_ATUAL_INCORRETA / SENHA_IGUAL_ATUAL | 400 | troca de senha |
| CONTA_BLOQUEADA | 423 | 5 senhas erradas: bloqueio de 15 min |
| MUITAS_REQUISICOES | 429 | rate limit |
| ERRO_INTERNO | 500 | erro inesperado |

## Novidade da Etapa A: `saldoApos`
Toda entrada e saída (listas e detalhes) traz `saldoApos` (string, 3 casas) = saldo do produto logo depois da movimentação.
- Saída `PENDENTE`: `saldoApos` é `null` até ser autorizada.
- Estornos não alteram o `saldoApos` do registro original.
- A resposta de `POST /estoque/saidas` que ficou pendente (201) traz `requerAutorizacao: true` e `codigo: "AUTORIZACAO_PENDENTE"` (não é erro).

## Estoque (`/api/estoque`) — já existia, agora montado no servidor
| Método e rota | Perfis | Observação |
|---|---|---|
| GET `/` | todos | saldo por produto (filtros: busca, categoriaId, ativo, situacao, pagina, limite, ordenarPor, ordem) |
| GET `/vencimentos` | todos | produtos com lote próximo do vencimento/vencido |
| GET `/produtos/:id` | todos | saldo + lotes (FEFO virtual) |
| GET `/movimentacoes` | todos | entradas e saídas juntas |
| GET `/entradas`, `/saidas` | todos | filtros: produtoId, usuarioId, categoriaId, status, tipoSaida, inicio, fim, pagina, limite |
| GET `/entradas/:id`, `/saidas/:id` | todos | detalhe |
| POST `/entradas` | ADMIN, GERENTE | `{ produtoId, quantidade, custoUnitario, lote?, validade?, dataEntrada?, observacao? }` |
| POST `/saidas` | ADMIN, GERENTE | `{ produtoId, quantidade, tipo?: VENDA\|DESCARTE\|PERDA\|DEVOLUCAO, valorUnitario?, motivo? }` |
| PATCH `/saidas/:id/autorizar` | ADMIN, GERENTE | libera saída pendente |
| PATCH `/saidas/:id/recusar` | ADMIN, GERENTE | `{ motivo >= 5 }` |
| POST `/entradas/:id/estorno`, `/saidas/:id/estorno` | ADMIN, GERENTE | `{ justificativa >= 10 }` |
| POST `/ajustes` | ADMIN, GERENTE | `{ produtoId, quantidadeContada, justificativa >= 10 }` |

Exemplo: `POST /estoque/saidas` `{ "produtoId": 1, "quantidade": 4 }` -> 201
`{ "id": 7, "status": "CONCLUIDA", "quantidade": "4.000", "saldoApos": "6.000", "saldoAtual": "6.000", "requerAutorizacao": false, ... }`

Erro: `{ "erro": "Saldo insuficiente: disponível 3 UN, solicitado 5 UN", "codigo": "SALDO_INSUFICIENTE" }` (409)

## Financeiro (`/api/financeiro`)

Perfis: ADMIN e FINANCEIRO leem e escrevem; GERENTE só consulta (escrita devolve 403 `SEM_PERMISSAO`); reabrir só ADMIN.
Valores em string com 2 casas (`"1200.50"`). `vencimento` em `AAAA-MM-DD`.

Objeto despesa: `{ id, descricao, categoria, observacao, valor, vencimento, situacao: "PENDENTE"|"PAGA", dataLancamento, dataPagamento, cancelada, canceladaEm, justificativaCancelamento, usuario: {id, nome}, diasParaVencer, vencida }`
(`diasParaVencer` só para pendente e não cancelada; negativo = atrasada; senão `null`.)

| Método e rota | Perfis | Descrição |
|---|---|---|
| GET `/categorias` | todos | lista padrão de categorias (strings) |
| GET `/despesas` | ADMIN, FINANCEIRO, GERENTE | filtros: `situacao` (PENDENTE\|PAGA), `categoria`, `inicio`/`fim` (por vencimento, máx. 366 dias), `busca`, `vencidas=true`, `incluirCanceladas=true`, `pagina`, `limite` (máx. 100), `ordenarPor` (vencimento\|valor\|descricao\|dataLancamento\|dataPagamento\|situacao\|categoria), `ordem` (asc\|desc) |
| GET `/despesas/:id` | ADMIN, FINANCEIRO, GERENTE | detalhe |
| POST `/despesas` | ADMIN, FINANCEIRO | `{ descricao, categoria, valor > 0, vencimento, observacao? }` -> 201 |
| PATCH `/despesas/:id` | ADMIN, FINANCEIRO | campos opcionais; só PENDENTE |
| PATCH `/despesas/:id/pagar` | ADMIN, FINANCEIRO | `{ dataPagamento? }` (sem body = hoje; nunca futura) |
| POST `/despesas/:id/reabrir` | **ADMIN** | `{ justificativa >= 10 }`; PAGA -> PENDENTE |
| POST `/despesas/:id/cancelar` | ADMIN, FINANCEIRO | `{ justificativa >= 10 }`; só PENDENTE; nunca apaga |
| GET `/vencimentos` | ADMIN, FINANCEIRO, GERENTE | pendentes vencidas e a vencer em `DIAS_ALERTA_COBRANCA` dias |
| GET `/resumo` | ADMIN, FINANCEIRO, GERENTE | `?inicio=&fim=` juntos (sem eles = mês atual; máx. 366 dias) |

Exemplo `GET /despesas` (resposta):
```json
{
  "dados": [{ "id": 1, "descricao": "Aluguel loja", "categoria": "Aluguel", "valor": "1000.00", "vencimento": "2026-11-24",
              "situacao": "PENDENTE", "cancelada": false, "diasParaVencer": -5, "vencida": true, "...": "..." }],
  "totais": { "quantidade": 3, "valorTotal": "1500.50",
              "pendente": { "quantidade": 2, "valor": "1300.50" }, "paga": { "quantidade": 1, "valor": "200.00" },
              "vencidas": { "quantidade": 1, "valor": "1000.00" } },
  "paginacao": { "pagina": 1, "limite": 50, "total": 3, "totalPaginas": 1 }
}
```
(`totais` cobrem TODO o filtro, não só a página.)

Exemplo `GET /vencimentos`:
```json
{ "diasAlerta": 7, "referencia": "2026-11-29", "limiteAte": "2026-12-06",
  "vencidas": [{ "id": 1, "diasEmAtraso": 5, "...": "..." }], "aVencer": [{ "id": 2, "diasParaVencer": 3, "...": "..." }],
  "totais": { "vencidas": { "quantidade": 1, "valor": "100.00" }, "aVencer": { "quantidade": 2, "valor": "75.50" },
              "geral": { "quantidade": 3, "valor": "175.50" } },
  "truncado": false }
```
(`truncado: true` = cada lista mostra no máximo 200 itens; os totais continuam completos.)

Exemplo `GET /resumo?inicio=2026-10-01&fim=2026-10-31`:
```json
{ "periodo": { "inicio": "2026-10-01", "fim": "2026-10-31" },
  "totalEntradas": "800.00", "totalSaidas": "3250.00", "custoMercadoriaVendida": "1600.00",
  "despesasPagas": "1000.00", "despesasPendentes": "150.50", "despesasTotal": "1150.50",
  "perdas": "32.00", "lucro": "499.50", "lucroAposPerdas": "467.50" }
```
Fórmula: `lucro = totalSaidas − custoMercadoriaVendida − despesasTotal`. `totalEntradas` = compras (tipo COMPRA concluídas; ajustes e estornadas ficam fora). Despesas do período = não canceladas, por data de vencimento.

Erros novos: `DESPESA_PAGA` (409: editar/cancelar/pagar de novo uma despesa paga), `DESPESA_CANCELADA` (409), `DESPESA_NAO_PAGA` (409: reabrir uma não paga), `DESPESA_JA_PROCESSADA` (409), `PERIODO_INVALIDO` e `PERIODO_MUITO_LONGO` (400), `DATA_FUTURA` (400: pagamento no futuro), `VALIDACAO` (400: valor <= 0, categoria fora da lista etc.).

## Relatórios (`/api/relatorios`)

Requer autenticação. ADMIN, GERENTE e FINANCEIRO podem consultar estoque, entradas e saídas. Relatórios financeiro e de lucro também são somente leitura para os três perfis. Períodos aceitam `inicio` e `fim` juntos (`AAAA-MM-DD`), até 366 dias; sem datas, usa o mês atual. Listas retornam `dados`, `totais`, `periodo` e `paginacao`; `limite` máximo 100.

| Método e rota | Filtros e resultado |
|---|---|
| GET `/entradas` | `categoriaId`, período, paginação, `ordenarPor`, `ordem`. Entradas concluídas com quantidade, custo total e subtotais por categoria. |
| GET `/saidas` | `categoriaId`, `tipo`, período, paginação, ordenação. Saídas concluídas com vendas, custo das vendas, perdas/descartes e subtotais por categoria. |
| GET `/estoque` | `categoriaId`, paginação, `ordenarPor` (`codigo`, `nome`, `estoqueAtual`, `custo` ou `categoria`), `ordem`. Saldo atual por produto, valor = saldo x custo e totais por categoria. |
| GET `/financeiro` | período e `categoria` da despesa. Mesmo resumo de `/api/financeiro/resumo`. |
| GET `/lucro` | período e `categoria`. Vendas, CMV, despesas, perdas, lucro e lucro após perdas conforme `docs/DECISOES.md`. |

Ordenação aceita `dataEntrada`, `dataSaida`, `quantidade`, `tipo` ou `id`; ordem `asc`/`desc`. Dinheiro e quantidades são strings decimais. Só saídas `VENDA` contam como faturamento.

## Alertas (`/api/alertas`)

`GET /` lista alertas visíveis ao perfil (`lido=true|false`, `pagina`, `limite`). A consulta sincroniza alertas com o banco: estoque baixo, lotes vencidos/próximos do vencimento e despesas vencidas/próximas do vencimento. Os prazos são `DIAS_ALERTA_VENCIMENTO` e `DIAS_ALERTA_COBRANCA` na tabela `configuracoes` (padrões 30 e 7 dias). FINANCEIRO recebe apenas alertas de cobrança; ADMIN e GERENTE recebem todos os tipos.

`PATCH /:id/lido` marca um alerta visível como lido. A chave de deduplicação é por produto/lote ou despesa/tipo; a mesma condição não é criada novamente após leitura. Um novo lote/validade ou um novo estado da cobrança pode gerar chave distinta.

## Painel e auditoria

`GET /api/painel/resumo` está disponível a todos os perfis autenticados e retorna totais reais de estoque, vendas do mês, resumo financeiro do mês e lotes em risco, com data de geração.

`GET /api/auditoria` é restrito a ADMIN. Filtros: `usuarioId`, `acao`, `entidade`, `inicio`, `fim`, `pagina`, `limite`; datas juntas e no máximo 366 dias. A resposta paginada inclui ator, ação, entidade, detalhes, IP e data. Senhas e hashes não devem ser registrados em detalhes de auditoria.
