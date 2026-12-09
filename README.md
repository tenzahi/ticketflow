# TicketFlow

Plateforme de billetterie d'événements en architecture microservices (mini-projet SOA et Services Web, 2026).

## Description
Des spectateurs achètent des billets de concerts en ligne. Une place ne doit
être vendue qu'une seule fois. Chaque achat est payé via une passerelle SOAP
d'une banque partenaire (simulée).

## Architecture

```
Client web / mobile
        │ HTTP / JSON
        ▼
  api-gateway :8080  ── /api/v1/** ──►  ticket-service :8081 (REST)
                                           │            │
                                     gRPC  │            │  SOAP
                                           ▼            ▼
                         seat-service :9090 (gRPC)   bank-service :8083 (SOAP)
                                   │                         │
                                seat_db                   bank_db
                                                (ticket-service → ticket_db)
```

| Service | Style | Rôle | Ports | Base |
|---|---|---|---|---|
| api-gateway | Spring Cloud Gateway | Point d'entrée unique, routage `/api/v1`, santé des services | 8080 | – |
| ticket-service | REST `/api/v1` + OpenAPI | Spectateurs, billets, orchestration de l'achat | 8081 | `ticket_db` |
| seat-service | gRPC (unaire + streaming) | Événements, places, blocage (`HoldSeat`), disponibilité en direct (`WatchAvailability`) | 8082 (HTTP/actuator), 9090 (gRPC) | `seat_db` |
| bank-service | SOAP contract-first (XSD → WSDL) | `AuthorizePayment`, `RefundPayment`, transactions idempotentes persistees | 8083 | `bank_db` |

## Contrats d'API
- **REST / OpenAPI** : [`docs/openapi-spectateurs.yaml`](docs/openapi-spectateurs.yaml) ; Swagger UI du ticket-service : `http://localhost:8081/swagger-ui.html` (JSON : `/v3/api-docs`).
- **gRPC** : [`seat-service/src/main/proto/seat.proto`](seat-service/src/main/proto/seat.proto) (voir aussi [`seat-service/README.md`](seat-service/README.md)).
- **SOAP** : [`bank-service/src/main/resources/xsd/bank.xsd`](bank-service/src/main/resources/xsd/bank.xsd) ; WSDL généré : `http://localhost:8083/ws/bank.wsdl` (direct) ou `http://localhost:8080/ws/bank.wsdl` (gateway).

## Configuration
La configuration Compose est externalisée par variables d'environnement (voir [`.env.example`](.env.example)). Le gateway et le ticket-service utilisent des URLs différentes pour seat-service selon le protocole : `SEAT_SERVICE_URL` en HTTP pour la santé, `SEAT_GRPC_TARGET` en gRPC pour les réservations.

| Variable | Utilisée par | Valeur par défaut en local |
|---|---|---|
| `TICKET_DB_URL` / `_USER` / `_PASSWORD` | ticket-service | `jdbc:postgresql://localhost:5433/ticket_db`, `ticketflow` / `ticketflow` |
| `SEAT_DB_URL` / `_USER` / `_PASSWORD` | seat-service | `jdbc:postgresql://localhost:5433/seat_db`, `ticketflow` / `ticketflow` |
| `BANK_DB_URL` / `_USER` / `_PASSWORD` | bank-service | `jdbc:postgresql://localhost:5433/bank_db`, `ticketflow` / `ticketflow` |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` | PostgreSQL en Compose | `ticketflow` / `ticketflow` |
| `TICKET_SERVICE_URL`, `SEAT_SERVICE_URL`, `BANK_SERVICE_URL` | api-gateway | `http://localhost:8081`, `http://localhost:8082`, `http://localhost:8083` |
| `SEAT_GRPC_TARGET` | ticket-service | `static://localhost:9090` |
| `TICKET_CURRENCY` | ticket-service | `TND` |

Routes du gateway (`api-gateway/src/main/resources/application.properties`) :
- `/api/v1/**` → ticket-service
- `/ws/**` → bank-service (SOAP)
- `/health/ticket`, `/health/seat`, `/health/bank` → `/actuator/health` de chaque service

## Lancer le projet en local
Prérequis : Docker Desktop (Java 17+ seulement pour lancer un service hors Docker).

```bash
# Optional: copy .env.example to .env and customize Compose settings.
docker compose up --build -d
```

Attendre environ une minute (plusieurs au premier lancement), puis ouvrir le site :
**http://localhost:3000**. Côté spectateur : concerts, plan de salle en direct,
achat, « Mes billets », « Mon compte » (identification par email). Le lien
« Espace admin » en bas de page gère les spectateurs et liste tous les billets.
Des concerts de démo sont ajoutés automatiquement (`docker/seed-demo.sql`).

Test de bout en bout du back : `node scripts/test-back.mjs` (`--panne` pour simuler
une panne de la banque). Détails du front : [`frontend/README.md`](frontend/README.md).

Les URLs de `.env.example` sont destinées au réseau Docker Compose. En lançant
les services directement sur l'hôte, les valeurs locales par défaut ci-dessus
utilisent `localhost`.

Le gateway est disponible sur `http://localhost:8080`. Il route les appels REST
`/api/v1/**` vers ticket-service, les appels SOAP `/ws/**` vers bank-service, et
les routes `/health/{ticket,seat,bank}` vers les endpoints Actuator. Le client
ticket-service contacte seat-service directement en gRPC sur le port `9090` ;
gRPC n'est pas relayé par le gateway HTTP.

Exemple d'achat de billet via le gateway :

```powershell
$purchase = Invoke-RestMethod -Method Post `
  -Uri http://localhost:8080/api/v1/billets `
  -ContentType 'application/json' `
  -Body '{"spectateurId":1,"eventId":1,"seatId":1}'
$purchase
```

Le billet est créé avec le prix retourné par seat-service. Un paiement réussi
renvoie `201` avec le statut `PAYE`; si la banque est indisponible, la réponse
est `202` avec `PAIEMENT_EN_ATTENTE` et la place reste bloquee. Relancer le
paiement :

```powershell
Invoke-RestMethod -Method Put -Uri "http://localhost:8080/api/v1/billets/$($purchase.id)"
```

Annuler un billet rembourse d'abord un paiement autorise, puis libere la place.
Un remboursement encore indisponible renvoie `202` avec
`REMBOURSEMENT_EN_ATTENTE`; repeter DELETE relance la reconciliation :

```powershell
Invoke-WebRequest -Method Delete -Uri "http://localhost:8080/api/v1/billets/$($purchase.id)"
```

Les appels directs de blocage restent disponibles via
`POST /api/v1/events/{eventId}/seats/{seatId}/hold`; ils ne creent pas de billet.

Pour lancer un seul service en local (avec PostgreSQL sur le port `5433`) :

```powershell
docker compose up -d postgres
Set-Location .\ticket-service
.\mvnw.cmd spring-boot:run
```

Test rapide : `curl http://localhost:8080/api/v1/spectateurs`, puis
`curl http://localhost:8080/health/seat`.

## Documentation
- Plan des sprints et user stories : [`docs/TicketFlow_Sprints_UserStories.docx`](docs/TicketFlow_Sprints_UserStories.docx)
- Suivi de l'intégration du seat-service : [`seat-service/TODO.md`](seat-service/TODO.md)
- Détails du seat-service, des appels gRPC et du seed de démonstration : [`seat-service/README.md`](seat-service/README.md)
- Contrat REST (spectateurs, billets et paiement) : [`docs/openapi-spectateurs.yaml`](docs/openapi-spectateurs.yaml)

## Équipe
- Tenzahi
- Rim
- Ghoufrane
- jassem
