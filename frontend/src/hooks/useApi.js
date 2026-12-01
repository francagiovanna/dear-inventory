import { useCallback, useEffect, useRef, useState } from 'react'
import { mensagemDeErro } from '../services/api'

// Carrega dados de um serviço HTTP com estados de carregamento e erro.
//   const { dados, carregando, erro, recarregar } = useApi(() => produtoService.listar(filtros), [filtros])
// Opções:
//   intervaloMs  recarrega sozinho nesse intervalo (polling), pausando com a aba oculta.
//   ativo        false = não busca (ex.: perfil sem acesso ao módulo).
// Resposta atrasada de uma busca antiga é descartada (não sobrescreve a mais nova).
export function useApi(buscar, deps = [], { intervaloMs = 0, ativo = true } = {}) {
  const [dados, setDados] = useState(null)
  const [carregando, setCarregando] = useState(ativo)
  const [erro, setErro] = useState('')
  const contador = useRef(0)
  const buscarRef = useRef(buscar)
  buscarRef.current = buscar

  const executar = useCallback(async ({ silencioso = false } = {}) => {
    const minha = ++contador.current
    if (!silencioso) setCarregando(true)
    try {
      const resultado = await buscarRef.current()
      if (minha !== contador.current) return
      setDados(resultado)
      setErro('')
    } catch (e) {
      if (minha !== contador.current) return
      setErro(mensagemDeErro(e))
    } finally {
      if (minha === contador.current) setCarregando(false)
    }
  }, [])

  useEffect(() => {
    if (!ativo) {
      setCarregando(false)
      return undefined
    }
    executar()
    return () => { contador.current++ } // invalida buscas em andamento ao trocar deps/desmontar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativo, ...deps])

  useEffect(() => {
    if (!ativo || !intervaloMs) return undefined
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') executar({ silencioso: true })
    }, intervaloMs)
    return () => clearInterval(id)
  }, [ativo, intervaloMs, executar])

  return { dados, carregando, erro, recarregar: executar }
}
