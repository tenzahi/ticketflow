import { useEffect, useMemo, useState } from 'react'
import { api } from '../api.js'
import { prix, sansAccent, useChargement } from '../outils.js'
import Affiche from '../components/Affiche.jsx'

async function chargerConcerts() {
  const concerts = await api.concerts()
  return Promise.all(
    concerts.map(async (concert) => {
      const places = await api.places(concert.id)
      const libres = places.filter((p) => p.status === 'AVAILABLE')
      return {
        ...concert,
        libres: libres.length,
        total: places.length,
        aPartirDe: libres.length ? Math.min(...libres.map((p) => p.price)) : null,
      }
    }),
  )
}

const FILTRES = [
  { id: 'tous', texte: 'Tous les concerts', garde: () => true },
  { id: 'libres', texte: 'Places disponibles', garde: (c) => c.libres > 0 },
  { id: 'petit-prix', texte: 'Moins de 50 TND', garde: (c) => c.aPartirDe !== null && c.aPartirDe < 50 },
]

// Foule en silhouette au bas de la bannière (positions fixes, dessinées une fois).
const FOULE = Array.from({ length: 34 }, (_, i) => {
  const x = i * 36 + ((i * 17) % 13)
  const h = 52 + ((i * 29) % 30)
  return { x, h, bras: i % 4 === 1 ? -1 : i % 5 === 3 ? 1 : 0 }
})

function Scene() {
  return (
    <div className="hero-scene" aria-hidden="true">
      <div className="hero-photo" />
      <svg className="hero-faisceaux" viewBox="0 0 1200 500" preserveAspectRatio="xMidYMin slice">
        <polygon points="250,0 290,0 520,500 80,500" />
        <polygon points="580,0 620,0 820,500 400,500" />
        <polygon points="910,0 950,0 1150,500 720,500" />
      </svg>
      <svg className="hero-foule" viewBox="0 0 1220 120" preserveAspectRatio="xMidYMax slice">
        {FOULE.map(({ x, h, bras }) => (
          <g key={x}>
            <circle cx={x + 18} cy={120 - h} r="11" />
            <rect x={x + 3} y={120 - h + 9} width="30" height={h} rx="14" />
            {bras !== 0 && (
              <rect x={x + (bras < 0 ? 2 : 28)} y={120 - h - 34} width="6" height="46" rx="3"
                transform={`rotate(${bras * 14} ${x + 18} ${120 - h})`} />
            )}
          </g>
        ))}
      </svg>
    </div>
  )
}

