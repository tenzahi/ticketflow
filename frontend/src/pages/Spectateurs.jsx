import { useState } from 'react'
import { api } from '../api.js'
import { useApp } from '../App.jsx'
import { nomComplet, sansAccent, useChargement } from '../outils.js'
import FormulaireSpectateur from '../components/FormulaireSpectateur.jsx'

/** Espace admin : gestion des spectateurs (CRUD du ticket-service). */
export default function Spectateurs() {
  const { moi, deconnecter, annoncer } = useApp()
  const { data: spectateurs, erreur, demarrage, recharger } = useChargement(api.spectateurs)
  const [edite, setEdite] = useState(null)
  const [aSupprimer, setASupprimer] = useState(null)
  const [recherche, setRecherche] = useState('')

  const texte = sansAccent(recherche.trim())
  const visibles = (spectateurs ?? []).filter((s) =>
    sansAccent(`${s.prenom} ${s.nom} ${s.prenom} ${s.email}`).includes(texte),
  )

  async function enregistrer(valeurs) {
    if (edite) {
      await api.modifierSpectateur(edite.id, valeurs)
      annoncer(`${nomComplet(valeurs)} a été modifié.`)
      setEdite(null)
    } else {
      await api.creerSpectateur(valeurs)
      annoncer(`${nomComplet(valeurs)} a été ajouté.`)
    }
    await recharger()
  }

  async function supprimer(s) {
    setASupprimer(null)
    try {
      await api.supprimerSpectateur(s.id)
      if (moi?.id === s.id) deconnecter()
      if (edite?.id === s.id) setEdite(null)
      annoncer(`${nomComplet(s)} a été supprimé.`)
    } catch (e) {
      annoncer(e.message, 'ko')
    }
    await recharger()
  }

  return (
    <>
      <div className="page-tete">
        <h1>Spectateurs</h1>
        <p className="info">
          {spectateurs ? `${spectateurs.length} ${spectateurs.length > 1 ? 'comptes' : 'compte'}.` : ''} Un spectateur
          qui a un billet payé ou en attente ne peut pas être supprimé : annulez d'abord le billet.
        </p>
      </div>
      {demarrage && <p className="info attente-services">Connexion aux services en cours…</p>}
      {erreur && (
        <p className="alerte" role="alert">
          {erreur}
        </p>
      )}
      <div className="deux-colonnes">
        <section className="panneau">
          <h2>Liste</h2>
          {spectateurs?.length === 0 && <p className="info">Aucun spectateur. Ajoutez le premier avec le formulaire.</p>}
          {spectateurs?.length > 0 && (
            <label className="champ">
              <span>Rechercher un spectateur</span>
              <input
                type="search"
                placeholder="Nom ou email"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
              />
            </label>
          )}
          {spectateurs?.length > 0 && visibles.length === 0 && (
            <p className="info">
              Aucun spectateur ne correspond.{' '}
              <button className="lien" onClick={() => setRecherche('')}>
                Voir tous les spectateurs
              </button>
            </p>
          )}
          <ul className="liste">
            {visibles.map((s) => (
              <li key={s.id}>
                <div>
                  <strong>{nomComplet(s)}</strong>
                  <span className="discret">
                    {s.email}, n° {s.id}
                  </span>
                </div>
                <div className="actions">
                  {aSupprimer === s.id ? (
                    <>
                      <button className="lien rouge" onClick={() => supprimer(s)}>
                        Confirmer la suppression
                      </button>
                      <button className="lien" onClick={() => setASupprimer(null)}>
                        Garder
                      </button>
                    </>
                  ) : (
                    <>
                      <button className="lien" onClick={() => setEdite(s)}>
                        Modifier
                      </button>
                      <button className="lien rouge" onClick={() => setASupprimer(s.id)}>
                        Supprimer
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section className="panneau">
          <h2>{edite ? `Modifier ${nomComplet(edite)}` : 'Ajouter un spectateur'}</h2>
          <FormulaireSpectateur
            key={edite?.id ?? 'nouveau'}
            initial={edite ?? undefined}
            bouton={edite ? 'Enregistrer' : 'Ajouter'}
            onEnvoyer={enregistrer}
            onFermer={edite ? () => setEdite(null) : undefined}
          />
        </section>
      </div>
    </>
  )
}
