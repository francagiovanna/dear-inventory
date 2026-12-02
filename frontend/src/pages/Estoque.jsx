import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import Icon from '../components/Icon'
import Tag from '../components/Tag'
import PageHeader from '../components/PageHeader'
import Abas from '../components/Abas'
import Campo from '../components/Campo'
import MovimentoModal from '../components/MovimentoModal'
import { useAuth } from '../context/AuthContext'
import { useApi } from '../hooks/useApi'
import { estoqueService } from '../services/estoque.service'
import { brl, fd, jaPassou } from '../utils/format'

const LIMITE = 25
const dt = (d) => (d ? fd(String(d).slice(0, 10)) : '—')
const validadeDe = (p) => p.validade ?? p.proximaValidade ?? p.dataValidade ?? null

function situacaoDe(p) {
  const val = validadeDe(p)
  if (val && jaPassou(val)) return ['Vencido', 'bad']
  if (p.situacao === 'ZERADO') return ['Zerado', 'bad']
  if (p.situacao === 'OK') return ['Normal', 'ok']
  return ['Abaixo do mínimo', 'warn']
}

const nomeV = (v) => v.nome ?? v.produto?.nome ?? ''

export default function Estoque() {
  const { user } = useAuth()
  const [sp, setSp] = useSearchParams()

  const [aba, setAba] = useState('saldos')
  const [pagina, setPagina] = useState(1)
  const [busca, setBusca] = useState('')
  const [modal, setModal] = useState(sp.get('novo') ? { tipo: sp.get('novo') } : null)
  const [erroAcao, setErroAcao] = useState('')

  const podeOperar = user.perfil !== 'FINANCEIRO'

  const {
    dados: saldos, carregando: carregandoSaldos, erro: erroSaldos, recarregar: recarregarSaldos
  } = useApi(
    () => estoqueService.saldos({ busca: busca || undefined, pagina, limite: LIMITE }),
    [busca, pagina]
  )

  const {
    dados: baixos, carregando: carregandoBaixos, erro: erroBaixos, recarregar: recarregarBaixos
  } = useApi(
    () => estoqueService.saldos({ situacao: 'BAIXO', busca: busca || undefined, pagina, limite: LIMITE }),
    [busca, pagina]
  )

  const { dados: produtos } = useApi(
    () => estoqueService.saldos({ pagina: 1, limite: 200 }),
    []
  )

  const {
    dados: historico, carregando: carregandoHistorico, erro: erroHistorico, recarregar: recarregarHistorico
  } = useApi(
    () => estoqueService.movimentacoes({ pagina, limite: LIMITE }),
    [pagina, aba]
  )

  const { dados: dadosVencimentos, recarregar: recarregarVencimentos } = useApi(
    () => estoqueService.vencimentos(),
    []
  )

  useEffect(() => {
    setPagina(1)
  }, [busca, aba])

  const vencimentos = Array.isArray(dadosVencimentos) ? dadosVencimentos : dadosVencimentos?.dados || []
  const termo = busca.trim().toLowerCase()
  const listaVenc = vencimentos.filter(
    (v) => !termo || `${nomeV(v)} ${v.codigo ?? v.produto?.codigo ?? ''}`.toLowerCase().includes(termo)
  )

  const linhas =
    aba === 'saldos' ? saldos?.dados || []
    : aba === 'baixo' ? baixos?.dados || []
    : aba === 'historico' ? historico?.dados || []
    : listaVenc

  const carregando =
    aba === 'saldos' ? carregandoSaldos
    : aba === 'baixo' ? carregandoBaixos
    : aba === 'historico' ? carregandoHistorico
    : false

  const fonte = aba === 'saldos' ? saldos : aba === 'baixo' ? baixos : historico
  const pg = aba === 'vencendo'
    ? { pagina: 1, total: listaVenc.length, totalPaginas: 1 }
    : fonte?.paginacao || { pagina: 1, total: 0, totalPaginas: 1 }

  const de = pg.total === 0 ? 0 : (pg.pagina - 1) * LIMITE + 1
  const ate = Math.min(pg.pagina * LIMITE, pg.total)

  const abas = [
    { id: 'saldos', label: 'Posição atual', n: saldos?.paginacao?.total ?? 0 },
    { id: 'baixo', label: 'Abaixo do mínimo', n: baixos?.paginacao?.total ?? 0 },
    { id: 'vencendo', label: 'Vencendo', n: listaVenc.length },
    { id: 'historico', label: 'Histórico de movimentações', n: historico?.paginacao?.total ?? 0 },
  ]

  async function atualizar() {
    await Promise.all([
      recarregarSaldos(),
      recarregarBaixos(),
      recarregarHistorico(),
      recarregarVencimentos(),
    ])
  }

  async function processar(acao, id, payload) {
    setErroAcao('')
    try {
      if (acao === 'autorizar') await estoqueService.autorizarSaida(id)
      if (acao === 'estornarEntrada') await estoqueService.estornarEntrada(id, payload)
      if (acao === 'estornarSaida') await estoqueService.estornarSaida(id, payload)
      await atualizar()
    } catch (e) {
      setErroAcao(e.message)
    }
  }

  async function autorizar(saida) {
    await processar('autorizar', saida.id)
  }

  async function estornar(tipo, item) {
    const justificativa = window.prompt('Informe a justificativa do estorno (mínimo 10 caracteres):')
    if (!justificativa) return
    await processar(tipo === 'ENTRADA' ? 'estornarEntrada' : 'estornarSaida', item.id, justificativa)
  }

  async function ajustar() {
    const produtoId = Number(window.prompt('ID do produto para ajuste:'))
    const quantidadeContada = window.prompt('Quantidade contada:')
    const justificativa = window.prompt('Justificativa (mínimo 10 caracteres):')
    if (!produtoId || !quantidadeContada || !justificativa) return
    try {
      await estoqueService.ajustarInventario({ produtoId, quantidadeContada, justificativa })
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

  const linhaSaldo = (p) => {
    const [txt, tipo] = situacaoDe(p)
    return (
      <tr key={p.id}>
        <td><b>{p.nome}</b></td>
        <td>{p.categoria?.nome}</td>
        <td><b>{p.estoqueAtual}</b> {p.unidade}</td>
        <td>{p.estoqueMinimo}</td>
        <td>{brl(Number(p.valorEmEstoque || 0))}</td>
        <td>{dt(validadeDe(p))}</td>
        <td><Tag tipo={tipo}>{txt}</Tag></td>
      </tr>
    )
  }

  const linhaVenc = (v, i) => {
    const val = validadeDe(v)
    const vencido = val && jaPassou(val)
    return (
      <tr key={v.id ?? i}>
        <td><b>{nomeV(v)}</b></td>
        <td>{(v.categoria ?? v.produto?.categoria)?.nome}</td>
        <td>{v.estoqueAtual ?? v.quantidade} {v.unidade ?? v.produto?.unidade}</td>
        <td>{dt(val)}</td>
        <td><Tag tipo={vencido ? 'bad' : 'warn'}>{vencido ? 'Vencido' : 'Vencendo'}</Tag></td>
      </tr>
    )
  }

  const linhaMov = (m) => {
    const tipo = m.tipoMovimentacao
    const quando = m.data || m.dataEntrada || m.dataSaida
    return (
      <tr key={`${tipo}-${m.id}`}>
        <td>{dt(quando)}</td>
        <td>{tipo} · {m.tipo}</td>
        <td>{m.produto?.nome}</td>
        <td>{m.quantidade} {m.produto?.unidade}</td>
        <td>
          <Tag tipo={m.status === 'CONCLUIDA' ? 'ok' : m.status === 'PENDENTE' ? 'warn' : 'bad'}>
            {m.status}
          </Tag>
        </td>
        <td>{m.usuario?.nome}</td>
        <td className="acoes">
          <div className="acoes-in">
            {podeOperar && m.status === 'PENDENTE' && tipo === 'SAIDA' && (
              <>
                <button className="btn sm" onClick={() => autorizar(m)}>Autorizar</button>
                <button className="btn sec sm" onClick={() => recusar(m)}>Recusar</button>
              </>
            )}
            {podeOperar && m.status === 'CONCLUIDA' && (
              <button className="btn sec sm" onClick={() => estornar(tipo, m)}>Estornar</button>
            )}
          </div>
        </td>
      </tr>
    )
  }

  const erroTela = erroSaldos || erroBaixos || erroHistorico || erroAcao

  return (
    <>
      <PageHeader titulo="Estoque" trilha="Operação">
        {podeOperar && (
          <>
            <button className="btn sec" onClick={ajustar}>Ajuste de inventário</button>
            <button className="btn sec" onClick={() => setModal({ tipo: 'S' })}>
              <Icon nome="up" size={16} /> Registrar saída
            </button>
            <button className="btn" onClick={() => setModal({ tipo: 'E' })}>
              <Icon nome="down" size={16} /> Registrar entrada
            </button>
          </>
        )}
      </PageHeader>

      {erroTela && <div className="err" role="alert" style={{ marginBottom: 12 }}>{erroTela}</div>}

      <div className="filtros card">
        <Campo label="Buscar">
          {(id) => (
            <input
              id={id}
              placeholder="Produto, código ou categoria"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          )}
        </Campo>
        <button className="btn sec" onClick={() => setBusca('')}>Limpar</button>
      </div>

      <div className="panel">
        <Abas abas={abas} atual={aba} onChange={setAba} painelId="painel-abas" />

        <div className="tw" id="painel-abas" role="tabpanel" aria-labelledby={`aba-${aba}`}>
          <table>
            <thead>
              {aba === 'historico' ? (
                <tr><th>Data</th><th>Operação</th><th>Produto</th><th>Quantidade</th><th>Status</th><th>Usuário</th><th>Ações</th></tr>
              ) : aba === 'vencendo' ? (
                <tr><th>Produto</th><th>Categoria</th><th>Saldo</th><th>Validade</th><th>Situação</th></tr>
              ) : (
                <tr><th>Produto</th><th>Categoria</th><th>Saldo</th><th>Mínimo</th><th>Valor em estoque</th><th>Validade</th><th>Situação</th></tr>
              )}
            </thead>

            <tbody>
              {aba === 'historico' && linhas.map(linhaMov)}
              {aba === 'vencendo' && linhas.map(linhaVenc)}
              {(aba === 'saldos' || aba === 'baixo') && linhas.map(linhaSaldo)}

              {!carregando && linhas.length === 0 && (
                <tr><td colSpan={aba === 'vencendo' ? 5 : 7} className="mut">Nada por aqui.</td></tr>
              )}
              {carregando && (
                <tr><td colSpan={aba === 'vencendo' ? 5 : 7} className="mut">Carregando…</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="pag">
          <span>Exibindo {de}–{ate} de {pg.total}</span>
          <div>
            <button className="btn sec sm" disabled={pagina <= 1} onClick={() => setPagina((x) => x - 1)}>Anterior</button>
            <span style={{ margin: '0 10px' }}>{pg.pagina} / {Math.max(1, pg.totalPaginas)}</span>
            <button className="btn sec sm" disabled={pagina >= pg.totalPaginas} onClick={() => setPagina((x) => x + 1)}>Próxima</button>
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
    </>
  )
}