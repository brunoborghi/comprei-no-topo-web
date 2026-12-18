# Tasks Checklist: <nome-curto-da-mudanca>

## 1. Domain Layer (Dart Puro)
- [ ] Atualizar/criar Entidades imutáveis (`domain/entities/`)
- [ ] Atualizar interfaces de Repositório (`domain/repositories/`)
- [ ] Implementar/atualizar UseCases (`domain/usecases/`)
- [ ] Criar testes unitários de Domain cobrindo todos os cenários do Delta Spec

## 2. Data Layer (Firestore / Cloud Run API / Local)
- [ ] Atualizar DTOs / Mappers conforme `openspec/contracts/`
- [ ] Atualizar Remote/Local DataSources e implementação do Repository
- [ ] Validar aderência às regras Firestore (`ownerId`, limites e tipos)

## 3. Presentation Layer (BLoC/Cubit + UI Responsiva)
- [ ] Atualizar Events, States e BLoC/Cubit (`presentation/bloc/`)
- [ ] Escrever testes com `bloc_test` + `mocktail`
- [ ] Implementar/atualizar UI responsiva (Mobile `<768`, Tablet `768-1199`, Desktop `>=1200`) usando Design Tokens

## 4. Verification & Archive
- [ ] `flutter analyze` com 0 erros/warnings
- [ ] `flutter test` passando 100%
- [ ] Mesclar delta em `openspec/specs/<capability>/spec.md` e arquivar esta pasta de mudança
