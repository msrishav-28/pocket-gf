'use client'

import React, { useEffect, useId, useRef } from 'react'
import { RefreshCw, X } from 'lucide-react'

export interface ConflictResolutionDialogProps {
  isOpen: boolean
  entityLabel: string
  serverSummary: string
  onKeepDraftAndReload: () => void
  onClose: () => void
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

export function ConflictResolutionDialog({
  isOpen,
  entityLabel,
  serverSummary,
  onKeepDraftAndReload,
  onClose,
}: ConflictResolutionDialogProps) {
  const titleId = useId()
  const descriptionId = useId()
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const reloadButtonRef = useRef<HTMLButtonElement | null>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!isOpen) return

    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const focusTimer = window.requestAnimationFrame(() => {
      reloadButtonRef.current?.focus()
    })

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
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
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1736]/75 p-[15px] backdrop-blur-md md:p-[28px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="no-scrollbar relative max-h-[90vh] w-full max-w-[600px] overflow-y-auto rounded-[48px] border border-[#db404f]/35 bg-[#fce1e3] p-[28px] text-[#db404f] [scrollbar-width:none] [-ms-overflow-style:none] md:p-[48px] [&::-webkit-scrollbar]:hidden"
      >
        <div className="flex items-start justify-between gap-[15px]">
          <div className="flex items-center gap-[11px]">
            <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[90px] bg-[#db404f] text-[#ffffff]">
              <RefreshCw aria-hidden="true" className="h-[20px] w-[20px]" />
            </span>
            <h2 id={titleId} className="type-heading-sm text-[#db404f]">
              {entityLabel} changed elsewhere
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close conflict resolution dialog"
            className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[300px] border border-[#db404f]/35 text-[#db404f] transition-colors hover:bg-[#db404f] hover:text-[#ffffff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f]"
          >
            <X aria-hidden="true" className="h-[18px] w-[18px]" />
          </button>
        </div>

        <p id={descriptionId} className="type-body mt-[20px] text-[#db404f]">
          Another session saved a newer revision of this {entityLabel.toLowerCase()}. Your unsaved edits are still preserved here so nothing is overwritten blindly.
        </p>

        <div className="mt-[20px] rounded-[28px] border border-[#db404f]/25 bg-[#ffffff]/65 p-[20px]">
          <p className="font-body-nunito text-[18px] font-bold text-[#db404f]">
            Latest server snapshot
          </p>
          <p className="mt-[8px] font-prose-clarkson italic text-[18px] leading-[1.55] text-[#db404f]/90">
            {serverSummary}
          </p>
        </div>

        <div className="mt-[28px] flex flex-wrap items-center justify-end gap-[12px]">
          <button
            type="button"
            onClick={onClose}
            className="pill-button-outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#db404f]"
          >
            Keep editing draft
          </button>
          <button
            ref={reloadButtonRef}
            type="button"
            onClick={onKeepDraftAndReload}
            className="pill-button-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e1736]"
          >
            Keep draft &amp; reload revision
          </button>
        </div>
      </div>
    </div>
  )
}
