---
name: "TournaPro Broadcast & SaaS System"
description: "Dark navy sports-tech design system with electric lime accents, Space Grotesk display/scoreboard typography, and Manrope interface copy."
---

## Overview

TournaPro is a multi-sport tournament management platform built for organizers, team managers, players, and spectators across Cricket, Football, Badminton, Basketball, Volleyball, and Esports. The visual direction pairs a deep navy-charcoal foundation with crisp electric lime primary actions and restrained sport-specific secondary accents.

The aesthetic merges broadcast sports graphics with modern SaaS precision: high-contrast tabular scoreboards, structured data tables, clean surface hierarchy, and purposeful micro-interactions without decorative clutter, excessive gradients, or generic admin templates.

## Colors

The palette is anchored in a deep navy-charcoal surface hierarchy (`#0F131C` base, `#0A0E16` recessed, `#1C2028` cards, `#262A33` elevated controls) paired with electric lime (`#A3E635` / `#CCFF80`) for primary calls to action, active states, and live tournament highlights.

- **Primary & Primary Container:** Electric lime (`#CCFF80` / `#A3E635`) reserved for primary CTAs, active navigation indicators, and key numeric highlights.
- **Sport Accents:** Secondary semantic accents identify each of the six supported sports on badges, filter chips, and scoreboard headers without overpowering the core brand palette.
- **Status Tokens:** Dedicated tokens for live matches (`#EF4444`), completed/verified results (`#22C55E`), and pending/warning states (`#F59E0B`).

```yaml
colors:
  electric-lime: "#A3E635"
  live-red: "#F87171"
  live-red-container: "#3B1219"
  success: "#22C55E"
  success-container: "#0E2E1C"
  warning: "#F59E0B"
  warning-container: "#332309"
  sport-cricket: "#38BDF8"
  sport-football: "#34D399"
  sport-badminton: "#F472B6"
  sport-basketball: "#FB923C"
  sport-volleyball: "#FACC15"
  sport-esports: "#A78BFA"
  light:
    primary: "#446900"
    on-primary: "#FFFFFF"
    primary-container: "#A3E635"
    on-primary-container: "#213600"
    secondary: "#496719"
    on-secondary: "#FFFFFF"
    secondary-container: "#C7EC8E"
    on-secondary-container: "#4D6C1D"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#F9F9FF"
    on-background: "#181C24"
    surface: "#F9F9FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F1F3FF"
    surface-container: "#EBEDFA"
    surface-container-high: "#E5E8F4"
    surface-container-highest: "#DFE2EE"
    on-surface: "#181C24"
    on-surface-variant: "#424936"
    outline: "#727A64"
    outline-variant: "#C2CAB0"
  dark:
    primary: "#CCFF80"
    on-primary: "#213600"
    primary-container: "#A3E635"
    on-primary-container: "#213600"
    secondary: "#AED278"
    on-secondary: "#213600"
    secondary-container: "#355102"
    on-secondary-container: "#A1C46B"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#0F131C"
    on-background: "#DFE2EE"
    surface: "#0F131C"
    surface-dim: "#0A0E16"
    surface-bright: "#353942"
    surface-container-lowest: "#0A0E16"
    surface-container-low: "#181C24"
    surface-container: "#1C2028"
    surface-container-high: "#262A33"
    surface-container-highest: "#31353E"
    on-surface: "#DFE2EE"
    on-surface-variant: "#9BA3B4"
    outline: "#646D7E"
    outline-variant: "#2C3340"
```

## Typography

TournaPro uses a two-font pairing: **Space Grotesk** for editorial display headings, KPI figures, and broadcast scoreboard numbers, and **Manrope** for UI controls, body copy, navigation, and dense data tables. All numeric scores, standings, and timestamps use `tabular-nums` for vertical alignment.

```yaml
typography:
  display-lg:
    fontFamily: "Space Grotesk"
    fontSize: 56px
    fontWeight: 700
    lineHeight: 62px
    letterSpacing: -1.2px
  display-lg-mobile:
    fontFamily: "Space Grotesk"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.6px
  display-md:
    fontFamily: "Space Grotesk"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 46px
    letterSpacing: -0.8px
  display-md-mobile:
    fontFamily: "Space Grotesk"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.4px
  headline-lg:
    fontFamily: "Space Grotesk"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.5px
  headline-md:
    fontFamily: "Space Grotesk"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.3px
  headline-sm:
    fontFamily: "Space Grotesk"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.2px
  title-lg:
    fontFamily: "Manrope"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Manrope"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Manrope"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Manrope"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Manrope"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Manrope"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Manrope"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Manrope"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.4px
```

## Layout & Spacing

Authenticated dashboards use a fixed 256px collapsible left sidebar paired with a fluid main workspace (`max-w-7xl`) on a 12-column grid with 24px gutters on desktop, collapsing to 16px gutters on tablet and single-column stacks on mobile. Public pages use a full-width section cadence with a 1280px max container and generous vertical breathing room.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 64px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy is established through tonal surface stepping (`surface-dim` `#0A0E16` -> `surface` `#0F131C` -> `surface-container` `#1C2028` -> `surface-container-high` `#262A33`) and crisp 1px `outline-variant` (`#2C3340`) borders rather than heavy drop shadows. Interactive hover states step up one container tier and brighten the border subtly.

## Shapes

Corner radii are disciplined and moderate, avoiding pill-shaped containers for large cards or overly sharp brutalist edges.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, athletic, and responsive. Button presses and tab switches resolve within 150ms; card hovers and sidebar transitions complete in 200–250ms with natural deceleration. All animations respect `prefers-reduced-motion` and animate only `transform`, `opacity`, and `color`.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

TournaPro speaks with the clarity of a seasoned tournament director: direct, energetic, and jargon-free.

- **Capitalisation:** Sentence case for all headings, navigation items, and buttons; uppercase only for compact 11px sport/status tags.
- **Button Labels:** Action-oriented verb phrases (`Create Tournament`, `Approve Roster`, `Record Score`, `Explore Tournaments`).
- **Numbers & Dates:** Always use `tabular-nums` for scores, standings, overs, and match times. Sample data is clearly marked as demo content where appropriate.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
