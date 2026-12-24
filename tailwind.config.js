/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        canvas: 'var(--canvas)',
        surface: 'var(--surface)',
        elevated: 'var(--elevated)',
        ink: 'var(--ink)',
        muted: 'var(--muted)',
        line: 'var(--line)',
        water: 'var(--water)',
        'water-soft': 'var(--water-soft)',
        deep: 'var(--deep)',
        paid: 'var(--paid)',
        'paid-soft': 'var(--paid-soft)',
        sun: 'var(--sun)',
        'sun-ink': 'var(--sun-ink)',
        'sun-soft': 'var(--sun-soft)',
        overdue: 'var(--overdue)',
        'overdue-soft': 'var(--overdue-soft)',
        scenario: 'var(--scenario)',
        'scenario-soft': 'var(--scenario-soft)',
      },
      borderRadius: {
        ctrl: '8px',
        panel: '14px',
        sheet: '24px',
      },
    },
  },
  plugins: [],
};
