import { useState } from 'react'
import Modal from './Modal'
import Campo from './Campo'
import { estoqueService } from '../services/estoque.service'
import { dataValida, jaPassou } from '../utils/format'

// tipo: 'E' (entrada) ou 'S' (saída)
export default function MovimentoModal({ tipo, produtos = [], onClose, onSaved }) {
  const entrada = tipo === 'E'

  const [produtoId, setProdutoId] = useState('')
  const [quantidade, setQuantidade] = useState('')
  const [valorUnitario, setValorUnitario] = useState('')
  const [validade, setValidade] = useState('')
  const [motivo, setMotivo] = useState('')
  const [tipoSaida, setTipoSaida] = useState('VENDA')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function salvar() {
    if (salvando) return
    setErro('')

    if (!produtoId) return setErro('Selecione um produto.')
    if (!(Number(quantidade) > 0)) return setErro('Informe uma quantidade maior que zero.')
    if (entrada && valorUnitario !== '' && Number(valorUnitario) < 0) {
      return setErro('O valor unitário não pode ser negativo.')
    }
    if (entrada && validade) {
      if (!dataValida(validade)) return setErro('Data de validade inválida.')
      if (jaPassou(validade)) return setErro('A validade não pode estar no passado.')
    }

    const payload = {
      produtoId: Number(produtoId),
      quantidade: Number(quantidade),
      ...(entrada && valorUnitario !== '' ? { valorUnitario: Number(valorUnitario) } : {}),
      ...(entrada && validade ? { validade } : {}),
      ...(!entrada ? { tipo: tipoSaida } : {}), // venda, perda ou ajuste (ver observação no fim)
      ...(motivo.trim() ? { motivo: motivo.trim() } : {}),
    }

    setSalvando(true)
    try {
      if (entrada) await estoqueService.registrarEntrada(payload)
      else await estoqueService.registrarSaida(payload)
      await onSaved?.()
      onClose()
    } catch (e) {
      setErro(e.message || 'Não foi possível salvar.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Modal
      titulo={entrada ? 'Registrar entrada' : 'Registrar saída'}
      onClose={onClose}
      onSave={salvar}
      salvarLabel={salvando ? 'Salvando…' : 'Salvar'}
      erro={erro}
    >
      <Campo label="Produto">
        {(id) => (
          <select id={id} value={produtoId} onChange={(e) => setProdutoId(e.target.value)}>
            <option value="">Selecione…</option>
            {produtos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.codigo ? `${p.codigo} · ` : ''}{p.nome}
              </option>
            ))}
          </select>
        )}
      </Campo>

      {!entrada && (
        <Campo label="Tipo da saída">
          {(id) => (
            <select id={id} value={tipoSaida} onChange={(e) => setTipoSaida(e.target.value)}>
              <option value="VENDA">Venda</option>
              <option value="PERDA">Perda / descarte</option>
              <option value="AJUSTE">Ajuste</option>
            </select>
          )}
        </Campo>
      )}

      <Campo label="Quantidade">
        {(id) => (
          <input id={id} type="number" min="0" step="any" value={quantidade}
            onChange={(e) => setQuantidade(e.target.value)} />
        )}
      </Campo>

      {entrada && (
        <>
          <Campo label="Valor unitário (R$)">
            {(id) => (
              <input id={id} type="number" min="0" step="0.01" value={valorUnitario}
                onChange={(e) => setValorUnitario(e.target.value)} />
            )}
          </Campo>

          <Campo label="Validade (opcional)">
            {(id) => (
              <input id={id} type="date" value={validade}
                onChange={(e) => setValidade(e.target.value)} />
            )}
          </Campo>
        </>
      )}

      <Campo label={entrada ? 'Observação' : 'Motivo da saída'}>
        {(id) => <input id={id} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}
      </Campo>
    </Modal>
  )
}