import { useId } from 'react'

// Liga <label htmlFor> ao campo sem precisar inventar ids à mão
export default function Campo({ label, children }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      {children(id)}
    </div>
  )
}