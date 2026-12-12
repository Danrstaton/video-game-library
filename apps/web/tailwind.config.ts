import type { Config } from 'tailwindcss';

// Mirrors the inline Tailwind config that shipped with the legacy single-file
// app. Same fonts, same custom palettes — the visual regression baselines
// from PR 2.3 require the emitted CSS to be byte-identical for any class
// the legacy code already uses.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx,js,jsx}'],
  theme: {
    extend: {
      screens: {
        // Any touchscreen: the app fills the screen edge to edge rather than
        // sitting in the 448pt phone column (the folded Duo's outer display
        // is 466pt, which left a 9pt strip each side and cut shelves short).
        // Listed before `wide` so wide: classes win where both match.
        touch: { raw: '(pointer: coarse)' },
        // Large touch screens: the unfolded iPhone Duo inner display (~669pt
        // wide portrait, ~951pt landscape) and iPads. Gated on a coarse
        // pointer so desktop browsers keep the phone-width column (and its
        // visual-regression baselines) while the Duo's 5.4" outer display
        // (~466pt) and regular iPhones stay on the narrow layout.
        wide: { raw: '(min-width: 600px) and (pointer: coarse)' },
      },
      fontFamily: {
        serif: ['Lora', 'Georgia', 'serif'],
        sans: ['Inter', '-apple-system', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: {
          950: '#0a0a0c',
          900: '#101014',
          800: '#16161c',
          700: '#1d1d25',
          600: '#2a2a34',
        },
        gold: {
          DEFAULT: '#d4a574',
          soft: '#c9a572',
          deep: '#a8814f',
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
