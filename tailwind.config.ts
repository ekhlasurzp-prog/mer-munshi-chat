import type { Config } from 'tailwindcss'
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Light theme taken from the two blue leaves of the Songjog logo.
      // Names are kept from the old theme: navy = backgrounds, gold = brand blue, silver = text.
      colors: {
        navy: { 950: '#F4F7FF', 900: '#FFFFFF', 800: '#EAF1FF', 700: '#D6E2FA' },
        gold: { 200: '#2A5FC7', 400: '#3F7BE0', 600: '#2557B8' },
        bubble: '#3F7BE0',
        emerald: { 300: '#0F7A3A', 400: '#16A34A', 500: '#16A34A', 600: '#15803D' },
        red: { 300: '#C62F3A', 400: '#D9434E', 500: '#E5484D' },
        silver: { 100: '#17264A', 300: '#4A5878', 500: '#6F7C9C' },
      },
      fontFamily: {
        display: ['Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        gold: '0 18px 60px rgba(63,123,224,.28)',
        soft: '0 6px 24px rgba(48,92,180,.10)',
      },
    },
  },
  plugins: [],
} satisfies Config
