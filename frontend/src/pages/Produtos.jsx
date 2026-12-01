import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import Abas from '../components/Abas'
import Icon from '../components/Icon'
import Modal from '../components/Modal'
import Tag from '../components/Tag'
import { produtoService } from '../services/produto.service'
import { categoriaService } from '../services/categoria.service'
import { useApi } from '../hooks/useApi'
import { useAuth } from '../context/AuthContext'
import { brl, fd } from '../utils/format'

function ProdutoModal({ produto, categorias, onClose, onSaved }) {
  const [f, setF] = useState({ codigo: produto?.codigo || '', nome: produto?.nome || '', descricao: produto?.descricao || '', categoriaId: String(produto?.categoriaId || categorias[0]?.id || ''), unidade: produto?.unidade || 'UN', custo: produto?.custo || '0', precoVenda: produto?.precoVenda || '0', estoqueMinimo: produto?.estoqueMinimo || '0', controlaValidade: produto?.controlaValidade || false })
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  async function salvar() {
    setEnviando(true); setErro('')
    try {
      const dados = { ...f, categoriaId: Number(f.categoriaId) }
      if (produto) await produtoService.atualizar(produto.id, dados)
      else await produtoService.criar(dados)
      await onSaved(); onClose()
    } catch (e) { setErro(e.message || 'Não foi possível salvar o produto.') } finally { setEnviando(false) }
  }
  return <Modal titulo={produto ? 'Editar produto' : 'Novo produto'} onClose={onClose} onSave={salvar} salvarLabel={enviando ? 'Salvando…' : 'Salvar'} erro={erro}>
    <div className="row"><div><label>Código</label><input maxLength={50} value={f.codigo} onChange={set('codigo')} /></div><div><label>Unidade</label><input maxLength={10} value={f.unidade} onChange={set('unidade')} /></div></div>
    <label>Nome</label><input maxLength={150} value={f.nome} onChange={set('nome')} />
    <label>Categoria</label><select value={f.categoriaId} onChange={set('categoriaId')}>{categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
    <div className="row"><div><label>Custo</label><input type="number" min="0" step="0.01" value={f.custo} onChange={set('custo')} /></div><div><label>Preço de venda</label><input type="number" min="0" step="0.01" value={f.precoVenda} onChange={set('precoVenda')} /></div></div>
    <div className="row"><div><label>Estoque mínimo</label><input type="number" min="0" step="0.001" value={f.estoqueMinimo} onChange={set('estoqueMinimo')} /></div><div><label>Descrição</label><input maxLength={255} value={f.descricao} onChange={set('descricao')} /></div></div>
    <label className="check"><input type="checkbox" checked={f.controlaValidade} onChange={set('controlaValidade')} /> Controla lote e validade</label>
  </Modal>
}

function CategoriaModal({ categorias, onClose, onSaved }) {
  const [nome, setNome] = useState('')
  const [erro, setErro] = useState('')
  async function salvar() { try { await categoriaService.criar({ nome }); setNome(''); setErro(''); await onSaved() } catch (e) { setErro(e.message || 'Não foi possível criar a categoria.') } }
  return <Modal titulo="Categorias" onClose={onClose} onSave={salvar} salvarLabel="Adicionar" erro={erro}>
    <p>{categorias.map((c) => <span key={c.id} className="tag" style={{ marginRight: 4 }}>{c.nome}</span>)}</p>
    <label>Nova categoria</label><input maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} />
  </Modal>
}

