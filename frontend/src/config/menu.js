// Perfis exatamente como a API devolve (enum Perfil do back-end).
export const PERFIL = { ADMIN: 'ADMIN', GERENTE: 'GERENTE', FINANCEIRO: 'FINANCEIRO' }
export const TODOS = [PERFIL.ADMIN, PERFIL.GERENTE, PERFIL.FINANCEIRO]

// Quem enxerga o quê (matriz de permissões da seção 4 do documento de requisitos).
// "grupo" é o título da seção no menu lateral.
export const MENU = [
  { to: '/', label: 'Painel', icone: 'home', grupo: 'Principal', perfis: TODOS },
  // O servidor filtra alertas conforme o perfil autenticado.
  { to: '/alertas', label: 'Alertas', icone: 'bell', grupo: 'Principal', perfis: TODOS },
  { to: '/produtos', label: 'Produtos', icone: 'box', grupo: 'Cadastros', perfis: [PERFIL.ADMIN, PERFIL.GERENTE] },
  { to: '/estoque', label: 'Estoque', icone: 'layers', grupo: 'Operação', perfis: TODOS },
  { to: '/financeiro', label: 'Financeiro', icone: 'dollar', grupo: 'Gestão', perfis: TODOS },
  { to: '/relatorios', label: 'Relatórios', icone: 'chart', grupo: 'Gestão', perfis: TODOS },
  { to: '/usuarios', label: 'Usuários', icone: 'users', grupo: 'Administração', perfis: [PERFIL.ADMIN] },
]

export const PERFIS = {
  [PERFIL.ADMIN]: 'Dono (administrador)',
  [PERFIL.GERENTE]: 'Gerente',
  [PERFIL.FINANCEIRO]: 'Financeiro',
}

// Quem recebe e aprova pedidos de acesso (RF-02: só o dono cria usuários).
// Para incluir o gerente, ele também precisa estar em "perfis" da rota /usuarios acima.
export const APROVAM_ACESSO = [PERFIL.ADMIN]
