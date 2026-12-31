# Known Issues

## Lint warnings in generated shadcn/ui files

**Rule:** `react-refresh/only-export-components`

**Files:**
- `src/components/ui/badge.tsx`
- `src/components/ui/button.tsx`
- `src/components/ui/form.tsx`
- `src/components/ui/navigation-menu.tsx`
- `src/components/ui/sidebar.tsx`
- `src/components/ui/sonner.tsx`
- `src/components/ui/toggle.tsx`
- `src/components/assessment/TherapistPanel.tsx`
- `src/components/phone/WrongAppScreens.tsx`
- `src/components/FontSizeSetup.tsx`
- `src/pages/Assessment.tsx`
- `src/pages/Dashboard.tsx`

**Cause:** These files export both a React component and non-component values (constants, utility functions, type aliases). The `react-refresh/only-export-components` warning fires because Vite's React Refresh plugin cannot hot-reload a module that mixes component and non-component exports — it must reload the whole module instead.

**Impact:** Development-only HMR limitation. No effect on production builds or test suites.

**Resolution:** Splitting each mixed file is a large refactor with no functional benefit. These warnings are intentionally left in place. All other lint errors must remain at zero.

## `react-hooks/exhaustive-deps` warning in Assessment.tsx

`src/pages/Assessment.tsx:468` — `currentModule` and `currentStep` are derived from `session` (which IS in the dep array). Adding them would cause infinite re-renders.
