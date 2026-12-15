# ADR: Catálogo Unicode e empacotamento self-hosted de assets Twemoji

## Contexto
O PRD exige catálogo Unicode completo com busca local (`RF-04`, `RNF-02`) e renderização gráfica unificada empacotada localmente no build estático `adapter-static` do `apps/client`, sem qualquer chamada a CDNs externas (`RNF-01`), mantendo compatibilidade com AGPL-3.0 e evitando inflar o bundle inicial da sala.

## Decisão
1. **Catálogo e busca**: adicionar `emojibase-data` (licença MIT, compatível com AGPL-3.0) e importar `emojibase-data/en/compact.json` (e shortcodes CLDR) via `import()` dinâmico somente quando o usuário abre o popup `+`, gerando um chunk separado pelo Vite.
2. **Motor de busca**: implementar busca local pura e testável em `apps/client/src/lib/reactions/emoji-catalog.ts` filtrando por `label`, `tags` e `shortcodes` com normalização case-insensitive e sem diacríticos, ordenando correspondências exatas/prefixo primeiro e limitando o resultado renderizado para manter o popup responsivo.
3. **Assets gráficos unificados**: adicionar `@twemoji/svg` (fork mantido `jdecked/twemoji`, gráficos CC-BY 4.0 e código MIT, ambos compatíveis com AGPL-3.0 mediante atribuição).
4. **Distribuição self-hosted no Vite**: configurar um plugin local em `apps/client/vite.config.ts` que em `vite dev` serve `/emojis/<codepoint>.svg` diretamente de `node_modules/@twemoji/svg` e em `vite build` copia os SVGs para `<outDir>/emojis/`. Tanto os componentes Svelte (`<img src="/emojis/{codepoint}.svg">`) quanto o Phaser consomem a mesma URL relativa local.

## Consequências
- **Positivas**: zero requisições a domínios externos (`RNF-01`), zero impacto no tempo de carregamento inicial da sala (dados do catálogo só baixam ao abrir `+` e cada SVG só baixa quando exibido), zero arquivos SVG duplicados no Git, e compatibilidade direta com `vite preview` nos testes E2E.
- **Negativas**: aumenta o número de arquivos no artefato estático gerado em `build/emojis/` (~3.600 SVGs); busca inicial em inglês alinhada ao restante da UI (suporte a termos em português pode ser adicionado posteriormente mesclando `emojibase-data/pt/compact.json`).

## Alternativas
- **Spritesheet único (PNG atlas)**: rejeitado porque um atlas cobrindo o catálogo Unicode completo teria dezenas de megabytes baixados no primeiro acesso e poderia exceder limites de textura WebGL.
- **CDN oficial da Twemoji / jsDelivr**: rejeitado explicitamente pelo PRD (`RNF-01` e seção Fora de escopo).
- **OpenMoji**: alternativa viável (CC-BY-SA 4.0), mas Twemoji possui maior reconhecimento visual em tamanhos reduzidos (24–32px) sobre o mapa pixel-art e já é citado como referência no PRD.
- **Emoji nativo do SO (texto)**: rejeitado porque varia entre sistemas operacionais e viola `RNF-01`.