export default function Produtos() {
  const [sp] = useSearchParams()
  const { user } = useAuth()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [aba, setAba] = useState('true')
  const [pagina, setPagina] = useState(1)
  const [modal, setModal] = useState(sp.get('novo') ? { tipo: 'produto' } : null)
  const [erroAcao, setErroAcao] = useState('')
  const { dados: dadosCategorias, carregando: carregandoCats, erro: erroCats, recarregar: recarregarCats } = useApi(() => categoriaService.listar({ ativa: true }), [])
  const categorias = dadosCategorias || []
  const { dados: resultado, carregando, erro, recarregar } = useApi(() => produtoService.listar({ busca: q || undefined, categoriaId: cat || undefined, ativo: aba === 'todos' ? undefined : aba === 'true', pagina, limite: 25 }), [q, cat, aba, pagina])
  const produtos = resultado?.dados || []
  const pg = resultado?.paginacao || { pagina: 1, total: 0, totalPaginas: 1 }
  useEffect(() => { setPagina(1) }, [q, cat, aba])
  const podeEditar = user.perfil !== 'FINANCEIRO'
  const abas = [{ id: 'true', label: 'Ativos' }, { id: 'todos', label: 'Todos' }, { id: 'false', label: 'Inativos' }]
  async function alternar(p) { try { await produtoService.atualizar(p.id, { ativo: !p.ativo }); await recarregar() } catch (e) { setErroAcao(e.message) } }

  return <>
    <PageHeader titulo="Produtos" trilha="Cadastros">
      {podeEditar && <button className="btn sec" onClick={() => setModal({ tipo: 'cat' })}>Categorias</button>}
      {podeEditar && <button className="btn" onClick={() => setModal({ tipo: 'produto' })}><Icon nome="plus" size={16} /> Incluir produto</button>}
    </PageHeader>
    {(erro || erroCats || erroAcao) && <div className="err" role="alert">{erro || erroCats || erroAcao}</div>}
    <div className="filtros card"><div><label>Buscar</label><input placeholder="Nome ou código" value={q} onChange={(e) => setQ(e.target.value)} /></div><div><label>Categoria</label><select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Todas</option>{categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></div><button className="btn sec" onClick={() => { setQ(''); setCat('') }}>Limpar</button></div>
    <div className="panel"><Abas abas={abas} atual={aba} onChange={setAba} /><div className="tw"><table><thead><tr><th>Código</th><th>Produto</th><th>Categoria</th><th>Custo</th><th>Venda</th><th>Mín.</th><th>Validade</th><th>Situação</th><th></th></tr></thead><tbody>
      {produtos.map((p) => <tr key={p.id} style={{ opacity: p.ativo ? 1 : 0.55 }}><td>{p.codigo}</td><td><b>{p.nome}</b></td><td>{p.categoria?.nome || '—'}</td><td>{brl(Number(p.custo))}</td><td>{brl(Number(p.precoVenda))}</td><td>{p.estoqueMinimo}</td><td>{p.controlaValidade ? 'Controlada' : '—'}</td><td><Tag tipo={p.ativo ? 'ok' : 'bad'}>{p.ativo ? 'Ativo' : 'Inativo'}</Tag></td><td className="acoes">{podeEditar && <><button className="icon-btn dk" title="Editar" onClick={() => setModal({ tipo: 'produto', produto: p })}><Icon nome="edit" size={16} /></button><button className="icon-btn dk" title={p.ativo ? 'Desativar' : 'Ativar'} onClick={() => alternar(p)}><Icon nome="power" size={16} /></button></>}</td></tr>)}
      {!carregando && produtos.length === 0 && <tr><td colSpan={9} className="mut">Nenhum produto encontrado.</td></tr>}{carregando && <tr><td colSpan={9} className="mut">Carregando…</td></tr>}
    </tbody></table></div><div className="pag"><span>{pg.total} produtos</span><div><button className="btn sec sm" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>Anterior</button><span style={{ margin: '0 10px' }}>{pg.pagina} / {Math.max(pg.totalPaginas, 1)}</span><button className="btn sec sm" disabled={pagina >= pg.totalPaginas} onClick={() => setPagina((p) => p + 1)}>Próxima</button></div></div></div>
    {podeEditar && <p className="mut">Produtos com histórico não são excluídos, apenas desativados.</p>}
    {modal?.tipo === 'produto' && <ProdutoModal produto={modal.produto} categorias={categorias} onClose={() => setModal(null)} onSaved={() => { recarregar(); recarregarCats() }} />}
    {modal?.tipo === 'cat' && <CategoriaModal categorias={categorias} onClose={() => setModal(null)} onSaved={recarregarCats} />}
  </>
}
