# TicketFlow Integration TODO

## Current status

- The seat-service implementation for US-06 (`HoldSeat`) and US-07 (`WatchAvailability`) is integrated; this branch adds the ticket-service gRPC client and Compose deployment.
- The service README and gRPC contract are available in [README.md](README.md) and [seat.proto](src/main/proto/seat.proto).
- The seat-service unit and context tests are configured to run with H2; Docker Compose provides PostgreSQL and demo data for local integration testing.

## Team follow-ups

- [x] **Choose one PostgreSQL Compose configuration.** PostgreSQL 16, `ticketflow` credentials by default, and `docker/init.sql` are used consistently; values can be overridden through `.env`.
- [x] **Add Dockerfiles and Compose services.** Dockerfiles and container definitions now cover the gateway and all three services; Compose uses service DNS names and waits for PostgreSQL.
- [x] **Integrate ticket-service with gRPC.** ticket-service generates the client from a copy of the contract in [seat.proto](../ticket-service/src/main/proto/seat.proto); keep it aligned with the canonical [seat-service contract](src/main/proto/seat.proto). Calls use a three-second deadline, map gRPC failures to HTTP errors, and expose a REST hold endpoint through the gateway.
- [x] **Define current hold behavior.** An existing hold returns HTTP `409`; the gRPC contract provides release for ticket cancellation. Holds have no expiry and remain reserved while payment is pending.
- [x] **Implement ticket purchase and payment.** ticket-service creates tickets from the seat-service price, authorizes payment through SOAP, retries pending payments, and refunds before releasing a paid seat on cancellation. Bank transaction IDs are persisted for idempotent retries.
- [x] **Prepare event and seat data.** `docker/init.sql` seeds a demo concert and six seats on first initialization of the PostgreSQL data volume.
- [ ] **Run integration verification.** Run the full Compose stack and verify REST, SOAP, health, gRPC hold and availability streaming, and concurrent PostgreSQL-backed holds in an environment with Docker available.
- [ ] **Review and merge** `feature/finish-integration` after build and runtime verification.
