/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F6F4EE',
        surface: '#FFFDF8',
        olive: {
          DEFAULT: '#344638',
          hover: '#29382C',
          soft: '#E5EAE1',
        },
        charcoal: '#252923',
        gold: {
          DEFAULT: '#B59A61',
          soft: '#F4EFE1',
        },
        sage: '#E5EAE1',
        burgundy: {
          DEFAULT: '#773F45',
          soft: '#F5ECEE',
        },
        muted: '#777C75',
        border: '#DEDCD3',
        success: '#477653',
        warning: '#B58A3B',
        danger: '#A34747',
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        card: '8px',
        control: '6px',
        badge: '4px',
      },
      boxShadow: {
        subtle: '0 1px 2px rgba(37, 41, 35, 0.04)',
        elevated: '0 4px 16px rgba(37, 41, 35, 0.08)',
      },
    },
  },
  plugins: [],
};
