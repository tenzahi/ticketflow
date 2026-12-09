# Front TicketFlow

Site web (React + Vite) branché sur l'api-gateway.

## Lancer tout le projet

À la racine du dépôt :

```bash
docker compose up --build -d
```

Puis ouvrir http://localhost:3000. Le premier lancement est long (téléchargement des dépendances).

Si aucun concert ne s'affiche, la base PostgreSQL a été créée avant `docker/init.sql`.
La recréer **efface toutes les données TicketFlow locales** :

```bash
docker compose down -v
docker compose up --build -d
```

## Reconstruire un seul service

Après `docker compose up -d --build ticket-service` (ou un autre service seul),
redémarrez aussi le gateway, qui garde quelques minutes l'ancienne adresse du service :

```bash
docker compose restart api-gateway
```

## Tester le back

```bash
node scripts/test-back.mjs           # tests de bout en bout
node scripts/test-back.mjs --panne   # + panne de la banque
```

## Développer le front

```bash
cd frontend
npm install
npm run dev      # http://localhost:3000, /api relayé vers http://localhost:8080
```

Sans Docker, `npm run mock` lance un **faux back** en mémoire sur le port 8080.
