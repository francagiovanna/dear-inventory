import { useCallback, useRef, useState } from 'react'
import { mensagemDeErro } from '../services/api'

// Executa uma ação de escrita (POST/PATCH/DELETE) uma vez por vez: cliques repetidos enquanto
// a requisição está em andamento são ignorados (evita cadastro/movimentação duplicados).
//   const [salvar, { enviando, erro }] = useAcao((dados) => produtoService.criar(dados))
//   const r = await salvar(dados)   // r = { ok: true, dados } | { ok: false, erro }
export function useAcao(acao) {
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const travado = useRef(false)

  const executar = useCallback(async (...args) => {
    if (travado.current) return { ok: false, erro: 'Aguarde a operação em andamento.' }
    travado.current = true
    setEnviando(true)
    setErro('')
    try {
      const dados = await acao(...args)
      return { ok: true, dados }
    } catch (e) {
      const msg = mensagemDeErro(e)
      setErro(msg)
      return { ok: false, erro: msg, codigo: e?.codigo ?? null, status: e?.status ?? 0 }
    } finally {
      travado.current = false
      setEnviando(false)
    }
  }, [acao])

  return [executar, { enviando, erro, limparErro: () => setErro('') }]
}
