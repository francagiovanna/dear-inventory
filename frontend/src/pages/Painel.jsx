import { useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../components/Icon'
import Tag from '../components/Tag'
import AvisoItem from '../components/AvisoItem'
import PainelIcone from '../components/PainelIcone'
import PainelSpark from '../components/PainelSpark'
import PainelGrafico from '../components/PainelGrafico'
import { useAuth } from '../context/AuthContext'
import { useApi } from '../hooks/useApi'
import { painelService } from '../services/painel.service'
import { estoqueService } from '../services/estoque.service'
import { alertaService } from '../services/alerta.service'
import { brl, fd } from '../utils/format'
import { ultimosDias, somaPorDia, variacao, historico, historicoVencendo } from '../utils/painel'

const money = (v) => brl(Number(v || 0))

const tipoAviso = (tipo) =>
  tipo === 'PRODUTO_VENCIDO' ? 'vencido'
  : tipo === 'PRODUTO_VENCENDO' ? 'vencendo'
  : tipo === 'COBRANCA_VENCENDO' || tipo === 'COBRANCA_VENCIDA' ? 'conta'
  : 'estoque'

export default function Painel() {
  const { user } = useAuth()
  const [periodo, setPeriodo] = useState(7)

  const { dados: resumo, carregando, erro } = useApi(
    () => painelService.resumo(), [], { intervaloMs: 60000 }
  )

  const { dados: baixo } = useApi(
    () => estoqueService.saldos({ situacao: 'BAIXO', limite: 5 }), [], { intervaloMs: 60000 }
  )

  const { dados: alertas } = useApi(
    () => alertaService.listar({ lido: false, limite: 5 }), [], { intervaloMs: 60000 }
  )

  const { dados: todos } = useApi(
    () => estoqueService.saldos({ pagina: 1, limite: 200 }), [], { intervaloMs: 60000 }
  )

  // Movimentações em páginas pequenas, reunidas em uma única lista.
  const { dados: histMov } = useApi(
    async () => {
      const paginas = await Promise.all(
        [1, 2, 3, 4].map((p) =>
          estoqueService.movimentacoes({ pagina: p, limite: 50 }).catch(() => null)
        )
      )
      return paginas.flatMap((x) => (Array.isArray(x?.dados) ? x.dados : []))
    },
    [],
    { intervaloMs: 60000 }
  )

  const { dados: dadosVenc } = useApi(
    () => estoqueService.vencimentos(), [], { intervaloMs: 60000 }
  )

  const movs = Array.isArray(histMov) ? histMov : []
  const listaVenc = Array.isArray(dadosVenc) ? dadosVenc : dadosVenc?.dados || []
  const produtos = Array.isArray(todos?.dados) ? todos.dados : []

  // Gráfico de entradas e saídas
  const dias = ultimosDias(periodo)
  const entDia = somaPorDia(movs, 'ENTRADA')
  const saiDia = somaPorDia(movs, 'SAIDA')
  const ent = dias.map((d) => entDia[d] || 0)
  const sai = dias.map((d) => saiDia[d] || 0)

  // Mini-gráficos dos cartões (últimos 30 dias)
  const hist = historico(produtos, movs, ultimosDias(30))
  const serieVenc = historicoVencendo(listaVenc, ultimosDias(30))

  const primeiroNome = user.nome.split(' ')[0]
  const perfil = user.perfil

  const cards = resumo
    ? [
        {
          icone: 'box', ic: 'var(--blue)', sp: 'var(--blue)',
          label: 'Itens em estoque',
          valor: Number(resumo.estoque?.unidades || 0).toLocaleString('pt-BR'),
          serie: hist?.itens, bomSobe: true
        },
        {
          icone: 'dollar', ic: 'var(--ok)', sp: 'var(--ok)',
          label: 'Valor em estoque',
          valor: money(resumo.estoque?.valorEmEstoque),
          serie: hist?.valor, bomSobe: true
        },
        {
          icone: 'alert', ic: 'var(--orange)', sp: 'var(--bad)',
          label: 'Abaixo do mínimo',
          valor: resumo.estoque?.abaixoDoMinimo ?? 0,
          serie: hist?.minimo, bomSobe: false, contagem: true
        },
        {
          icone: 'clock', ic: 'var(--violet)', sp: 'var(--orange)',
          label: 'Vencendo',
          valor: resumo.validade?.proximos ?? 0,
          serie: serieVenc, bomSobe: false, contagem: true
        },
      ]
    : []

  const atalhos = [
    perfil !== 'FINANCEIRO' && { to: '/estoque?novo=E', icone: 'down', label: 'Registrar entrada' },
    perfil !== 'FINANCEIRO' && { to: '/estoque?novo=S', icone: 'up', label: 'Registrar saída' },
    perfil !== 'FINANCEIRO' && { to: '/produtos?novo=1', icone: 'box', label: 'Novo produto' },
    perfil !== 'GERENTE' && { to: '/financeiro?novo=1', icone: 'dollar', label: 'Nova despesa' },
  ].filter(Boolean)

  const listaAlertas = alertas?.dados || []
  const listaBaixo = baixo?.dados || []

  return (
    <div className="home">
      <div className="home-top">
        <div>
          <p className="home-oi">Olá, {primeiroNome}!</p>
          <h1 className="home-h">Que bom ter você de volta!</h1>
          <p className="home-sub">Aqui está um resumo do seu estoque hoje.</p>
        </div>

        <div className="atalhos">
          {atalhos.map((a, i) => (
            <Link key={a.to} to={a.to} className={'atalho' + (i === 0 ? ' pri' : '')}>
              <Icon nome={a.icone} size={16} /> {a.label}
            </Link>
          ))}
        </div>
      </div>

      {erro && <div className="err" role="alert" style={{ marginBottom: 16 }}>{erro}</div>}
      {carregando && !resumo && <p className="mut">Carregando resumo…</p>}

      <div className="stats">
        {cards.map((c, i) => {
          const temSerie = Array.isArray(c.serie) && c.serie.length > 1
          const v = temSerie ? variacao(c.serie, c.bomSobe, c.contagem) : null

          return (
            <div className="stat" key={c.label}>
              <span className="stat-ic" style={{ '--c': c.ic }}>
                <PainelIcone n={c.icone} size={22} />
              </span>

              <div className="stat-tx">
                <small>{c.label}</small>
                <b>{c.valor}</b>
                {v && (
                  <span className={'dl ' + v.tom} title="Variação nos últimos 30 dias">
                    {v.seta} {v.txt}
                  </span>
                )}
              </div>

              {temSerie && <PainelSpark dados={c.serie} cor={c.sp} id={'sp' + i} />}
            </div>
          )
        })}
      </div>

      <div className="grid g2">
        <div className="panel pad">
          <div className="chart-h">
            <span className="sec-t">
              <PainelIcone n="trend" size={18} />
              Entradas e saídas dos últimos {periodo} dias
            </span>

            <div className="seg" role="group" aria-label="Período do gráfico">
              {[7, 30, 90].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={periodo === n}
                  className={periodo === n ? 'on' : ''}
                  onClick={() => setPeriodo(n)}
                >
                  {n} dias
                </button>
              ))}
            </div>
          </div>

          <div className="legenda">
            <span><i style={{ background: 'var(--ln-in)' }} />Entradas</span>
            <span><i style={{ background: 'var(--ln-out)' }} />Saídas</span>
          </div>

          <PainelGrafico dias={dias} ent={ent} sai={sai} />
        </div>

        <div className="panel pad">
          <div className="av-head">
            <span className="sec-t">
              <PainelIcone n="bell" size={18} />Avisos
            </span>
            <Link className="av-all" to="/alertas">Ver todos →</Link>
          </div>

          {listaAlertas.length === 0 && <p className="mut">Tudo em ordem.</p>}

          <div className="av-list">
            {listaAlertas.map((a) => (
              <AvisoItem
                key={a.id}
                a={{
                  tipo: tipoAviso(a.tipo),
                  titulo: a.mensagem,
                  detalhe: a.produto
                    ? `${a.produto.codigo} · ${a.produto.nome}`
                    : a.despesa?.descricao || fd(a.criadoEm?.slice(0, 10)),
                  to: '/alertas',
                }}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <div className="panel-h">
          <span className="sec-t">
            <PainelIcone n="box" size={18} />Produtos para repor
          </span>
          <Link to="/estoque">Ver estoque →</Link>
        </div>

        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>Produto</th><th>Categoria</th><th>Saldo</th><th>Nível</th><th>Mínimo</th><th>Situação</th>
              </tr>
            </thead>

            <tbody>
              {listaBaixo.map((p) => {
                const s = Number(p.estoqueAtual || 0)
                const min = Number(p.estoqueMinimo || 0)
                const pct = min > 0 ? Math.min(100, (s / (min * 2)) * 100) : s > 0 ? 100 : 0
                const cls = s <= 0 ? 'bad' : s <= min ? 'warn' : 'ok'

                return (
                  <tr key={p.id}>
                    <td><b>{p.nome}</b></td>
                    <td>{p.categoria?.nome}</td>
                    <td><b>{s}</b> {p.unidade}</td>
                    <td>
                      <div className="nivel">
                        <i className={cls} style={{ width: `${pct}%` }} />
                      </div>
                    </td>
                    <td>{min}</td>
                    <td>
                      <Tag tipo={s <= 0 ? 'bad' : 'warn'}>{s <= 0 ? 'Zerado' : 'Baixo'}</Tag>
                    </td>
                  </tr>
                )
              })}

              {listaBaixo.length === 0 && (
                <tr><td colSpan={6} className="mut">Nenhum produto para repor.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}