import { useState } from 'react'
import { api } from '../api.js'
import { useApp } from '../App.jsx'
import FormulaireSpectateur from './FormulaireSpectateur.jsx'

/** Identification d'un spectateur par son email, ou création de son compte. */
export default function Identification({ apres }) {
  const { connecter, annoncer } = useApp()
  const [mode, setMode] = useState('connexion')
  const [email, setEmail] = useState('')
  const [erreur, setErreur] = useState(null)
  const [inconnu, setInconnu] = useState(false)
  const [envoi, setEnvoi] = useState(false)

  const terminer = (spectateur, texte) => {
    connecter(spectateur)
    annoncer(texte)
    apres?.(spectateur)
  }

  async function seConnecter(e) {
    e.preventDefault()
    setEnvoi(true)
    setErreur(null)
    setInconnu(false)
    try {
      const spectateur = await api.spectateurParEmail(email.trim())
      if (spectateur) terminer(spectateur, `Bonjour ${spectateur.prenom} !`)
      else {
        setInconnu(true)
        setErreur('Aucun compte avec cet email.')
      }
    } catch (ex) {
      setErreur(ex.message)
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <div className="identification">
      <div className="bascule" role="group" aria-label="Choisir">
        <button type="button" aria-pressed={mode === 'connexion'} onClick={() => setMode('connexion')}>
          J'ai un compte
        </button>
        <button type="button" aria-pressed={mode === 'creation'} onClick={() => setMode('creation')}>
          Créer un compte
        </button>
      </div>

      {mode === 'connexion' ? (
        <form className="formulaire" onSubmit={seConnecter}>
          <label className="champ">
            <span>Email</span>
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {erreur && (
            <p className="erreur" role="alert">
              {erreur}{' '}
              {inconnu && (
                <button type="button" className="lien" onClick={() => setMode('creation')}>
                  Créer un compte
                </button>
              )}
            </p>
          )}
          <button className="bouton" disabled={envoi}>
            {envoi ? 'Recherche…' : 'Continuer'}
          </button>
        </form>
      ) : (
        <FormulaireSpectateur
          key={email}
          initial={{ prenom: '', nom: '', email }}
          bouton="Créer mon compte"
          messageDoublon="Un compte existe déjà avec cet email : choisissez « J'ai un compte »."
          onEnvoyer={async (valeurs) => {
            const cree = await api.creerSpectateur(valeurs)
            terminer(cree, `Bienvenue ${cree.prenom} ! Votre compte est créé.`)
          }}
        />
      )}
      <p className="note">Démo sans mot de passe : votre email suffit pour vous identifier.</p>
    </div>
  )
}
