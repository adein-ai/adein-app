# Signup Restructure — Change Log

Track every change made as part of this restructure.

---

## 2026-11-20

- Installed `framer-motion` to power modern UI animations.
- Enhanced Landing Page (`app/page.tsx` & `app/landing.module.css`) with interactive animations:
  - Looping ambient breathing animations for the background teal glow patches (`glowOrbTop`, `glowOrbCenter`, `glowOrbBottom`).
  - Staggered entrances for hero typography, triad pillars, and call-to-actions.
  - Interactive engine sampling selector tabs with hover/tap feedback that link to the breakdown table.
  - Animated progress bars for LLM mention rates triggered on scroll (`whileInView`).
  - Card hover elevations (`whileHover={{ y: -4 }}`) across stat cards, process cards, and enterprise boxes.
  - Tactile micro-interactions on all primary and secondary buttons.
- Enhanced Auth Page (`app/auth/AuthForm.tsx` & `app/auth/styles.module.css`):
  - Added subtle floating animations for the auth background teal glows.
  - Smooth container entrance animation (`y: 20 -> 0`, `opacity: 0 -> 1`).
  - Animated form switching using Framer Motion `<AnimatePresence mode="wait">` with horizontal slide and fade between "Log in" and "Create account".
  - Smooth slide-down reveal for error and success alerts.
  - Staggered feature list reveals in the visual column.
- Maintained theme centralization:
  - Toggle controls available only on the Landing Page and Dashboard.
  - Login/signup page smoothly adapts to whichever theme is currently active.
- Verification:
  - `npx tsc --noEmit`: 0 errors.
  - `npm run build`: Production compilation passed across all 60 static and dynamic routes.
