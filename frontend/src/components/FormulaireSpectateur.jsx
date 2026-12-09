import { useState } from 'react'

const VIDE = { prenom: '', nom: '', email: '' }

export default function FormulaireSpectateur({
  initial = VIDE,
  bouton,
  onEnvoyer,
  onFermer,
  messageDoublon = 'Cet email est déjà utilisé par un autre spectateur.',
  viderApres = true,
}) {
  const [valeurs, setValeurs] = useState({ prenom: initial.prenom, nom: initial.nom, email: initial.email })
  const [erreur, setErreur] = useState(null)
  const [envoi, setEnvoi] = useState(false)

  const champ = (cle, texte, type = 'text', auto) => (
    <label className="champ">
      <span>{texte}</span>
      <input
        type={type}
        required
        autoComplete={auto}
        value={valeurs[cle]}
        onChange={(e) => setValeurs({ ...valeurs, [cle]: e.target.value })}
      />
    </label>
  )

  async function envoyer(e) {
    e.preventDefault()
    setEnvoi(true)
    setErreur(null)
    try {
      await onEnvoyer({
        prenom: valeurs.prenom.trim(),
        nom: valeurs.nom.trim(),
        email: valeurs.email.trim(),
      })
      if (viderApres) setValeurs(VIDE)
    } catch (ex) {
      setErreur(ex.status === 409 && /email/i.test(ex.message) ? messageDoublon : ex.message)
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <form className="formulaire" onSubmit={envoyer}>
      {champ('prenom', 'Prénom', 'text', 'given-name')}
      {champ('nom', 'Nom', 'text', 'family-name')}
      {champ('email', 'Email', 'email', 'email')}
      {erreur && (
        <p className="erreur" role="alert">
          {erreur}
        </p>
      )}
      <div className="actions">
        <button className="bouton" disabled={envoi}>
          {envoi ? 'Enregistrement…' : bouton}
        </button>
        {onFermer && (
          <button type="button" className="lien" onClick={onFermer}>
            Fermer
          </button>
        )}
      </div>
    </form>
  )
}
