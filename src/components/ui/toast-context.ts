import { createContext, useContext } from 'react'

export interface ToastOptions {
  /** 'success' confirms something was saved; 'error' reports that it was not. */
  tone?: 'success' | 'error'
  /** A second, quieter line. */
  detail?: string
}

/** Show a short message that goes away by itself. */
export type ShowToast = (message: string, options?: ToastOptions) => void

export const ToastContext = createContext<ShowToast | null>(null)

/** Confirm an action to the user: `toast('Reading saved')`. */
export function useToast(): ShowToast {
  const show = useContext(ToastContext)
  if (!show) throw new Error('useToast must be used inside <ToastProvider>')
  return show
}
