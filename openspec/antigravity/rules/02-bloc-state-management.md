---
name: bloc-state-management
description: Padrões oficiais para flutter_bloc, separação entre Bloc e Cubit, modelagem de estados selados, streams do Firestore e cancelamento seguro.
---

# Regra 02 — Gerenciamento de Estado com BLoC / Cubit

## 1. Quando Usar `Bloc` vs `Cubit`

- **Use `Bloc` (Event -> State)** para:
  - Fluxos com múltiplos eventos concorrentes ou transformadores (`debounce`, `restartable`, `droppable` via `bloc_concurrency`).
  - Assinaturas em tempo real do Firestore (`PortfolioBloc`, `AuthBloc`, `MarketQuotesBloc`).
  - Operações assíncronas com cancelamento, retry ou múltiplos passos (`SmartImportBloc`, `AiAnalystBloc`).
- **Use `Cubit`** para:
  - Estado síncrono simples de UI e preferências (`ThemeCubit`, `PrivacyCubit`, `AssetFilterCubit`, `FireSimulatorCubit`).

## 2. Modelagem de Estados e Eventos

- Todos os eventos e estados devem ser imutáveis e estender `Equatable` (ou usar `@freezed`).
- Prefira **um único estado estruturado com enum de status** em telas ricas (para não perder dados já carregados durante refresh ou erro parcial):

```dart
enum LoadStatus { initial, loading, ready, refreshing, failure }

final class PortfolioState extends Equatable {
  const PortfolioState({
    this.status = LoadStatus.initial,
    this.assets = const [],
    this.summary,
    this.errorMessage,
    this.isLiveMarketConnected = false,
  });
  // copyWith + props...
}
```

- Use **estados selados (`sealed class`)** apenas em fluxos lineares estritos onde fases não compartilham payload (ex.: `SmartImportState`: `Idle`, `ReadingFile`, `AnalyzingWithAi`, `ReviewingProposal`, `ApplyingBatch`, `Completed`, `Error`).

## 3. Streams em Tempo Real do Firestore com `emit.forEach`

Sempre use `emit.forEach` dentro do handler do `Bloc` para cancelar automaticamente a assinatura ao fechar o `Bloc` ou receber novo evento com `restartable()`:

```dart
on<PortfolioSubscriptionRequested>(
  (event, emit) async {
    emit(state.copyWith(status: LoadStatus.loading));
    await emit.forEach<PortfolioSnapshot>(
      _watchPortfolio(event.userId),
      onData: (snapshot) => state.copyWith(
        status: LoadStatus.ready,
        assets: snapshot.assets,
        summary: _valuationService.compute(snapshot),
      ),
      onError: (error, _) => state.copyWith(
        status: LoadStatus.failure,
        errorMessage: mapErrorToUserMessage(error),
      ),
    );
  },
  transformer: restartable(),
);
```

## 4. Concorrência e Performance de UI

- **Busca de ativos (`/api/market/search`)**: obrigatório `debounce(Duration(milliseconds: 350))` + `restartable()`.
- **Botões de salvamento / importação em lote / IA**: obrigatório `droppable()` para impedir duplo clique / duplicidade.
- **Rebuilds seletivos na UI**:
  - Use `context.select((PortfolioBloc b) => b.state.summary)` ou `BlocSelector` em vez de `BlocBuilder` no topo de páginas grandes.
  - Use `BlocListener` (nunca `build`) para `SnackBar`, navegação `GoRouter`, fechamento de modais e feedback de erro.
- **Proibido:**
  - Chamar `BuildContext` dentro de `Bloc` ou `Cubit`.
  - Passar `TextEditingController` ou `ScrollController` para dentro de um `Bloc`.
  - Emitir estados após `isClosed` sem checagem (ou prefira `emit.forEach` / `emit.onEach`).
