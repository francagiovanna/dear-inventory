import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'

const Ctx = createContext(null)

// Mensagens curtas de sucesso/erro/aviso no canto da tela (somem sozinhas).
export function NotificacaoProvider({ children }) {
  const [itens, setItens] = useState([])
  const seq = useRef(0)

  const remover = useCallback((id) => setItens((l) => l.filter((i) => i.id !== id)), [])

  const mostrar = useCallback((tipo, texto) => {
    const id = ++seq.current
    setItens((l) => [...l.slice(-3), { id, tipo, texto }])
    setTimeout(() => remover(id), tipo === 'erro' ? 8000 : 5000)
  }, [remover])

  const api = useMemo(() => ({
    sucesso: (t) => mostrar('sucesso', t),
    erro: (t) => mostrar('erro', t),
    info: (t) => mostrar('info', t),
  }), [mostrar])

  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="toasts" aria-live="polite">
        {itens.map((i) => (
          <div key={i.id} className={'toast ' + i.tipo} role={i.tipo === 'erro' ? 'alert' : 'status'}>
            <span>{i.texto}</span>
            <button type="button" onClick={() => remover(i.id)} aria-label="Fechar">×</button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}

export const useNotificar = () => useContext(Ctx)
