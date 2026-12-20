# Visual Design System

**Maison du Désir** uses an editorial dual-theme system combining **Blush Paper** (Light Mode) and **Midnight Crimson** (Dark Mode). Both themes share the same typography, 90px/300px editorial geometry, custom cross-browser form controls, and asymmetric magazine cadence while adjusting surfaces, accents, and shader pigments cleanly.

---

## Theme Switching Behavior

```mermaid
flowchart TD
    Boot["Initial HTML Parse (Pre-Hydration Inline Script)"] --> CheckStore{"Saved preference in localStorage?"}
    CheckStore -->|"light"| Light["Apply .light on <html> (#fce1e3)"]
    CheckStore -->|"dark"| Dark["Apply .dark on <html> (#0e1736)"]
    CheckStore -->|"absent / system"| OS{"OS prefers-color-scheme: dark?"}
    OS -->|No| Light
    OS -->|Yes| Dark
    Light --> Shader["Update WebGL Shader Uniforms + theme-color"]
    Dark --> Shader
```

- **Storage key:** `maison-du-desir:theme` (`'light' | 'dark'`, or omitted for `'system'`), implemented in `lib/client/theme.ts`.
- **Pre-paint script:** Inline script in `app/layout.tsx` sets `html.dark` or `html.light` synchronously before first paint to prevent light/dark flashes.
- **UI Toggle:** Accessible `<ThemeToggle />` (`components/theme-toggle.tsx`) is available in both the main salon header and every standalone header (`/setup`, `/login`, `/2fa`, `/settings`).

---

## Color Palette Tokens (`app/globals.css`)

Never hardcode light-only or dark-only hex colors in components. Reference semantic CSS variables defined on `:root` (Blush Paper) and overridden on `html.dark` (Midnight Crimson):

| Token Role | Blush Light (`:root`) | Midnight Dark (`html.dark`) | Usage |
| --- | --- | --- | --- |
| `--surface-canvas` | `#fce1e3` | `#0e1736` | Primary editorial page & modal background |
| `--surface-raised` | `#ffffff` | `#182448` | Elevated image bleeds, error banners, secondary surfaces |
| `--surface-interactive` | `#f7d0d4` | `#243058` | Hover states, secondary buttons, subtle tracks |
| `--surface-input` | `rgba(255, 255, 255, 0.78)` | `rgba(24, 36, 72, 0.86)` | Inputs, textareas, custom select triggers |
| `--surface-header` | `rgba(252, 225, 227, 0.88)` | `rgba(14, 23, 54, 0.88)` | Sticky glass header & correspondence composer bar |
| `--ink-heading` | `#c02b3d` | `#ff8797` | Display titles, headings, active labels, numerals |
| `--ink-body` | `#941e31` | `#fce1e3` | Body copy, input text, literary dialogue |
| `--ink-muted` | `#8a1b2f` | `#d9cedc` | Metadata, helper text, secondary descriptions, placeholders |
| `--accent-primary` | `#c02b3d` | `#ff8797` | Primary coral pill actions, progress fills, user bubbles |
| `--ink-on-accent` | `#ffffff` | `#0e1736` | High-contrast label text on `--accent-primary` |
| `--focus-ring` | `#7c1427` | `#ffb6c1` | Accessible `focus-visible` indicator |
| `--plate-bg` | `#0e1736` | `#080f27` | Angled Midnight Plate (Memory Vault & Recovery Vault) |
| `--plate-text` | `#fce1e3` | `#fce1e3` | Primary copy inside dark plates |
| `--plate-accent` | `#ff8797` | `#ff8797` | Accents & section numerals inside dark plates |

*(Exception: the 2FA TOTP QR code container on `/2fa` intentionally retains `#0e1736` modules on `#ffffff` so camera scanners decode reliably in both themes.)*

---

## Typography & Geometry

Fonts are stored locally under `public/fonts/` and never fetched over external CDNs at build or runtime (see [public/fonts/NOTICE.md](public/fonts/NOTICE.md)):

| Role | Font Family | Notes |
| --- | --- | --- |
| Display & headings | **Sansita** | Bold `700`; computed max display `78.75px` (`51.3px` at `390px` viewport) |
| Body & controls | **Nunito Sans** | Weights `400`, `600`, `700`; `18px` root computes `.type-body` to `20.25px` |
| Literary prose | **Lora** | Normal & italic; CSS alias `.font-prose-clarkson` maps directly to Lora |

Geometry & motion primitives:
- **Main content width:** `1200px` max with responsive gutters (`11/15/28/40/48/58/86/95/144px` rhythm).
- **Signature radii:** `90px` portrait & editorial cards (`.shape-90`), `300px` pill controls, `48px` correspondence vessels.
- **Custom cross-browser controls:** Native `<select>` dropdowns, range sliders, and checkboxes are replaced/styled consistently via `BlushSelect` (`components/ui/blush-select.tsx`), `.coral-range`, and `.blush-checkbox` across Chromium, Firefox, and WebKit.
- **Invisible scrollbars with preserved scrolling:** `.no-scrollbar` removes visual scrollbar chrome in drawers, message streams, and textareas while preserving touch, wheel, trackpad, and keyboard scrolling.

---

## Atmospheric Canvas & Audio

- **GLSL Paper Shader (`components/blush-shader-canvas.tsx`):** Parameterized uniforms (`u_paper`, `u_silk`, `u_wash`, `u_ink`) switch live between Blush Paper and Midnight Crimson pigments without unmounting `<canvas>`. Handles `webglcontextlost` / `webglcontextrestored` cleanly, honors `Still Cotton` / `prefers-reduced-motion`, and falls back to `.paper-fallback-canvas` if WebGL is unavailable.
- **Audio Engine (`components/atelier-audio.tsx`):** Synthesizes subtle mechanical/ink sound cues using Web Audio with zero external audio assets and defaults to **muted**.
