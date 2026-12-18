# Capability: Autenticação Google e Sincronização Cloud Firestore

## Purpose
Garante persistência a custo zero (Firebase Spark) com suporte offline-first e sincronização 1:1 entre o protótipo Web e o app Flutter (Android, iOS e Web) usando o mesmo projeto Firebase e banco Firestore nomeado.

## Requirements

### Requirement: Modo Visitante Local e Upgrade Transparente para Nuvem
The system MUST work immediately without forcing login (storing data locally) and MUST allow the user to sign in with Google (`firebase_auth`) at any moment.

#### Scenario: Primeiro login com migração atômica
- GIVEN a user has local portfolio data and signs in with Google for the first time
- WHEN no document exists at `/users/{uid}` in the named Firestore database
- THEN the app MUST atomically migrate profile preferences, `assets`, `transactions`, `customProducts`, and `priceAlerts` in a batched write (`WriteBatch`)
- AND stamp every document with `ownerId: uid`, `createdAt`, and `updatedAt`.

#### Scenario: Login em novo dispositivo (Web <-> Flutter)
- GIVEN a user signs in with a Google account that already has `/users/{uid}` populated
- WHEN the auth state resolves
- THEN the app MUST hydrate profile, `assets`, `transactions`, `customProducts`, and `priceAlerts` using bounded reads (`where('ownerId', isEqualTo: uid)` + `limit`)
- AND recalculate portfolio weights deterministically.

### Requirement: Banco Firestore Nomeado Compartilhado
The Flutter client MUST initialize `FirebaseFirestore.instanceFor(app: Firebase.app(), databaseId: '<firestoreDatabaseId>')` using the exact `databaseId` defined in `openspec/contracts/firestore-contract.json` rather than `(default)`.

#### Scenario: Isolamento de segurança por usuário
- GIVEN Firestore security rules require `request.auth.uid == userId` and `resource.data.ownerId == request.auth.uid`
- WHEN any CRUD operation executes
- THEN every document write MUST include `ownerId == currentUser.uid`, sanitized string lengths, and valid enum values matching `openspec/contracts/firestore-contract.json`.

### Requirement: Controle de Cota e Fallback de Erros
The system MUST prefer bounded reads and batched writes to stay comfortably inside Firebase Spark free-tier limits and MUST surface human-readable PT-BR error feedback if authentication or sync fails.

#### Scenario: Cancelamento de login ou erro de permissão
- GIVEN the user cancels Google Sign-In or encounters a Firestore permission error
- WHEN the exception is caught in the Data layer
- THEN the Domain/BLoC layer MUST emit a recoverable failure state without crashing or erasing local portfolio data.
