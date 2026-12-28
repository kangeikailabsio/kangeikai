# ADR: Limites de conteúdo de chat e proteção anti-flood em janela fixa

## Contexto
O PRD deixa para o refinamento técnico a definição exata do limite de caracteres por mensagem (sugestão: 1.000) e do mecanismo de rate limit/cooldown no servidor (RNF-04), além de exigir texto puro sem interpretação de HTML (RF-07, RNF-02). O repositório já dispõe de duas primitivas em memória com relógio injetável: `ReactionCooldown` (`kangeikai/packages/shared/src/reactions.ts`, cooldown fixo entre eventos) e `RateLimiter` (`kangeikai/apps/server/src/http/rate-limiter.ts`, contador de janela fixa por chave).

## Decisão
1. Definir `CHAT_MAX_MESSAGE_LENGTH = 1000` em `kangeikai/packages/shared/src/chat.ts` e compor `chatTextSchema` em Valibot com normalização de `\r\n` para `\n`, `v.maxLength(1000)` e validação de conteúdo não-vazio após `trim()`.
2. Proibir `{@html}` nos componentes de chat, usando exclusivamente interpolação textual nativa do Svelte (`{message.text}`) com `white-space: pre-wrap` e `overflow-wrap: anywhere`.
3. Adotar `RateLimiter` em janela fixa no `OfficeRoom` configurado em **5 mensagens por janela de 5.000ms por `sessionId`** (`CHAT_RATE_LIMIT_MAX = 5`, `CHAT_RATE_LIMIT_WINDOW_MS = 5000`), acrescentando `delete(key)` e `clear()` para limpeza no `onLeave` e `onDispose`. Mensagens excedentes são descartadas silenciosamente sem desconectar o usuário.

## Consequências
- **Positivas**: permite rajadas curtas naturais de conversa (ex.: 3 mensagens seguidas) enquanto contém flood contínuo; reutiliza o `RateLimiter` já testado no servidor; limite de 1.000 caracteres comporta recados e links longos mantendo payloads pequenos.
- **Negativas**: janela fixa não suaviza rajadas exatamente na virada de janela (sliding window ou token bucket seria mais suave, porém com estado/código adicional); o descarte silencioso pode confundir um usuário que dispare muitas mensagens em sequência (pode receber feedback discreto em evolução futura, se desejado).

## Alternativas
- **Cooldown rígido (`ReactionCooldown`, ex.: 500ms–1s)**: descartado por punir ritmo legítimo de chat em texto onde usuários enviam duas frases curtas em menos de meio segundo.
- **Token bucket / sliding window log**: descartado para evitar introduzir uma terceira primitiva de rate limiting quando `RateLimiter` já atende RNF-04 com simplicidade.