
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import Abas from '../components/Abas'
import Icon from '../components/Icon'
import Modal from '../components/Modal'
import Tag from '../components/Tag'
import { useApi } from '../hooks/useApi'
import { useAuth } from '../context/AuthContext'
import { estoqueService } from '../services/estoque.service'
import { brl, fd, hoje } from '../utils/format'

function MovimentoModal({ tipo, produtos, onClose, onSaved }) {
  const [f, setF] = useState({
    produtoId: '',
    quantidade: '',
    custoUnitario: '',
    valorUnitario: '',
    tipo: 'VENDA',
    motivo: '',
    lote: '',
    validade: '',
    dataEntrada: '',
    observacao: ''
  })

  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  const produto = produtos.find(
    (p) => String(p.id) === String(f.produtoId)
  )

  const set = (k) => (e) =>
    setF((x) => ({ ...x, [k]: e.target.value }))

  async function salvar() {
    setEnviando(true)
    setErro('')

    try {
      const body = Object.fromEntries(
        Object.entries({
          ...f,
          produtoId: Number(f.produtoId),
          valorUnitario: f.valorUnitario || undefined
        }).filter(([, v]) => v !== '' && v !== undefined)
      )

      if (tipo === 'E') {
        delete body.valorUnitario
        delete body.tipo
        delete body.motivo

        await estoqueService.registrarEntrada(body)
      } else {
        delete body.custoUnitario
        delete body.lote
        delete body.validade
        delete body.dataEntrada
        delete body.observacao

        await estoqueService.registrarSaida(body)
      }

      await onSaved()
      onClose()
    } catch (e) {
      setErro(e.message || 'Não foi possível registrar a movimentação.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Modal
      titulo={tipo === 'E' ? 'Registrar entrada' : 'Registrar saída'}
      onClose={onClose}
      onSave={salvar}
      salvarLabel={enviando ? 'Salvando…' : 'Registrar'}
      erro={erro}
    >
      <label>Produto</label>

      <select value={f.produtoId} onChange={set('produtoId')}>
        <option value="">Selecione</option>

        {produtos
          .filter((p) => p.ativo)
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.codigo} · {p.nome} (saldo {p.estoqueAtual})
            </option>
          ))}
      </select>

      <div className="row">
        <div>
          <label>Quantidade</label>
          <input
            type="number"
            min="0.001"
            step="0.001"
            value={f.quantidade}
            onChange={set('quantidade')}
          />
        </div>

        {tipo === 'E' ? (
          <div>
            <label>Custo unitário</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={f.custoUnitario}
              onChange={set('custoUnitario')}
            />
          </div>
        ) : (
          <div>
            <label>Tipo</label>
            <select value={f.tipo} onChange={set('tipo')}>
              <option value="VENDA">Venda</option>
              <option value="DESCARTE">Descarte</option>
              <option value="PERDA">Perda</option>
              <option value="DEVOLUCAO">Devolução</option>
            </select>
          </div>
        )}
      </div>

      {tipo === 'S' && f.tipo === 'VENDA' && (
        <label>
          Valor unitário
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder={produto?.precoVenda || '0.00'}
            value={f.valorUnitario}
            onChange={set('valorUnitario')}
          />
        </label>
      )}

      {tipo === 'S' && f.tipo !== 'VENDA' && (
        <label>
          Motivo (mínimo 5 caracteres)
          <input
            maxLength={255}
            value={f.motivo}
            onChange={set('motivo')}
          />
        </label>
      )}

      {tipo === 'E' && (
        <>
          {produto?.controlaValidade && (
            <div className="row">
              <div>
                <label>Lote</label>
                <input
                  maxLength={50}
                  value={f.lote}
                  onChange={set('lote')}
                />
              </div>

              <div>
                <label>Validade</label>
                <input
                  type="date"
                  value={f.validade}
                  onChange={set('validade')}
                />
              </div>
            </div>
          )}

          <div className="row">
            <div>
              <label>Data da entrada (opcional)</label>
              <input
                type="date"
                value={f.dataEntrada}
                onChange={set('dataEntrada')}
              />
            </div>

            <div>
              <label>Observação</label>
              <input
                maxLength={255}
                value={f.observacao}
                onChange={set('observacao')}
              />
            </div>
          </div>
        </>
      )}
    </Modal>
  )
}

