# ADR: Integração das reações na barra inferior e popup de catálogo

## Contexto
A barra `.media-controls` em `apps/client/src/routes/room/+page.svelte` já contém até 6 controles (Microphone, Camera, Speaker, Share screen, Busy, People) e o teste `e2e/tests/media-bar.spec.ts` impõe que ela permaneça em uma única linha (`height < 64px`) tanto em `1280px` quanto em `900px`. Além disso, `apps/client/DESIGN.md` define tokens de superfície (`--ink-1` a `--ink-3`), cantos retos, `--shadow-block`, ícones pixelados 12×12 e `<dialog>` nativo com `showModal()` para modais.

## Decisão
1. Adicionar um botão compacto `React` (ou `Reactions` com ícone pixelado `reaction` em `pixel-icon.svelte`) na `.media-controls`, com `aria-expanded`, desabilitado quando `localPresence === 'busy'` (`title="Turn off Busy to send reactions"`).
2. Renderizar a bandeja de emojis (5 botões favoritos com badge numérico `1`–`5` + botão `+`) como popover flutuante ancorado acima do botão (`bottom: calc(100% + var(--space-4))`, superfície `--ink-1`, `--shadow-block`), seguindo o mesmo padrão de posicionamento, clique fora, `Escape` e auto-fechamento em `busy` de `device-split-button.svelte`.
3. Renderizar o popup do botão `+` como `<dialog>` nativo (`showModal()`), seguindo a convenção de `attention-modal.svelte` e `DESIGN.md`: trap de Tab nativo, fechamento por `Escape` ou clique no backdrop, e retorno de foco. Ele contém:
   - **Campo de busca** (com foco inicial) + grade de resultados Twemoji; no modo normal, clicar em um emoji dispara a reação imediatamente e fecha o popup;
   - **Seção dedicada de Favoritos (`1`–`5`)**: exibe os 5 slots com opção de entrar em modo de substituição de um slot específico (onde o próximo clique na grade atribui aquele emoji ao slot escolhido), além de ação para remover o emoji do slot (deixando-o vazio) ou restaurar padrões.

## Consequências
- **Positivas**: preserva a restrição de 1 linha da `.media-controls` em 900px; mantém consistência visual e de acessibilidade (WCAG 2.2 AA, teclado e `Escape`) com `DESIGN.md`; isola toda a complexidade do picker fora de `+page.svelte`.
- **Negativas**: enquanto a bandeja está aberta ela sobrepõe uma faixa pequena logo acima da barra inferior (semelhante aos menus de dispositivo).

## Alternativas
- **Expandir os 5 slots inline dentro da `.media-controls`**: descartado porque causaria quebra de linha ou overflow horizontal em viewports de 900px, quebrando `e2e/tests/media-bar.spec.ts`.
- **Popover não-modal para o botão `+`**: descartado porque um picker com campo de busca e seção de edição exige trap de foco, scrim e bloqueio garantido de teclas do mapa (`WASD`, `1`–`5`, `X`, `B`), resolvidos nativamente por `<dialog>.showModal()`.
