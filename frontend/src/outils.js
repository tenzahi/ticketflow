import { useCallback, useEffect, useRef, useState } from 'react'

export const STATUTS = {
  PAYE: { texte: 'Payé', ton: 'ok' },
  PAIEMENT_EN_ATTENTE: { texte: 'Paiement en attente', ton: 'attente' },
  REMBOURSEMENT_EN_ATTENTE: { texte: 'Remboursement en attente', ton: 'attente' },
  ANNULE: { texte: 'Annulé', ton: 'annule' },
}

const nombre = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
export const prix = (montant, devise = 'TND') => `${nombre.format(montant)} ${devise}`

/** Somme des billets payés ; les billets en attente ou annulés ne comptent pas. */
export const totalDepense = (billets) =>
  billets.filter((b) => b.statut === 'PAYE').reduce((total, b) => total + Number(b.montant), 0)

export const date = (iso) =>
  new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

/** « Saïd » devient « said », pour chercher sans tenir compte des accents ni des majuscules. */
export const sansAccent = (texte) =>
  texte.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('fr')

export const nomComplet = (s) => `${s.prenom} ${s.nom}`

/** Erreur passagère : back en train de démarrer ou service momentanément absent. */
export const passagere = (e) => Boolean(e?.injoignable)

/** « A10 » devient { rang: 'A', numero: 10 } pour dessiner la salle rang par rang. */
export function parRang(places) {
  const rangs = new Map()
  for (const place of places) {
    const m = /^(.*?)[\s-]*(\d+)$/.exec(place.label)
    const rang = m ? m[1] : place.label
    const numero = m ? Number(m[2]) : 0
    if (!rangs.has(rang)) rangs.set(rang, [])
    rangs.get(rang).push({ ...place, numero })
  }
  return [...rangs.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'fr', { numeric: true }))
    .map(([rang, liste]) => ({ rang, places: liste.sort((a, b) => a.numero - b.numero) }))
}

/** Navigation par #/adresse, sans dépendance. */
export function useRoute() {
  const lire = () => window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  const [route, setRoute] = useState(lire)
  useEffect(() => {
    const maj = () => {
      setRoute(lire())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', maj)
    return () => window.removeEventListener('hashchange', maj)
  }, [])
  return route
}

/**
 * Charge des données ; renvoie { data, erreur, demarrage, recharger }.
 * Si le back démarre encore (502, 503, 504, pas de réponse), on réessaie toutes les 3 s
 * et `demarrage` vaut true au lieu d'afficher une erreur.
 */
export function useChargement(fn, deps = []) {
  const [etat, setEtat] = useState({ data: null, erreur: null, demarrage: false })
  const minuteur = useRef()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const charger = useCallback(fn, deps)
  const recharger = useCallback(async () => {
    clearTimeout(minuteur.current)
    try {
      setEtat({ data: await charger(), erreur: null, demarrage: false })
    } catch (e) {
      if (passagere(e)) {
        setEtat((avant) => ({ ...avant, erreur: null, demarrage: true }))
        minuteur.current = setTimeout(() => recharger(), 3000)
      } else {
        setEtat((avant) => ({ ...avant, erreur: e.message, demarrage: false }))
      }
    }
  }, [charger])
  useEffect(() => {
    recharger()
    return () => clearTimeout(minuteur.current)
  }, [recharger])
  return { ...etat, recharger }
}

const CLE = 'ticketflow.spectateur'
export const memoire = {
  lire() {
    try {
      return Number(localStorage.getItem(CLE)) || null
    } catch {
      return null
    }
  },
  ecrire(id) {
    try {
      if (id) localStorage.setItem(CLE, id)
      else localStorage.removeItem(CLE)
    } catch {
      // stockage indisponible : le choix dure le temps de la page
    }
  },
}
