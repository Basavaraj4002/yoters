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
        yoters: {
          red: '#FF334B',
          redDark: '#D91F36',
          ink: '#1F242B',
          cream: '#FDFBF9',
        },
      },
    },
  },
  plugins: [],
};

export default config;
