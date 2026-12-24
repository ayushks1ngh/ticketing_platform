'use client'

import { useActionState, useState } from 'react'
import SubmitButton from '@/components/submit-button'
import { formatPrice } from '@/lib/format'
import { book } from './actions'

interface Props {
  tiers: { id: number; name: string; description: string; price: number; fullPrice: number; left: number }[]
}

export default function BookingForm({ tiers }: Props) {
  const [error, action] = useActionState(book, '')
  const [tierId, setTierId] = useState(tiers.find((tier) => tier.left > 0)?.id)
  const [quantity, setQuantity] = useState(1)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const tier = tiers.find(({ id }) => id === tierId)
  if (!tier) return <p className="card">This event is sold out.</p>
  const most = Math.min(5, tier.left)

  return (
    <form action={action} className="card space-y-5">
      <fieldset className="space-y-3">
        <legend className="mb-3 text-2xl font-bold">Choose tickets</legend>
        {tiers.map((option) => (
          <label
            key={option.id}
            className="flex gap-3 rounded-lg border border-gray-300 p-4 has-checked:border-indigo-500 has-checked:ring-1 has-checked:ring-indigo-500 has-disabled:opacity-50 dark:border-gray-600"
          >
            <input
              type="radio" name="tier" value={option.id} checked={option.id === tierId} disabled={option.left === 0}
              onChange={() => { setTierId(option.id); setQuantity(1) }}
            />
            <span className="flex-1">
              <span className="block font-semibold">{option.name}</span>
              <span className="block text-sm text-gray-600 dark:text-gray-300">{option.description}</span>
              <span className="block text-sm">{option.left ? `${option.left} left` : 'Sold out'}</span>
            </span>
            <span className="text-right font-semibold">
              {formatPrice(option.price)}
              {option.price < option.fullPrice && (
                <span className="block text-sm font-normal">Early bird, then {formatPrice(option.fullPrice)}</span>
              )}
            </span>
          </label>
        ))}
      </fieldset>
      <label className="block">
        Quantity
        <select name="quantity" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className="field mt-1">
          {Array.from({ length: most }, (_, i) => <option key={i}>{i + 1}</option>)}
        </select>
      </label>
      <label className="block">
        Name
        <input name="name" required maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="field mt-1" />
      </label>
      <label className="block">
        Email
        <input name="email" type="email" required maxLength={200} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field mt-1" />
      </label>
      {error && <p role="alert" className="text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex items-center justify-between">
        <p className="text-xl font-bold">Total {formatPrice(tier.price * quantity)}</p>
        <SubmitButton>Continue to payment</SubmitButton>
      </div>
    </form>
  )
}
