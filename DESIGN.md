---
name: Wayfarer Nomination Helper
description: A nomination checked like post at a postal desk; the photo is the stamp, the verdict is the postmark.
colors:
  cancellation-ink: "#16254A"
  ink-secondary: "#44526F"
  airmail-ground: "#E8EFF6"
  stamp-paper: "#FFFFFF"
  hairline: "#C7D2E0"
  postal-red: "#B3261E"
  postal-red-pressed: "#8F1E18"
  verdict-strong: "#1C7342"
  verdict-possible: "#CF5A0A"
  verdict-unlikely: "#B3261E"
  tint-strong: "#E3F1E8"
  tint-possible: "#FBEFD9"
  tint-unlikely: "#FBE6E4"
  focus: "#2F6BDE"
typography:
  ui:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Noto Sans, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.3
  section:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    letterSpacing: "0.06em"
  postmark:
    fontFamily: "Barlow Condensed (self-hosted as Postmark), Arial Narrow, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.04em"
rounded:
  control: "10px"
  sheet: "12px"
  action: "14px"
spacing:
  page: "16px"
  field: "14px"
  group: "22px"
components:
  button-primary:
    backgroundColor: "{colors.postal-red}"
    textColor: "{colors.stamp-paper}"
    rounded: "{rounded.action}"
    height: "54px"
  button-primary-hover:
    backgroundColor: "{colors.postal-red-pressed}"
  button-quiet:
    backgroundColor: "{colors.stamp-paper}"
    textColor: "{colors.cancellation-ink}"
    rounded: "{rounded.action}"
    height: "48px"
  segmented-option-selected:
    backgroundColor: "{colors.cancellation-ink}"
    textColor: "{colors.stamp-paper}"
    rounded: "{rounded.control}"
    height: "48px"
  copy-button:
    backgroundColor: "{colors.stamp-paper}"
    textColor: "{colors.cancellation-ink}"
    rounded: "{rounded.control}"
    height: "46px"
  header-band:
    backgroundColor: "{colors.cancellation-ink}"
    textColor: "{colors.stamp-paper}"
---

# Design System: Wayfarer Nomination Helper

## Overview
A working phone tool dressed by one world: the postal desk. Everything structural is a standard mobile form (header, sheets of fields, a sticky action dock); the world contributes palette, the perforated stamp frame around the photo, and the postmark that delivers the verdict. Light only: it is used outdoors in Malaysian sun, one-handed.

## Colors
Restrained on a committed shell: the navy header band and all text carry cancellation ink; the ground is pale airmail blue; white sheets hold fields.

### Named Rules
- **One red.** Postal red belongs to the primary action only. The postmark takes the verdict's color (green, amber, red), so red on screen always means "do this" or "unlikely".
- **State colors only on marks.** Green/amber/red appear on check badges, the postmark and the verdict word, never as panel fills beyond their pale tints.

## Typography
System sans for all UI (Latin, Malay and Chinese render natively). The self-hosted condensed face appears only in the postmark and the verdict word.

### Hierarchy
Verdict word (postmark face, 2.25rem, uppercase) → sheet labels (600, 0.9375rem) → body (1rem) → section headings (0.8125rem uppercase, tracked) → notes (0.8125rem secondary).

## Layout
Single column, max 560px, 16px page gutters. Form groups separated by 22px; fields inside a sheet divided by hairlines. Primary action lives in a sticky bottom dock within thumb reach; the result view swaps in place of the form.

## Elevation & Depth
Flat. Depth comes from the stamp's perforated cut edge and white sheets on the tinted ground; no shadows.

## Shapes
10px controls, 12px sheets, 14px dock buttons. The stamp is the one non-rectangular edge (perforations cut with a CSS mask, 16px pitch).

## Components
- **Stamp:** white paper with perforated edge, dashed inner frame, photo at 4:5. Empty, it is the photo picker.
- **Postmark:** double ring, three wavy cancellation lines, WAYFARER / verdict / date, ink-textured, struck on with a 420ms ease-out (scale and blur settle).
- **Segmented yes/no/not sure:** three 48px options; selected fills with cancellation ink.
- **Check list:** rows with a round tinted badge and a line-icon; title plus one-line note.
- **Numbered steps:** a ringed number (fills green when done) beside a bold step and one-line note. Used where order matters: the own-AI-app path and the trainer setup guide. The own-AI path stays collapsed behind a full-width row until tapped, so it never reads as a required step.
- **Settings button:** a 54px navy rounded-square button fixed at the bottom right, within thumb reach. On Check it floats just above the action dock (lifted by the dock's live height), so the primary button stays full width; the Check page ends at the dock. A small red dot marks admin mode.
- **Two tabs:** Check and Library. "Mine" is an icon-only round toggle at the right of All / Accepted / Rejected (red when on). It combines with search and the status chips, and shows your own nominations, private ones included, with outcome buttons. Trainer setup and recovery live in Settings sub-pages.
- **Settings page:** full page with a navy top bar (Back, title). The list uses grouped rows (icon, label, chevron); each action opens its own sub-page, so only one task shows at a time. The ID card shows the trainer name and full trainer code. Admin mode shows a navy card with a seal instead of the sign-in row. Language lives only in the header.
- **Trainer code walkthrough:** a schematic phone whose screens follow Pokémon GO's layout, measured from real screenshots (tab positions and weights, ADD FRIEND row, code row with copy and refresh icons, QR box, SHARE CODE pill) and its colour feel (mint-white ground, teal icons and pills, dark-teal text). Icons are self-drawn; no game artwork, avatars or logos; placeholder name and code. The rest of the site keeps the postal look. that plays four scenes: map avatar, FRIENDS tab, ADD FRIEND, copy icon next to the code. A red "finger" dot glides to each target and taps with a ripple; the last tap shows a green "Copied" toast. Captions carry the instructions; dots, prev/next and pause give control; reduced motion shows static steps. New users see it first, in a "Get started" page with Skip.
- **Draft field:** label, live character count against Wayfarer's limit, text, full-width copy button that inverts to "Copied".

## Do's and Don'ts
- Do keep every tap target at least 46px high and the primary action in the bottom dock.
- Do keep the world to the stamp and postmark; controls stay standard.
- Don't use the postmark face for labels, buttons or body text.
- Don't add a second red element or decorative color fields.
- Don't use emoji or text glyphs as icons; use the inline line-icon set (2px stroke).
