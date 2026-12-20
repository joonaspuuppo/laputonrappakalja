export default function Ended({ onHome, onCreate }: { onHome: () => void; onCreate: () => void }) {
  return (
    <div className="screen center stack">
      <h1>Peliä ei löytynyt</h1>
      <p className="muted">Peli on päättynyt tai sitä ei ole olemassa.</p>
      <button className="btn btn-primary" onClick={onCreate}>
        Luo uusi peli
      </button>
      <button className="link-button" onClick={onHome}>
        Etusivulle
      </button>
    </div>
  )
}
