// A API devolve dinheiro e quantidades como string ("12.50", "3.000"). Converte para número
// só para exibir/formatar; os cálculos oficiais continuam no servidor.
export const num = (valor) => {
  const n = Number(valor)
  return Number.isFinite(n) ? n : 0
}
