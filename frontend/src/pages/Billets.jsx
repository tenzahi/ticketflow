import { useState } from 'react'
import { api } from '../api.js'
import { useApp } from '../App.jsx'
import { STATUTS, date, nomComplet, prix, totalDepense, useChargement } from '../outils.js'
import Affiche from '../components/Affiche.jsx'
import Identification from '../components/Identification.jsx'

async function charger(spectateurId) {
  if (!spectateurId) return []
  const billets = await api.billetsDe(spectateurId)
  // Le billet ne contient que des identifiants : on va chercher les noms.
  const noms = {}
  const places = {}
  try {
    for (const c of await api.concerts()) noms[c.id] = c.name
    await Promise.all(
      [...new Set(billets.map((b) => b.eventId))].map(async (id) => {
        for (const p of await api.places(id)) places[p.id] = p.label
      }),
    )
  } catch {
    // seat-service indisponible : on affiche les numéros à la place des noms
  }
  return billets
    .map((b) => ({ ...b, concert: noms[b.eventId] ?? `Concert n° ${b.eventId}`, place: places[b.seatId] ?? `n° ${b.seatId}` }))
    .sort((a, b) => b.id - a.id)
}

const ONGLETS = [
  { id: 'tous', texte: 'Tous', garde: () => true },
  { id: 'payes', texte: 'Payés', garde: (b) => b.statut === 'PAYE' },
  { id: 'attente', texte: 'En attente', garde: (b) => b.statut.endsWith('_EN_ATTENTE') },
  { id: 'annules', texte: 'Annulés', garde: (b) => b.statut === 'ANNULE' },
]

export default function Billets() {
  const { moi, annoncer } = useApp()
  const { data, erreur, demarrage, recharger } = useChargement(() => charger(moi?.id), [moi?.id])
  const [occupe, setOccupe] = useState(null)
  const [aConfirmer, setAConfirmer] = useState(null)
  const [onglet, setOnglet] = useState('tous')

  const mesBillets = moi ? data : []
  const affiches = mesBillets?.filter(ONGLETS.find((o) => o.id === onglet).garde)

  async function agir(billet, action) {
    setOccupe(billet.id)
    setAConfirmer(null)
    try {
      await action()
    } catch (e) {
      annoncer(e.message, 'ko')
    } finally {
      await recharger()
      setOccupe(null)
    }
  }

  const payer = (b) =>
    agir(b, async () => {
      const maj = await api.relancerPaiement(b.id)
      if (maj.statut === 'PAYE') annoncer(`Paiement confirmé pour la place ${b.place}.`)
      else annoncer('La banque ne répond toujours pas. Réessayez dans 30 secondes.', 'ko')
    })

  const annuler = (b) =>
    agir(b, async () => {
      const maj = await api.annuler(b.id) // null quand l'annulation est terminée (204)
      if (!maj) annoncer(`Billet annulé. La place ${b.place} est de nouveau libre.`)
      else annoncer("La banque ne répond pas. L'annulation n'est pas terminée : relancez-la plus tard.", 'ko')
    })

  return (
    <>
      <div className="page-tete">
        <h1>Mes billets</h1>
        {moi && <p className="info">Billets de {nomComplet(moi)}.</p>}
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
      {!moi && (
        <section className="panneau page-etroite-bloc">
          <h2>Identifiez-vous pour voir vos billets</h2>
          <Identification />
        </section>
      )}
      {moi && !data && !erreur && !demarrage && <p className="info">Chargement des billets…</p>}
      {moi && mesBillets && (
        <p className="info">
          Total dépensé : <strong>{prix(totalDepense(mesBillets))}</strong>
        </p>
      )}
      {moi && mesBillets?.length === 0 && (
        <div className="vide">
          <p>Aucun billet pour l'instant.</p>
          <a className="bouton" href="#/">
            Choisir un concert
          </a>
        </div>
      )}

      {mesBillets?.length > 0 && (
        <div className="filtres onglets" role="group" aria-label="Filtrer les billets">
          {ONGLETS.map((o) => (
            <button key={o.id} className="puce" aria-pressed={onglet === o.id} onClick={() => setOnglet(o.id)}>
              {o.texte} <span className="nombre-puce">{mesBillets.filter(o.garde).length}</span>
            </button>
          ))}
        </div>
      )}

      <ul className="billets">
        {affiches?.map((b) => {
          const statut = STATUTS[b.statut] ?? { texte: b.statut, ton: 'attente' }
          const occupeIci = occupe === b.id
          return (
            <li key={b.id} className={`billet ${statut.ton}`}>
              <Affiche id={b.eventId} nom={b.concert} titre={false} className="billet-affiche" />
              <div className="billet-corps">
                <h2>{b.concert}</h2>
                <p>
                  Place <strong>{b.place}</strong>, {prix(b.montant, b.devise)}
                </p>
                <p className="discret">
                  Billet n° {b.id}, acheté le {date(b.createdAt)}
                </p>
                {b.transactionId && <p className="transaction">Transaction {b.transactionId}</p>}
              </div>
              <div className="billet-souche">
                <span className={`statut ${statut.ton}`}>{statut.texte}</span>
                {occupeIci ? (
                  <span className="discret">En cours…</span>
                ) : aConfirmer === b.id ? (
                  <>
                    <button className="bouton danger" onClick={() => annuler(b)}>
                      Confirmer l'annulation
                    </button>
                    <button className="lien" onClick={() => setAConfirmer(null)}>
                      Garder le billet
                    </button>
                  </>
                ) : (
                  <>
                    {b.statut === 'PAIEMENT_EN_ATTENTE' && (
                      <button className="bouton" disabled={occupe !== null} onClick={() => payer(b)}>
                        Relancer le paiement
                      </button>
                    )}
                    {b.statut === 'REMBOURSEMENT_EN_ATTENTE' && (
                      <button className="bouton" disabled={occupe !== null} onClick={() => annuler(b)}>
                        Relancer le remboursement
                      </button>
                    )}
                    {(b.statut === 'PAYE' || b.statut === 'PAIEMENT_EN_ATTENTE') && (
                      <button className="lien" disabled={occupe !== null} onClick={() => setAConfirmer(b.id)}>
                        Annuler le billet
                      </button>
                    )}
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
