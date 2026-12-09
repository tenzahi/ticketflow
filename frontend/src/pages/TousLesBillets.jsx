import { useState } from 'react'
import { api } from '../api.js'
import { STATUTS, date, nomComplet, prix, useChargement } from '../outils.js'

/** Espace admin : tous les billets vendus, avec quelques chiffres. */
async function charger() {
  const [billets, spectateurs, concerts] = await Promise.all([api.billets(), api.spectateurs(), api.concerts()])
  const qui = Object.fromEntries(spectateurs.map((s) => [s.id, nomComplet(s)]))
  const quoi = Object.fromEntries(concerts.map((c) => [c.id, c.name]))
  const places = {}
  let libres = 0
  let total = 0
  await Promise.all(
    concerts.map(async (c) => {
      for (const p of await api.places(c.id)) {
        places[p.id] = p.label
        total++
        if (p.status === 'AVAILABLE') libres++
      }
    }),
  )
  return {
    libres,
    total,
    billets: billets
      .map((b) => ({
        ...b,
        spectateur: qui[b.spectateurId] ?? `n° ${b.spectateurId}`,
        concert: quoi[b.eventId] ?? `n° ${b.eventId}`,
        place: places[b.seatId] ?? `n° ${b.seatId}`,
      }))
      .sort((a, b) => b.id - a.id),
  }
}

const ONGLETS = [
  { id: 'tous', texte: 'Tous', garde: () => true },
  { id: 'payes', texte: 'Payés', garde: (b) => b.statut === 'PAYE' },
  { id: 'attente', texte: 'En attente', garde: (b) => b.statut.endsWith('_EN_ATTENTE') },
  { id: 'annules', texte: 'Annulés', garde: (b) => b.statut === 'ANNULE' },
]

export default function TousLesBillets() {
  const { data, erreur, demarrage, recharger } = useChargement(charger)
  const [onglet, setOnglet] = useState('tous')

  const billets = data?.billets ?? []
  const payes = billets.filter((b) => b.statut === 'PAYE')
  const recettes = payes.reduce((n, b) => n + Number(b.montant), 0)
  const enAttente = billets.filter((b) => b.statut.endsWith('_EN_ATTENTE')).length
  const visibles = billets.filter(ONGLETS.find((o) => o.id === onglet).garde)

  return (
    <>
      <div className="page-tete page-tete-ligne">
        <div>
          <h1>Billets</h1>
          <p className="info">Tous les billets, tous spectateurs confondus.</p>
        </div>
        <button className="bouton-discret" onClick={recharger}>
          Actualiser
        </button>
      </div>

      {demarrage && <p className="info attente-services">Connexion aux services en cours…</p>}
      {erreur && (
        <p className="alerte" role="alert">
          {erreur}
        </p>
      )}

      {data && (
        <dl className="tuiles">
          <div>
            <dt>Billets payés</dt>
            <dd>{payes.length}</dd>
          </div>
          <div>
            <dt>Recettes</dt>
            <dd>{prix(recettes)}</dd>
          </div>
          <div>
            <dt>En attente</dt>
            <dd className={enAttente ? 'alerte-chiffre' : ''}>{enAttente}</dd>
          </div>
          <div>
            <dt>Places libres</dt>
            <dd>
              {data.libres} <span className="discret">sur {data.total}</span>
            </dd>
          </div>
        </dl>
      )}

      {billets.length > 0 && (
        <div className="filtres onglets" role="group" aria-label="Filtrer les billets">
          {ONGLETS.map((o) => (
            <button key={o.id} className="puce" aria-pressed={onglet === o.id} onClick={() => setOnglet(o.id)}>
              {o.texte} <span className="nombre-puce">{billets.filter(o.garde).length}</span>
            </button>
          ))}
        </div>
      )}
      {data && billets.length === 0 && <p className="info">Aucun billet vendu pour l'instant.</p>}

      {visibles.length > 0 && (
        <div className="tableau-cadre">
          <table className="tableau">
            <thead>
              <tr>
                <th scope="col">N°</th>
                <th scope="col">Spectateur</th>
                <th scope="col">Concert</th>
                <th scope="col">Place</th>
                <th scope="col" className="nombre">Montant</th>
                <th scope="col">Statut</th>
                <th scope="col">Acheté le</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((b) => {
                const statut = STATUTS[b.statut] ?? { texte: b.statut, ton: 'attente' }
                return (
                  <tr key={b.id}>
                    <td>{b.id}</td>
                    <td>{b.spectateur}</td>
                    <td>{b.concert}</td>
                    <td>{b.place}</td>
                    <td className="nombre">{prix(b.montant, b.devise)}</td>
                    <td>
                      <span className={`statut ${statut.ton}`}>{statut.texte}</span>
                    </td>
                    <td className="discret-cellule">{date(b.createdAt)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
