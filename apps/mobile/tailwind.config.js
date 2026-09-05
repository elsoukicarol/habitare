/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.tsx', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        // Canonical design-system names
        canvas: '#ECEBE6',
        surface: '#FFFFFF',
        'surface-alt': '#F5F4F0',
        hairline: '#E7E5DE',
        sub: '#8B8A83',
        faint: '#B6B4AC',
        dark: '#100F14',
        // Back-compat aliases → new palette
        bg: '#ECEBE6',
        paper: '#FFFFFF',
        'paper-warm': '#F5F4F0',
        ink: {
          DEFAULT: '#15141A',
          soft: '#15141A',
          mute: '#8B8A83',
          faint: '#B6B4AC',
        },
        line: {
          DEFAULT: '#E7E5DE',
          soft: '#EFEDE7',
        },
        accent: {
          DEFAULT: '#4B45E0',
          soft: '#ECEBFC',
        },
        // Status palette
        open: { DEFAULT: '#C98A18', soft: '#F8EDD2' },
        acknowledged: { DEFAULT: '#2A7BC8', soft: '#DFECFA' },
        'in-progress': { DEFAULT: '#0E9C93', soft: '#D5F0ED' },
        resolved: { DEFAULT: '#2E9E5B', soft: '#DCF0E2' },
        // Semantic aliases (sourced from status palette)
        ok: { DEFAULT: '#2E9E5B', soft: '#DCF0E2' },
        warn: { DEFAULT: '#C98A18', soft: '#F8EDD2' },
        danger: { DEFAULT: '#E23B3B', soft: '#FBDDDD' },
        info: { DEFAULT: '#2A7BC8', soft: '#DFECFA' },
        // Priority
        'prio-low': '#8A9A90',
        'prio-medium': '#4B45E0',
        'prio-high': '#D97A1E',
        'prio-urgent': '#E23B3B',
      },
      spacing: {
        0: '0px',
        1: '4px',
        2: '8px',
        3: '12px',
        4: '16px',
        5: '20px',
        6: '24px',
        8: '32px',
        10: '40px',
        12: '48px',
      },
      borderRadius: {
        xs: '4px',
        sm: '6px',
        md: '8px',
        lg: '10px',
        xl: '12px',
        '2xl': '14px',
        '3xl': '16px',
        '4xl': '20px',
        '5xl': '28px',
        card: '22px',
        input: '15px',
        button: '16px',
        pill: '999px',
      },
      fontFamily: {
        display: ['BricolageGrotesque'],
        'display-bold': ['BricolageGrotesque-Bold'],
        body: ['Inter'],
        'body-medium': ['Inter-Medium'],
        'body-semibold': ['Inter-SemiBold'],
        mono: ['monospace'],
      },
    },
  },
  plugins: [],
};
