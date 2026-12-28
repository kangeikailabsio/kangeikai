# ADR: Roteamento autoritativo de chat por presença e PrivateZone no OfficeRoom

## Contexto
No Kangeikai, a posição validada do avatar (`avatar.x`, `avatar.y`) e sua presença (`available` | `busy`) são mantidas pelo `OfficeRoom`. O `updateState` do cliente é throttled em ~50ms via `PendingUpdateStateSender` — padrão que já exigiu `flushPendingState()` antes de solicitar tokens LiveKit de salas privadas (issue #134). O PRD exige garantia server-side de que usuários `Busy` não enviem nem recebam mensagens em nenhum canal e que mensagens de ambiente privado fiquem restritas a participantes disponíveis na mesma `PrivateZone` (RF-09, RF-11).

## Decisão
1. Em `OfficeRoom`, todo `sendChatMessage` falha fechado e em silêncio se o remetente não existir em `this.state.players` ou estiver `busy`.
2. Para `scope: 'global'`, o servidor itera pelos clientes conectados e chama `sendToClient` apenas para sessões cujo avatar exista e tenha `presence !== 'busy'`.
3. Para `scope: 'zone'`, o servidor calcula `privateZoneAt(privateZones, sender.x, sender.y)` (mesma geometria de `isPositionInZone`), exige correspondência exata com `payload.zoneId`, e entrega apenas a clientes `available` cujo `privateZoneAt` retorne o mesmo `id`.
4. Para `scope: 'dm'`, o servidor rejeita auto-envio (`targetSessionId === client.sessionId`), destinatário ausente ou `target.presence === 'busy'`, entregando apenas ao remetente e ao destinatário.
5. No cliente (`RoomConnection`), envios com `scope: 'zone'` chamam `this.flushPendingState()` imediatamente antes de `sendToServer`, garantindo que a coordenada mais recente já chegue ao servidor antes da mensagem.

## Consequências
- **Positivas**: isolamento forte de privacidade por `PrivateZone` e por estado `Busy`, imune a manipulação de cliente; consistência com o modelo de autorização já usado por `/livekit-token` e `interaction`; zero salas Colyseus adicionais.
- **Negativas**: iteração linear sobre `this.clients` a cada mensagem `global` ou `zone` (custo desprezível para o porte de escritório virtual em uma sala `OfficeRoom`).

## Alternativas
- **Salas Colyseus separadas por zona e por DM**: descartado pelo overhead de múltiplas conexões WebSocket, reconexão descoordenada e duplicação de presença.
- **Broadcast indiscriminado com filtro no cliente**: descartado por violar RF-11 e vazar mensagens privadas ou de zonas fechadas no tráfego de rede.