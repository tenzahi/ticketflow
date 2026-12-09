import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api.js'
import { useApp } from '../App.jsx'
import { nomComplet, parRang, passagere, prix } from '../outils.js'
import Affiche from '../components/Affiche.jsx'
import Identification from '../components/Identification.jsx'

export default function Concert({ id }) {
  const { moi, annoncer } = useApp()
  const [concert, setConcert] = useState(null)
  const [places, setPlaces] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [enDirect, setEnDirect] = useState(false)
  const [choixId, setChoixId] = useState(null)
  const [mesPlaces, setMesPlaces] = useState(new Set())
  const [achat, setAchat] = useState(false)
  const [resultat, setResultat] = useState(null)
  const achatRef = useRef(null) // place que je suis en train d'acheter : ne pas s'alerter soi-même

  const chargerPlaces = useCallback(async () => {
    try {
      setPlaces(await api.places(id))
      setErreur(null)
    } catch (e) {
      setErreur(e.status === 404 ? "Ce concert n'existe pas." : passagere(e) ? 'demarrage' : e.message)
    }
  }, [id])

  useEffect(() => {
    api
      .concerts()
      .then((liste) => setConcert(liste.find((c) => c.id === id) ?? null))
      .catch(() => {})
    chargerPlaces()
  }, [id, chargerPlaces])

  // Places en direct : gRPC WatchAvailability, relayé en SSE par le ticket-service.
  useEffect(() => {
    const flux = api.fluxPlaces(id)
    flux.onopen = () => setEnDirect(true)
    flux.onerror = () => setEnDirect(false)
    flux.addEventListener('seat', (e) => {
      const maj = JSON.parse(e.data)
      setPlaces((avant) => avant?.map((p) => (p.id === maj.id ? { ...p, status: maj.status } : p)) ?? avant)
    })
    return () => flux.close()
  }, [id])

  // Secours si le direct est coupé : on relit les places toutes les 5 s.
  useEffect(() => {
    if (enDirect) return
    const t = setInterval(chargerPlaces, 5000)
    return () => clearInterval(t)
  }, [enDirect, chargerPlaces])

  // Le nom du concert arrive après un démarrage lent : on le redemande.
  useEffect(() => {
    if (concert || !places) return
    api.concerts().then((liste) => setConcert(liste.find((c) => c.id === id) ?? null)).catch(() => {})
  }, [concert, places, id])

  const chargerMesPlaces = useCallback(async () => {
    if (!moi) return setMesPlaces(new Set())
    try {
      const billets = await api.billetsDe(moi.id)
      setMesPlaces(
        new Set(
          billets
            .filter((b) => b.eventId === id && b.statut !== 'ANNULE')
            .map((b) => b.seatId),
        ),
      )
    } catch {
      // simple repère visuel, sans conséquence si l'appel échoue
    }
  }, [moi, id])

  useEffect(() => {
    chargerMesPlaces()
  }, [chargerMesPlaces])

  const choix = places?.find((p) => p.id === choixId) ?? null

  // La place choisie vient d'être prise par quelqu'un d'autre.
  useEffect(() => {
    if (choix && choix.status !== 'AVAILABLE' && achatRef.current !== choix.id) {
      setChoixId(null)
      annoncer(`La place ${choix.label} vient d'être prise. Choisissez-en une autre.`, 'ko')
    }
  }, [choix, annoncer])

  const rangs = useMemo(() => parRang(places ?? []), [places])
  const libres = places?.filter((p) => p.status === 'AVAILABLE').length ?? 0
  const nom = concert?.name ?? 'Concert'

  async function acheter() {
    achatRef.current = choix.id
    setAchat(true)
    try {
      const billet = await api.acheter({ spectateurId: moi.id, eventId: id, seatId: choix.id })
      setResultat({ billet, place: choix })
    } catch (e) {
      annoncer(
        e.status === 409 ? `La place ${choix.label} vient d'être prise. Choisissez-en une autre.` : e.message,
        'ko',
      )
    } finally {
      setChoixId(null)
      setAchat(false)
      chargerPlaces()
      chargerMesPlaces()
    }
  }

  if (erreur && !places) {
    return erreur === 'demarrage' ? (
      <p className="info attente-services">Connexion aux services en cours…</p>
    ) : (
      <div className="vide">
        <p className="alerte" role="alert">
          {erreur}
        </p>
        <a className="bouton" href="#/">
          Voir les concerts
        </a>
      </div>
    )
  }

  return (
    <div className="page-concert">
      <a className="retour" href="#/">
        Tous les concerts
      </a>
      <Affiche id={id} nom={nom} titre="h1" className="bandeau" />

      <div className="concert">
        <section className="panneau salle" aria-label="Plan de la salle">
          <div className="salle-tete">
            <h2>Choisissez votre place</h2>
            <p className="info">
              {places ? `${libres} ${libres > 1 ? 'places libres' : 'place libre'} sur ${places.length}` : 'Chargement…'}
              {places && (
                <span className={`direct ${enDirect ? 'on' : ''}`}>
                  {enDirect ? 'En direct' : 'Mise à jour toutes les 5 s'}
                </span>
              )}
            </p>
          </div>

          <ul className="legende" aria-label="Légende">
            <li><span className="pastille libre" />Libre</li>
            <li><span className="pastille choisie" />Votre choix</li>
            <li><span className="pastille amoi" />À vous</li>
            <li><span className="pastille prise" />Prise</li>
          </ul>

          <div className="scene">Scène</div>

          <div className="rangs">
            {rangs.map(({ rang, places: liste }) => {
              const tarifs = new Set(liste.map((p) => p.price))
              return (
                <div className="rang" key={rang}>
                  <span className="rang-nom">{rang}</span>
                  <div className="rang-places">
                    {liste.map((p) => {
                      const prise = p.status !== 'AVAILABLE'
                      const aMoi = prise && mesPlaces.has(p.id)
                      const etat = aMoi ? 'à vous' : prise ? 'prise' : prix(p.price)
                      return (
                        <button
                          key={p.id}
                          className={`siege ${aMoi ? 'amoi' : prise ? 'prise' : ''}`}
                          aria-pressed={p.id === choixId}
                          aria-label={`Place ${p.label}, ${etat}`}
                          title={`${p.label}, ${etat}`}
                          disabled={prise || achat}
                          onClick={() => {
                            achatRef.current = null
                            setResultat(null)
                            setChoixId(p.id === choixId ? null : p.id)
                          }}
                        >
                          {p.numero || p.label}
                        </button>
                      )
                    })}
                  </div>
                  <span className="rang-prix">{tarifs.size === 1 ? prix(liste[0].price) : ''}</span>
                </div>
              )
            })}
          </div>
        </section>

        <aside className="panneau commande" aria-label="Votre billet">
          {resultat ? (
            <Resultat {...resultat} nom={nom} onContinuer={() => setResultat(null)} />
          ) : !choix ? (
            <div className="commande-vide">
              <h2>Votre billet</h2>
              <p>Cliquez sur une place libre du plan pour commencer.</p>
            </div>
          ) : (
            <>
              <h2>Votre billet</h2>
              <div className="recap">
                <span className="recap-place">{choix.label}</span>
                <span className="recap-prix">{prix(choix.price)}</span>
              </div>
              <dl className="details">
                <dt>Concert</dt>
                <dd>{nom}</dd>
                <dt>Spectateur</dt>
                <dd>{moi ? nomComplet(moi) : 'Identifiez-vous ci-dessous'}</dd>
              </dl>
              {moi ? (
                <>
                  <button className="bouton large" onClick={acheter} disabled={achat}>
                    {achat ? 'Paiement en cours…' : `Payer ${prix(choix.price)}`}
                  </button>
                  <p className="note">Paiement par la banque partenaire (simulée).</p>
                </>
              ) : (
                <Identification />
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  )
}

function Resultat({ billet, place, nom, onContinuer }) {
  const paye = billet.statut === 'PAYE'
  return (
    <div className="resultat" role="status">
      <div className={`billet-mini ${paye ? 'ok' : 'attente'}`}>
        <span className="billet-mini-nom">{nom}</span>
        <span className="billet-mini-place">Place {place.label}</span>
        <span className="billet-mini-statut">{paye ? 'Payé' : 'Paiement en attente'}</span>
      </div>
      <h2>{paye ? 'Billet acheté' : 'Place réservée'}</h2>
      <p>
        {paye
          ? `La banque a confirmé le paiement de ${prix(billet.montant, billet.devise)}.`
          : 'La banque ne répond pas. La place reste bloquée pour vous : relancez le paiement depuis « Mes billets ».'}
      </p>
      {billet.transactionId && <p className="transaction">Transaction {billet.transactionId}</p>}
      <div className="actions">
        <a className="bouton" href="#/billets">
          Voir mes billets
        </a>
        <button className="lien" onClick={onContinuer}>
          Acheter une autre place
        </button>
      </div>
    </div>
  )
}
