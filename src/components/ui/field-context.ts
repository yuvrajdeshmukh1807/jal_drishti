import { createContext, useContext } from 'react'

export interface FieldContextValue {
  id: string
  describedBy?: string
  invalid: boolean
  required: boolean
}

export const FieldContext = createContext<FieldContextValue | null>(null)

/**
 * Props a form control should spread when rendered inside a <Field>.
 * Controls work standalone too — outside a Field this returns an empty object.
 */
export function useFieldControl() {
  const field = useContext(FieldContext)
  if (!field) return {}

  return {
    id: field.id,
    'aria-describedby': field.describedBy,
    'aria-invalid': field.invalid || undefined,
    required: field.required || undefined,
  }
}
