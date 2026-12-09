import type { Config } from 'tailwindcss';
export default {
  content: ['./src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: { 50:'#EEF5FF',100:'#D9E8FF',200:'#B6D2FF',500:'#2DA8FF',600:'#1A6FD6',700:'#12478F',800:'#0E3571',900:'#0B2A5B' },
        teal: { 400:'#3DD9C8', 500:'#14C8B4', 600:'#0EA595' },
        ink: '#0F1B2D', mist: '#F6F9FC',
      },
      fontFamily: { sans: ['Inter','system-ui','-apple-system','Segoe UI','sans-serif'] },
      boxShadow: { card: '0 1px 2px rgba(11,42,91,.06), 0 8px 24px -12px rgba(11,42,91,.18)' },
      borderRadius: { xl2: '18px' },
    },
  },
  plugins: [],
} satisfies Config;
