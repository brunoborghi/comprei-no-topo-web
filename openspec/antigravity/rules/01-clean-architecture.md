---
name: clean-architecture-boundaries
description: Regras estritas de Clean Architecture Feature-First, isolamento da camada domain, uso de UseCases e tratamento tipado de erros no Flutter.
---

# Regra 01 — Clean Architecture (Feature-First)

## 1. Direção Única de Dependências

A dependência SEMPRE aponta para dentro (`presentation -> domain <- data`):

- **`domain/` (Coração Puro):**
  - PROIBIDO importar `package:flutter/*`, `package:cloud_firestore/*`, `package:firebase_auth/*`, `package:dio/*`, `package:shared_preferences/*` ou qualquer pacote de infraestrutura/UI.
  - PERMITIDO apenas Dart SDK (`dart:math`, `dart:async`, etc.), `equatable` (ou `freezed_annotation`) e outros módulos `domain/` ou `core/error`.
- **`data/` (Infraestrutura e Adaptação):**
  - Importa `domain/` para implementar repositórios e converter DTOs (`Model.toEntity()` / `Model.fromEntity()`).
  - Nunca expõe `DocumentSnapshot`, `QuerySnapshot` ou `Response` (Dio) fora da camada `data/`.
  - Converte todas as exceções externas (`FirebaseException`, `DioException`, `FormatException`) em subclasses tipadas de `Failure`.
- **`presentation/` (UI e BLoC):**
  - Importa `domain/` (entities, usecases) e `core/theme`, `core/widgets`.
  - PROIBIDO importar `data/` diretamente (exceto via DI em `core/di/`).
  - PROIBIDO realizar cálculos financeiros (preço médio, rentabilidade, DARF, score Cerrado, projeção CDI/IPCA, deduplicação de importação) dentro de `Widget` ou `State`. Todo cálculo vive em `domain/services/` com testes unitários puros.

## 2. Tratamento de Erros Tipado (`Result<T, Failure>`)

Use um `sealed class Result<T>` em `core/error/result.dart` (sem depender de `dartz` pesado):

```dart
sealed class Result<T> {
  const Result();
}

final class Success<T> extends Result<T> {
  const Success(this.data);
  final T data;
}

final class Err<T> extends Result<T> {
  const Err(this.failure);
  final Failure failure;
}
```

Hierarquia mínima de `Failure` (`core/error/failure.dart`):
- `NetworkFailure` (sem conexão, timeout)
- `ServerFailure` (HTTP 4xx/5xx do Cloud Run, incluindo `statusCode` e mensagem amigável)
- `AiQuotaOrTimeoutFailure` (fallback esgotado ou timeout de IA > 25s)
- `AuthFailure` (sessão expirada, login cancelado)
- `FirestoreFailure` (permissão negada, erro de escrita)
- `ValidationFailure` (campos inválidos antes do envio)
- `ImportParseFailure` (CSV/XLSX/JSON malformado)

## 3. Granularidade de UseCases e Serviços de Domínio

- Crie um `UseCase` quando houver orquestração de negócio (ex.: `ApplySmartImportUseCase`, `UpsertAssetWithCurveUseCase`, `ComputeTaxSummaryUseCase`).
- Para streams simples de leitura em tempo real (ex.: `watchAssets(userId)`), o `Bloc` pode consumir diretamente o `UseCase` de stream ou `Repository` via interface do domínio, sem criar wrappers redundantes vazios.
- Serviços de cálculo puro (sem I/O) devem ser funções/classes stateless em `domain/services/`:
  - `PortfolioValuationService` (patrimônio, custo, lucro/prejuízo, variação diária, alocação)
  - `CustomCurveEngine` (CDI, %CDI, IPCA+, Selic, Prefixado em dias úteis 252)
  - `CerradoScoringService` (15 critérios de qualidade e nota 0–15)
  - `TaxCalculatorService` (isenção ações R$ 20k, alíquotas 15%/20% FII/Swing/DayTrade, compensação de prejuízo)
  - `FireProjectionService` (juros compostos reais e idade/prazo de independência)
  - `ImportDeduplicationService` (classificação `new` / `duplicate` / `conflict` por chave natural)

## 4. Injeção de Dependência (`get_it` + `injectable`)

- Registre `FirebaseFirestore` (com `databaseId` nomeado), `FirebaseAuth` e `Dio` como `@preResolve` ou `@lazySingleton` em `core/di/register_module.dart`.
- Registre repositórios via `@LazySingleton(as: PortfolioRepository)`.
- Registre `Bloc` e `Cubit` de escopo de tela como `@injectable` (factory) e globais (`AuthBloc`, `ThemeCubit`, `PrivacyCubit`) como `@lazySingleton`.
