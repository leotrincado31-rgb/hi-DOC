import type { Config } from 'tailwindcss';
// Sistema visual "Consola profesional": azul noche + turquesa de acento, lienzo gris frío, bordes finos.
export default {
  content: ['./src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: { 50: '#EAF1FB', 100: '#D5E3F7', 200: '#B0CBEF', 500: '#1766C8', 600: '#1259AF', 700: '#0F4A92', 800: '#0C2140', 900: '#0A1930' },
        teal: { 400: '#3FE0C5', 500: '#19D3B5', 600: '#0B9C84', 700: '#0B7F6C' },
        slate: { 50: '#F6F8FB', 100: '#EEF2F7', 200: '#DCE3EC', 300: '#C5CFDD', 400: '#8C9BB5', 500: '#62718B', 600: '#475672', 700: '#344159', 800: '#1E2B42', 900: '#0E1A2E' },
        ink: '#0E1A2E', mist: '#EDF1F6',
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: { card: '0 1px 2px rgba(10,25,48,.04)', pop: '0 10px 30px -12px rgba(10,25,48,.35)' },
      borderRadius: { xl2: '14px' },
    },
  },
  plugins: [],
} satisfies Config;
