import { useEffect, useState } from 'react'
import PageHeader from '../components/PageHeader'
import Abas from '../components/Abas'
import Tag from '../components/Tag'
import { useApi } from '../hooks/useApi'
import { relatorioService } from '../services/relatorio.service'
import { categoriaService } from '../services/categoria.service'
import { financeiroService } from '../services/financeiro.service'
import { brl, fd, hoje } from '../utils/format'

const ABAS = [{ id: 'saidas', label: 'Vendas e saídas' }, { id: 'estoque', label: 'Estoque' }, { id: 'financeiro', label: 'Financeiro' }, { id: 'lucro', label: 'Lucro' }, { id: 'entradas', label: 'Entradas' }]
const dinheiro = (v) => brl(Number(v || 0))

export default function Relatorios() {
  const [aba, setAba] = useState('saidas')
  const [inicio, setInicio] = useState(hoje(-30))
  const [fim, setFim] = useState(hoje())
  const [categoriaId, setCategoriaId] = useState('')
  const [categoriaDespesa, setCategoriaDespesa] = useState('')
  const [pagina, setPagina] = useState(1)
 
  const { dados: dadosCategorias } = useApi(() => categoriaService.listar({ ativa: true }), [])
const categorias = dadosCategorias || []

const { dados: dadosCategoriasDespesa } = useApi(() => financeiroService.categorias(), [])
const categoriasDespesa = dadosCategoriasDespesa || []
  const filtros = { pagina, limite: 25, ...(aba === 'estoque' ? {} : { inicio, fim }), ...(aba === 'financeiro' || aba === 'lucro' ? { categoria: categoriaDespesa || undefined } : { categoriaId: categoriaId || undefined }), ordenarPor: aba === 'estoque' ? 'nome' : aba === 'entradas' ? 'dataEntrada' : 'dataSaida', ordem: 'desc' }
  const { dados, carregando, erro } = useApi(() => relatorioService.consultar(aba, filtros), [aba, inicio, fim, categoriaId, categoriaDespesa, pagina])
  useEffect(() => { setPagina(1) }, [aba, inicio, fim, categoriaId, categoriaDespesa])
  const p = dados?.paginacao || { total: 0, pagina: 1, totalPaginas: 1 }
  const totais = dados?.totais
  const financeiro = aba === 'financeiro' || aba === 'lucro'
  return <>
    <PageHeader titulo="Relatórios" trilha="Gestão" />
    {erro && <div className="err" role="alert">{erro}</div>}
    <div className="filtros card">{aba !== 'estoque' && <><div><label>De</label><input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></div><div><label>Até</label><input type="date" value={fim} onChange={(e) => setFim(e.target.value)} /></div></>}
      {financeiro ? <div><label>Categoria da despesa</label><select value={categoriaDespesa} onChange={(e) => setCategoriaDespesa(e.target.value)}><option value="">Todas</option>{categoriasDespesa.map((c) => <option key={c}>{c}</option>)}</select></div> : <div><label>Categoria do produto</label><select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}><option value="">Todas</option>{categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></div>}
    </div>
    <div className="panel"><Abas abas={ABAS} atual={aba} onChange={(x) => setAba(x)} />
      {totais && <div className="kpis">{aba === 'entradas' && <><Kpi label="Quantidade recebida" valor={totais.quantidade} /><Kpi label="Valor de custo" valor={dinheiro(totais.valor)} /></>}{aba === 'saidas' && <><Kpi label="Vendas" valor={dinheiro(totais.vendas)} /><Kpi label="Custo das vendas" valor={dinheiro(totais.custoVendas)} /><Kpi label="Perdas e descartes" valor={dinheiro(totais.perdasEDescartes)} /></>}{aba === 'estoque' && <><Kpi label="Produtos ativos" valor={totais.produtos} /><Kpi label="Unidades em estoque" valor={totais.unidades} /><Kpi label="Valor em estoque" valor={dinheiro(totais.valorEmEstoque)} /></>}{financeiro && <><Kpi label="Vendas" valor={dinheiro(dados.totalSaidas || dados.vendas)} /><Kpi label="Despesas" valor={dinheiro(dados.despesasTotal || dados.despesas)} /><Kpi label="Lucro" valor={dinheiro(dados.lucro)} /></>}</div>}
      <div className="tw"><table><thead><tr>{aba === 'estoque' ? <><th>Código</th><th>Produto</th><th>Categoria</th><th>Saldo</th><th>Valor em estoque</th><th>Situação</th></> : financeiro ? <><th>Indicador</th><th>Valor</th></> : <><th>Data</th><th>Tipo</th><th>Produto</th><th>Categoria</th><th>Quantidade</th><th>Valor unitário</th><th>Total</th><th>Usuário</th></>}</tr></thead><tbody>
        {aba === 'estoque' && (dados?.dados || []).map((x) => <tr key={x.id}><td>{x.codigo}</td><td><b>{x.nome}</b></td><td>{x.categoria?.nome}</td><td>{x.estoqueAtual} {x.unidade}</td><td>{dinheiro(x.valorEmEstoque)}</td><td><Tag tipo={x.situacao === 'OK' ? 'ok' : x.situacao === 'ZERADO' ? 'bad' : 'warn'}>{x.situacao}</Tag></td></tr>)}
        {(aba === 'entradas' || aba === 'saidas') && (dados?.dados || []).map((x) => { const entrada = aba === 'entradas'; const dia = entrada ? x.dataEntrada : x.dataSaida; return <tr key={`${aba}-${x.id}`}><td>{fd(dia?.slice(0, 10))}</td><td>{entrada ? 'Entrada' : x.tipo}</td><td>{x.produto?.nome}</td><td>{x.produto?.categoria?.nome}</td><td>{x.quantidade} {x.produto?.unidade}</td><td>{dinheiro(entrada ? x.custoUnitario : x.valorUnitario)}</td><td>{dinheiro(x.total)}</td><td>{x.usuario?.nome}</td></tr> })}
        {financeiro && <>{[['Total de entradas', dados?.totalEntradas], ['Total de saídas', dados?.totalSaidas], ['Custo das mercadorias vendidas', dados?.custoMercadoriaVendida], ['Despesas pagas', dados?.despesasPagas], ['Despesas pendentes', dados?.despesasPendentes], ['Perdas', dados?.perdas], ['Lucro', dados?.lucro], ['Lucro após perdas', dados?.lucroAposPerdas]].map(([label, value]) => <tr key={label}><td colSpan={2}>{label}</td><td>{dinheiro(value)}</td></tr>)}</>}
        {!carregando && !financeiro && (dados?.dados || []).length === 0 && <tr><td colSpan={aba === 'estoque' ? 6 : 8} className="mut">Nenhum resultado neste período.</td></tr>}
        {carregando && <tr><td colSpan={8} className="mut">Carregando relatório…</td></tr>}
      </tbody></table></div>
      {!financeiro && <div className="pag"><span>{p.total} registros</span><div><button className="btn sec sm" disabled={pagina <= 1} onClick={() => setPagina((x) => x - 1)}>Anterior</button><span style={{ margin: '0 10px' }}>{p.pagina} / {Math.max(1, p.totalPaginas)}</span><button className="btn sec sm" disabled={pagina >= p.totalPaginas} onClick={() => setPagina((x) => x + 1)}>Próxima</button></div></div>}
    </div>
  </>
}

function Kpi({ label, valor }) { return <div className="kpi"><div className="ic blue">↗</div><div><b>{valor ?? '—'}</b><span>{label}</span></div></div> }
