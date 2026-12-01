import { Link } from 'react-router-dom'
import Icon from '../components/Icon'
import Tag from '../components/Tag'
import AvisoItem from '../components/AvisoItem'
import { useAuth } from '../context/AuthContext'
import { useApi } from '../hooks/useApi'
import { painelService } from '../services/painel.service'
import { estoqueService } from '../services/estoque.service'
import { alertaService } from '../services/alerta.service'
import { brl, fd } from '../utils/format'

const money = (v) => brl(Number(v || 0))

// Converte o tipo de alerta da API para o tipo visual do AvisoItem.
const tipoAviso = (tipo) =>
  tipo === 'PRODUTO_VENCIDO' ? 'vencido'
  : tipo === 'PRODUTO_VENCENDO' ? 'vencendo'
  : tipo === 'COBRANCA_VENCENDO' || tipo === 'COBRANCA_VENCIDA' ? 'conta'
  : 'estoque'

export default function Painel() {
  const { user } = useAuth()

  const {
    dados: resumo,
    carregando,
    erro,
    recarregar
  } = useApi(
    () => painelService.resumo(),
    [],
    { intervaloMs: 60000 }
  )

  const { dados: baixo } = useApi(
    () => estoqueService.saldos({ situacao: 'BAIXO', limite: 5 }),
    [],
    { intervaloMs: 60000 }
  )

  const { dados: dadosVencimentos } = useApi(
    () => estoqueService.vencimentos(),
    [],
    { intervaloMs: 60000 }
  )

  const vencimentos = dadosVencimentos || []

  const { dados: alertas } = useApi(
    () => alertaService.listar({ lido: false, limite: 5 }),
    [],
    { intervaloMs: 60000 }
  )

  const primeiroNome = user.nome.split(' ')[0]

  const kpis = resumo
    ? [
        { label: 'Unidades em estoque', valor: resumo.estoque.unidades, icone: 'layers', cor: 'var(--blue)' },
        { label: 'Valor em estoque', valor: money(resumo.estoque.valorEmEstoque), icone: 'dollar', cor: 'var(--ok)' },
        { label: 'Abaixo do mínimo', valor: resumo.estoque.abaixoDoMinimo, icone: 'bell', cor: 'var(--orange)' },
        { label: 'Lotes vencidos', valor: resumo.validade.vencidos, icone: 'tag', cor: 'var(--bad)' },
      ]
    : []

  const financeiro = resumo
    ? [
        {
          label: `vendas no mês · ${resumo.vendas.registros} registros`,
          valor: money(resumo.vendas.total),
          icone: 'chart',
          cor: 'var(--blue)'
        },
        {
          label: 'despesas do mês',
          valor: money(resumo.financeiro.despesasTotal),
          icone: 'tag',
          cor: 'var(--violet)'
        },
        {
          label: 'lucro calculado',
          valor: money(resumo.financeiro.lucro),
          icone: 'chart',
          cor: Number(resumo.financeiro.lucro) >= 0 ? 'var(--ok)' : 'var(--bad)'
        },
      ]
    : []

  return (
    <div className="home">
      <div className="home-top">
        <div>
          <p className="home-oi">Olá, {primeiroNome}!</p>
          <h1 className="home-h">Resumo do estoque</h1>
          <p className="home-sub">
            Dados atualizados a partir da API e do banco.
          </p>
        </div>

        <div className="atalhos">
          {user.perfil !== 'FINANCEIRO' && (
            <Link to="/estoque?novo=E" className="atalho pri">
              <Icon nome="layers" size={16} /> Registrar entrada
            </Link>
          )}

          {user.perfil !== 'FINANCEIRO' && (
            <Link to="/estoque?novo=S" className="atalho">
              <Icon nome="layers" size={16} /> Registrar saída
            </Link>
          )}

          {user.perfil !== 'GERENTE' && (
            <Link to="/financeiro?novo=1" className="atalho">
              <Icon nome="dollar" size={16} /> Nova despesa
            </Link>
          )}

          <button type="button" className="atalho" onClick={() => recarregar()}>
            Atualizar
          </button>
        </div>
      </div>

      {erro && (
        <div className="err" role="alert" style={{ marginBottom: 16 }}>
          {erro}
        </div>
      )}

      {carregando && !resumo && (
        <p className="mut">Carregando resumo…</p>
      )}

      <div className="stats">
        {kpis.map((k) => (
          <div className="stat" key={k.label}>
            <span className="stat-ic" style={{ '--c': k.cor }}>
              <Icon nome={k.icone} size={22} />
            </span>

            <div className="stat-tx">
              <small>{k.label}</small>
              <b>{k.valor}</b>
            </div>
          </div>
        ))}
      </div>

      {resumo && (
        <div className="stats">
          {financeiro.map((k) => (
            <div className="stat" key={k.label}>
              <span className="stat-ic" style={{ '--c': k.cor }}>
                <Icon nome={k.icone} size={22} />
              </span>

              <div className="stat-tx">
                <b>{k.valor}</b>
                <small>{k.label}</small>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid g2">
        <div className="panel pad">
          <div className="panel-h" style={{ margin: '-18px -18px 0' }}>
            <span className="sec-t">
              <Icon nome="bell" size={18} />
              Produtos abaixo do mínimo
            </span>

            <Link to="/estoque">Ver estoque →</Link>
          </div>

          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>Produto</th>
                  <th>Saldo</th>
                  <th>Mínimo</th>
                  <th>Situação</th>
                </tr>
              </thead>

              <tbody>
                {(baixo?.dados || []).map((p) => (
                  <tr key={p.id}>
                    <td>
                      <b>{p.nome}</b>
                      <small className="mut" style={{ display: 'block' }}>
                        {p.categoria?.nome}
                      </small>
                    </td>

                    <td>
                      {p.estoqueAtual} {p.unidade}
                    </td>

                    <td>{p.estoqueMinimo}</td>

                    <td>
                      <Tag tipo="warn">Baixo</Tag>
                    </td>
                  </tr>
                ))}

                {baixo?.dados?.length === 0 && (
                  <tr>
                    <td colSpan={4} className="mut">
                      Nenhum produto para repor.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel pad">
          <div className="av-head">
            <span className="sec-t">
              <Icon nome="bell" size={18} />
              Alertas não lidos
            </span>

            <Link className="av-all" to="/alertas">Ver todos →</Link>
          </div>

          <div className="av-list">
            {(alertas?.dados || []).map((a) => (
              <AvisoItem
                key={a.id}
                a={{
                  tipo: tipoAviso(a.tipo),
                  titulo: a.mensagem,
                  detalhe: a.produto
                    ? `${a.produto.codigo} · ${a.produto.nome}`
                    : a.despesa?.descricao || fd(a.criadoEm?.slice(0, 10)),
                  to: '/alertas'
                }}
              />
            ))}

            {alertas?.dados?.length === 0 && (
              <p className="mut">Nenhum alerta pendente.</p>
            )}
          </div>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <div className="panel-h">
          <span className="sec-t">
            <Icon nome="chart" size={18} />
            Saídas recentes
          </span>
          <Link to="/relatorios">Abrir relatórios →</Link>
        </div>

        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>Data</th>
                <th>Produto</th>
                <th>Tipo</th>
                <th>Quantidade</th>
                <th>Total</th>
              </tr>
            </thead>

            <tbody>
              {(resumo?.vendas.recentes || []).map((s) => (
                <tr key={s.id}>
                  <td>{fd(s.dataSaida?.slice(0, 10))}</td>
                  <td>{s.produto?.nome}</td>
                  <td>{s.tipo}</td>
                  <td>{s.quantidade}</td>
                  <td>{money(s.total)}</td>
                </tr>
              ))}

              {resumo?.vendas.recentes?.length === 0 && (
                <tr>
                  <td colSpan={5} className="mut">
                    Sem saídas no período.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <p className="mut" style={{ padding: 12 }}>
          Lotes em risco: {vencimentos.length} produto(s) ·
          vencidos: {resumo?.validade.vencidos ?? '—'} ·
          próximos: {resumo?.validade.proximos ?? '—'}
        </p>
      </div>
    </div>
  )
}