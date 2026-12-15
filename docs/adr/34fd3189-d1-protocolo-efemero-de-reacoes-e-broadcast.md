# ADR: Protocolo efêmero de reações via broadcast Colyseus

## Contexto
O Kangeikai centraliza todas as mensagens da sala em `OFFICE_MESSAGES` (`packages/shared/src/office-protocol.ts`), validadas com Valibot na entrada do servidor (`OfficeRoom.onClientMessage`) e na entrada do cliente (`listenToOfficeMessage`). Reações com emoji devem ser exibidas em tempo real para todos os participantes da sala (inclusive observadores em `busy`), bloqueadas para remetentes em `busy`, protegidas por cooldown e estritamente efêmeras em memória (`RNF-03`).

## Decisão
1. Definir o schema Valibot `emojiCodepointSchema` em `packages/shared` aceitando apenas identificadores hexadecimais canônicos de emoji (`^[0-9a-f]{2,6}(?:-[0-9a-f]{2,6})*$`, máximo de 64 caracteres), evitando strings livres arbitrárias na rede.
2. Adicionar à tabela `OFFICE_MESSAGES`:
   - `sendReaction` (`direction: 'toServer'`, `{ emoji: emojiCodepointSchema }`);
   - `reactionReceived` (`direction: 'toClient'`, `{ sessionId: nonEmptyString, emoji: emojiCodepointSchema }`).
3. Expor helper tipado `broadcastToRoom` em `packages/shared/src/office-protocol.ts` (análogo a `sendToServer`/`sendToClient`).
4. No `OfficeRoom`, registrar `this.onClientMessage('sendReaction', ...)`: ignorar silenciosamente se o remetente não existir em `this.state.players`, estiver com `presence === 'busy'` ou violar o cooldown server-side; caso contrário, chamar `broadcastToRoom(this, 'reactionReceived', { sessionId: client.sessionId, emoji: payload.emoji }, { except: client })`.
5. No cliente, o remetente exibe sua reação imediatamente de forma otimista (mesmo padrão de feedback imediato usado em `sendHello`/`sendAttention`) após passar pelas guardas locais.

## Consequências
- **Positivas**: zero tráfego de patch de estado contínuo, zero timers de limpeza de reação no servidor, quem entra depois não recebe reações antigas, e participantes em `busy` continuam recebendo o broadcast normalmente.
- **Negativas**: participantes que se conectam durante a janela de 3 segundos de uma reação não a veem; em desconexão silenciosa, a exibição otimista do remetente não é revertida (risco baixo por ser puramente visual e efêmera).

## Alternativas
- **Campo `@type('string') reaction` em `AvatarSchema`**: descartado por exigir gerenciamento de expiração no servidor, gerar patches de limpeza no estado da sala e complicar re-disparos do mesmo emoji consecutivo (que exigiriam contador/nonce extra para disparar `onChange`).
- **Reutilizar a mensagem `interaction`**: descartado porque `interaction` é ponto-a-ponto (`targetSessionId`) e bloqueia entrega quando o destinatário está em `busy`, oposto ao requisito de broadcast para toda a sala.
- **Esperar eco do servidor para exibir no remetente**: descartado por introduzir latência de RTT em uma interação que precisa parecer instantânea.
