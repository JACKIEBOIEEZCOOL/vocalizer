'use client'
import { ui } from '../locale'
import { useRef, useState } from 'react'
import { PencilLine } from 'lucide-react'

// Names have usable defaults. Only mount an input after an explicit edit.
export function EditableName({
  label, value, onChange, disabled, maxLength, placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  maxLength: number
  placeholder?: string
}) {
  const [editing, edit] = useState(false)
  const previous = useRef(value)
  const trigger = useRef<HTMLButtonElement>(null)

  function finish(cancel = false) {
    if (cancel || (!placeholder && !value.trim())) onChange(previous.current)
    edit(false)
  }

  return (
    <div className="inlineName">
      <span>{label}</span>
      {editing ? (
        <input
          aria-label={label}
          autoComplete="off"
          autoFocus
          placeholder={placeholder}
          maxLength={maxLength}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={(e) => e.target.select()}
          onBlur={() => finish()}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || !['Enter', 'Escape'].includes(e.key)) return
            e.preventDefault()
            finish(e.key === 'Escape')
            requestAnimationFrame(() => trigger.current?.focus())
          }}
        />
      ) : disabled ? (
        <strong>{value || placeholder}</strong>
      ) : (
        <button
          ref={trigger}
          type="button"
          className="textBtn"
          aria-label={ui("Edit") + ' ' + label.toLowerCase() + ', ' + (value || placeholder)}
          onClick={() => {
            previous.current = value
            edit(true)
          }}
        >
          <span>{value || placeholder}</span>
          <PencilLine aria-hidden size={16} />
        </button>
      )}
    </div>
  )
}
