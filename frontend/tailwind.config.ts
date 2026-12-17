import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        navy: '#0F172A',
        teal: {
          DEFAULT: '#0D9488',
          600: '#0D9488',
          700: '#0F766E',
          50: '#F0FDFA',
          100: '#CCFBF1',
        },
        canvas: '#F8FAFC',
      },
    },
  },
  plugins: [],
};

export default config;
