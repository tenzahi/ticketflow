# Bonus IA : « Bientôt complet »

Le modèle prédit si un concert risque d'être complet dans les 7 jours. Le service `service.py`
l'expose, et la page des concerts affiche « Bientôt complet » (TICK-12).
Le bouton « Voir la prévision IA » liste ces concerts et rappelle que des données sont simulées.

## Lancer sans Docker

```bash
cd ia
pip install -r requirements.txt
python entrainer_modele.py        # crée modele.joblib
python -m unittest test_service   # tests
python service.py                 # http://localhost:8090
```

Avec Docker, `docker compose up --build -d` à la racine lance aussi ce service.

## Limites

- Le modèle est entraîné sur des données simulées.
- L'application n'enregistre ni la date du concert, ni les ventes moyennes, ni les promotions :
  ces valeurs sont simulées dans `contexte_demo.json`. Un concert absent de ce fichier n'a jamais d'étiquette.
- Le modèle a appris sur des salles de 30 à 300 places : le « Demo concert » (6 places) est hors de ce cadre.
- Si le service IA est arrêté, le site fonctionne normalement, sans étiquette.
