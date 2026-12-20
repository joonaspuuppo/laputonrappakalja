import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react"

interface Toast {
  id: number
  message: string
  error: boolean
}

const ToastContext = createContext<(message: string, error?: boolean) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)

  const push = useCallback((message: string, error = false) => {
    const id = nextId.current++
    setToasts((list) => [...list.slice(-2), { id, message, error }])
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), error ? 6000 : 4000)
  }, [])

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast${t.error ? " toast-error" : ""}`}>
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
