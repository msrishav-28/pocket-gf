'use client'

import React, { useEffect, useId, useRef } from 'react'
import { AlertTriangle, X } from 'lucide-react'

export interface ConfirmDeleteDialogProps {
  isOpen: boolean
  title: string
  description: string
  affectedItems: readonly string[]
  retentionNote?: string
  confirmLabel: string
  pendingLabel?: string
  isDeleting: boolean
  errorMessage?: string | null
  onCancel: () => void
  onConfirm: () => void
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selector = [
    'button:not([disabled])',
    '[href]',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(',')
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (element) => element.offsetParent !== null || element === document.activeElement,
  )
}

export function ConfirmDeleteDialog({
  isOpen,
  title,
  description,
  affectedItems,
  retentionNote,
  confirmLabel,
  pendingLabel,
  isDeleting,
  errorMessage,
  onCancel,
  onConfirm,
}: ConfirmDeleteDialogProps) {
  const titleId = useId()
  const descriptionId = useId()
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!isOpen) return

    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const focusTimer = window.requestAnimationFrame(() => {
      cancelButtonRef.current?.focus()
    })

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (!isDeleting) {
          onCancel()
        }
        return
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = getFocusableElements(dialogRef.current)
        if (focusable.length === 0) {
          event.preventDefault()
          return
        }
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      window.cancelAnimationFrame(focusTimer)
      document.removeEventListener('keydown', handleKeyDown)
      previousFocusRef.current?.focus()
    }
  }, [isOpen, isDeleting, onCancel])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1736]/75 p-[15px] backdrop-blur-md md:p-[28px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onCancel()
        }
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="no-scrollbar relative max-h-[90vh] w-full max-w-[600px] overflow-y-auto rounded-[48px] border border-[#db404f]/35 bg-[#fce1e3] p-[28px] text-[#db404f] [scrollbar-width:none] [-ms-overflow-style:none] md:p-[48px] [&::-webkit-scrollbar]:hidden"
      >
        <div className="flex items-start justify-between gap-[15px]">
          <div className="flex items-center gap-[11px]">
            <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[90px] bg-[#db404f] text-[#ffffff]">
              <AlertTriangle aria-hidden="true" className="h-[20px] w-[20px]" />
            </span>
            <h2 id={titleId} className="type-heading-sm text-[#db404f]">
              {title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            aria-label="Close confirmation dialog"
            className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[300px] border border-[#db404f]/35 text-[#db404f] transition-colors hover:bg-[#db404f] hover:text-[#ffffff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X aria-hidden="true" className="h-[18px] w-[18px]" />
          </button>
        </div>

        <p id={descriptionId} className="type-body mt-[20px] text-[#db404f]">
          {description}
        </p>

        {affectedItems.length > 0 ? (
          <div className="mt-[20px] rounded-[28px] border border-[#db404f]/25 bg-[#ffffff]/60 p-[20px]">
            <p className="font-body-nunito text-[18px] font-bold text-[#db404f]">
              This permanent action affects:
            </p>
            <ul className="mt-[10px] list-disc space-y-[6px] pl-[22px] font-body-nunito text-[18px] text-[#db404f]/90">
              {affectedItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {retentionNote ? (
          <p className="mt-[15px] font-prose-clarkson italic text-[18px] leading-[1.55] text-[#db404f]/85">
            {retentionNote}
          </p>
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            className="mt-[18px] rounded-[24px] border border-[#db404f] bg-[#db404f]/10 px-[18px] py-[12px] font-body-nunito text-[18px] font-semibold text-[#db404f]"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="mt-[28px] flex flex-wrap items-center justify-end gap-[12px]">
          <button
            ref={cancelButtonRef}
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="pill-button-outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="pill-button-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e1736] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isDeleting ? (pendingLabel ?? 'Deleting…') : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
