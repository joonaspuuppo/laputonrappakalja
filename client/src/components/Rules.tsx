import type { RoomSettings } from "../../../shared/protocol"

/** Rules summary. With settings, only the parts that apply to this room are shown. */
export default function Rules({ settings }: { settings?: RoomSettings }) {
  const all = !settings
  const scoring = all || settings.scoring
  const hamyFake = all || settings.hamyFake
  const wordList = !all && settings.wordList
  const funniest = all || (settings.scoring && settings.funniestVote)

  return (
    <div className="rules">
      <p>
        Rappakaljassa keksitään uskottavia selityksiä oudoille sanoille ja yritetään saada muut uskomaan niihin. Joka
        kierroksella yksi pelaajista on <strong>hämy</strong>, joka lukee sanan ja johtaa kierrosta.
      </p>

      <h3>Kierroksen kulku</h3>
      <ol>
        <li>
          {wordList ? (
            "Hämy saa sovelluksesta sanan ja sen oikean selityksen. Sanan voi ohittaa, jolloin tilalle arvotaan uusi. "
          ) : (
            <>
              Hämy nostaa kortin. Sovellus arpoo hämylle numeron 1–5, joka kertoo, mikä kortin sanoista on vuorossa.
              Kysymysmerkillä (?) hämy saa valita sanan vapaasti.{" "}
              {all && "Jos asetus on päällä, sana ja sen selitys tulevat kortin sijaan sovelluksesta. "}
            </>
          )}
          Hämy lukee sanan ääneen.
        </li>
        <li>
          Muut keksivät sanalle selityksen ja lähettävät sen sovelluksella. Jos tiedät oikean vastauksen, kirjoita se!
          {wordList ? "Hämy tarkistaa oikean vastauksen ja muokkaa sitä halutessaan." : "Hämy kirjoittaa kortin oikean vastauksen omin sanoin."}
          {hamyFake && <> {all && "Jos asetus on päällä, "}hämy voi lisätä joukkoon myös oman huijausselityksensä.</>}
        </li>
        {scoring && (
          <li>
            Hämy tarkistaa selitykset. Jos joku on kirjoittanut oikean tai melkein oikean vastauksen, hän saa heti <strong>2
            pistettä</strong>, eikä hänen selitystään lueta. Tulkinnassa kannattaa olla mieluummin antelias kuin tiukka.
          </li>
        )}
        <li>
          Hämy lukee kaikki selitykset ääneen sekaisessa järjestyksessä, oikea vastaus mukaan lukien. Pidä pokerinaama!
        </li>
        <li>
          Pelaajat arvaavat vuorotellen hämyn vasemmalta puolelta alkaen, mikä selityksistä on oikea. Arvaukset sanotaan
          ääneen{scoring && ", ja hämy kirjaa ne sovellukseen"}. Oman selityksen saa &quot;arvata&quot; bluffina, mutta siitä
          ei saa pisteitä.
        </li>
        <li>Hämyn vuoro siirtyy seuraavalle pelaajalle istumajärjestyksessä.</li>
      </ol>

      {scoring ? (
        <>
          <h3>Pisteet</h3>
          <ul>
            <li>Oikea arvaus: <strong>1 piste</strong>.</li>
            <li>Jokaisesta pelaajasta, joka uskoo sinun selitykseesi: <strong>1 piste</strong>.</li>
            <li>Oikea tai melkein oikea vastaus omalla lapulla: <strong>2 pistettä</strong>.</li>
            <li>Hämy saa <strong>2 pistettä</strong>, jos kukaan ei arvannut oikeaa vastausta eikä kirjoittanut sitä.</li>
            {hamyFake && <li>{all && "Hämyn oma selitys: "}Hämy saa <strong>1 pisteen</strong> jokaisesta, joka uskoo hänen omaan selitykseensä.</li>}
            {funniest && (
              <li>
                {all && "Hauskimman selityksen äänestys: "}Hauskin selitys äänestetään pöydässä, ja voittaja saa <strong>1
                lisäpisteen</strong>. Tasatilanteessa piste voidaan antaa useammalle.
              </li>
            )}
          </ul>

          <h3>Erikoistilanteet</h3>
          <ul>
            <li>
              Jos kaksi tai useampi pelaaja kirjoittaa oikean vastauksen, kierros keskeytetään. He saavat kukin <strong>2
              pistettä</strong>, ja sama hämy {wordList ? "saa uuden sanan" : "nostaa uuden kortin"}.
            </li>
            <li>
              Jos kaksi tai useampi pelaaja kirjoittaa saman huijausselityksen, kierros keskeytetään ja sama hämy{" "}
              {wordList ? "saa uuden sanan" : "nostaa uuden kortin"}. Oikean vastauksen kirjoittaneet saavat silti pisteensä.
            </li>
          </ul>

          <h3>Voittaminen</h3>
          <p>
            {settings?.pointsToWin ? (
              <>
                Kun joku saavuttaa <strong>{settings.pointsToWin} pistettä</strong>, eniten pisteitä kerännyt voittaa.
                Tasatilanteessa voitto jaetaan.
              </>
            ) : all
                ? "Pelissä voi asettaa voittoon tarvittavan pistemäärän. Kun joku saavuttaa sen, eniten pisteitä kerännyt voittaa, ja tasatilanteessa voitto jaetaan. Ilman voittopisteitä pelataan niin kauan kuin huvittaa."
                : "Voittopisteitä ei ole asetettu, joten peliä jatketaan niin kauan kuin huvittaa."}
          </p>
        </>
      ) : (
        <p className="muted">Pisteenlasku ei ole käytössä. Laskekaa pisteet pöydässä tai pelilaudalla.</p>
      )}
    </div>
  )
}
