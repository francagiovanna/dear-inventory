// Erro de negócio com status HTTP. O errorHandler transforma em resposta JSON:
// { erro, detalhes?, codigo }
// "codigo" é opcional na chamada: se não for informado, é derivado do status HTTP.
const CODIGO_POR_STATUS = {
  401: 'NAO_AUTENTICADO',
  403: 'SEM_PERMISSAO',
  404: 'NAO_ENCONTRADO',
  409: 'CONFLITO',
  423: 'CONTA_BLOQUEADA',
};

export class AppError extends Error {
  constructor(message, status = 400, details = null, codigo = null) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.details = details;
    this.codigo =
      codigo ?? CODIGO_POR_STATUS[status] ?? (details ? 'VALIDACAO' : 'REQUISICAO_INVALIDA');
  }
}