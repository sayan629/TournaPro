import { createContext, useContext } from 'react'

export const ConfirmContext = createContext(null)

export function useConfirm() {
  const ask = useContext(ConfirmContext)
  return ask || ((message, inputLabel) => Promise.resolve(inputLabel ? window.prompt(message) : window.confirm(message)))
}
