# ADR: Renderização de reações sobre o avatar no Phaser 4

## Contexto
Em `OfficeScene`, cada avatar possui um sprite (`32×64`) e um `AvatarNameLabel` ancorado em `y - 40` (`LABEL_DEPTH = 10_000`) que alterna entre a pílula com nome e o balão de fala (`speaking`). O Phaser roda com `pixelArt: true`, e o cliente já usa `loadImageElement` + registro dinâmico de textura em `applyRemoteCharacterAppearance`. As reações devem aparecer sobre a cabeça do avatar, substituir imediatamente reações anteriores (`RF-10`) e respeitar `prefers-reduced-motion`.

## Decisão
1. Criar `AvatarReaction` em `apps/client/src/lib/game/entities/avatar-reaction.ts` como container Phaser independente, ancorado acima do `AvatarNameLabel` (`y - 72`, `depth = 10_001`), atualizado a cada frame junto ao avatar local (`this.avatar.x/y`) e aos avatares remotos (`entry.renderX/renderY`).
2. Carregar `/emojis/<codepoint>.svg` via `HTMLImageElement` assíncrono, desenhar em canvas offscreen de tamanho fixo (48×48px) e registrar uma única vez no `scene.textures.addCanvas('emoji-' + codepoint, canvas)`, reutilizando a textura em disparos subsequentes sem acionar `Phaser.Loader` em runtime. Antes de aplicar a textura após o `await`, validar que o avatar/reação ainda corresponde ao disparo mais recente (evitando race condition em cliques rápidos ou desconexão do avatar).
3. Ao receber uma nova reação no mesmo avatar, cancelar imediatamente timer e tweens em curso, atualizar a textura e reiniciar o timer de expiração (`3000 ms`).
4. Extrair função pura `reactionMotionMode({ reducedMotion })` (no padrão de `attentionEffect` em `attention-effect.ts`): no modo padrão aplica pop-in curto + leve flutuação vertical e fade-out; sob `prefers-reduced-motion: reduce`, aplica apenas fade-in/fade-out de opacidade sem deslocamento vertical nem bounce.

## Consequências
- **Positivas**: o nome do participante e o balão de fala permanecem visíveis durante a reação; sem conflitos no `Phaser.Loader`; renderização nítida e tamanho uniforme entre emojis; comportamento acessível testável unitariamente.
- **Negativas**: o primeiro carregamento de um emoji específico na sessão tem um atraso mínimo de decodificação local do SVG (mitigável com pré-aquecimento opcional dos 5 favoritos na entrada da sala).

## Alternativas
- **Overlay DOM absoluto projetado sobre o canvas**: descartado porque exige recalcular projeção de câmera/zoom para todos os avatares a cada frame no DOM, com risco de jitter em relação ao canvas durante movimento e zoom.
- **Substituir o `AvatarNameLabel` durante a reação**: descartado porque ocultaria o nome e o indicador de quem está falando simultaneamente.
- **Usar `scene.load.svg()` em runtime**: descartado por acoplar carregamento concorrente à fila global do loader do Phaser fora de `preload()`.
