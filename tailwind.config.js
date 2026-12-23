/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      // Neutrale Graustufen (statt bläulichem Slate) für ein ruhiges, schwarzes Design
      colors: {
        slate: {
          50: '#f5f5f7',
          100: '#e5e5ea',
          200: '#d1d1d6',
          300: '#c7c7cc',
          400: '#a1a1a6',
          500: '#9a9aa0',
          600: '#636366',
          700: '#3a3a3c',
          800: '#2c2c2e',
          900: '#1c1c1e',
          950: '#0b0b0c',
        },
        best: '#ffd60a',
        // Die eine Akzentfarbe: wichtigster Knopf, heute dran, geschafft (light = Schrift auf dunklen Flächen, deep = Schrift auf hellen)
        goal: { DEFAULT: '#f58a42', light: '#f9b98c', dark: '#dc7530', deep: '#9a4a12' },
        // Cardio: Violett (Flächen), helles Violett für Schrift/Symbole auf Schwarz – siehe domain/palette.ts
        cardio: { DEFAULT: '#7d5bd9', light: '#b9a3ff' },
      },
      borderRadius: { card: '1.5rem' },
      // Bewegung: iOS-ähnliche Kurven, kurz und weich
      transitionTimingFunction: { ios: 'cubic-bezier(0.32, 0.72, 0, 1)', out: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      keyframes: {
        'page-fade': { from: { opacity: '0' }, to: { opacity: '1' } },
        'fade-in': { from: { opacity: '0', transform: 'translateY(4px)' }, to: { opacity: '1', transform: 'none' } },
        'page-in': { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'none' } },
        'sheet-up': { from: { transform: 'translateY(100%)' }, to: { transform: 'none' } },
        'sheet-down': { from: { transform: 'none' }, to: { transform: 'translateY(100%)' } },
        'backdrop-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'backdrop-out': { from: { opacity: '1' }, to: { opacity: '0' } },
        'slide-up': { from: { opacity: '0', transform: 'translateY(16px) scale(0.98)' }, to: { opacity: '1', transform: 'none' } },
        pop: { '0%': { transform: 'scale(1)' }, '40%': { transform: 'scale(1.18)' }, '100%': { transform: 'scale(1)' } },
      },
      animation: {
        'fade-in': 'fade-in 200ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'page-in': 'page-in 260ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'sheet-up': 'sheet-up 420ms cubic-bezier(0.32, 0.72, 0, 1) both',
        'sheet-down': 'sheet-down 260ms cubic-bezier(0.32, 0.72, 0, 1) both',
        'backdrop-in': 'backdrop-in 300ms ease-out both',
        'backdrop-out': 'backdrop-out 260ms ease-in both',
        'slide-up': 'slide-up 320ms cubic-bezier(0.22, 1, 0.36, 1) both',
        pop: 'pop 320ms cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
};
