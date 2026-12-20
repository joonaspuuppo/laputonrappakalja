import { useState } from "react"
import { DEFAULT_SETTINGS, LIMITS, type RoomSettings } from "../../../shared/protocol"
import SettingsForm from "../components/SettingsForm"
import { useToast } from "../components/Toasts"
import { request } from "../socket"
import { storage } from "../storage"

interface Props {
  onCreated: (code: string, token: string) => void
  onBack: () => void
}

export default function CreateForm({ onCreated, onBack }: Props) {
  const toast = useToast()
  const [name, setName] = useState(storage.lastName())
  const [settings, setSettings] = useState<RoomSettings>(DEFAULT_SETTINGS)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const res = await request("create", { name: name.trim(), settings })
    setBusy(false)
    if (!res.ok) return toast(res.error, true)
    storage.saveName(name.trim())
    onCreated(res.code, res.token)
  }

  return (
    <div className="screen">
      <button className="link-button back" onClick={onBack}>
        ← Takaisin
      </button>
      <h1>Luo peli</h1>
      <form className="stack" onSubmit={submit}>
        <label className="field">
          <span>Nimesi</span>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={LIMITS.nameLength}
            autoComplete="nickname"
            required
          />
        </label>
        <section className="card">
          <h2>Asetukset</h2>
          <SettingsForm settings={settings} onChange={(s) => setSettings({ ...settings, ...s })} />
        </section>
        <button className="btn btn-primary btn-block" type="submit" disabled={busy || !name.trim()}>
          Luo peli
        </button>
      </form>
    </div>
  )
}
