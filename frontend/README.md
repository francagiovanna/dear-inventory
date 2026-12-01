# DEAR Inventory — Front-end

Interface React + Vite do DEAR Inventory. Consome a API REST do back-end (`../back-end`).

## Como rodar
Antes, suba o back-end (veja `../back-end/README.md`).
```bash
cp .env.example .env     # VITE_API_URL aponta para a API (padrão: http://localhost:3333/api)
npm install
npm run dev
```
Abra o endereço mostrado no terminal (normalmente http://localhost:5173). O `CORS_ORIGIN` do back-end
precisa conter esse endereço. Entre com um usuário criado no back-end (ex.: `admin` do seed).

## Arquitetura de dados
- **Sem dados locais.** Produtos, estoque, despesas e usuários vêm da API; nada operacional fica no navegador.
- `src/services/api.js`: cliente HTTP único (URL base de `VITE_API_URL`, token JWT, erros padronizados
  `ApiError`, tratamento de 400/401/403/404/409/423/429/500, timeout e GETs idênticos simultâneos compartilhados).
- `src/services/*.service.js`: uma função por endpoint, agrupadas por módulo.
- `src/services/sessao.js`: token da sessão (memória + `sessionStorage`). O único uso de `localStorage` é o tema visual.
- `src/hooks/useApi.js` (carregamento/erro/polling) e `src/hooks/useAcao.js` (escrita sem duplo clique).
- `src/context/AuthContext.jsx`: login, sessão (`/auth/me`), logout, expiração e troca de senha.
- `src/context/NotificacaoContext.jsx`: mensagens de sucesso/erro.
- Todas as páginas operacionais e notificações consultam os serviços da API; não há mais store local de demonstração.
- `src/data/seed.js`: só para demonstração/desenvolvimento; não é usado pelo sistema.

## Perfis
`ADMIN`, `GERENTE` e `FINANCEIRO`, exatamente como a API devolve. O menu só organiza a navegação:
a autorização é feita pela API.
