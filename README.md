# DEAR Inventory

Sistema web de controle de estoque em tempo real, com entradas, saídas, controle de validade, financeiro, alertas e relatórios. Projeto SENAI-SC.

## Tecnologias

| Camada   | Stack                                                                  |
| -------- | ---------------------------------------------------------------------- |
| Backend  | Node.js, Express 5, Prisma ORM, MySQL, JWT, bcrypt, Zod, Helmet, CORS  |
| Frontend | React 18, React Router 6, Vite                                         |

## Estrutura do projeto

```
dear-inventory/
├── backend/
│   ├── prisma/          # schema.prisma e seed.js
│   ├── src/
│   │   ├── config/      # env e conexão com o Prisma
│   │   ├── controllers/
│   │   ├── services/
│   │   ├── repositories/
│   │   ├── routes/
│   │   ├── middlewares/ # auth, authorize, validate, errorHandler
│   │   ├── validators/  # schemas Zod
│   │   └── utils/
│   └── .env.example
├── frontend/
│   └── src/             # páginas, componentes, contextos
├── document/
├── LICENSE
└── README.md
```

## Pré-requisitos

- Node.js 18 ou superior
- MySQL 8 (ou 5.7.8+) rodando localmente
- npm

## Como rodar

### 1. Clonar o repositório

```bash
git clone <url-do-repositorio>
cd dear-inventory
```

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env      # no Windows (cmd): copy .env.example .env
```

Abra o `.env` e preencha ao menos `DATABASE_URL` e `JWT_SECRET`.

Crie o banco no MySQL:

```sql
CREATE DATABASE dear_inventory;
```

Crie as tabelas e popule os dados iniciais:

```bash
npx prisma migrate dev --name init
```

O `migrate dev` também roda o seed automaticamente. Para rodar o seed isoladamente: `npx prisma db seed`.

Suba a API:

```bash
npm run dev
```

A API fica em `http://localhost:3333/api`. Para conferir se está no ar, acesse `/api/health`.

### 3. Frontend

Em outro terminal:

```bash
cd frontend
npm install
npm run dev
```

O frontend fica em `http://localhost:5173`.

> **Status atual:** o frontend ainda usa dados locais (`src/data/seed.js`) e não está integrado à API. A integração é uma das próximas etapas.

## Variáveis de ambiente (backend)

| Variável           | Obrigatória | Padrão                  | Descrição                                           |
| ------------------ | :---------: | ----------------------- | --------------------------------------------------- |
| `DATABASE_URL`     |     Sim     | n/d                     | URL de conexão MySQL                                |
| `JWT_SECRET`       |     Sim     | n/d                     | Segredo dos tokens JWT (mín. 32 caracteres em produção) |
| `PORT`             |     Não     | `3333`                  | Porta da API                                        |
| `NODE_ENV`         |     Não     | `development`           | Ambiente de execução                                |
| `JWT_EXPIRES_IN`   |     Não     | `8h`                    | Validade do token                                   |
| `BCRYPT_ROUNDS`    |     Não     | `12`                    | Custo do hash de senha                              |
| `CORS_ORIGIN`      |     Não     | `http://localhost:5173` | Origem permitida (URL do frontend)                  |
| `SEED_ADMIN_SENHA` |     Não     | `Admin@123`             | Senha do admin criado pelo seed                     |

## Acesso inicial

O seed cria o usuário administrador:

- **Login:** `admin`
- **Senha:** valor de `SEED_ADMIN_SENHA` (padrão `Admin@123`)

Troque a senha no primeiro acesso.

## Perfis de usuário

| Perfil       | Descrição                                       |
| ------------ | ----------------------------------------------- |
| `ADMIN`      | Gerencia usuários e tem acesso total            |
| `GERENTE`    | Operação de estoque e autorização de saídas     |
| `FINANCEIRO` | Despesas, contas a pagar e relatórios financeiros |

Usuários só podem ser criados pelo `ADMIN`. Após 5 tentativas de login incorretas, a conta é bloqueada por 15 minutos.

## Endpoints da API

Base: `/api`

| Método | Rota                  | Acesso | Descrição                    |
| ------ | --------------------- | ------ | ---------------------------- |
| GET    | `/health`             | Público | Verifica API e banco         |
| POST   | `/auth/login`         | Público | Login                        |
| GET    | `/auth/me`            | Logado | Dados do usuário autenticado |
| PATCH  | `/auth/senha`         | Logado | Troca a própria senha        |
| GET    | `/usuarios`           | ADMIN  | Lista usuários               |
| POST   | `/usuarios`           | ADMIN  | Cria usuário                 |
| GET    | `/usuarios/:id`       | ADMIN  | Busca usuário                |
| PATCH  | `/usuarios/:id`       | ADMIN  | Atualiza usuário             |
| PATCH  | `/usuarios/:id/senha` | ADMIN  | Redefine senha               |

Rotas de categorias, produtos, estoque, financeiro, relatórios e alertas serão adicionadas nas próximas etapas.

## Modelo de dados

Tabelas: `usuarios`, `categorias`, `produtos`, `entradas`, `saidas`, `despesas`, `alertas`, `auditoria` e `configuracoes`. Movimentações nunca são apagadas, apenas estornadas.

Para visualizar os dados no navegador:

```bash
cd backend
npx prisma studio
```

## Scripts

**Backend** (`backend/`)

| Comando                    | Descrição                          |
| -------------------------- | ---------------------------------- |
| `npm run dev`              | API com recarga automática (nodemon) |
| `npm start`                | API em modo produção               |
| `npx prisma migrate dev`   | Aplica migrations                  |
| `npx prisma db seed`       | Roda o seed                        |
| `npx prisma studio`        | Interface visual do banco          |

**Frontend** (`frontend/`)

| Comando           | Descrição                |
| ----------------- | ------------------------ |
| `npm run dev`     | Servidor de desenvolvimento |
| `npm run build`   | Build de produção        |
| `npm run preview` | Pré-visualiza o build    |

## Problemas comuns

- **`Variável de ambiente ausente no .env`**: o `.env` não está em `backend/` ou falta `DATABASE_URL`/`JWT_SECRET`.
- **`Can't reach database server`**: MySQL parado, ou host/porta errados na `DATABASE_URL`.
- **`Access denied for user`**: usuário ou senha incorretos. Se a senha tiver `@`, escreva `%40`.
- **`Unknown database`**: crie o banco com `CREATE DATABASE dear_inventory;`.

## Licença

Veja o arquivo [LICENSE](LICENSE).