import { api } from '../api.js'
import { useApp } from '../App.jsx'
import { nomComplet } from '../outils.js'
import FormulaireSpectateur from '../components/FormulaireSpectateur.jsx'
import Identification from '../components/Identification.jsx'

export default function Compte() {
  const { moi, connecter, deconnecter, annoncer } = useApp()

  if (!moi) {
    return (
      <div className="page-etroite">
        <div className="page-tete">
          <h1>Mon compte</h1>
          <p className="info">Identifiez-vous pour acheter des billets et les retrouver ensuite.</p>
        </div>
        <section className="panneau">
          <Identification apres={() => { window.location.hash = '#/' }} />
        </section>
      </div>
    )
  }

  return (
    <div className="page-etroite">
      <div className="page-tete">
        <h1>Mon compte</h1>
        <p className="info">Connecté en tant que {nomComplet(moi)}.</p>
      </div>
      <div className="compte">
        <section className="panneau">
          <h2>Mes informations</h2>
          <FormulaireSpectateur
            key={`${moi.id}-${moi.email}-${moi.nom}-${moi.prenom}`}
            initial={moi}
            bouton="Enregistrer"
            viderApres={false}
            onEnvoyer={async (valeurs) => {
              connecter(await api.modifierSpectateur(moi.id, valeurs))
              annoncer('Vos informations sont enregistrées.')
            }}
          />
        </section>
        <section className="panneau compte-actions">
          <h2>Raccourcis</h2>
          <a className="bouton" href="#/billets">
            Voir mes billets
          </a>
          <a className="lien" href="#/">
            Choisir un concert
          </a>
          <button
            className="lien rouge"
            onClick={() => {
              deconnecter()
              annoncer('Vous êtes déconnecté.')
              window.location.hash = '#/'
            }}
          >
            Se déconnecter
          </button>
        </section>
      </div>
    </div>
  )
}
