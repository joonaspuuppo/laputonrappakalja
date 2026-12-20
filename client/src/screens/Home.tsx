import { useState } from "react"
import { CODE_LENGTH, normalizeCode } from "../../../shared/protocol"
import RulesModal from "../components/RulesModal"

interface Props {
  lastCode: string | null
  onCreate: () => void
  onJoin: (code: string) => void
  onResume: (code: string) => void
}

export default function Home({ lastCode, onCreate, onJoin, onResume }: Props) {
  const [code, setCode] = useState("")
  const [showRules, setShowRules] = useState(false)

  return (
    <div className="screen home">
      <header className="home-header">
        <h1 className="logo">Rappakalja</h1>
        <p className="muted">Ilman kyniä ja paperilappuja</p>
      </header>

      {lastCode && (
        <button className="btn btn-primary btn-block" onClick={() => onResume(lastCode)}>
          Palaa peliin {lastCode}
        </button>
      )}

      <section className="card">
        <h2>Liity peliin</h2>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            onJoin(normalizeCode(code))
          }}
        >
          <input
            className="input code-input"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^a-zA-Z]/g, "").toUpperCase())}
            placeholder="Pelin koodi"
            maxLength={CODE_LENGTH}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            aria-label="Pelin koodi"
          />
          <button className="btn btn-primary" type="submit" disabled={code.length !== CODE_LENGTH}>
            Liity
          </button>
        </form>
      </section>

      <section className="card">
        <h2>Uusi peli</h2>
        <p className="muted">Luo peli ja jaa koodi tai linkki muille pelaajille.</p>
        <button className={`btn ${lastCode ? "btn-secondary" : "btn-primary"}`} onClick={onCreate}>
          Luo peli
        </button>
      </section>

      <button className="link-button" onClick={() => setShowRules(true)}>
        Säännöt
      </button>
      {showRules && <RulesModal onClose={() => setShowRules(false)} />}
    </div>
  )
}
