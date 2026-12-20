import { createContext, useCallback, useContext, useState, type ReactNode } from "react"

interface ConfirmRequest {
  message: string
  confirmLabel: string
  danger: boolean
  resolve: (ok: boolean) => void
}

type ConfirmFn = (message: string, options?: { confirmLabel?: string; danger?: boolean }) => Promise<boolean>

const ConfirmContext = createContext<ConfirmFn>(async () => false)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ConfirmRequest | null>(null)

  const confirm = useCallback<ConfirmFn>(
    (message, options) =>
      new Promise((resolve) => {
        setRequest({ message, confirmLabel: options?.confirmLabel ?? "Kyllä", danger: options?.danger ?? false, resolve })
      }),
    [],
  )

  const close = (ok: boolean) => {
    request?.resolve(ok)
    setRequest(null)
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request && (
        <div className="backdrop" onClick={() => close(false)}>
          <div className="dialog" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <p>{request.message}</p>
            <div className="dialog-actions">
              <button className="btn btn-secondary" onClick={() => close(false)}>
                Peruuta
              </button>
              <button className={`btn ${request.danger ? "btn-danger" : "btn-primary"}`} onClick={() => close(true)} autoFocus>
                {request.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  )
}

export const useConfirm = () => useContext(ConfirmContext)
