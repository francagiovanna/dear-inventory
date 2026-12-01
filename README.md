# DEAR Inventory

Sistema web para controle de produtos, estoque, validade, despesas e relatórios. O frontend React consulta a API Node.js; os dados operacionais são gravados no MySQL.

## Requisitos

- Node.js 20 ou superior e npm.
- MySQL 8 em execução.
- Windows PowerShell (os comandos abaixo usam PowerShell; no macOS/Linux, use `cp .env.example .env` no lugar de `Copy-Item`).

## 1. Crie o banco de dados

No MySQL Workbench ou no console MySQL, crie um banco vazio:

```sql
CREATE DATABASE dear_inventory CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

## 2. Configure e inicie o backend

Abra um terminal na pasta principal do projeto:

```powershell
cd .\back-end
Copy-Item .env.example .env
notepad .env
```

No `back-end/.env`, configure:

- `DATABASE_URL`: usuário, senha, endereço, porta e banco MySQL. Exemplo: `mysql://root:SUA_SENHA@localhost:3306/dear_inventory`.
- `JWT_SECRET`: segredo aleatório para assinar os tokens.
- `SEED_ADMIN_SENHA`: senha inicial que você usará com o login `admin`.
- `SEED_DEMO_SENHA`: senha das contas demonstrativas `gerente.demo` e `financeiro.demo`.

Para gerar um `JWT_SECRET` no PowerShell:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Se a senha do MySQL contiver caracteres reservados em URL, como `@`, `#` ou `:`, codifique-os (`%40`, `%23` e `%3A`, respectivamente). Não compartilhe nem versione o arquivo `.env`.

Depois, instale as dependências, crie as tabelas e os dados de demonstração e inicie a API:

```powershell
npm install
npx prisma generate
npx prisma migrate dev
npx prisma db seed
npm run dev
```

Deixe esse terminal aberto. A API ficará em `http://localhost:3333/api`. Para conferir se está ativa, abra `http://localhost:3333/api/health`. Abrir apenas `http://localhost:3333/api` pode mostrar 404; essa rota raiz não é uma página do sistema.

## 3. Configure e inicie o frontend

Abra um **segundo terminal** na pasta principal do projeto:

```powershell
cd .\frontend
Copy-Item .env.example .env
npm install
npm run dev
```

O Vite mostrará o endereço do frontend, normalmente `http://localhost:5173`. Abra esse endereço no navegador. O `frontend/.env` deve apontar para a API:

```env
VITE_API_URL=http://localhost:3333/api
```

O backend já vem configurado para aceitar `http://localhost:5173` em `CORS_ORIGIN`. Se o Vite usar outra porta, ajuste `CORS_ORIGIN` no `back-end/.env` e reinicie a API.

## 4. Acesse e confira a integração

Use as credenciais definidas no `back-end/.env`:

- Login `admin`; senha igual a `SEED_ADMIN_SENHA`.
- Logins `gerente.demo` e `financeiro.demo`; senha igual a `SEED_DEMO_SENHA`.

Os dados iniciais de produtos, movimentos e despesas são exemplos inseridos pelo seed no MySQL. Eles são fictícios, mas são consultados pelo frontend através da API.

Para verificar as chamadas, abra as ferramentas do navegador (F12), selecione **Network/Rede → Fetch/XHR** e atualize a página. Chamadas como `/api/me`, `/api/produtos`, `/api/estoque` e `/api/painel/resumo` devem aparecer. `200` indica resposta normal; `304` indica que o navegador reutilizou uma resposta sem alterações.

## Problemas comuns

- **Prisma P1000:** confira usuário e senha do MySQL em `DATABASE_URL` e confirme que o servidor MySQL está ligado.
- **Login não funciona:** confira `SEED_ADMIN_SENHA` no `.env`. O seed não altera a senha de uma conta que já existe; alterar a variável e rodar o seed novamente não redefine uma senha existente.
- **Tela branca ou erro no console:** atualize o frontend para a versão deste pacote e confira o primeiro erro vermelho no Console do navegador.
- **CORS:** confira se `CORS_ORIGIN` contém o endereço exato mostrado pelo Vite.

Para encerrar cada servidor, volte ao terminal correspondente e pressione `Ctrl+C`.

## Pastas

- `back-end/`: API Express, Prisma, migrações e seed.
- `frontend/`: interface React + Vite.
- `docs/API.md`: contrato dos endpoints.
- `docs/DECISOES.md`: decisões e pendências do projeto.

Os READMEs de `back-end/` e `frontend/` contêm detalhes específicos de cada parte.
