/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
    './public/**/*.html',
  ],
  theme: {
    extend: {
      colors: {
        melanote: {
          orange: '#F05A28',
          hover: '#E04D1B',
          dark: '#1E293B',
          border: '#E2E4E8',
          bg: '#F7F8FA',
          subtle: '#EDF0F3',
        },
      },
    },
  },
  plugins: [],
};
