---
name: firebase-and-cloudrun-api
description: Regras de integração com o Firestore compartilhado (databaseId nomeado), Firebase Auth multiplataforma e consumo resiliente da API Express no Cloud Run.
---

# Regra 04 — Firebase Compartilhado & Backend Cloud Run

## 1. Contrato Firestore Compartilhado (CRÍTICO)

O app Flutter compartilha o **mesmo banco de dados em produção** com o protótipo web. Qualquer desvio de coleção, tipo de campo ou `databaseId` quebra a sincronização entre Web e Mobile.

- **Projeto Firebase:** `manifest-camera-vlhpf`
- **Database ID Nomeado (OBRIGATÓRIO):** `ai-studio-compreinotopo-d38a7977-39d6-49f9-a2bb-429b57ab36c8`
- **Inicialização obrigatória em `core/di/register_module.dart`:**
  ```dart
  @lazySingleton
  FirebaseFirestore provideFirestore() {
    final db = FirebaseFirestore.instanceFor(
      app: Firebase.app(),
      databaseId: const String.fromEnvironment(
        'FIRESTORE_DATABASE_ID',
        defaultValue: 'ai-studio-compreinotopo-d38a7977-39d6-49f9-a2bb-429b57ab36c8',
      ),
    );
    db.settings = const Settings(persistenceEnabled: true);
    return db;
  }
  ```
- **Coleções exatas** (consulte `openspec/contracts/firestore-contract.json`):
  - `users/{userId}`
  - `users/{userId}/assets/{assetId}`
  - `users/{userId}/transactions/{transactionId}`
  - `users/{userId}/customProducts/{productId}`
  - `users/{userId}/priceAlerts/{alertId}`
- **Validação de Campos:** Respeite os mesmos limites das `firestore.rules` (tamanhos de string, enums exatos de `category`, `type`, `indexer`, `status`, e valores não-negativos) antes de enviar o write.
- **Lotes (Smart Import):** Ao gravar múltiplos documentos, divida automaticamente em batches de no máximo `400` operações por `WriteBatch` (margem de segurança abaixo do limite de 500 do Firestore).

## 2. Firebase Auth Multiplataforma

- **Web:** `FirebaseAuth.instance.signInWithPopup(GoogleAuthProvider())`.
- **Android / iOS:** `GoogleSignIn` -> `GoogleAuthProvider.credential(...)` -> `FirebaseAuth.instance.signInWithCredential(...)`.
- **Modo Visitante / Fallback:** Se o usuário optar por testar sem login (ou offline inicial), suporte estado local somente-leitura/demo com banner discreto para conectar conta Google e sincronizar na nuvem.

## 3. Consumo da API Express no Cloud Run (`Dio`)

Consulte `openspec/contracts/openapi.yaml` para todos os payloads e schemas de resposta.

- **Configuração de URL Base:** Injetada via `--dart-define=API_BASE_URL=https://<seu-cloud-run-url>` (default local de dev: `http://localhost:3000` na Web, `http://10.0.2.2:3000` no emulador Android).
- **Timeouts diferenciados:**
  - Rotas de mercado (`/api/health`, `/api/market/*`, `/api/ai/status`): `connectTimeout: 8s`, `receiveTimeout: 12s`.
  - Rotas de IA (`/api/ai/analyze-asset`, `/api/ai/market-briefing`, `/api/ai/analyze-import`): `connectTimeout: 10s`, `receiveTimeout: 25s` (alinhado ao budget de timeout + fallback do backend).
- **Cancelamento:** Toda tela que chama IA deve manter um `CancelToken` e cancelá-lo no `close()` do `Bloc` caso o usuário saia da tela.
- **Segurança:**
  - PROIBIDO embutir `GEMINI_API_KEY` ou qualquer segredo no código Flutter.
  - Em `Importador IA`, o app Flutter realiza o parsing inicial de `.csv`, `.xlsx` ou `.json` localmente em amostras/linhas estruturadas (mantendo o payload abaixo de 2MB) e envia para `POST /api/ai/analyze-import` exatamente no formato definido em `openapi.yaml`.
  - Caso o backend retorne `503` ou erro de rede na análise IA do importador, o app DEVE oferecer fallback heurístico local determinístico (mesmo comportamento do protótipo web) para nunca bloquear o usuário.
