'use client'

import { useActionState } from 'react'
import SubmitButton from '@/components/submit-button'

interface Props {
  action: (state: string, form: FormData) => Promise<string>
  button: string
  className?: string
  children: React.ReactNode
}

export default function AdminForm({ action, button, className, children }: Props) {
  const [message, submit] = useActionState(action, '')
  return (
    <form action={submit} className={className}>
      {children}
      <SubmitButton>{button}</SubmitButton>
      {message && <p role="status">{message}</p>}
    </form>
  )
}
