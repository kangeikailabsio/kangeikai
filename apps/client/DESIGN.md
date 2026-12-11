---
name: Kangeikai
description: An open source virtual office. People are counted, placed and greeted like a picture chart, framed by a calm, pixel-precise chrome.
colors:
  ink-0: "#141925"
  ink-1: "#1b2130"
  ink-2: "#232b3d"
  ink-3: "#2e3850"
  paper: "#eef0f4"
  muted: "#a3abbd"
  ochre: "#e3a83b"
  ochre-deep: "#c98f24"
  present-green: "#5aa469"
  busy-red: "#d24b3e"
  busy-red-text: "#e86a5e"
  busy-red-ground: "#4b2224"
  idle-grey: "#7d869a"
  route-violet: "#9b7be0"
  caution-yellow: "#d8c24a"
typography:
  display:
    fontFamily: "Jost, system-ui, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Jost, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 600
    lineHeight: 1.15
  title:
    fontFamily: "Jost, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 600
    lineHeight: 1.25
  lead:
    fontFamily: "Jost, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.5
  body:
    fontFamily: "Jost, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
  body-strong:
    fontFamily: "Jost, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 500
    lineHeight: 1.5
  label:
    fontFamily: "Jost, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.4
    fontFeature: "\"tnum\" 1"
rounded:
  none: "0px"
spacing:
  px: "4px"
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  xxl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.ochre}"
    textColor: "{colors.ink-1}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.none}"
    padding: "8px 16px"
  button-primary-hover:
    backgroundColor: "{colors.ochre-deep}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.paper}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.none}"
    padding: "8px 16px"
  toggle:
    backgroundColor: "{colors.ink-3}"
    textColor: "{colors.paper}"
    typography: "{typography.body-strong}"
    padding: "10px 14px"
  toggle-off:
    backgroundColor: "{colors.busy-red-ground}"
    textColor: "{colors.paper}"
  toggle-pressed:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-1}"
  panel:
    backgroundColor: "{colors.ink-1}"
    textColor: "{colors.paper}"
    padding: "24px 20px"
  raised:
    backgroundColor: "{colors.ink-2}"
    textColor: "{colors.paper}"
---

# Design System: Kangeikai

