import typography from '@tailwindcss/typography';

/** Only the admin uses Tailwind. Public pages are styled in src/app/site.css. */
const config = {
  // The admin has no dark version: without this, dark: classes follow the phone's own setting.
  darkMode: 'selector',
  content: ['./src/app/admin/**/*.tsx', './src/components/**/*.tsx', './src/features/**/*.{ts,tsx}'],
  corePlugins: {
    preflight: false
  },
  plugins: [typography]
};

export default config;
