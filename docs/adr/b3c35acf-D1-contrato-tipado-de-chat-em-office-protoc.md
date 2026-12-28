# ADR: Contrato WebSocket de chat com união discriminada e echo autoritativo

## Contexto
O protocolo da sala `office` centraliza todas as mensagens cliente↔servidor em `OFFICE_MESSAGES` (`kangeikai/packages/shared/src/office-protocol.ts`) usando Valibot, com verificação automática nos testes de contrato (`office-protocol.spec.ts`) e de integração (`office-room.spec.ts`). O chat de texto opera em três escopos (`global`, `zone`, `dm`) sujeitos a rejeição server-side por presença `Busy`, validação de posição em `PrivateZone`, destinatário offline e rate limit, além de exigir consistência de ordem e natureza efêmera (sem persistência em banco ou state-sync do Colyseus).

## Decisão
1. Registrar exatamente duas novas entradas em `OFFICE_MESSAGES`:
   - `sendChatMessage` (`toServer`): `v.variant('scope', ...)` cobrindo `{ scope: 'global', text }`, `{ scope: 'zone', zoneId, text }` e `{ scope: 'dm', targetSessionId, text }`.
   - `chatMessageReceived` (`toClient`): `v.variant('scope', ...)` com `id`, `fromSessionId`, `fromDisplayName`, `text`, `timestamp` e o identificador do canal (`zoneId` para `zone`, `targetSessionId` para `dm`).
2. Adotar **echo autoritativo do servidor**: ao aprovar `sendChatMessage`, o `OfficeRoom` gera `id` e `timestamp` e envia `chatMessageReceived` aos destinatários elegíveis **e** ao remetente. O cliente renderiza mensagens somente ao receber `chatMessageReceived`.
3. Não adicionar campos de chat ao `OfficeRoomState` nem ao `AvatarSchema`.

## Consequências
- **Positivas**: ordem cronológica e `timestamp` idênticos em todos os clientes; impossibilidade de exibir mensagens fantasma que foram bloqueadas no servidor; `fromDisplayName` derivado exclusivamente do estado autenticado do servidor; em DM, a presença de `fromSessionId` e `targetSessionId` permite que remetente e destinatário roteiem a mensagem para a mesma conversa (`peerSessionId`).
- **Negativas**: pequena latência de um RTT entre apertar `Enter` e a mensagem aparecer no histórico local; exige que o cliente limpe o campo somente no disparo (ou mantenha UX fluida sem duplicidade).

## Alternativas
- **Pares de mensagens separados por escopo**: descartado por duplicar registro de handlers, listeners no `RoomConnection` e casos repetitivos de validação de texto.
- **Append otimista sem echo**: descartado porque descartes silenciosos do servidor (rate limit, mudança simultânea de `Busy` ou saída de `PrivateZone`) deixariam o remetente acreditando que a mensagem foi entregue.
- **Sincronizar mensagens no `OfficeRoomState`**: descartado porque o estado sincronizado é replicado para toda a sala (quebrando privacidade de DMs e `PrivateZone`, além de entregar histórico anterior a novos joins, violando RF-12).