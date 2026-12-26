/** Links to the author and source code, and credits for the built-in word list, as its license requires. */
export default function About() {
  return (
    <div className="rules">
      <h3>Sovellus</h3>
      <ul>
        <li>
          Tekijä:{" "}
          <a href="https://joonaspuuppo.dev" target="_blank" rel="noreferrer">
            joonaspuuppo.dev
          </a>
        </li>
        <li>
          Lähdekoodi:{" "}
          <a href="https://github.com/joonaspuuppo/laputonrappakalja" target="_blank" rel="noreferrer">
            GitHub
          </a>
        </li>
      </ul>

      <h3>Sanalista</h3>
      <p>
        Sovelluksen oman sanalistan sanat ja selitykset ovat peräisin{" "}
        <a href="https://fi.wiktionary.org" target="_blank" rel="noreferrer">
          Wikisanakirjasta
        </a>{" "}
        ja sen tekijöiltä. Sanoja on valikoitu ja selityksiä osin muokattu.
      </p>
      <p>
        Lista on käytettävissä lisenssillä{" "}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.fi" target="_blank" rel="noreferrer">
          CC BY-SA 4.0
        </a>
        .
      </p>
    </div>
  )
}
