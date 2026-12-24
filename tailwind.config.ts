import type { Config } from 'tailwindcss'
import plugin from 'tailwindcss/plugin.js'
import { colorVars, themeCss } from './src/theme/palettes.ts'

/** Colours live in src/theme/palettes.ts, one set per theme. */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: colorVars(' / <alpha-value>'),
      fontFamily: {
        display: ['"Big Shoulders Display"', 'Impact', 'system-ui', 'sans-serif'],
        // 炎 watermark only; every phone OS ships one of these CJK fonts.
        jp: ['"Noto Sans JP"', '"Hiragino Sans"', '"Hiragino Kaku Gothic ProN"', '"Yu Gothic"', '"Noto Sans CJK JP"', 'sans-serif'],
        sans: ['"Manrope Variable"', 'Manrope', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      borderRadius: {
        'card-sm': '18px',
        card: '20px',
        'card-lg': '22px',
        btn: '14px',
        'btn-sm': '12px',
      },
      spacing: {
        tabbar: '84px',
        touch: '44px',
      },
      maxWidth: {
        app: '430px',
      },
      minHeight: {
        touch: '44px',
      },
      minWidth: {
        touch: '44px',
      },
      transitionTimingFunction: {
        // Quick to start, soft to land: screens, sheets and bars.
        liquid: 'var(--ease-liquid)',
        // Goes slightly past and settles: ticks and switches.
        spring: 'var(--ease-spring)',
      },
      keyframes: {
        shimmer: {
          '0%': { opacity: '0.55' },
          '50%': { opacity: '0.9' },
          '100%': { opacity: '0.55' },
        },
        // Barcode scan line sweeping inside the scan frame.
        // Transform only (no layout per frame), so the scan line runs on the GPU compositor.
        scanline: {
          '0%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(100%)' },
          '100%': { transform: 'translateY(0)' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.4s ease-in-out infinite',
        scanline: 'scanline 2.4s ease-in-out infinite',
      },
    },
  },
  plugins: [plugin(({ addBase }) => addBase(themeCss()))],
} satisfies Config
