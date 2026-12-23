/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontSize: {
        xs: ['0.8125rem', '1.125rem'], sm: ['0.9375rem', '1.375rem'],
        base: ['1.0625rem', '1.5625rem'], lg: ['1.1875rem', '1.75rem'],
        xl: ['1.3125rem', '1.875rem'], '2xl': ['1.5625rem', '2rem'],
        '3xl': ['1.9375rem', '2.375rem'],
      },
      fontFamily: {
        sans: ['Inter Variable', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: {
        // Legacy token names are kept so existing pages keep working.
        ink: '#401A63',
        lime: '#C9A3DA',
        cream: '#F3EEF8',
        red: { brand: '#DC2626' },
        surface: '#F7F6FA',
        brand: {
          50: '#F7F3FB',
          100: '#EEE5F7',
          200: '#DDCBEE',
          300: '#C9A3DA',
          400: '#A874C4',
          500: '#8A4DB0',
          600: '#6F3A99',
          700: '#57297F',
          800: '#401A63',
          900: '#2B1046',
          950: '#1D0A31',
        },
      },
      boxShadow: {
        card: '0 1px 2px rgba(29, 10, 49, 0.04), 0 1px 1px rgba(29, 10, 49, 0.03)',
        pop: '0 12px 28px -8px rgba(29, 10, 49, 0.22), 0 2px 6px rgba(29, 10, 49, 0.06)',
      },
      keyframes: {
        fadeIn: {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'none' },
        },
      },
      animation: { 'fade-in': 'fadeIn 0.18s ease-out' },
    },
  },
  plugins: [],
}
