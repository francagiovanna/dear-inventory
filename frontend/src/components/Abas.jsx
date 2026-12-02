// abas: [{ id, label, n }]  (n = contador opcional)
// painelId: id do container que mostra o conteúdo da aba atual
export default function Abas({ abas, atual, onChange, painelId = 'painel-abas' }) {
  const mover = (e, i) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const prox = abas[(i + d + abas.length) % abas.length]
    onChange(prox.id)
    document.getElementById(`aba-${prox.id}`)?.focus()
  }

  return (
    <div className="abas" role="tablist">
      {abas.map((a, i) => {
        const ativa = atual === a.id
        return (
          <button
            key={a.id}
            id={`aba-${a.id}`}
            type="button"
            role="tab"
            aria-selected={ativa}
            aria-controls={painelId}
            tabIndex={ativa ? 0 : -1}
            className={'aba' + (ativa ? ' on' : '')}
            onClick={() => onChange(a.id)}
            onKeyDown={(e) => mover(e, i)}
          >
            {a.label}
            {a.n !== undefined && <span className="cnt">{a.n}</span>}
          </button>
        )
      })}
    </div>
  )
}