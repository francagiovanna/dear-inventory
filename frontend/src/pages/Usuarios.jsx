import { useState } from 'react'
import PageHeader from '../components/PageHeader'
import Icon from '../components/Icon'
import Modal from '../components/Modal'
import Tag from '../components/Tag'
import { usuarioService } from '../services/usuario.service'
import { useApi } from '../hooks/useApi'
import { PERFIS } from '../config/menu'
import { useAuth } from '../context/AuthContext'
import { fd } from '../utils/format'

function UsuarioModal({ usuario, redefinir = false, onClose, onSaved }) {
  const [f, setF] = useState(redefinir ? { novaSenha: '' } : { nome: '', cargo: '', login: '', senha: '', perfil: 'GERENTE' })
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  async function salvar() {
    setEnviando(true); setErro('')
    try {
      if (redefinir) await usuarioService.redefinirSenha(usuario.id, f)
      else await usuarioService.criar(f)
      await onSaved(); onClose()
    } catch (e) { setErro(e.message || 'Não foi possível concluir a operação.') } finally { setEnviando(false) }
  }
  return <Modal titulo={redefinir ? `Redefinir senha de ${usuario.nome}` : 'Novo usuário'} onClose={onClose} onSave={salvar} salvarLabel={enviando ? 'Salvando…' : redefinir ? 'Redefinir senha' : 'Criar usuário'} erro={erro}>
    {redefinir ? <><label>Nova senha</label><input type="password" autoComplete="new-password" minLength={8} value={f.novaSenha} onChange={set('novaSenha')} /></> : <>
      <label>Nome</label><input maxLength={120} value={f.nome} onChange={set('nome')} />
      <label>Cargo</label><input maxLength={80} value={f.cargo} onChange={set('cargo')} />
      <div className="row"><div><label>Login</label><input maxLength={60} value={f.login} onChange={set('login')} /></div><div><label>Senha inicial (mínimo 8 caracteres)</label><input type="password" autoComplete="new-password" minLength={8} value={f.senha} onChange={set('senha')} /></div></div>
      <label>Perfil</label><select value={f.perfil} onChange={set('perfil')}>{Object.entries(PERFIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
    </>}
  </Modal>
}

export default function Usuarios() {
  const { user } = useAuth()
  const [busca, setBusca] = useState('')
  const [ativo, setAtivo] = useState('true')
  const [modal, setModal] = useState(null)
  const [erroAcao, setErroAcao] = useState('')
  const { dados: dadosUsuarios, carregando, erro, recarregar } = useApi(() => usuarioService.listar({ busca: busca || undefined, ativo: ativo || undefined }), [busca, ativo])
  const usuarios = dadosUsuarios || []
  async function alternar(u) {
    setErroAcao('')
    try { await usuarioService.atualizar(u.id, { ativo: !u.ativo }); await recarregar() } catch (e) { setErroAcao(e.message) }
  }
  return <>
    <PageHeader titulo="Usuários" trilha="Administração"><button className="btn" onClick={() => setModal({ tipo: 'novo' })}><Icon nome="plus" size={16} /> Incluir usuário</button></PageHeader>
    {(erro || erroAcao) && <div className="err" role="alert">{erro || erroAcao}</div>}
    <div className="filtros card"><div><label>Buscar</label><input placeholder="Nome, login ou cargo" value={busca} onChange={(e) => setBusca(e.target.value)} /></div><div><label>Situação</label><select value={ativo} onChange={(e) => setAtivo(e.target.value)}><option value="true">Ativos</option><option value="false">Inativos</option><option value="">Todos</option></select></div></div>
    <div className="panel"><div className="tw"><table><thead><tr><th>Nome</th><th>Cargo</th><th>Login</th><th>Perfil</th><th>Criado em</th><th>Situação</th><th>Ações</th></tr></thead><tbody>
      {usuarios.map((u) => <tr key={u.id}><td><b>{u.nome}</b></td><td>{u.cargo}</td><td>{u.login}</td><td>{PERFIS[u.perfil] || u.perfil}</td><td>{fd(u.criadoEm?.slice(0, 10))}</td><td><Tag tipo={u.ativo ? 'ok' : 'bad'}>{u.ativo ? 'Ativo' : 'Inativo'}</Tag></td><td className="acoes"><button className="btn sec sm" onClick={() => setModal({ tipo: 'senha', usuario: u })}>Redefinir senha</button>{u.id !== user.id && <button className="icon-btn dk" title={u.ativo ? 'Desativar' : 'Ativar'} onClick={() => alternar(u)}><Icon nome="power" size={16} /></button>}</td></tr>)}
      {!carregando && usuarios.length === 0 && <tr><td colSpan={7} className="mut">Nenhum usuário encontrado.</td></tr>}{carregando && <tr><td colSpan={7} className="mut">Carregando…</td></tr>}
    </tbody></table></div></div>
    {modal && <UsuarioModal usuario={modal.usuario} redefinir={modal.tipo === 'senha'} onClose={() => setModal(null)} onSaved={recarregar} />}
  </>
}
