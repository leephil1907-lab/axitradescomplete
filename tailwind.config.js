/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        // Single typeface site-wide (the homepage font): every Tailwind
        // font utility — sans/mono/serif/display — renders Axi Saans.
        sans: ['Axi Saans', 'sans-serif'],
        mono: ['Axi Saans', 'sans-serif'],
        serif: ['Axi Saans', 'sans-serif'],
        display: ['Axi Saans', 'sans-serif'],
      },
      colors: {
        brand: {
          red: '#E4002E',
          'red-dark': '#B51632',
          navy: '#0F172A',
          slate: '#64748B',
        },
      },
      borderRadius: {
        'sm': '0.5rem',
        'md': '0.75rem',
        'lg': '1rem',
        'xl': '1.25rem',
        '2xl': '1.5rem',
        '3xl': '2rem',
      },
      spacing: {
        '18': '4.5rem',
        '22': '5.5rem',
      },
    },
  },
  plugins: [],
};