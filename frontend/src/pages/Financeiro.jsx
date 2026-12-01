
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import Abas from '../components/Abas'
import Icon from '../components/Icon'
import Modal from '../components/Modal'
import Tag from '../components/Tag'
import { financeiroService } from '../services/financeiro.service'
import { useApi } from '../hooks/useApi'
import { useAuth } from '../context/AuthContext'
import { brl, diffDias, fd, hoje } from '../utils/format'

function DespesaModal({ categorias, onClose, onSaved }) {
  const [f, setF] = useState({
    descricao: '',
    categoria: categorias[0] || '',
    valor: '',
    vencimento: hoje(7),
    observacao: ''
  })

  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  const set = (k) => (e) =>
    setF((x) => ({ ...x, [k]: e.target.value }))

  async function salvar() {
    setEnviando(true)
    setErro('')

    try {
      await financeiroService.criarDespesa(f)
      await onSaved()
      onClose()
    } catch (e) {
      setErro(e.message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Modal
      titulo="Nova despesa"
      onClose={onClose}
      onSave={salvar}
      salvarLabel={enviando ? 'Salvando…' : 'Salvar'}
      erro={erro}
    >
      <label>Descrição</label>
      <input
        maxLength={150}
        value={f.descricao}
        onChange={set('descricao')}
      />

      <label>Categoria</label>
      <select value={f.categoria} onChange={set('categoria')}>
        {categorias.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>

      <div className="row">
        <div>
          <label>Valor</label>
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={f.valor}
            onChange={set('valor')}
          />
        </div>

        <div>
          <label>Vencimento</label>
          <input
            type="date"
            value={f.vencimento}
            onChange={set('vencimento')}
          />
        </div>
      </div>

      <label>Observação</label>
      <input
        maxLength={255}
        value={f.observacao}
        onChange={set('observacao')}
      />
    </Modal>
  )
}

export default function Financeiro() {
  const { user } = useAuth()
  const [sp] = useSearchParams()

  const [aba, setAba] = useState('todas')
  const [pagina, setPagina] = useState(1)
  const [aberto, setAberto] = useState(!!sp.get('novo'))
  const [erroAcao, setErroAcao] = useState('')

  const params = {
    pagina,
    limite: 25,
    ordenarPor: 'vencimento',
    ordem: 'asc',
    ...(aba === 'pagas' ? { situacao: 'PAGA' } : {}),
    ...(aba === 'pendentes' ? { situacao: 'PENDENTE' } : {}),
    ...(aba === 'vencidas' ? { vencidas: true } : {})
  }

  const {
    dados: despesas,
    carregando,
    erro,
    recarregar
  } = useApi(
    () => financeiroService.listarDespesas(params),
    [aba, pagina]
  )

  const { dados: categorias = [] } = useApi(
    () => financeiroService.categorias(),
    []
  )

  const {
    dados: resumo,
    recarregar: recarregarResumo
  } = useApi(
    () =>
      financeiroService.resumo({
        inicio: `${hoje().slice(0, 7)}-01`,
        fim: hoje()
      }),
    []
  )

  const podeEditar = user.perfil !== 'GERENTE'

  const pg = despesas?.paginacao || {
    total: 0,
    pagina: 1,
    totalPaginas: 1
  }

  async function pagar(id) {
    setErroAcao('')

    try {
      await financeiroService.pagarDespesa(id)

      await Promise.all([
        recarregar(),
        recarregarResumo()
      ])
    } catch (e) {
      setErroAcao(e.message)
    }
  }

  const abas = [
    { id: 'todas', label: 'Todas' },
    { id: 'pendentes', label: 'Pendentes' },
    { id: 'vencidas', label: 'Vencidas' },
    { id: 'pagas', label: 'Pagas' }
  ]

  const kpis = resumo
    ? [
        { titulo: 'Vendas no período', valor: resumo.totalSaidas },
        { titulo: 'Despesas do período', valor: resumo.despesasTotal },
        { titulo: 'Lucro', valor: resumo.lucro }
      ]
    : []

  return (
    <>
      <PageHeader titulo="Financeiro" trilha="Gestão">
        {podeEditar && (
          <button className="btn" onClick={() => setAberto(true)}>
            <Icon nome="plus" size={16} /> Incluir despesa
          </button>
        )}
      </PageHeader>

      {(erro || erroAcao) && (
        <div className="err" role="alert">
          {erro || erroAcao}
        </div>
      )}

      <div className="kpis">
        {kpis.map((k) => (
          <div className="kpi" key={k.titulo}>
            <div className="ic blue">
              <Icon nome="dollar" size={22} />
            </div>

            <div>
              <b>{brl(Number(k.valor))}</b>
              <span>{k.titulo}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="panel">
        <Abas
          abas={abas}
          atual={aba}
          onChange={(x) => {
            setAba(x)
            setPagina(1)
          }}
        />

        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>Descrição</th>
                <th>Categoria</th>
                <th>Valor</th>
                <th>Vencimento</th>
                <th>Situação</th>
                <th></th>
              </tr>
            </thead>

            <tbody>
              {(despesas?.dados || []).map((x) => {
                const dias = x.diasParaVencer ?? diffDias(x.vencimento)

                const status =
                  x.situacao === 'PAGA'
                    ? ['Paga', 'ok']
                    : dias < 0
                      ? ['Vencida', 'bad']
                      : dias <= 7
                        ? ['A vencer', 'warn']
                        : ['Pendente', '']

                return (
                  <tr key={x.id}>
                    <td>
                      <b>{x.descricao}</b>

                      {x.observacao && (
                        <small
                          className="mut"
                          style={{ display: 'block' }}
                        >
                          {x.observacao}
                        </small>
                      )}
                    </td>

                    <td>{x.categoria || '—'}</td>
                    <td>{brl(Number(x.valor))}</td>
                    <td>{fd(x.vencimento)}</td>

                    <td>
                      <Tag tipo={status[1]}>
                        {status[0]}
                      </Tag>
                    </td>

                    <td>
                      {podeEditar &&
                        x.situacao === 'PENDENTE' &&
                        !x.cancelada && (
                          <button
                            className="btn sec sm"
                            onClick={() => pagar(x.id)}
                          >
                            <Icon nome="check" size={14} /> Marcar como paga
                          </button>
                        )}
                    </td>
                  </tr>
                )
              })}

              {!carregando &&
                (despesas?.dados || []).length === 0 && (
                  <tr>
                    <td colSpan={6} className="mut">
                      Nenhuma despesa nesta lista.
                    </td>
                  </tr>
                )}

              {carregando && (
                <tr>
                  <td colSpan={6} className="mut">
                    Carregando…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="pag">
          <span>
            {pg.total} despesas · total filtrado{' '}
            {brl(Number(despesas?.totais?.valorTotal || 0))}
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

      <p className="mut">
        Lucro = vendas − custo dos produtos vendidos − despesas do período.
        O gerente tem acesso somente para consulta.
      </p>

      {aberto && (
        <DespesaModal
          categorias={categorias}
          onClose={() => setAberto(false)}
          onSaved={() =>
            Promise.all([
              recarregar(),
              recarregarResumo()
            ])
          }
        />
      )}
    </>
  )
}
