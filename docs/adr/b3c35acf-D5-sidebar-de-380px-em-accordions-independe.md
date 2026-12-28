# ADR: Estrutura accordion independente da sidebar (380px) e acessibilidade na lista People

## Contexto
Atualmente `members-sidebar.svelte` tem largura fixa de `260px`, um único cabeçalho `<h2>People (N)</h2>`, um corpo rolável `.members-body` (validado em `e2e/tests/hud.spec.ts`) e itens `<li>` contendo um único `<button class='member-row'>` que abre o `AvatarProfilePanel`. O PRD exige ampliar a sidebar para `380px`, abrigar `People` e `Messages` como accordions independentes, oferecer acionamento de DM direto na linha de `People` (sem botões aninhados, RNF-03) e no `AvatarProfilePanel`, e bloquear totalmente `Messages` quando `Busy` (RF-09).

## Decisão
1. Fixar `.members-sidebar` em `width: 380px` mantendo tokens de `DESIGN.md` (`--ink-1`, `--ink-2`, `--ink-3`, unidade de 4px, cantos retos).
2. Dividir a sidebar em duas `<section>` verticais independentes (`People` e `Messages`), cada uma com `<h2><button type='button' aria-expanded={...} aria-controls={...}>`:
   - Quando apenas uma seção está aberta, ela ocupa todo o espaço vertical restante (`flex: 1; min-height: 0`); quando ambas estão abertas, dividem o espaço vertical (`flex: 1 1 50%; min-height: 0` ou proporção equivalente com scroll interno independente), mantendo `.members-body` como contêiner rolável de `People` (compatível com `hud.spec.ts`).
   - Estado inicial: `People` aberta (`true`), `Messages` fechada (`false`).
3. Em `People`, cada `<li>` vira um contêiner flex com dois `<button>` irmãos para participantes remotos: o botão `.member-row` existente (`flex: 1`, mesmo `aria-label` e comportamento de foco do perfil) e um botão ícone `PixelIcon name='chat'` (`aria-label='Message <name>'`) para iniciar DM.
4. Em `avatar-profile-panel.svelte`, adicionar prop `onMessage?: (sessionId: string) => void` e botão `Message` em perfis remotos (desabilitado apenas quando o usuário local estiver `Busy`). Acionar DM por qualquer um dos dois pontos garante sidebar aberta, accordion `Messages` aberto e conversa privada selecionada.
5. Quando `localPresence === 'busy'`, recolher `Messages`, desabilitar seu botão de accordion com indicação visual/textual de bloqueio e desabilitar os botões de iniciar DM, mantendo `People` acessível.

## Consequências
- **Positivas**: conformidade integral com WCAG/ARIA (sem elementos interativos aninhados); compatibilidade preservada com os testes E2E existentes (`hud.spec.ts`, `presence.spec.ts`, `attention.spec.ts`); abertura de DM em um clique a partir de qualquer ponto de entrada.
- **Negativas**: em telas no limite mínimo de desktop (`900px` em `desktop-only.ts`), a sidebar de `380px` ocupa ~42% da largura e pode sobrepor parte da borda direita da `.media-controls` quando aberta — mitigável garantindo `z-index` coerente (`media-controls` em `30` > sidebar em `25`) e padding inferior no rodapé da sidebar se necessário.

## Alternativas
- **Abas exclusivas (`People` OU `Messages`)**: descartada porque contraria explicitamente US-01 e RF-01 (ambas devem poder ficar abertas ao mesmo tempo).
- **Elemento `<details>`/`<summary>` nativo**: descartado por oferecer menos controle sobre layout flexível dividido, bloqueio programático em `Busy` e consistência de foco/ARIA.