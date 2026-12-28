# ADR: Identidade de salas efêmeras e semântica de reconexão no cliente

## Contexto
O `OfficeRoom` mantém `RECONNECTION_GRACE_PERIOD_SECONDS = 15`: em desconexões abruptas, o cliente reconecta automaticamente pelo SDK do Colyseus reaproveitando o mesmo `sessionId` sem destruir o `OfficeScene`. Durante o grace period, porém, `OfficeRoom.onLeave` remove o avatar de `state.players` e o reinsere ao reconectar. Além disso, `AvatarSchema.userId` é estritamente server-only (não sincronizado) e `Place` atualmente expõe apenas `{ label, group }`, sem `zoneId`.

## Decisão
1. Estender `Place` em `kangeikai/apps/client/src/lib/people/place.ts` com `zoneId?: number` (`undefined` em `Open floor`), preservando `samePlace` comparando também `zoneId`.
2. Chavear salas em memória por `'global'`, `'zone:<zoneId>'` e `'dm:<peerSessionId>'`, mantendo um registro local de metadados de cada DM aberta (`peerSessionId`, `peerDisplayName`) desacoplado do `rosterState` para que a conversa continue visível e legível quando o destinatário desconectar (RF-10).
3. Ao sair de uma `PrivateZone`, remover a sala da lista exibida e limpar `activeRoomId` se apontava para ela, mas manter `messagesByRoom.get('zone:<zoneId>')` em memória até o fim da sessão (RF-03).
4. Em reconexão automática bem-sucedida dentro de 15s (`connecting` → `connected` no mesmo `RoomConnection`), preservar o estado em memória do chat (bloqueando o envio apenas enquanto `connectionState !== 'connected'`). Em reload completo da página, `ROOM_JOIN_FAILED_EVENT` ou novo `handleEntryConfirm`, chamar `chatState.reset()` (RF-12).
5. Limitar cada sala a no máximo 200 mensagens em RAM (FIFO) como proteção de memória em sessões prolongadas.

## Consequências
- **Positivas**: oscilações breves de rede não apagam o chat da sessão; se o destinatário de uma DM oscilar e voltar dentro dos 15s, o mesmo `sessionId` reativa o envio automaticamente; mantém `userId` privado no servidor; histórico de `PrivateZone` sobrevive a saídas e retornos na sessão.
- **Negativas**: mensagens enviadas por terceiros durante os segundos em que o usuário esteve desconectado não são recuperadas (consistente com chat volátil sem buffer no servidor); se o destinatário de uma DM recarregar a página (novo `sessionId`), a conversa antiga fica offline e uma nova DM abrirá com o novo `sessionId`.

## Alternativas
- **Limpar histórico no `onDrop`**: descartado por degradar a experiência em quedas rápidas onde o próprio Colyseus preserva a sessão.
- **Expor `userId` ou hash estável da conta no `AvatarSchema`**: descartado por alterar o contrato sincronizado e enfraquecer a decisão explícita de não expor identificadores de conta no cliente.