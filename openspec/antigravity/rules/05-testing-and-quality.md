---
name: testing-and-quality-gates
description: Pirâmide de testes obrigatória, cobertura de regras financeiras, bloc_test, verificação de contratos e gates de qualidade antes de concluir qualquer tarefa.
---

# Regra 05 — Testes e Gates de Qualidade

## 1. Pirâmide de Testes Obrigatória

Toda nova feature ou delta OpenSpec aplicado no Flutter deve incluir testes nas 3 camadas:

1. **Testes Unitários de Domínio (`test/features/<feature>/domain/`) — Prioridade Máxima:**
   - 100% das fórmulas financeiras devem ter casos determinísticos com tolerância de centavos (`closeTo(expected, 0.01)`):
     - Preço médio ponderado e lucro/prejuízo em BRL e USD.
     - Curvas customizadas (CDI, %CDI, IPCA+, Selic, Prefixado) em dias úteis (252).
     - Diagrama do Cerrado (0 a 15 pontos).
     - Regras de IR Brasil (isenção de vendas em ações até R$ 20.000/mês, 15% swing trade, 20% FIIs/day trade, compensação de prejuízo).
     - Motor de deduplicação do Importador (`new`, `duplicate`, `conflict`).
2. **Testes de BLoC (`test/features/<feature>/presentation/bloc/`) — `bloc_test` + `mocktail`:**
   - Testar estado inicial, caminho feliz, erro (`Err(Failure)`), estados de loading/refreshing e cancelamento/debounce.
   - Mockar exclusivamente interfaces de `domain/repositories/` ou `domain/usecases/`.
3. **Testes de Serialização de Contratos (`test/features/<feature>/data/`) — Paridade Web/Flutter:**
   - Testar `Model.fromFirestore` / `Model.toFirestore` e `Model.fromJson` contra payloads reais extraídos de `openspec/contracts/firestore-contract.json` e `openspec/contracts/openapi.yaml`.
   - Garantir tolerância a campos opcionais ausentes (documentos antigos criados no protótipo web).
4. **Testes de Widget (`test/features/<feature>/presentation/widgets/`):**
   - Validar modo privacidade (`PrivacyMaskText` mascarando valores).
   - Validar ausência de `RenderFlex overflow` em viewports simulados de `360x800` (Mobile), `834x1194` (Tablet) e `1440x900` (Desktop).

## 2. Gates de Qualidade Antes de Concluir Qualquer Tarefa

Nenhuma onda ou mudança OpenSpec é considerada concluída até que todos os comandos abaixo passem com 0 erros:

```bash
flutter analyze
flutter test
```

E para entregas de onda (Onda 0, 1, 2, 3), validar compilação multiplataforma:
```bash
flutter build web --release
flutter build apk --debug   # quando Android SDK estiver disponível no ambiente
```

## 3. Critério de Aceite OpenSpec

- Cada `#### Scenario:` (Given/When/Then) do arquivo `openspec/specs/<capability>/spec.md` (ou do delta em `openspec/changes/<id>/specs/`) deve estar coberto por pelo menos um teste automatizado ou checklist verificável no PR.
- Se um requisito da spec conflitar com uma limitação real de plataforma mobile/web, documente a decisão e abra uma proposta de atualização em `openspec/changes/` para manter Repo A e Repo B sempre alinhados.
