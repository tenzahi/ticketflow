"""Petit service HTTP : dit si un concert risque d'être complet sous 7 jours.

POST /ia/previsions
  entrée : [{"id": 4, "nom": "Tunis Rap Live", "capacite": 30, "places_libres": 12, "prix": 35}]
  sortie : [{"id": 4, "bientot_complet": true}]
"""
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import joblib
import pandas as pd

DOSSIER = Path(__file__).parent
COLONNES = ["capacite", "places_libres", "ventes_moyennes", "jours_avant", "prix", "promotion"]
TAILLE_MAX = 100_000  # octets

# L'application n'enregistre ni la date du concert, ni le rythme des ventes, ni les promotions.
# Ces trois valeurs sont donc simulées, concert par concert, dans contexte_demo.json.
CONTEXTE = json.loads((DOSSIER / "contexte_demo.json").read_text(encoding="utf-8"))


def prevoir(modele, concerts):
    """Renvoie une prévision par concert. Sans contexte connu ou sans place libre : pas d'alerte."""
    resultats = [{"id": c["id"], "bientot_complet": False} for c in concerts]
    lignes, positions = [], []
    for i, c in enumerate(concerts):
        contexte = CONTEXTE.get(c["nom"])
        if contexte is None or c["places_libres"] <= 0:
            continue
        valeurs = {"capacite": c["capacite"], "places_libres": c["places_libres"], "prix": c["prix"], **contexte}
        lignes.append({nom: float(valeurs[nom]) for nom in COLONNES})
        positions.append(i)
    if lignes:
        for i, classe in zip(positions, modele.predict(pd.DataFrame(lignes, columns=COLONNES))):
            resultats[i]["bientot_complet"] = bool(classe == 1)
    return resultats


def creer_serveur(modele, hote="127.0.0.1", port=8090):
    class Gestionnaire(BaseHTTPRequestHandler):
        def envoyer(self, code, donnees):
            corps = json.dumps(donnees).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(corps)))
            self.end_headers()
            self.wfile.write(corps)

        def do_GET(self):
            if self.path == "/ia/sante":
                return self.envoyer(200, {"status": "UP"})
            self.envoyer(404, {"message": "Adresse inconnue"})

        def do_POST(self):
            if self.path != "/ia/previsions":
                return self.envoyer(404, {"message": "Adresse inconnue"})
            try:
                taille = int(self.headers.get("Content-Length", 0))
                if not 0 < taille <= TAILLE_MAX:
                    raise ValueError("taille")
                resultats = prevoir(modele, json.loads(self.rfile.read(taille)))
            except (ValueError, KeyError, TypeError, AttributeError):
                self.close_connection = True
                return self.envoyer(400, {"message": "Les concerts envoyés ne sont pas valides."})
            self.envoyer(200, resultats)

    return ThreadingHTTPServer((hote, port), Gestionnaire)


if __name__ == "__main__":
    serveur = creer_serveur(
        joblib.load(DOSSIER / "modele.joblib"),
        os.environ.get("IA_HOTE", "127.0.0.1"),
        int(os.environ.get("IA_PORT", "8090")),
    )
    print("Service IA prêt sur le port", serveur.server_port, flush=True)
    serveur.serve_forever()
