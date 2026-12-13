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
  button-ghost-hover:
    backgroundColor: "{colors.ink-3}"
  field:
    backgroundColor: "{colors.ink-0}"
    textColor: "{colors.paper}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "8px 12px"
  toggle:
    backgroundColor: "{colors.ink-3}"
    textColor: "{colors.paper}"
    typography: "{typography.body-strong}"
    padding: "8px 16px"
  toggle-off:
    backgroundColor: "{colors.busy-red-ground}"
    textColor: "{colors.paper}"
  toggle-pressed:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-1}"
  panel:
    backgroundColor: "{colors.ink-1}"
    textColor: "{colors.paper}"
    padding: "24px"
  raised:
    backgroundColor: "{colors.ink-2}"
    textColor: "{colors.paper}"
    padding: "12px 24px"
  notice-alert:
    backgroundColor: "{colors.busy-red-ground}"
    textColor: "{colors.paper}"
    padding: "8px 16px"
---

# Design System: Kangeikai

> **Status: as built, with the signature components still to come.** This file records the visual
> world chosen in #307 (concept roll `seed:8d17f6a36c9ac6b8`, the assigned direction "Isotype").
> The tokens and primitives are shipped in `src/app.css` and used by every surface (#309), the room
> HUD has its regions and toggle states (#310), and the People list and the dialogs are keyboard
> reachable (#311, #312). The isotype block and the stepped corners are built (#345). What is
> **not built yet** is marked *Planned*: the idle figure and the nameplates on the design system.
> Everything else here describes the code.

## Overview

**Creative North Star: "The picture chart of who's here"**

Kangeikai's chrome borrows from Otto Neurath's Isotype: information shown as rows of identical
little figures, counted and grouped, in flat colour and a geometric sans. Presence is the
product, so presence is drawn: one small pixel figure per person, grouped by where they are,
coloured and shaped by their state. The figures are pixel-drawn so the chrome echoes the map's
pixel-art world without becoming a game interface.

Everything around the map is calm, dark ink that steps back from the bright map. Detail carries
the pixel echo: square corners, hard one-block shadows, pixel icons, sizes on a 4px unit, stepped
corners on the isotype block. Running text is a regular sans at reading sizes. Colour does jobs, never decoration: ochre means "you can press
this", green, red and grey mean presence, violet means "where you're going".

Confirmed rejections (from PRODUCT.md): corporate SaaS coldness, arcade or retro-gamer styling,
caricatured Japanese motifs, and an interface that competes with the map and the people for
attention.

**Key Characteristics:**
- Deep ink chrome, one tonal ramp, flat colour, no gradients or textures.
- Pixel echo in the details only: square corners, one-block hard shadows, pixel icons.
- One typeface family (Jost) for everything; few sizes, ranked by weight and ink.
- Presence drawn as figures: one per person, in a picture chart grouped by place at the top of the
  People rail and again in each row, with the person's place under their name.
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
plus the one-block shadow. The two exceptions are see-through Ink 0: the **scrim** behind a dialog
(75%) and the **busy overlay** that dims the map while you are busy (45%).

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
- **HUD regions, not offsets.** The room page owns the regions and no component positions itself:
  the video strip at the top centre; one **notification column** below it (connection, busy,
  hello, toast), which follows the strip's measured height; the top-left corner for the follow
  indicator and the diagnostics (FPS, connection quality); the People rail docked right (260px:
  the isotype block puts the place name above its figures, not beside them, so it needs no more);
  the media bar centred at the bottom.
  The regions let clicks through to the map. Overlays never share a position.
- **The media bar's room.** The bar is as wide as its buttons need and sits 16px above the bottom
  edge, about 55px tall. `--media-bar-space` (5rem) is the one place that says how much room it
  takes; every overlay that fills the screen (the pool window, an expanded screen share) keeps that
  much free at the bottom. Never write the bar's height into an overlay.
- **The room is desktop only.** Below 900px of width (`DESKTOP_MIN_WIDTH`), or on a touch-only
  device, the room shows the desktop-only notice and loads nothing. The landing, sign-in and
  sign-up reflow to a single column; the entry form's body turns single-column under 640px.
- `box-sizing: border-box` everywhere.

## Elevation & Depth

Flat colour, with depth drawn the pixel way: a hard, offset, unblurred shadow of one block.

**Shadow Vocabulary**
- **One-block shadow** (`4px 4px 0 rgb(0 0 0 / 45%)`, `--shadow-block`): anything floating over
  the map: the media bar, notices, dialogs, the device menus.
- **Button shadow** (`3px 3px 0 rgb(0 0 0 / 45%)`, `--shadow-button`): primary buttons; it disappears and the
  button moves 3px down-right when pressed.

**The Layer Rule.** Layer is the only rank: map, then docked panels, then floating notices,
then dialogs. Escape closes the top layer only.

## Shapes

- **No radius.** Every corner is square: panels, dialogs, buttons, fields, switches, status dots
  and signal bars are pixel blocks.
- **Stepped corners** (a 4px notch cut from each corner, the `.stepped` class in `app.css`) are for
  the isotype block only. They are not for floating surfaces: a `clip-path` would also cut off the
  one-block shadow, which carries the pixel echo there. The block has no shadow.
- **Pixel icons** are drawn on a 12×12 grid as SVG `rect`s (`lib/ui/pixel-icon.svelte`), in the
  current text colour, rendered with `shape-rendering: crispEdges` and hidden from assistive
  technology: the button carries the name. A device that is off adds a slash across the icon.
- **The presence figure** is drawn the same way, 7×12 units, shown at 14×24px
  (`lib/ui/presence-figure.svelte`), one per person in the People list. Present Green when
  available; Busy Red with a Paper bar across it when busy, so the shape tells the state apart
  without the colour. **Never scale it to a fraction, animate it, or give it a face**: bigger or
  cuter, it becomes a game sprite.

## Components

### Buttons
- **Primary** (`.btn .btn-primary`): Ochre, Ink 1 text, square, button shadow, 8px 16px (`.btn-large`
  is 12px 24px, on the landing). Hover Ochre Deep; pressed drops the shadow and moves the button
  3px down-right (not under reduced motion); disabled is Ink 3 with Muted text and no shadow.
- **Ghost** (`.btn .btn-ghost`): transparent, Paper text, 2px inset Ink 3 outline; hover fills
  Ink 3; disabled Muted.

### Fields
Text fields and selects are square, on Ink 0 with a 1px Ink 3 border and 8px 12px of padding.
Disabled is 60% opacity; invalid takes a Busy Red Text border. Links are Ochre.

### Media toggles
The bar is on Ink 1 with the one-block shadow. Stable labels ("Microphone", "Camera", "Speaker",
"Share screen", "Busy", "People") with a pixel icon. At rest: Ink 3, hover Ink 2. Off (muted
microphone, camera off or unavailable): Busy Red Ground with a slashed icon. Pressed (Busy on,
People open): Paper fill with Ink 1 text. Microphone and camera expose `aria-pressed`, and so do
Busy and People. Microphone, camera and speaker are split buttons: the main part toggles, the
chevron opens a device menu on Ink 1.

### Isotype block
A picture chart at the top of the People rail: one line per place that has someone, on Ink 2 with
stepped corners and no shadow, 12px in from the rail's edges with 12px of padding. Each room is its
own line and all the desks share one ("Desks"), in a fixed order (the rooms, then Desks, then Open
floor); an empty place has no line. A line is the place name (Label, 500, Paper) with the count at
the right (Muted, tabular), above a grid of 11 columns of presence figures (14×24px, 4px gap): one
per person, busy ones drawn as busy, yourself included and unmarked. A line shows at most three rows
(33 slots); past that the last two slots become "+N" and the figures stand for a proportion, while
the count and the spoken text stay exact. Figures appear, vanish and change line at once, never
animated. It is not interactive and reads as a list ("Kitchen, 3 people"), its figures hidden from
assistive technology; the rows below open the profiles. A zone's group comes from its Tiled `group`
property, the way its name comes from `label`.

### People list
An `<aside>` named by an `<h2>` ("People (3)"), on Ink 1. The title stays; the isotype block and the
rows below it scroll together, so a tall block never pushes the list off screen. One row per person, and each row is a
button that opens that person's profile (the same panel a click on the map opens): a 32×36px portrait
(head and collar of the avatar, the person's initial when the sprite is unknown; hidden from
assistive technology), the name ("You" for yourself, ellipsised when long) with the person's place
under it in Label Muted ("Desk 3", "Kitchen", "Open floor"), the presence figure and
the word "Busy" in Busy Red Text when they are busy ("Available" is read, not shown). Opened from a
row, the profile takes focus and gives it back to the row on Escape or Close; a click on the map
never moves focus. The button's name reads the state and then the place ("Ana Busy, Kitchen"); the
place is not a live region, since it changes while people walk.

### Notices
Every notice goes in the notification column: the toast, the hello toast and the greeting are Ink 2
boxes with the one-block shadow; the busy notice and the lost-connection banner are Busy Red
Ground. A notice that needs no answer lets clicks through; one with a button (hello) takes them.

The greeting is the first thing the office says: "Welcome back, Leo. 4 people are in" (the others,
not the person; "You're the first one in." when alone). It shows once on arrival, goes away after a
few seconds or when dismissed (its × takes clicks, the rest lets them through), and stays quiet for
someone who arrives busy.

### Dialogs
Native `<dialog>` opened with `showModal()`, on Ink 1 with the one-block shadow, named by its
heading through `aria-labelledby`. The browser traps Tab, makes the page behind inert and closes on
Escape; focus returns to the control that opened it. The backdrop is the scrim. The character
creator also closes on a click on the backdrop. The attention dialog focuses OK, and under reduced
motion its backdrop carries a still 8px Paper frame in place of the shake.

### Focus
One ring everywhere: `outline: 2px solid` Paper, `outline-offset: 2px`, square. Never removed.

### Spinner
`lib/ui/spinner.svelte`: a square-cornered ring, 14px by default, in the current text colour. It is
the only moving part; it slows to a third of its speed under reduced motion.

### Pool overlay
Keeps its felt-and-brass world inside the table, with its own palette, radii and focus ring (a
known exception to this system, not a model for it). It follows the system only in the room it
leaves for the media bar (`--media-bar-space`).

### Nameplates on the map
The name above each avatar (`lib/game/entities/avatar-name-label.ts`) and the name of a zone that is
spotlit by hover (`lib/game/map/zone-spotlight.ts`; not written for the zone the avatar is in) are
Phaser canvas text: white Arial, 11px, on a dark plate. They are outside this system for now, since
a canvas does not read the CSS tokens. Moving them to Jost and the ink ramp is *Planned*.

While someone is speaking, a **speech bubble** takes the nameplate's place (#185): white with a
2px dark edge, stepped corners, a two-step tail and three dots, drawn in whole pixels inside the
nameplate's container. The name is hidden while it shows, so there is only ever one thing over a
head. It is not animated: it shows while the person speaks and leaves half a second after.

### Planned
- **Idle figure:** Idle Grey, outline only. There is no idle state yet, so only the figure's
  available and busy forms exist.

## Do's and Don'ts

- **Do** put every size and gap on the 4px unit.
- **Do** show presence as figures plus text; **don't** rely on a coloured dot alone.
- **Do** keep ochre for pressable things; **don't** use it to decorate.
- **Do** honour `prefers-reduced-motion`: nothing shakes (Get Attention shows a still frame),
  spinners slow down, buttons stop moving when pressed.
- **Do** use `--media-bar-space` for room the media bar takes; **don't** write its height into an
  overlay.
- **Do** let the room page place every HUD region; **don't** give a notice its own `position`.
- **Don't** use pixel or bitmap fonts, neon, scanlines, game frames or glow.
- **Don't** use gradients, blur, glass, textures or rounded corners.
- **Don't** introduce new greys or navies outside the ink ramp.
- **Don't** reuse LimeZu art in the chrome; the interface draws its own pixels.
