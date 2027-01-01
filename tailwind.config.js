/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#F6F9FB',
        surface: '#FFFFFF',
        ink: '#12303F',
        muted: '#5B7280',
        border: '#E2E9EF',
        accent: {
          DEFAULT: '#1C9FE5',
          hover: '#1487C4',
          soft: '#EBF6FD',
        },
        success: {
          DEFAULT: '#0E7C5A',
          soft: '#E7F5F0',
          border: '#BCE2D4',
        },
        warning: {
          DEFAULT: '#B4720B',
          soft: '#FDF4E5',
          border: '#F3D8A8',
        },
        danger: {
          DEFAULT: '#B4342B',
          soft: '#FCECEB',
          border: '#F2C6C3',
        },
      },
      fontFamily: {
        sans: ['Cairo', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
