
import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import Icon from '../components/Icon'
import Tag from '../components/Tag'
import { useAuth } from '../context/AuthContext'
import { useApi } from '../hooks/useApi'
import { painelService } from '../services/painel.service'
import { estoqueService } from '../services/estoque.service'
import { alertaService } from '../services/alerta.service'
import { brl, fd } from '../utils/format'

const money = (v) => brl(Number(v || 0))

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
        {
          label: 'Unidades em estoque',
          valor: resumo.estoque.unidades,
          icone: 'layers'
        },
        {
          label: 'Valor em estoque',
          valor: money(resumo.estoque.valorEmEstoque),
          icone: 'dollar'
        },
        {
          label: 'Abaixo do mínimo',
          valor: resumo.estoque.abaixoDoMinimo,
          icone: 'bell'
        },
        {
          label: 'Lotes vencidos',
          valor: resumo.validade.vencidos,
          icone: 'layers'
        },
      ]
    : []

  return (
    <div className="home">
      <PageHeader titulo="Painel" trilha="Principal">
        <button className="btn sec" onClick={() => recarregar()}>
          Atualizar
        </button>
      </PageHeader>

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
              Registrar entrada
            </Link>
          )}

          {user.perfil !== 'FINANCEIRO' && (
            <Link to="/estoque?novo=S" className="atalho">
              Registrar saída
            </Link>
          )}

          {user.perfil !== 'GERENTE' && (
            <Link to="/financeiro?novo=1" className="atalho">
              Nova despesa
            </Link>
          )}
        </div>
      </div>

      {erro && (
        <div className="err" role="alert">
          {erro}
        </div>
      )}

      {carregando && !resumo && (
        <p className="mut">Carregando resumo…</p>
      )}

      <div className="stats">
        {kpis.map((k) => (
          <div className="stat" key={k.label}>
            <span className="stat-ic">
              <Icon nome={k.icone} size={22} />
            </span>

            <div className="stat-tx">
              <small>{k.label}</small>
              <b>{k.valor}</b>
              <span className="mut">Base atual</span>
            </div>
          </div>
        ))}
      </div>

      {resumo && (
        <div className="kpis">
          <div className="kpi">
            <div className="ic blue">
              <Icon nome="chart" size={20} />
            </div>

            <div>
              <b>{money(resumo.vendas.total)}</b>
              <span>
                vendas no mês · {resumo.vendas.registros} registros
              </span>
            </div>
          </div>

          <div className="kpi">
            <div className="ic warn">
              <Icon nome="tag" size={20} />
            </div>

            <div>
              <b>{money(resumo.financeiro.despesasTotal)}</b>
              <span>despesas do mês</span>
            </div>
          </div>

          <div className="kpi">
            <div
              className={
                'ic ' +
                (Number(resumo.financeiro.lucro) >= 0 ? 'ok' : 'bad')
              }
            >
              <Icon nome="chart" size={20} />
            </div>

            <div>
              <b>{money(resumo.financeiro.lucro)}</b>
              <span>lucro calculado</span>
            </div>
          </div>
        </div>
      )}

      <div className="grid g2">
        <div className="panel pad">
          <div className="panel-h">
            <span className="sec-t">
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
                      <small
                        className="mut"
                        style={{ display: 'block' }}
                      >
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
          <div className="panel-h">
            <span className="sec-t">
              Alertas não lidos
            </span>

            <Link to="/alertas">Ver todos →</Link>
          </div>

          <div className="av-list">
            {(alertas?.dados || []).map((a) => (
              <div className="av" key={a.id}>
                <span className="av-ic">!</span>

                <span className="av-tx">
                  <b>{a.mensagem}</b>
                  <small>{fd(a.criadoEm?.slice(0, 10))}</small>
                </span>
              </div>
            ))}

            {alertas?.dados?.length === 0 && (
              <p className="mut">Nenhum alerta pendente.</p>
            )}
          </div>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <div className="panel-h">
          <span className="sec-t">Saídas recentes</span>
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
