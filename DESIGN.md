# DESIGN.md - DapurSimpan

## Design Read
Reading this as: Warm Editorial Indonesian culinary notebook (inspired by NYT Cooking and Kinfolk Table), built for home cooks saving recipes from social media on mobile and desktop. Warm unbleached linen paper, expressive editorial serif titles paired with crisp UI sans-serif, herb green from the mortar-and-pestle logo accented sparingly with warm terracotta spice, and calm hairline structure without heavy colored header blocks or uniform pill shapes. Dial **ENERGY 2 / RHYTHM 3 / MOTION 1**.

## Identity
- **Product Name:** DapurSimpan
- **Logo / Mark:** Mortar-and-pestle (`cobek`) green camera recipe mark (`public/logo.png`, PWA `192px`, `512px`, `maskable 512px`, rounded tab favicons).
- **Identity Motif:** Warm linen paper canvas (`#FAF6EF`), Fraunces editorial serif recipe titles and step numerals (`01`, `02`, `03`), thin editorial hairline rules, underline tab navigation instead of segmented pill boxes, and cast-iron slate (`#1F241F`) reserved for kitchen focus bars.

## Palette (WCAG AA/AAA Verified via contrast-check.py)

### Light Mode (Warm Recipe Paper - Default)
- Canvas: `#FAF6EF`
- Surface / Sheet: `#FFFDF9`
- Subtle Fill / Input Tint: `#F2ECE1`
- Primary Ink (Roasted Espresso): `#1F1B16` (15.89:1 on canvas, 16.85:1 on surface)
- Secondary Ink (Warm Umber): `#595147` (7.24:1 on canvas, 7.68:1 on surface, 6.63:1 on subtle)
- Hairline Divider: `#E5DDD0`
- Interactive Control Border: `#82786B` (4.02:1 on canvas, 4.26:1 on surface, passes 3:1 non-text)
- Primary Accent (Herb Leaf Green): `#1F5C38` with `#FFFDF9` ink (7.81:1), hover `#17472B` (10.48:1), text link `#1B5232` (8.48:1 on canvas)
- Soft Accent Surface: `#E7F2E9` with `#16462A` ink (9.40:1)
- Warm Spice Accent (Terracotta): `#A13E14` (6.06:1 on canvas, 6.43:1 on surface)
- Semantic `Estimasi AI` / Duplicate Match Surface: `#F8EAD6` with `#75320B` ink (8.00:1)
- Kitchen Focus Bar (Cast-Iron Slate): `#1F241F` with `#FAF6EF` ink (14.65:1) and `#D5D0C7` secondary ink (10.28:1)
- Semantic Error: `#A82015` on `#FDF2F0` (6.64:1), border `#C83E32`

### Dark Mode (Warm Night Kitchen - Working Toggle)
- Canvas (Cast-Iron Stone): `#151412`
- Surface / Sheet: `#1E1C19`
- Subtle Fill / Input Tint: `#282520`
- Primary Ink (Warm Cream): `#F5F0E6` (16.21:1 on canvas, 14.97:1 on surface)
- Secondary Ink (Sandstone): `#B8AFA2` (8.50:1 on canvas, 7.85:1 on surface, 7.04:1 on subtle)
- Hairline Divider: `#332F29`
- Interactive Control Border: `#827A6E` (4.01:1 on surface, passes 3:1 non-text)
- Primary Accent (Fresh Pandan): `#52C27A` with `#0D1810` ink (8.10:1), hover `#6BD490`, text link `#73D695` (9.54:1 on surface)
- Soft Accent Surface: `#1A3323` with `#C3F0D1` ink (10.84:1)
- Warm Spice Accent: `#F08A54` (6.86:1 on surface)
- Semantic `Estimasi AI` / Duplicate Match Surface: `#3A2814` with `#FCD9A8` ink (10.46:1)
- Kitchen Focus Bar: `#26231E` with `#F5F0E6` ink (13.78:1) and `#C5BDB1` secondary ink
- Semantic Error: `#FCA5A5` on `#361918` (8.45:1), border `#F87171`

## Typography
- **Editorial Serif (`--font-editorial`):** `Fraunces` (optical-size soft serif for `<h1>`, recipe titles, editorial section headings, fallback cookbook covers, and large cooking step numerals).
- **UI & Utility Sans (`--font-jakarta`):** `Plus Jakarta Sans` (clear Indonesian readability for body prose, ingredients, inputs, and controls).
- **Numerals:** `tabular-nums` on servings, scaled ingredient quantities, durations, similarity percentages, and step countdown timers.

## Geometry, Elevation, Motion
- **Deliberate Radius Hierarchy (R-11):** `rounded-md` (6px) for compact status tags, `rounded-lg` (8px) for buttons, inputs, textareas, and secondary panels, `rounded-xl` (12px) for editorial cards and recipe sheets, and `rounded-full` reserved strictly for circular `+`/`-` portion steppers and small `#tag` chips. Primary navigation and view switchers use hairline underline tabs (`border-b-2`) rather than pill capsules.
- **Shadows:** Flat 1px warm hairline boundaries on all resting cards; subtle elevation shadow reserved strictly for fixed mobile bottom dock, floating Cooking Mode launch bar, and modal dialogs.
- **Glass / Glow:** Zero glassmorphism, zero glow.
- **Motion (Dial 1):** 150ms color, border, and subtle cover image hover transitions only, disabled under `prefers-reduced-motion: reduce`.
- **Icons:** Minimal custom SVG icons in `src/components/icons.tsx` (no generic AI sparkles/stars/robots, no decorative emojis).
