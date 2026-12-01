# DEAR Inventory — Back-end

API REST em Node.js, Express, Prisma e MySQL. Autenticação por JWT (`Authorization: Bearer <token>`).
Contrato completo em [`../docs/API.md`](../docs/API.md).

## Requisitos
Node.js 20+ e um servidor MySQL 8 com um banco vazio criado.

## Como rodar
```bash
cd back-end
cp .env.example .env        # preencha DATABASE_URL e JWT_SECRET
npm install
npx prisma migrate dev      # cria as tabelas (em produção: npx prisma migrate deploy)
npx prisma db seed          # cria o usuário admin inicial
npm run dev                 # http://localhost:3333/api  (teste: GET /api/health)
```
O seed cria o login `admin` com a senha definida em `SEED_ADMIN_SENHA` (padrão de desenvolvimento no `.env.example`).
**Troque essa senha no primeiro acesso** e nunca use o valor de exemplo em produção.

## Variáveis de ambiente
| Variável | Obrigatória | Descrição |
|---|---|---|
| `DATABASE_URL` | sim | Conexão MySQL do Prisma |
| `JWT_SECRET` | sim | Segredo de assinatura (mín. 32 caracteres em produção) |
| `JWT_EXPIRES_IN` | não | Validade do token (padrão `8h`) |
| `BCRYPT_ROUNDS` | não | Custo do hash de senha (padrão `12`) |
| `PORT` | não | Porta da API (padrão `3333`) |
| `NODE_ENV` | não | `development` ou `production` |
| `CORS_ORIGIN` | não | Origens do front, separadas por vírgula (padrão `http://localhost:5173`) |
| `SEED_ADMIN_SENHA` | não | Senha inicial do `admin` no seed |
| `SEED_DEMO_SENHA` | não | Senha das contas demonstrativas gerente/financeiro (seed apenas em desenvolvimento) |

## Perfis
`ADMIN`, `GERENTE` e `FINANCEIRO` (permissões em `src/config/permissoes.js`). Só o `ADMIN` cria usuários.

## Situação
Rotas de auth, usuários, categorias, produtos, estoque e financeiro estão montadas em `src/routes/index.js`.
Relatórios, alertas, painel e consulta de auditoria estão montados. Contratos e filtros estão em `../docs/API.md`.

## Testes
Rode `npm test` dentro de `back-end`. A suíte executa os serviços e rotas HTTP com repositórios falsos. Isso não substitui testes de concorrência e persistência no MySQL. Configure um banco isolado em `MYSQL_TEST_DATABASE_URL` para os testes de integração, executados por `npm run test:integration`.

## Seed demonstrativo
Em desenvolvimento, o seed inclui `admin`, `gerente.demo`, `financeiro.demo`, categorias, produto, entrada, saída e despesa coerentes. Defina `SEED_ADMIN_SENHA` e `SEED_DEMO_SENHA`; se omitidas, os padrões são `admin` / `Admin@123` e as contas demo / `Demo@123`. Troque-as imediatamente. Em produção, defina `SEED_ADMIN_SENHA`; o seed cria apenas a conta admin e os cadastros base, sem contas nem estoque de demonstração.
