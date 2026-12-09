import { useEffect, useState } from 'react'
import { api } from '../api.js'

const SERVICES = [
  ['ticket', 'Billets'],
  ['seat', 'Places'],
  ['bank', 'Banque'],
]

export default function EtatServices() {
  const [etats, setEtats] = useState({})

  useEffect(() => {
    let actif = true
    const verifier = async () => {
      const reponses = await Promise.all(SERVICES.map(([cle]) => api.sante(cle)))
      if (actif) setEtats(Object.fromEntries(SERVICES.map(([cle], i) => [cle, reponses[i]])))
    }
    verifier()
    const t = setInterval(verifier, 10000)
    return () => {
      actif = false
      clearInterval(t)
    }
  }, [])

  return (
    <div className="services">
      <span>État des services</span>
      <ul>
        {SERVICES.map(([cle, nom]) => {
          const etat = etats[cle]
          const texte = etat === undefined ? 'vérification' : etat ? 'en ligne' : 'hors ligne'
          return (
            <li key={cle} className={etat === undefined ? '' : etat ? 'on' : 'off'}>
              {nom} : {texte}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
