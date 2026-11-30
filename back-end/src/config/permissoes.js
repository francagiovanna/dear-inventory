

export const PERFIS = Object.freeze({
  ADMIN: 'ADMIN',
  GERENTE: 'GERENTE',
  FINANCEIRO: 'FINANCEIRO',
});

const { ADMIN, GERENTE, FINANCEIRO } = PERFIS;
const TODOS = Object.freeze([ADMIN, GERENTE, FINANCEIRO]);

export const PERMISSOES = Object.freeze({
  usuarios: Object.freeze({ ler: [ADMIN], escrever: [ADMIN] }),
  auditoria: Object.freeze({ ler: [ADMIN] }),

  categorias: Object.freeze({ ler: TODOS, escrever: [ADMIN, GERENTE] }),
  produtos: Object.freeze({ ler: TODOS, escrever: [ADMIN, GERENTE], excluir: [ADMIN] }),

  estoque: Object.freeze({
    ler: TODOS,
    escrever: [ADMIN, GERENTE], // entrada, saída, ajuste e estorno
    autorizar: [ADMIN, GERENTE], // autorizar ou recusar saída pendente
  }),

  // DECISÃO DO CLIENTE (RF-29): gerente só consulta o financeiro.
  financeiro: Object.freeze({
    ler: [ADMIN, FINANCEIRO, GERENTE],
    escrever: [ADMIN, FINANCEIRO],
    reabrir: [ADMIN],
  }),

  relatorios: Object.freeze({
    estoque: TODOS,
    saidas: TODOS,
    entradas: TODOS,
    financeiro: [ADMIN, FINANCEIRO, GERENTE],
  }),

  painel: Object.freeze({ ler: TODOS }),
  alertas: Object.freeze({ ler: TODOS }),
});

// DECISÃO DO CLIENTE: tipos de alerta que cada perfil recebe (RF-43).
// O Financeiro recebe só cobranças. Para ele ver estoque também, acrescente os tipos aqui.
const TIPOS_ESTOQUE = ['ESTOQUE_BAIXO', 'PRODUTO_VENCENDO', 'PRODUTO_VENCIDO'];
const TIPOS_COBRANCA = ['COBRANCA_VENCENDO', 'COBRANCA_VENCIDA'];

export const ALERTAS_POR_PERFIL = Object.freeze({
  ADMIN: [...TIPOS_ESTOQUE, ...TIPOS_COBRANCA],
  GERENTE: [...TIPOS_ESTOQUE, ...TIPOS_COBRANCA], // cobrança: só consulta
  FINANCEIRO: [...TIPOS_COBRANCA],
});

export const tiposDeAlertaDoPerfil = (perfil) => ALERTAS_POR_PERFIL[perfil] ?? [];