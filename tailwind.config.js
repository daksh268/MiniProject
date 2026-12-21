/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Fraunces"', 'Georgia', 'serif'],
      },
      colors: {
        brand: {
          50: '#EEF7F6',
          100: '#D4EAE7',
          200: '#AAD5CF',
          300: '#76B9B0',
          400: '#49988E',
          500: '#2E7D73',
          600: '#1E645C',
          700: '#134E4A',
          800: '#0F3D3A',
          900: '#0B2E2C',
        },
        warm: {
          50: '#FDF6EF',
          100: '#FAE8D4',
          200: '#F4CEAA',
          400: '#E0924E',
          500: '#C9732B',
          600: '#AE5C1D',
          700: '#8C4716',
        },
        canvas: '#FAFAF7',
        ink: '#17211F',
        muted: '#5A6764',
        line: '#E5E3DB',
      },
      boxShadow: {
        card: '0 1px 2px rgba(19, 78, 74, 0.04), 0 4px 16px rgba(19, 78, 74, 0.04)',
        elevated: '0 10px 30px -10px rgba(19, 78, 74, 0.14)',
      },
    },
  },
  plugins: [],
};
