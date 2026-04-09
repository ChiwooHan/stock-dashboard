import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Terminal surface hierarchy
        surface: {
          base:     '#08080f',
          panel:    '#0d0d18',
          card:     '#121220',
          hover:    '#18182a',
          active:   '#1e1e30',
        },
        border: {
          DEFAULT: '#1a1a2e',
          muted:   '#131326',
          bright:  '#252540',
        },
      },
      fontFamily: {
        mono: ['var(--font-mono)', 'ui-monospace', 'Menlo', 'monospace'],
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [],
};

export default config;
