/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        slate: {
          50: '#f8fafc',
          100: '#f1f5f9',
          200: '#e2e8f0',
          300: '#cbd5e1',
          400: '#94a3b8',
          500: '#64748b',
          600: '#475569',
          700: '#334155',
          800: '#1e293b',
          900: '#0f172a',
          950: '#020617',
        },
        // Redesign tokens — values live in app/globals.css (:root), as RGB channels for /opacity support
        canvas: {
          DEFAULT: 'rgb(var(--c-bg) / <alpha-value>)',
          2: 'rgb(var(--c-bg-2) / <alpha-value>)',
        },
        surface: {
          DEFAULT: 'rgb(var(--c-surface) / <alpha-value>)',
          2: 'rgb(var(--c-surface-2) / <alpha-value>)',
          3: 'rgb(var(--c-surface-3) / <alpha-value>)',
        },
        ink: {
          DEFAULT: 'rgb(var(--c-text) / <alpha-value>)',
          muted: 'rgb(var(--c-muted) / <alpha-value>)',
          faint: 'rgb(var(--c-faint) / <alpha-value>)',
        },
        line: {
          DEFAULT: 'rgb(255 255 255 / 0.07)',
          strong: 'rgb(255 255 255 / 0.12)',
        },
        tone: {
          blue: 'rgb(var(--c-blue) / <alpha-value>)',
          yellow: 'rgb(var(--c-yellow) / <alpha-value>)',
          green: 'rgb(var(--c-green) / <alpha-value>)',
          rose: 'rgb(var(--c-rose) / <alpha-value>)',
          red: 'rgb(var(--c-red) / <alpha-value>)',
          primary: 'rgb(var(--c-primary) / <alpha-value>)',
          indigo: 'rgb(var(--c-indigo) / <alpha-value>)',
          purple: 'rgb(var(--c-purple) / <alpha-value>)',
          pink: 'rgb(var(--c-pink) / <alpha-value>)',
          lav: 'rgb(var(--c-lav) / <alpha-value>)',
        },
        // Event types: meeting = purple, task = blue, note = yellow
        type: {
          meeting: 'rgb(var(--c-meeting) / <alpha-value>)',
          task: 'rgb(var(--c-blue) / <alpha-value>)',
          note: 'rgb(var(--c-yellow) / <alpha-value>)',
        },
      },
      fontFamily: {
        display: ['var(--font-display)'],
        body: ['var(--font-body)'],
      },
      borderRadius: {
        'tm-sm': '10px',
        tm: '14px',
        'tm-lg': '20px',
      },
      backgroundImage: {
        grad: 'var(--grad)',
        'grad-nav': 'var(--grad-nav)',
        'grad-avatar': 'var(--grad-avatar)',
      },
      boxShadow: {
        card: 'var(--shadow-card)',
      },
      animation: {
        'pulse': 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [],
};