> **Status: partly built.** This file records the visual world chosen in #307 (concept roll
> `seed:8d17f6a36c9ac6b8`, the assigned direction "Isotype"). #309 built the tokens and primitives
> in `src/app.css` (colours, type, spacing, shadows, buttons, fields, the focus ring) and applied
> them to every surface. The signature components (the presence figure, the isotype block, the
> media toggles' states) come with #310 and #311. Refresh this file from the shipped code with
> `/impeccable document` once they land.

## Overview

**Creative North Star: "The picture chart of who's here"**

Kangeikai's chrome borrows from Otto Neurath's Isotype: information shown as rows of identical
little figures, counted and grouped, in flat colour and a geometric sans. Presence is the
product, so presence is drawn: one small pixel figure per person, grouped by where they are,
coloured and shaped by their state. The figures are pixel-drawn so the chrome echoes the map's
pixel-art world without becoming a game interface.

Everything around the map is calm, dark ink that steps back from the bright map. Detail carries
the pixel echo: stepped corners, hard one-block shadows, sizes on a 4px unit. Running text is a
regular sans at reading sizes. Colour does jobs, never decoration: ochre means "you can press
this", green, red and grey mean presence, violet means "where you're going".

Confirmed rejections (from PRODUCT.md): corporate SaaS coldness, arcade or retro-gamer styling,
caricatured Japanese motifs, and an interface that competes with the map and the people for
attention.

**Key Characteristics:**
- Deep ink chrome, one tonal ramp, flat colour, no gradients or textures.
- Pixel echo in the details only: stepped corners, one-block hard shadows, pixel pictograms.
- One typeface family (Jost) for everything; few sizes, ranked by weight and ink.
- Presence drawn as an isotype row: one figure per person, grouped by place.
- WCAG 2.2 AA for every text and control; state never by colour alone.

## Colors

A single deep-ink ramp for every surface, paper-white text, and four flat signal colours that
each own one meaning.

### Neutral (the ink ramp)
- **Ink 0** (#141925): the page ground behind everything (landing, auth, entry backdrop).
- **Ink 1** (#1b2130): panels docked to the edge: the People rail, the media bar, dialogs.
- **Ink 2** (#232b3d): raised areas inside a panel: the isotype block, notices, cards.
- **Ink 3** (#2e3850): controls at rest, the focused row, dividers drawn as 4px blocks.
- **Paper** (#eef0f4): all primary text and icons (15.4:1 on Ink 0, 10.2:1 on Ink 3).
- **Muted** (#a3abbd): secondary text, group labels, places (7.0:1 on Ink 1, 5.1:1 on Ink 3).

### Primary
- **Ochre** (#e3a83b): the action colour: primary buttons and the one action that matters on a
  screen. Ink 1 text on it is 7.6:1. Hover and pressed step to **Ochre Deep** (#c98f24).

### Signals
- **Present Green** (#5aa469): available.
- **Busy Red** (#d24b3e): busy, muted microphone, camera off, a lost connection. As a graphic
  mark it holds 3.2:1 on Ink 2; text in red uses **Busy Red Text** (#e86a5e, 5.1:1 on Ink 1).
  Controls that are off sit on **Busy Red Ground** (#4b2224) with Paper text.
- **Idle Grey** (#7d869a): idle or away.
- **Route Violet** (#9b7be0): only the route you are walking: Go to, Follow, the path on the map.
- **Caution Yellow** (#d8c24a): a degraded connection (unstable screen share, poor quality), and
  nothing else.

### Named Rules
**The Ochre Means Press Rule.** Ochre appears only on things you can press. Never on headings,
borders, decoration or status.

**The One Meaning Rule.** Each signal colour carries one meaning across every surface. Red is
never decoration; violet is never anything but the route.

**The Ramp Rule.** Surfaces use only Ink 0 to Ink 3. No other greys, navies or translucent
blacks over the map; an overlay that needs separation from the map gets Ink 1 at full opacity
plus the one-block shadow.

## Typography

**One family: Jost** (geometric sans in the Futura tradition of Isotype), with `system-ui` as
fallback. Display, labels and body all use it; hierarchy comes from weight and ink, not from new
faces. The pixel echo never reaches running text: no pixel or bitmap font anywhere.

### Hierarchy
- **Display** (600, 2.5rem, 1.1, -0.01em): the landing headline only; scales down to Headline
  on small screens.
- **Headline** (600, 2rem): landing section headings, scaling down to Title.
- **Title** (600, 1.375rem, 1.25): panel and page headings ("People", "Edit your avatar").
- **Lead** (400, 1.125rem): the landing's lead paragraph and feature names; the message of a
  blocking notice.
- **Body** (400, 0.9375rem, 1.5): all running text.
- **Body Strong** (500, 0.9375rem): names, button labels.
- **Label** (500, 0.8125rem, 1.4, tabular figures): places, counts, times, group labels.

Sizes are in `rem` so they follow the person's font-size setting. Counts, distances and minutes
use tabular figures and right-align in lists.

## Layout

- **The 4px unit.** Every size, gap and offset is a multiple of 4px (the pixel unit of the
  echo). Spacing steps: 4, 8, 12, 16, 24, 32, 48.
- **HUD regions, not offsets.** The room has fixed regions: the People rail docked right
  (336px), the media bar centred at the bottom, one notification column at the top centre
  below the video strip, diagnostics in the top-left corner. Overlays never share a position.
- **The room is desktop only.** Below the desktop breakpoint the room shows the desktop-only
  notice; the landing, sign-in and sign-up reflow to a single column down to 360px.
- `box-sizing: border-box` everywhere.

## Elevation & Depth

Flat colour, with depth drawn the pixel way: a hard, offset, unblurred shadow of one block.

**Shadow Vocabulary**
- **One-block shadow** (`4px 4px 0 rgb(0 0 0 / 45%)`, or the same as a `drop-shadow` filter on
  stepped shapes): anything floating over the map: the media bar, notices, the greeting, dialogs.
- **Button shadow** (`3px 3px 0 rgb(0 0 0 / 45%)`): primary buttons; it disappears and the
  button moves 3px down-right when pressed.

**The Layer Rule.** Layer is the only rank: map, then docked panels, then floating notices,
then dialogs. Escape closes the top layer only.

## Shapes

- **No radius.** Every corner is square: panels, dialogs, buttons, fields, switches, status dots
  and signal bars are pixel blocks.
- **Stepped corners** (a 4px notch cut from each corner) are kept for the isotype block (#311).
  They are not used on floating surfaces: a `clip-path` would also cut off the one-block shadow,
  which carries the pixel echo there.
- **Pixel pictograms** (the presence figure and the HUD icons) are drawn on a small grid (the
  figure is 7×12 units) as SVG `rect`s, rendered with `shape-rendering: crispEdges` and scaled
  only by whole numbers.

## Components

### Presence figure (signature)
The Isotype figure: one per person, 7×12 pixel units, shown at 14×24px. Fill by state: Present
Green (available), Busy Red (busy), Idle Grey outline only (idle). The shape changes with state
as well as the colour (busy figure carries a bar across, idle is an outline), so state never
depends on colour alone. **Never scale it up, animate it, or give it a face**: bigger or cuter,
it becomes a game sprite.

### Isotype block (signature)
At the top of the People rail: one line per place ("Meeting table", "Open floor", "Desks") with
its figures in a row, on Ink 2 with stepped corners. A person joining or moving adds or moves
one figure in place.

### People list
One compact line per person: portrait (32px, the same portrait everywhere a person appears),
name in Body Strong, place in Label Muted. The person in focus expands on Ink 3 with their
actions in a row (Go to as the primary, Say hello and Follow as ghost buttons). Rows are buttons.

### Buttons
- **Primary:** Ochre, Ink 1 text, square, button shadow. Hover Ochre Deep; pressed drops the
  shadow; disabled is Ink 3 with Muted text and no shadow.
- **Ghost:** transparent, Paper text, 2px inset Ink 3 outline; hover fills Ink 3.

### Media toggles
Stable labels ("Microphone", "Camera", "Speaker", "Share screen", "Busy", "People") with a
pixel icon. At rest: Ink 3. Off (muted, camera off): Busy Red Ground with a slashed icon.
Pressed (Busy on, People open): Paper fill with Ink 1 text. Every toggle exposes
`aria-pressed`.

### Greeting and notices
The arrival greeting ("Welcome back, Leo. 4 people are in") and every notice (hello, attention,
connection) are Ink 2 stepped boxes with the one-block shadow, stacked in the notification
column. Dismissing takes the top one down.

### Focus
One ring everywhere: `outline: 2px solid` Paper, `outline-offset: 2px`, square. Never removed.

### Dialogs
Native `<dialog>` on Ink 1, stepped corners, one-block shadow, Title heading wired to
`aria-labelledby`.

### Pool overlay
Keeps its felt-and-brass world inside the table, expressed as scoped tokens; its frame, buttons
and focus ring follow this system.

## Do's and Don'ts

- **Do** put every size and gap on the 4px unit.
- **Do** show presence as figures plus text; **don't** rely on a coloured dot alone.
- **Do** keep ochre for pressable things; **don't** use it to decorate.
- **Do** honour `prefers-reduced-motion`: figures move instantly, nothing shakes.
- **Don't** use pixel or bitmap fonts, neon, scanlines, game frames or glow.
- **Don't** use gradients, blur, glass, textures or rounded corners.
- **Don't** introduce new greys or navies outside the ink ramp.
- **Don't** reuse LimeZu art in the chrome; the interface draws its own pixels.
