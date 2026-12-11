# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two audiences, with equal weight:

- **Remote teams** that leave the office open through the working day as a stand-in for a
  physical office: see who is around, walk over and talk.
- **Communities** (open source projects, study groups, online groups) that want a place to meet
  and bump into each other.

In both cases the job is presence: being reachable and seeing who else is there, without
scheduling a call. The tab stays open for hours, often in the background.

Who decides to adopt Kangeikai (a developer or admin self-hosting it for their group, or people
signing up on a public instance) is **undecided**.

## Product Purpose

Kangeikai is an open source, self-hostable virtual office. People enter as 2D avatars on a shared
map, move freely, and voice and video connect automatically with whoever is nearby, with no call
to start. Success means a group keeps the office open as its default place to be together, and
conversations start the way they would in a room: by walking up to someone.

## Positioning

- Open source under AGPL-3.0: the code can be read, run and changed, and no one can turn it into
  a closed hosted service without sharing their changes.
- Self-hostable: the group that runs it keeps its own data and server.
- Proximity is the interface: walking near someone is how a conversation starts and walking away
  is how it ends.

## Operating Context

- Open in a desktop browser tab for most of the day, next to the work itself.
- Accounts are required (email and password, or Google); there are no guests. Name and avatar
  live on the account and follow the person across browsers.
- Room state is in memory and resets when the server restarts; the database holds identity and
  profile only.

## Capabilities and Constraints

- Shared 2D map (Phaser, authored in Tiled), keyboard movement and double-click to walk.
- Proximity voice and video (self-hosted LiveKit), named zones where everyone inside hears each
  other fully, private rooms, screen sharing.
- Presence: members list, Busy status, Follow, Say Hello, Get Attention.
- Character creator (body, eyes, outfit, hairstyle, accessory).
- A pool table game at the break area.
- The room is **desktop only** for now (decided in #317); the landing page and sign-in/sign-up stay
  responsive. Mobile support in the room is deferred.
- Player-facing strings are in English; i18n is planned later.
- Terminology: the shared place is "the office" (other names in use today, "space" and "room",
  are being unified).
- Generic self-host packaging (documented Docker Compose, install guide) is post-MVP.

## Brand Commitments

- **歓迎会 (kangeikai), "welcome party".** Welcoming whoever arrives is the core of the
  personality: arriving, being greeted and finding people should feel good.
- **Open source and AGPL** are part of how the product presents itself, not only a footer link.
- **Calm, not intrusive.** A place meant to stay open all day: no aggressive interruptions,
  respect for focus, gentle notifications.

- **A subtle echo of pixel art in the interface.** The chrome around the map should recall the
  pixel-art world in its details (stepped corners, hard one-block shadows, pixel icons, spacing on
  the map's tile grid) while staying calm and readable: body text and labels in a regular typeface,
  no arcade or retro-gamer styling (no neon, no game frames, no pixel font for running text).
  The interface draws its own pixel elements; it does not reuse the LimeZu assets, whose license
  requires credit and forbids redistribution.

The specific LimeZu map and characters are what the product uses today, but they are not a brand
commitment in themselves.

## Evidence on Hand

- Landing clips and posters in `static/landing/`: hero, shared map, proximity chat, private rooms,
  your avatar. No clips yet for screen sharing or games.
- Landing copy in `src/lib/landing/landing-content.ts`.
- No testimonials, user counts, press or benchmarks exist: do not invent them.

## Product Principles

1. **Presence over meetings.** Being reachable and walking up to someone beats scheduling a call.
2. **Welcome first.** Every arrival (first visit, entering the office, someone joining nearby)
   should feel like being greeted, never like a form or a technical check.
3. **Calm by default.** The office runs in the background all day; anything that interrupts must
   earn it and stay respectful of reduced motion and focus.
4. **Yours to run.** Open source and self-hostable are features to show, not fine print.

## Accessibility & Inclusion

- Target WCAG 2.2 AA for the DOM interface (contrast, focus, keyboard reach, screen reader names).
- Every action in the room must be reachable without clicking the canvas.
- Honor `prefers-reduced-motion` everywhere, including in-game effects.
