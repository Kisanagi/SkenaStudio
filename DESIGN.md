# Skena IDE Design Direction

## Identity

- **Product:** Skena IDE (local-first desktop test automation studio for Web, API, Mobile, Desktop, and SQL).
- **Audience:** QA engineers and developers working in long sessions.
- **Visual Language:** Calm, high-contrast developer workspace anchored on the official Skena logo palette (deep navy canvas + Skena emerald accent).

## Dials

- **ENERGY 1 (Calm):** High information density, flat surfaces, minimal ornament.
- **RHYTHM 1 (Uniform):** Predictable IDE grid (top toolbar, resizable explorer, tabbed editor, resizable bottom panel).
- **MOTION 2 (Balanced — Owner Preference):** Fast hover/active tactile feedback, panel/modal transitions, and subtle click ripple (`useClickRipple`), all disabled under `prefers-reduced-motion: reduce`.

## Tokens

- **Dark Theme (Default):**
  - Surfaces: `--bg-root: #0f1117`, `--bg-surface: #161922`, `--bg-elevated: #1e2230`, `--border: #2a3042`.
  - Text: `--text-primary: #e5e7eb`, `--text-secondary: #9ca3af` (>= 4.5:1 AA).
  - Brand Accent: `--accent: #12b76a` with `--accent-fg: #05160e` (7.4:1 AAA contrast on primary buttons).
  - Semantic: `--success: #22c55e`, `--danger: #dc2626` (4.8:1 AA with `#ffffff`), `--warning: #f59e0b`.
- **Light Theme:**
  - Surfaces: `--bg-root: #f3f4f6`, `--bg-surface: #ffffff`, `--bg-elevated: #f9fafb`, `--border: #d1d5db`.
  - Brand Accent: `--accent: #0f7647` with `--accent-fg: #ffffff` (5.7:1 AA).
  - Danger: `--danger: #b91c1c` (6.4:1 AA with `#ffffff`).
- **Typography:** Native OS UI sans-serif (`13px` base) for low-fatigue IDE chrome; monospace (`Cascadia Code`, `Consolas`) strictly for code, locators, and execution logs.
- **Radius Scale:** `--radius-sm: 4px`, `--radius-md: 6px`, `--radius-lg: 10px`, `--radius-pill: 999px`.

## Rules

- All modals close with `Escape`; all interactive controls support keyboard navigation and `:focus-visible`.
- Icon-only buttons carry `aria-label`; avoid decorative emoji or generic AI sparkle icons outside clear technical metaphors.
- Empty states state what is missing and offer the primary next action.
