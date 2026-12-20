'use client'

import React, { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface BlushSelectOption<T extends string = string> {
  value: T
  label: string
  description?: string
  disabled?: boolean
}

export interface BlushSelectProps<T extends string = string> {
  id?: string
  name?: string
  label?: string
  ariaLabel?: string
  ariaLabelledBy?: string
  value: T
  options: readonly BlushSelectOption<T>[]
  onChange: (value: T) => void
  placeholder?: string
  disabled?: boolean
  variant?: 'blush' | 'midnight'
  className?: string
  buttonClassName?: string
  menuClassName?: string
}

export function BlushSelect<T extends string = string>({
  id,
  name,
  label,
  ariaLabel,
  ariaLabelledBy,
  value,
  options,
  onChange,
  placeholder = 'Select an option',
  disabled = false,
  variant = 'blush',
  className,
  buttonClassName,
  menuClassName,
}: BlushSelectProps<T>) {
  const generatedId = useId()
  const triggerId = id ?? `blush-select-${generatedId}`
  const labelId = label ? `${triggerId}-label` : undefined
  const listboxId = `${triggerId}-listbox`

  const containerRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const optionRefs = useRef<(HTMLDivElement | null)[]>([])

  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)

  const selectedIndex = useMemo(
    () => options.findIndex((option) => option.value === value),
    [options, value],
  )
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined

  const findEnabledIndex = (start: number, direction: 1 | -1): number => {
    if (options.length === 0) return -1
    let index = start
    for (let step = 0; step < options.length; step += 1) {
      const normalized = ((index % options.length) + options.length) % options.length
      if (!options[normalized]?.disabled) {
        return normalized
      }
      index += direction
    }
    return -1
  }

  useEffect(() => {
    if (!isOpen) return
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const targetNode = optionRefs.current[activeIndex]
    if (targetNode) {
      targetNode.scrollIntoView({ block: 'nearest' })
    }
  }, [activeIndex, isOpen])

  const openMenu = (initialIndex?: number) => {
    if (disabled || options.length === 0) return
    const preferred =
      initialIndex !== undefined
        ? initialIndex
        : selectedIndex >= 0 && !options[selectedIndex]?.disabled
          ? selectedIndex
          : findEnabledIndex(0, 1)
    if (preferred >= 0) {
      setActiveIndex(preferred)
    }
    setIsOpen(true)
  }

  const commitSelection = (index: number) => {
    const option = options[index]
    if (!option || option.disabled) return
    onChange(option.value)
    setIsOpen(false)
    triggerRef.current?.focus()
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || options.length === 0) return

    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault()
        if (!isOpen) {
          openMenu(selectedIndex >= 0 ? selectedIndex : findEnabledIndex(0, 1))
          return
        }
        const next = findEnabledIndex(activeIndex + 1, 1)
        if (next >= 0) setActiveIndex(next)
        return
      }
      case 'ArrowUp': {
        event.preventDefault()
        if (!isOpen) {
          openMenu(selectedIndex >= 0 ? selectedIndex : findEnabledIndex(options.length - 1, -1))
          return
        }
        const prev = findEnabledIndex(activeIndex - 1, -1)
        if (prev >= 0) setActiveIndex(prev)
        return
      }
      case 'Home': {
        if (!isOpen) return
        event.preventDefault()
        const first = findEnabledIndex(0, 1)
        if (first >= 0) setActiveIndex(first)
        return
      }
      case 'End': {
        if (!isOpen) return
        event.preventDefault()
        const last = findEnabledIndex(options.length - 1, -1)
        if (last >= 0) setActiveIndex(last)
        return
      }
      case 'Enter':
      case ' ': {
        event.preventDefault()
        if (!isOpen) {
          openMenu()
        } else {
          commitSelection(activeIndex)
        }
        return
      }
      case 'Escape': {
        if (!isOpen) return
        event.preventDefault()
        setIsOpen(false)
        triggerRef.current?.focus()
        return
      }
      case 'Tab': {
        if (isOpen) {
          setIsOpen(false)
        }
        return
      }
      default:
        return
    }
  }

  const isMidnight = variant === 'midnight'
  const activeOptionId = isOpen && options[activeIndex] ? `${listboxId}-opt-${activeIndex}` : undefined

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      {label ? (
        <label
          id={labelId}
          htmlFor={triggerId}
          className={cn(
            'mb-[8px] block font-body-nunito text-[18px] font-bold',
            isMidnight ? 'text-[var(--plate-text)]' : 'text-[var(--ink-heading)]',
          )}
        >
          {label}
        </label>
      ) : null}

      {name ? <input type="hidden" name={name} value={value} /> : null}

      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-activedescendant={activeOptionId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy ?? labelId}
        disabled={disabled}
        onClick={() => (isOpen ? setIsOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
        className={cn(
          'flex w-full items-center justify-between gap-[12px] rounded-[24px] border px-[20px] py-[13px] text-left font-body-nunito text-[18px] font-semibold transition-colors duration-200',
          'focus-visible:outline-2 focus-visible:outline-offset-2',
          'disabled:cursor-not-allowed disabled:opacity-55',
          isMidnight
            ? 'border-[var(--plate-border)] bg-[var(--plate-bg-elevated)] text-[var(--plate-text)] hover:border-[var(--plate-text)]/70 focus-visible:outline-[var(--plate-focus)]'
            : 'border-[var(--border-accent)] bg-[var(--surface-input-soft)] text-[var(--ink-heading)] hover:border-[var(--accent-primary)] focus-visible:outline-[var(--focus-ring)]',
          buttonClassName,
        )}
      >
        <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'h-[18px] w-[18px] shrink-0 transition-transform duration-200',
            isMidnight ? 'text-[var(--plate-text)]' : 'text-[var(--ink-heading)]',
            isOpen && 'rotate-180',
          )}
        />
      </button>

      {isOpen ? (
        <div
          id={listboxId}
          role="listbox"
          aria-labelledby={ariaLabelledBy ?? labelId}
          aria-label={!ariaLabelledBy && !labelId ? ariaLabel ?? 'Options' : undefined}
          className={cn(
            'no-scrollbar absolute left-0 right-0 z-50 mt-[8px] max-h-[264px] overflow-y-auto rounded-[24px] border p-[8px]',
            '[scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden',
            isMidnight
              ? 'border-[var(--plate-border)] bg-[var(--plate-bg)] text-[var(--plate-text)] shadow-[0_20px_48px_-12px_rgba(5,8,22,0.75)]'
              : 'border-[var(--border-accent)] bg-[var(--surface-canvas)] text-[var(--ink-body)] shadow-[0_18px_42px_-12px_rgba(14,23,54,0.28)]',
            menuClassName,
          )}
        >
          {options.map((option, index) => {
            const isSelected = option.value === value
            const isActive = index === activeIndex

            return (
              <div
                key={option.value}
                id={`${listboxId}-opt-${index}`}
                ref={(node) => {
                  optionRefs.current[index] = node
                }}
                role="option"
                aria-selected={isSelected}
                aria-disabled={option.disabled || undefined}
                onMouseEnter={() => {
                  if (!option.disabled) setActiveIndex(index)
                }}
                onMouseDown={(event) => {
                  // Prevent trigger blur before click completes
                  event.preventDefault()
                }}
                onClick={() => commitSelection(index)}
                className={cn(
                  'flex cursor-pointer items-start justify-between gap-[12px] rounded-[18px] px-[15px] py-[11px] font-body-nunito text-[18px] transition-colors',
                  option.disabled && 'cursor-not-allowed opacity-45',
                  isActive && !option.disabled && 'bg-[var(--accent-primary)] text-[var(--ink-on-accent)]',
                  !isActive && isSelected && (isMidnight ? 'bg-[var(--plate-text)]/15 font-bold text-[var(--plate-text)]' : 'bg-[var(--accent-primary)]/14 font-bold text-[var(--ink-heading)]'),
                  !isActive && !isSelected && (isMidnight ? 'text-[var(--plate-text)]' : 'text-[var(--ink-body)]'),
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className={cn('truncate', isSelected && 'font-bold')}>{option.label}</div>
                  {option.description ? (
                    <div
                      className={cn(
                        'mt-[2px] text-[15px] leading-[1.35]',
                        isActive ? 'opacity-90' : isMidnight ? 'text-[var(--plate-muted)]' : 'text-[var(--ink-muted)]',
                      )}
                    >
                      {option.description}
                    </div>
                  ) : null}
                </div>
                {isSelected ? (
                  <Check
                    aria-hidden="true"
                    className={cn(
                      'mt-[3px] h-[18px] w-[18px] shrink-0',
                      isActive ? 'text-[var(--ink-on-accent)]' : isMidnight ? 'text-[var(--plate-text)]' : 'text-[var(--ink-heading)]',
                    )}
                  />
                ) : null}
              </div>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
