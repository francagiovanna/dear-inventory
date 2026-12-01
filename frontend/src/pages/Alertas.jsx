import { useState } from 'react'
import PageHeader from '../components/PageHeader'
import Tag from '../components/Tag'
import { alertaService } from '../services/alerta.service'
import { useApi } from '../hooks/useApi'
import { fd } from '../utils/format'

const ROTULOS = {
  ESTOQUE_BAIXO: ['Estoque baixo', 'warn'],
  PRODUTO_VENCENDO: ['Produto próximo do vencimento', 'warn'],
  PRODUTO_VENCIDO: ['Produto vencido', 'bad'],
  COBRANCA_VENCENDO: ['Cobrança a vencer', 'warn'],
  COBRANCA_VENCIDA: ['Cobrança vencida', 'bad']
}

export default function Alertas() {
  const [lido, setLido] = useState('false')
  const [pagina, setPagina] = useState(1)
  const [erroAcao, setErroAcao] = useState('')

  const {
    dados: resultado,
    carregando,
    erro,
    recarregar
  } = useApi(
    () => alertaService.listar({ lido, pagina, limite: 25 }),
    [lido, pagina],
    { intervaloMs: 60000 }
  )

  const alertas = resultado?.dados || []

  const pg = resultado?.paginacao || {
    total: 0,
    totalPaginas: 1,
    pagina: 1
  }

  async function marcar(a) {
    try {
      await alertaService.marcarComoLido(a.id)
      await recarregar()
    } catch (e) {
      setErroAcao(e.message)
    }
  }

  return (
    <>
      <PageHeader
        titulo="Alertas"
        trilha="Principal"
      />

      {(erro || erroAcao) && (
        <div className="err" role="alert">
          {erro || erroAcao}
        </div>
      )}

      <div className="filtros card">
        <div>
          <label>Situação</label>

          <select
            value={lido}
            onChange={(e) => {
              setLido(e.target.value)
              setPagina(1)
            }}
          >
            <option value="false">Não lidos</option>
            <option value="true">Lidos</option>
          </select>
        </div>

        <button
          className="btn sec"
          onClick={() => recarregar()}
        >
          Atualizar
        </button>
      </div>

      <div className="panel av-panel">
        <div className="av-list av-page">

          {carregando && (
            <p className="mut">
              Carregando alertas…
            </p>
          )}

          {!carregando && alertas.length === 0 && (
            <p className="mut">
              Nenhum alerta nesta lista.
            </p>
          )}

          {alertas.map((a) => {
            const [label, tipo] = ROTULOS[a.tipo] || [
              'Alerta',
              'warn'
            ]

            return (
              <div
                className={`av t-${a.tipo}`}
                key={a.id}
              >
                <span
                  className="av-ic"
                  aria-hidden="true"
                >
                  !
                </span>

                <span className="av-tx">
                  <b>{a.mensagem}</b>

                  <small>
                    {label}
                    {' · '}
                    {fd(a.criadoEm?.slice(0, 10))}

                    {a.produto &&
                      ` · ${a.produto.codigo} ${a.produto.nome}`}

                    {a.despesa &&
                      ` · ${a.despesa.descricao}`}
                  </small>
                </span>

                <Tag tipo={tipo}>
                  {a.lido ? 'Lido' : 'Novo'}
                </Tag>

                {!a.lido && (
                  <button
                    className="btn sec sm"
                    onClick={() => marcar(a)}
                  >
                    Marcar como lido
                  </button>
                )}
              </div>
            )
          })}
        </div>

        <div className="pag">
          <span>
            {pg.total} alertas
          </span>

          <div>
            <button
              className="btn sec sm"
              disabled={pagina <= 1}
              onClick={() => setPagina((x) => x - 1)}
            >
              Anterior
            </button>

            <span style={{ margin: '0 10px' }}>
              {pg.pagina} / {Math.max(1, pg.totalPaginas)}
            </span>

            <button
              className="btn sec sm"
              disabled={pagina >= pg.totalPaginas}
              onClick={() => setPagina((x) => x + 1)}
            >
              Próxima
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
