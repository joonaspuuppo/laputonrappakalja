import { useState } from "react"
import { CODE_LENGTH, LIMITS, normalizeCode } from "../../../shared/protocol"
import { useToast } from "../components/Toasts"
import { request } from "../socket"
import { storage } from "../storage"

interface Props {
  initialCode: string
  onJoined: (code: string, token: string) => void
  onBack: () => void
}

export default function JoinForm({ initialCode, onJoined, onBack }: Props) {
  const toast = useToast()
  const [code, setCode] = useState(initialCode)
  const [name, setName] = useState(storage.lastName())
  const [busy, setBusy] = useState(false)
  const codeKnown = initialCode.length === CODE_LENGTH

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const res = await request("join", { code: normalizeCode(code), name: name.trim() })
    setBusy(false)
    if (!res.ok) return toast(res.error, true)
    storage.saveName(name.trim())
    onJoined(res.code, res.token)
  }

  return (
    <div className="screen">
      <button className="link-button back" onClick={onBack}>
        ← Etusivulle
      </button>
      <h1>Liity peliin</h1>
      <form className="stack" onSubmit={submit}>
        {codeKnown ? (
          <p className="muted">
            Peli <strong className="code">{initialCode}</strong>
          </p>
        ) : (
          <label className="field">
            <span>Pelin koodi</span>
            <input
              className="input code-input"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^a-zA-Z]/g, "").toUpperCase())}
              maxLength={CODE_LENGTH}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              required
            />
          </label>
        )}
        <label className="field">
          <span>Nimesi</span>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={LIMITS.nameLength}
            autoComplete="nickname"
            autoFocus
            required
          />
        </label>
        <button className="btn btn-primary btn-block" type="submit" disabled={busy || !name.trim() || code.length !== CODE_LENGTH}>
          Liity peliin
        </button>
      </form>
    </div>
  )
}