export default function Estoque() {
  const { user } = useAuth()
  const [sp, setSp] = useSearchParams()

  const [aba, setAba] = useState('saldos')
  const [pagina, setPagina] = useState(1)
  const [busca, setBusca] = useState('')

  const [modal, setModal] = useState(
    sp.get('novo') ? { tipo: sp.get('novo') } : null
  )

  const [erroAcao, setErroAcao] = useState('')

  const podeOperar = user.perfil !== 'FINANCEIRO'

  const {
    dados: saldos,
    carregando: carregandoSaldos,
    erro: erroSaldos,
    recarregar: recarregarSaldos
  } = useApi(
    () =>
      estoqueService.saldos({
        busca: busca || undefined,
        pagina,
        limite: 25
      }),
    [busca, pagina]
  )

  const { dados: produtos = [] } = useApi(
    () => estoqueService.saldos({ pagina: 1, limite: 200 }),
    []
  )

  const {
    dados: historico,
    carregando: carregandoHistorico,
    erro: erroHistorico,
    recarregar: recarregarHistorico
  } = useApi(
    () => estoqueService.movimentacoes({ pagina, limite: 25 }),
    [pagina, aba]
  )

  const { dados: dadosVencimentos } = useApi(
    () => estoqueService.vencimentos(),
    []
  )

  const vencimentos = dadosVencimentos || []

  useEffect(() => {
    setPagina(1)
  }, [busca, aba])

  const resultado = aba === 'saldos' ? saldos : historico

  const pg = resultado?.paginacao || {
    pagina: 1,
    total: 0,
    totalPaginas: 1
  }

  async function atualizar() {
    await Promise.all([
      recarregarSaldos(),
      recarregarHistorico()
    ])
  }

  async function processar(acao, id, payload) {
    setErroAcao('')

    try {
      if (acao === 'autorizar') {
        await estoqueService.autorizarSaida(id)
      }

      if (acao === 'estornarEntrada') {
        await estoqueService.estornarEntrada(id, payload)
      }

      if (acao === 'estornarSaida') {
        await estoqueService.estornarSaida(id, payload)
      }

      await atualizar()
    } catch (e) {
      setErroAcao(e.message)
    }
  }

  async function autorizar(saida) {
    await processar('autorizar', saida.id)
  }

  async function estornar(tipo, item) {
    const justificativa = window.prompt(
      'Informe a justificativa do estorno (mínimo 10 caracteres):'
    )

    if (!justificativa) return

    await processar(
      tipo === 'ENTRADA' ? 'estornarEntrada' : 'estornarSaida',
      item.id,
      justificativa
    )
  }

  async function ajustar() {
    const produtoId = Number(
      window.prompt('ID do produto para ajuste:')
    )

    const quantidadeContada = window.prompt(
      'Quantidade contada:'
    )

    const justificativa = window.prompt(
      'Justificativa (mínimo 10 caracteres):'
    )

    if (!produtoId || !quantidadeContada || !justificativa) return

    try {
      await estoqueService.ajustarInventario({
        produtoId,
        quantidadeContada,
        justificativa
      })

      await atualizar()
    } catch (e) {
      setErroAcao(e.message)
    }
  }

  async function recusar(saida) {
    const motivo = window.prompt('Motivo da recusa (mínimo 5 caracteres):')

    if (!motivo) return

    try {
      await estoqueService.recusarSaida(saida.id, motivo)
      await atualizar()
    } catch (e) {
      setErroAcao(e.message)
    }
  }

  return (
    <>
      <PageHeader titulo="Estoque" trilha="Operação">
        {podeOperar && (
          <>
            <button className="btn sec" onClick={ajustar}>
              Ajuste de inventário
            </button>

            <button
              className="btn sec"
              onClick={() => setModal({ tipo: 'E' })}
            >
              <Icon nome="down" size={16} /> Entrada
            </button>

            <button
              className="btn"
              onClick={() => setModal({ tipo: 'S' })}
            >
              <Icon nome="up" size={16} /> Saída
            </button>
          </>
        )}
      </PageHeader>

      {(erroSaldos || erroHistorico || erroAcao) && (
        <div className="err" role="alert">
          {erroSaldos || erroHistorico || erroAcao}
        </div>
      )}

      <div className="filtros card">
        <div>
          <label>Buscar produto</label>
          <input
            placeholder="Nome ou código"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>

        <div>
          <label>Lotes em risco</label>
          <span className="mut">{vencimentos.length} produto(s)</span>
        </div>
      </div>

      <div className="panel">
        <Abas
          abas={[
            { id: 'saldos', label: 'Saldos' },
            { id: 'movimentacoes', label: 'Movimentações' }
          ]}
          atual={aba}
          onChange={setAba}
        />

        <div className="tw">
          <table>
            <thead>
              {aba === 'saldos' ? (
                <tr>
                  <th>Código</th>
                  <th>Produto</th>
                  <th>Categoria</th>
                  <th>Saldo</th>
                  <th>Mínimo</th>
                  <th>Valor</th>
                  <th>Situação</th>
                </tr>
              ) : (
                <tr>
                  <th>Data</th>
                  <th>Operação</th>
                  <th>Produto</th>
                  <th>Quantidade</th>
                  <th>Status</th>
                  <th>Usuário</th>
                  <th>Ações</th>
                </tr>
              )}
            </thead>

            <tbody>
              {aba === 'saldos' &&
                (saldos?.dados || []).map((p) => (
                  <tr key={p.id}>
                    <td>{p.codigo}</td>
                    <td><b>{p.nome}</b></td>
                    <td>{p.categoria?.nome}</td>
                    <td>{p.estoqueAtual} {p.unidade}</td>
                    <td>{p.estoqueMinimo}</td>
                    <td>{brl(Number(p.valorEmEstoque))}</td>
                    <td>
                      <Tag
                        tipo={
                          p.situacao === 'OK'
                            ? 'ok'
                            : p.situacao === 'ZERADO'
                              ? 'bad'
                              : 'warn'
                        }
                      >
                        {p.situacao}
                      </Tag>
                    </td>
                  </tr>
                ))}

              {aba === 'movimentacoes' &&
                (historico?.dados || []).map((m) => {
                  const tipo = m.tipoMovimentacao
                  const quando = m.data || m.dataEntrada || m.dataSaida
                  const preco = tipo === 'ENTRADA'
                    ? m.custoUnitario
                    : m.valorUnitario

                  return (
                    <tr key={`${tipo}-${m.id}`}>
                      <td>{fd(quando?.slice(0, 10))}</td>
                      <td>{tipo} · {m.tipo}</td>
                      <td>{m.produto?.nome}</td>
                      <td>{m.quantidade} {m.produto?.unidade}</td>
                      <td>
                        <Tag
                          tipo={
                            m.status === 'CONCLUIDA'
                              ? 'ok'
                              : m.status === 'PENDENTE'
                                ? 'warn'
                                : 'bad'
                          }
                        >
                          {m.status}
                        </Tag>
                      </td>
                      <td>{m.usuario?.nome}</td>
                      <td className="acoes">
                        {podeOperar &&
                          m.status === 'PENDENTE' &&
                          tipo === 'SAIDA' && (
                            <>
                              <button
                                className="btn sm"
                                onClick={() => autorizar(m)}
                              >
                                Autorizar
                              </button>

                              <button
                                className="btn sec sm"
                                onClick={() => recusar(m)}
                              >
                                Recusar
                              </button>
                            </>
                          )}

                        {podeOperar &&
                          m.status === 'CONCLUIDA' && (
                            <button
                              className="btn sec sm"
                              onClick={() => estornar(tipo, m)}
                            >
                              Estornar
                            </button>
                          )}
                      </td>
                    </tr>
                  )
                })}

              {!carregandoSaldos &&
                !carregandoHistorico &&
                (resultado?.dados || []).length === 0 && (
                  <tr>
                    <td colSpan={7} className="mut">
                      Nenhum registro encontrado.
                    </td>
                  </tr>
                )}

              {(aba === 'saldos'
                ? carregandoSaldos
                : carregandoHistorico) && (
                <tr>
                  <td colSpan={7} className="mut">
                    Carregando…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="pag">
          <span>{pg.total} registros</span>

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

      {modal && (
        <MovimentoModal
          tipo={modal.tipo}
          produtos={produtos?.dados || []}
          onClose={() => {
            setModal(null)
            setSp({})
          }}
          onSaved={atualizar}
        />
      )}

      {vencimentos.length > 0 && (
        <p className="mut">
          Produtos com validade vencida ou próxima:{' '}
          {vencimentos.map((p) => p.nome).join(', ')}
        </p>
      )}
    </>
  )
}
