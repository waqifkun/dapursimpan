# DESIGN.md - DapurSimpan

## Design Read
Reading this as: mobile-first culinary utility web app for Indonesian home cooks who save recipes from social media, adopting the user-supplied curved-header overlapping sheet, 2-column compact visual card grid, and vertical dotted timeline layout in DapurSimpan's herb-green light/dark palette, dial **ENERGY 2 / RHYTHM 2 / MOTION 1**.

## Identity
- **Product Name:** DapurSimpan
- **Logo / Mark:** Geometric square monogram `DS` on herb green `#1B5E34` with crisp white letters (PWA 192px & 512px icons).
- **Identity Motif:** Curved solid herb-green header band (`--header-band`) meeting a `rounded-t-[28px]` overlapping content sheet, vertical dashed timeline rails with herb status dots for extraction progress and cooking steps, and `tabular-nums` on quantities and timers.

## Palette (WCAG AA/AAA Verified via contrast-check.py)

### Light Mode (Default)
- Canvas: `#F7F8F6`
- Surface / Card: `#FFFFFF`
- Subtle Input Surface: `#EFF2EE`
- Header Band: `#1B5E34` with `#FFFFFF` ink (7.79:1) and `#E6F4EA` secondary ink (6.86:1)
- Primary Ink: `#141815` (16.83:1 on canvas, 17.93:1 on card)
- Secondary Ink: `#4A544C` (7.40:1 on canvas, 7.88:1 on card)
- Hairline Divider: `#DCE1DD`
- Interactive Control Border: `#768279` (4.01:1 non-text contrast)
- Single Accent (Herb Green): `#1B5E34` with `#FFFFFF` ink (7.79:1), hover `#154A29` (10.28:1)
- Soft Accent Surface: `#E6F4EA` with `#144928` ink (9.18:1)
- Semantic `Estimasi AI` / Duplicate Match Badge: `#FEF3C7` with `#783F04` ink (7.51:1)
- Semantic Error: `#B91C1C` on `#FFFFFF` (6.47:1)

### Dark Mode (Working Toggle)
- Canvas: `#111512`
- Surface / Card: `#1A201C`
- Subtle Input Surface: `#232B26`
- Header Band: `#143D24` with `#F1F5F2` ink (11.08:1) and `#C8E6D2` secondary ink (9.12:1)
- Primary Ink: `#F1F5F2` (16.74:1 on canvas, 15.06:1 on card)
- Secondary Ink: `#B2BDB5` (9.51:1 on canvas, 8.55:1 on card)
- Hairline Divider: `#2A332D`
- Interactive Control Border: `#6F7F74` (3.92:1 non-text contrast)
- Single Accent (Bright Herb): `#4ADE80` with `#0A140D` ink (10.77:1), hover `#6EE7A0` (12.16:1); text links `#6EE7A0` (10.73:1+)
- Soft Accent Surface: `#163322` with `#B8F5CE` ink (11.10:1)
- Semantic `Estimasi AI` / Duplicate Match Badge: `#3D290A` with `#FDE68A` ink (11.09:1)
- Semantic Error: `#FCA5A5` on `#1A201C` (8.73:1)

## Typography
- **Font:** `Plus Jakarta Sans` (open counters and clear numerals for Indonesian recipe text and fractions on Android screens) with `system-ui` fallback.
- **Numerals:** `tabular-nums` on servings, scaled ingredient amounts, similarity percentages, and step timers.

## Geometry, Elevation, Motion
- **Deliberate Radius Hierarchy (R-11):** `rounded-md` (6px) for status badges and monogram, `rounded-xl` (12px) for tinted inputs and textareas, `rounded-2xl` (16px) for recipe cards and panels, `rounded-t-[28px]` for overlapping primary sheets, and `rounded-full` reserved strictly for primary CTAs, portion steppers, and filter chips.
- **Shadows:** Flat 1px bordered cards; subtle elevation shadow reserved strictly for fixed mobile bottom nav, sticky Cooking Mode bar, and modal dialogs.
- **Glass / Glow:** Zero glassmorphism, zero glow.
- **Motion (Dial 1):** 150ms color/border hover and active feedback only, disabled under `prefers-reduced-motion: reduce`.
- **Icons:** Custom minimal 1.75px square-cap SVG icons in `src/components/icons.tsx` (no generic AI sparkles/stars/robots, no decorative emojis).
