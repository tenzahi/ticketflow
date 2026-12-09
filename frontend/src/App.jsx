import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { api } from './api.js'
import { memoire, passagere, useRoute } from './outils.js'
import Concerts from './pages/Concerts.jsx'
import Concert from './pages/Concert.jsx'
import Billets from './pages/Billets.jsx'
import Compte from './pages/Compte.jsx'
import Spectateurs from './pages/Spectateurs.jsx'
import TousLesBillets from './pages/TousLesBillets.jsx'
import EtatServices from './components/EtatServices.jsx'
import Logo from './components/Logo.jsx'

const Contexte = createContext(null)
export const useApp = () => useContext(Contexte)

const initiales = (s) => `${s.prenom[0] ?? ''}${s.nom[0] ?? ''}`.toUpperCase()

export default function App() {
  const [page = 'concerts', sousPage] = useRoute()
  const [moi, setMoi] = useState(null)
  const [message, setMessage] = useState(null)
  const minuteur = useRef()
  const relance = useRef()

  const connecter = useCallback((spectateur) => {
    setMoi(spectateur)
    memoire.ecrire(spectateur.id)
  }, [])

  const deconnecter = useCallback(() => {
    setMoi(null)
    memoire.ecrire(null)
  }, [])

  // Au chargement : on retrouve le spectateur identifié la dernière fois sur ce navigateur.
  useEffect(() => {
    const id = memoire.lire()
    if (!id) return
    const retrouver = async () => {
      try {
        setMoi(await api.spectateur(id))
      } catch (e) {
        if (passagere(e)) relance.current = setTimeout(retrouver, 3000)
        else memoire.ecrire(null) // compte supprimé entre-temps
      }
    }
    retrouver()
    return () => clearTimeout(relance.current)
  }, [])

  const annoncer = useCallback((texte, ton = 'ok') => {
    clearTimeout(minuteur.current)
    setMessage({ texte, ton })
    minuteur.current = setTimeout(() => setMessage(null), 6000)
  }, [])

  const admin = page === 'admin'
  const lien = (cible, texte, actif) => (
    <a href={`#/${cible}`} aria-current={actif ? 'page' : undefined}>
      {texte}
    </a>
  )

  let contenu
  if (admin) contenu = sousPage === 'billets' ? <TousLesBillets /> : <Spectateurs />
  else if (page === 'concert' && sousPage) contenu = <Concert key={sousPage} id={Number(sousPage)} />
  else if (page === 'billets') contenu = <Billets />
  else if (page === 'compte') contenu = <Compte />
  else contenu = <Concerts />

  return (
    <Contexte.Provider value={{ moi, connecter, deconnecter, annoncer }}>
      <header className={`entete ${admin ? 'entete-admin' : ''}`}>
        <a className="marque" href={admin ? '#/admin' : '#/'}>
          <Logo />
          TicketFlow
          {admin && <span className="badge-admin">Admin</span>}
        </a>
        {admin ? (
          <>
            <nav aria-label="Navigation de l'espace admin">
              {lien('admin', 'Spectateurs', sousPage !== 'billets')}
              {lien('admin/billets', 'Billets', sousPage === 'billets')}
            </nav>
            <a className="bouton-discret" href="#/">
              Retour au site
            </a>
          </>
        ) : (
          <>
            <nav aria-label="Navigation principale">
              {lien('', 'Concerts', page === 'concerts' || page === 'concert')}
              {lien('billets', 'Mes billets', page === 'billets')}
            </nav>
            {moi ? (
              <a className="utilisateur" href="#/compte" aria-current={page === 'compte' ? 'page' : undefined}>
                <span className="avatar" aria-hidden="true">
                  {initiales(moi)}
                </span>
                <span>
                  {moi.prenom}
                  <span className="sr-only"> : mon compte</span>
                </span>
              </a>
            ) : (
              <a className="bouton petit" href="#/compte">
                Se connecter
              </a>
            )}
          </>
        )}
      </header>

      <main>{contenu}</main>

      <footer className="pied">
        <EtatServices />
        {!admin && (
          <a className="lien-admin" href="#/admin">
            Espace admin
          </a>
        )}
      </footer>

      <div aria-live="polite" className="annonces">
        {message && <p className={`annonce ${message.ton}`}>{message.texte}</p>}
      </div>
    </Contexte.Provider>
  )
}
