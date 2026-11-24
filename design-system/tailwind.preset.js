/**
 * Adein Tailwind preset — only needed if the app uses Tailwind.
 * Values point at the CSS variables in tokens.css (import tokens.css globally first).
 *   Tailwind v3: module.exports = { presets: [require('./tailwind.preset.js')], ... }
 *   Tailwind v4: mirror these in an @theme block instead (see README).
 */
module.exports = {
  theme: {
    extend: {
      colors: {
        page: 'var(--bg-page)',
        sidebar: 'var(--bg-sidebar)',
        card: 'var(--surface-card)',
        menu: 'var(--surface-menu)',
        control: 'var(--surface-control)',
        sunken: 'var(--surface-sunken)',
        line: 'var(--line)',
        'line-subtle': 'var(--line-subtle)',
        border: 'var(--border)',
        'border-strong': 'var(--border-strong)',
        ink: { 1: 'var(--text-1)', label: 'var(--text-label)', 2: 'var(--text-2)', 3: 'var(--text-3)', faint: 'var(--text-faint)' },
        teal: { DEFAULT: 'var(--teal)', hover: 'var(--teal-hover)', ink: 'var(--teal-ink)', tint: 'var(--teal-tint)', ring: 'var(--teal-ring)', soft: 'var(--teal-soft)' },
        alert: { DEFAULT: 'var(--alert)', tint: 'var(--alert-tint)' },
        up: { DEFAULT: 'var(--up)', tint: 'var(--up-tint)' },
        series: { 1: 'var(--series-1)', 2: 'var(--series-2)', 3: 'var(--series-3)', 4: 'var(--series-4)', 5: 'var(--series-5)', other: 'var(--series-other)' },
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      fontSize: {
        'page-title': ['28px', { lineHeight: '36px', letterSpacing: '-0.02em', fontWeight: '600' }],
        kpi: ['30px', { lineHeight: '36px', letterSpacing: '-0.03em', fontWeight: '600' }],
        'card-title': ['15px', { lineHeight: '22px', fontWeight: '600' }],
        'kpi-label': ['15px', { lineHeight: '22px', fontWeight: '500' }],
        body: ['14px', '20px'],
        small: ['13px', '18px'],
        caption: ['12px', '16px'],
        overline: ['11px', { lineHeight: '16px', letterSpacing: '0.08em', fontWeight: '500' }],
      },
      borderRadius: { card: '14px', menu: '12px', control: '10px', segment: '7px', tag: '6px', badge: '5px' },
      boxShadow: { card: 'var(--shadow-card)', 'card-hover': 'var(--shadow-card-hover)', menu: 'var(--shadow-menu)' },
      maxWidth: { content: '1160px' },
      transitionTimingFunction: { out: 'var(--ease-out)', in: 'var(--ease-in)', 'in-out': 'var(--ease-in-out)' },
      transitionDuration: { press: '150ms', hover: '180ms', 'menu-in': '160ms', 'menu-out': '120ms', move: '220ms', swap: '240ms', roll: '280ms' },
    },
  },
};
