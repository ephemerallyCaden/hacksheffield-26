# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

## Users
- **Players:** people who only know the popular paths of a city (locals in a rut, newcomers). They walk outdoors with the phone in one hand, often in daylight, glancing at the screen between steps, then hold it up in AR mode.
- **Judges at HackSheffield11:** watch the demo on Caden's Android phone (412 × 915 dp, DPR 2.625), sometimes at arm's length or on a projector.

## Product Purpose
Walk somewhere you've never been and the place wakes up. In AR, "!" markers float over real objects that have a **Local** living in them; pressing **Interact** grabs the AR view in place and the snapshot develops into a creature that pops out of the object, dropping a family badge and items. Success: the demo path runs end to end and a first-time player knows what to press next on every screen.

## Positioning
A Local lives in a real object you can touch, and its rarity is priced by how undocumented the place is, not a spawn table. Nothing is thrown, caught, battled or traded. Interactions made with no signal earn an "Off the Grid" bonus and develop once you're back online.

## Operating Context
- The demo path (`SPEC.md` → Build phases): map → Simulate walk → "Something stirs here" → AR scan → "!" markers → Interact → develop → pop-out → loot → (P3) XP and level-up → field journal → Local card.
- Outdoors: glare, one-handed use, attention split with the street. AR screens sit over a live camera feed.
- Offline is a feature: no-signal finds save undeveloped and develop later.

## Capabilities and Constraints
- Android-only Expo + ViroReact app in `mobile/`; the design tokens must stay importable by a React Native `theme.ts`.
- P1 location privacy: the server sees H3 cells only.
- P2: Interact grabs the AR view in place. No camera app, shutter, photo icon or camera screen anywhere.
- C2: every demo step has loading, error and offline states; fallbacks never add a UI banner or badge.
- Terminology: Local, Interact, snapshot, develop, pop-out, loot, family badge, item, field journal, hex, tier (common, uncommon, rare, legendary), roles (Architect, Artist, Naturalist, Engineer, Wanderer), dual title.
- The product name is TBD ("Off the Grid" is the working name); the splash title stays live text.

## Brand Commitments
- The world's art keeps its full colour: the creature renders (`design/creatures/out/`), the hand-drawn hex map (`design/map/`), and the player sprite. The UI chrome around them is near-monochrome (warm paper, ink, one accent), from the art owner's brief (2026-11-29).
- The art owner rejected the field-journal pixel UI v1 (pixel fonts, chunky bevelled buttons, parchment-and-ribbon banners, busy chips) as immature. Direction: minimalist, ambient and atmospheric retro.
- Creature and map art follow AGENTS.md P3 (vibrant, hue-shifted, no grey shading); that rule binds the art, not the chrome.

## Evidence on Hand
- Creature renders, sprite sheets and GLBs: `design/creatures/out/` (15 Locals plus the player).
- Map: `design/map/` and the demo board preview on the map-screen branch.
- Real copy: `design/screens/README.md`, `design/motion.md`, `SPEC.md`.
- No real player data, testimonials or metrics exist; numbers in mockups are demo data.

## Product Principles
1. The world is the colour; the interface is the frame.
2. One next step per screen, always within thumb reach.
3. Misses are gentle; nothing dead-ends (C2).
4. Never pull the player out of AR to make a find (P2).

## Accessibility & Inclusion
- Touch targets at least 48 dp; readable contrast outdoors (WCAG AA minimum for all text, AAA for body where possible).
- Motion respects the system reduce-motion setting: loops stop, one-shots jump to their end state.
- Meaning never relies on colour alone (tiers carry a name, not just a colour).
