import Rules from "./Rules"

export default function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog dialog-large" role="dialog" aria-modal="true" aria-label="Säännöt" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-header">
          <h2>Säännöt</h2>
          <button className="icon-button" onClick={onClose} aria-label="Sulje">
            ✕
          </button>
        </div>
        <Rules />
      </div>
    </div>
  )
}
