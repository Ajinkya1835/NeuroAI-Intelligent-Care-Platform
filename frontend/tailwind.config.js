/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}'
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Atkinson Hyperlegible"', 'system-ui', 'sans-serif']
      },
      colors: {
        brand: {
          50: '#f0f6f9',
          100: '#d9e8ef',
          200: '#b3d1df',
          300: '#8dbacf',
          400: '#67a3bf',
          500: '#4a8fa8',
          600: '#2c5368',
          700: '#234253',
          800: '#1a313e',
          900: '#112029'
        },
        ink: {
          DEFAULT: '#1f2933',
          2: '#374151'
        },
        muted: '#64748b',
        canvas: '#f8fafc',
        line: {
          DEFAULT: '#e2e8f0',
          soft: '#f1f5f9'
        },
        sun: {
          DEFAULT: '#fbbf24',
          50: '#fffbeb',
          100: '#fef3c7',
          200: '#fde68a',
          soft: '#fef9e7'
        },
        peach: {
          DEFAULT: '#fb923c',
          50: '#fff7ed',
          100: '#ffedd5',
          soft: '#fff4e6'
        },
        lilac: {
          DEFAULT: '#a78bfa',
          50: '#f5f3ff',
          100: '#ede9fe',
          200: '#ddd6fe',
          700: '#6d28d9',
          800: '#5b21b6',
          soft: '#f3efff'
        },
        rose: {
          50: '#fff1f2',
          100: '#ffe4e6',
          200: '#fecdd3',
          400: '#f87171',
          500: '#ef4444',
          600: '#dc2626',
          700: '#b91c1c',
          800: '#991b1b',
          900: '#7f1d1d',
          950: '#4c0515'
        },
        emerald: {
          50: '#ecfdf5',
          100: '#d1fae5',
          400: '#34d399',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
          800: '#065f46',
          900: '#064e3b',
          950: '#022c22'
        },
        amber: {
          50: '#fffbeb',
          100: '#fef3c7',
          200: '#fde68a',
          400: '#fbbf24',
          500: '#f59e0b',
          700: '#b45309',
          800: '#92400e',
          900: '#78350f',
          950: '#451a03'
        },
        violet: {
          200: '#ddd6fe',
          800: '#5b21b6'
        },
        orange: {
          500: '#f97316',
          800: '#9a3412'
        },
        slate: {
          100: '#f1f5f9',
          300: '#cbd5e1',
          700: '#334155'
        }
      },
      boxShadow: {
        card: '0 1px 3px 0 rgb(0 0 0 / 0.04), 0 1px 2px -1px rgb(0 0 0 / 0.04)',
        pop: '0 10px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.08)'
      },
      borderRadius: {
        '3xl': '1.5rem',
        '4xl': '2rem'
      },
      animation: {
        'fade-in': 'fadeIn 0.2s ease-out',
        'slide-up': 'slideUp 0.25s ease-out'
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' }
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' }
        }
      }
    }
  },
  plugins: []
};