export default function Concerts() {
  const { data: concerts, erreur, demarrage, recharger } = useChargement(chargerConcerts)
  const [recherche, setRecherche] = useState('')
  const [filtre, setFiltre] = useState('tous')
  const [triPrix, setTriPrix] = useState(false)

  const visibles = useMemo(() => {
    const garde = FILTRES.find((f) => f.id === filtre).garde
    const texte = sansAccent(recherche.trim())
       const liste = (concerts ?? []).filter((c) => garde(c) && sansAccent(c.name).includes(texte))
    if (!triPrix) return liste
    // Du moins cher au plus cher ; les concerts complets (sans prix) à la fin.
    return liste.sort((a, b) => (a.aPartirDe ?? Number.MAX_VALUE) - (b.aPartirDe ?? Number.MAX_VALUE))
  }, [concerts, filtre, recherche, triPrix])

  // Prévision de l'IA, demandée après l'affichage pour ne pas ralentir la page.
  // null tant que l'IA n'a pas répondu.
  const [bientotComplets, setBientotComplets] = useState(null)
  const [previsionOuverte, setPrevisionOuverte] = useState(false)
  useEffect(() => {
    const aPrevoir = (concerts ?? []).filter((c) => c.libres > 0)
    if (!aPrevoir.length) return
    let actif = true
    api
      .bientotComplets(
        aPrevoir.map((c) => ({ id: c.id, nom: c.name, capacite: c.total, places_libres: c.libres, prix: c.aPartirDe })),
      )
      .then((ids) => actif && setBientotComplets(ids))
    return () => {
      actif = false
    }
  }, [concerts])

  const prevus = concerts?.filter((c) => c.libres > 0 && bientotComplets?.includes(c.id)) ?? []

  const totalLibres = concerts?.reduce((n, c) => n + c.libres, 0) ?? 0
  const prixMin = concerts
    ?.map((c) => c.aPartirDe)
    .filter((p) => p !== null)
    .reduce((a, b) => Math.min(a, b), Infinity)

  return (
    <>
      <section className="hero">
        <Scene />
        <div className="hero-contenu">
          <h1>Vos places de concert, en direct.</h1>
          <p className="hero-texte">
            Choisissez votre siège sur le plan de la salle et voyez les places partir en temps réel.
          </p>
          <form
            className="recherche"
            role="search"
            onSubmit={(e) => {
              e.preventDefault()
              document.getElementById('affiche')?.scrollIntoView({ behavior: 'smooth' })
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-4-4" />
            </svg>
            <input
              type="search"
              placeholder="Nom du concert"
              aria-label="Rechercher un concert"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
            />
            <button className="bouton">Rechercher</button>
          </form>
          {concerts && (
            <dl className="chiffres">
              <div>
                <dt>Concerts</dt>
                <dd>{concerts.length}</dd>
              </div>
              <div>
                <dt>Places libres</dt>
                <dd>{totalLibres}</dd>
              </div>
              {Number.isFinite(prixMin) && (
                <div>
                  <dt>Billets dès</dt>
                  <dd>{prix(prixMin)}</dd>
                </div>
              )}
            </dl>
          )}
        </div>
      </section>

      <section id="affiche" className="section">
        <div className="section-tete">
          <h2>À l'affiche</h2>
          <div className="filtres" role="group" aria-label="Filtrer les concerts">
            {FILTRES.map((f) => (
              <button key={f.id} className="puce" aria-pressed={filtre === f.id} onClick={() => setFiltre(f.id)}>
                {f.texte}
              </button>
            ))}
               <button className="puce" aria-pressed={triPrix} onClick={() => setTriPrix(!triPrix)}>
              Prix croissant
            </button>
          </div>
        </div>

        {demarrage && <p className="info attente-services">Connexion aux services en cours…</p>}
        {erreur && (
          <p className="alerte" role="alert">
            {erreur}{' '}
            <button className="lien" onClick={recharger}>
              Réessayer
            </button>
          </p>
        )}
        {!concerts && !erreur && !demarrage && <p className="info">Chargement des concerts…</p>}
        {concerts?.length === 0 && <p className="info">Aucun concert en vente pour le moment.</p>}
        {concerts?.length > 0 && visibles.length === 0 && (
          <p className="info">
            Aucun concert ne correspond.{' '}
            <button className="lien" onClick={() => { setRecherche(''); setFiltre('tous') }}>
              Voir tous les concerts
            </button>
          </p>
        )}

        {concerts?.length > 0 && (
          <div className="prevision">
            <button
              className="bouton petit"
              aria-expanded={previsionOuverte}
              aria-controls="prevision-ia"
              onClick={() => setPrevisionOuverte(!previsionOuverte)}
            >
              {previsionOuverte ? 'Masquer la prévision IA' : 'Voir la prévision IA'}
            </button>
            <div id="prevision-ia" className="panneau" hidden={!previsionOuverte}>
              <h3>Prévision de l'IA</h3>
              {bientotComplets === null ? (
                <p className="info">La prévision n'est pas disponible pour le moment.</p>
              ) : prevus.length === 0 ? (
                <p className="info">Aucun concert ne risque d'être complet dans les 7 prochains jours.</p>
              ) : (
                <>
                  <p>Ces concerts risquent d'être complets dans les 7 prochains jours :</p>
                  <ul>
                    {prevus.map((c) => (
                      <li key={c.id}>
                        <a href={`#/concert/${c.id}`}>{c.name}</a>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <p className="discret">
                Le modèle utilise les places libres, le prix et des données simulées : date du concert, ventes et
                promotions.
              </p>
            </div>
          </div>
        )}

        <ul className="grille">
          {visibles.map((c) => {
            const vendues = c.total ? Math.round(((c.total - c.libres) / c.total) * 100) : 0
            return (
              <li key={c.id}>
                <a className="carte" href={`#/concert/${c.id}`}>
                  <Affiche id={c.id} nom={c.name} titre="h3" />
                  <div className="carte-corps">
                    <p>
                      {c.libres === 0
                        ? 'Complet'
                        : `${c.libres} ${c.libres > 1 ? 'places libres' : 'place libre'} sur ${c.total}`}
                    </p>
                    {prevus.includes(c) && (
                      <p>
                        <span className="statut attente">Bientôt complet</span>
                      </p>
                    )}
                    <div className="jauge" aria-hidden="true">
                      <span style={{ width: `${vendues}%` }} />
                    </div>
                    <div className="carte-pied">
                      <span className="carte-prix">
                        {c.aPartirDe !== null ? (
                          <>
                            dès <strong>{prix(c.aPartirDe)}</strong>
                          </>
                        ) : (
                          'Plus de place'
                        )}
                      </span>
                      <span className="bouton petit">{c.libres ? 'Réserver' : 'Voir la salle'}</span>
                    </div>
                  </div>
                </a>
              </li>
            )
          })}
        </ul>
      </section>
    </>
  )
}
