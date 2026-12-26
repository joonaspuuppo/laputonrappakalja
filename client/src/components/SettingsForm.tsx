import { useEffect, useState } from "react"
import { LIMITS, type RoomSettings } from "../../../shared/protocol"

interface Props {
  settings: RoomSettings
  onChange: (change: Partial<RoomSettings>) => void
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <span className="toggle-text">
        <span>{label}</span>
        {hint && <small className="muted">{hint}</small>}
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-switch" aria-hidden="true" />
    </label>
  )
}

export default function SettingsForm({ settings, onChange }: Props) {
  const [target, setTarget] = useState(settings.pointsToWin?.toString() ?? "")
  useEffect(() => setTarget(settings.pointsToWin?.toString() ?? ""), [settings.pointsToWin])

  const parseTarget = (text: string) => {
    const n = parseInt(text, 10)
    return Number.isFinite(n) && n >= 1 ? Math.min(n, LIMITS.pointsToWinMax) : null
  }
  // Report the value while typing, so a save button can appear right away; tidy the text on blur.
  const changeTarget = (text: string) => {
    setTarget(text)
    const value = parseTarget(text)
    if (value !== settings.pointsToWin) onChange({ pointsToWin: value })
  }
  const commitTarget = () => setTarget(parseTarget(target)?.toString() ?? "")

  return (
    <div className="settings">
      <Toggle
        label="Sanat sovelluksesta"
        hint="Pelaa ilman kortteja: hämy saa sanan ja sen selityksen valmiina."
        checked={settings.wordList}
        onChange={(wordList) => onChange({ wordList })}
      />
      <Toggle
        label="Pisteenlasku"
        hint="Hämy kirjaa arvaukset ja sovellus laskee pisteet."
        checked={settings.scoring}
        onChange={(scoring) => onChange({ scoring })}
      />
      {settings.scoring && (
        <label className="setting-row">
          <span className="toggle-text">
            <span>Voittoon tarvittavat pisteet</span>
            <small className="muted">Tyhjä = peli jatkuu, kunnes se lopetetaan.</small>
          </span>
          <input
            className="input input-small"
            type="number"
            inputMode="numeric"
            min={1}
            max={LIMITS.pointsToWinMax}
            value={target}
            placeholder="–"
            onChange={(e) => changeTarget(e.target.value)}
            onBlur={commitTarget}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), commitTarget())}
          />
        </label>
      )}
      <Toggle
        label="Hämyn oma selitys"
        hint="Hämy voi lisätä joukkoon oman huijausselityksensä. Sopii 3–4 pelaajalle."
        checked={settings.hamyFake}
        onChange={(hamyFake) => onChange({ hamyFake })}
      />
      {settings.scoring && (
        <Toggle
          label="Hauskimman selityksen äänestys"
          hint="Hämy voi antaa +1 pisteen pöydässä äänestetylle hauskimmalle selitykselle."
          checked={settings.funniestVote}
          onChange={(funniestVote) => onChange({ funniestVote })}
        />
      )}
    </div>
  )
}
