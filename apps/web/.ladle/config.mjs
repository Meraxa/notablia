/** @type {import('@ladle/react').UserConfig} */
export default {
  stories: "src/**/*.stories.tsx",
  viteConfig: ".ladle/vite.config.ts",
  defaultStory: "",
  addons: {
    theme: { enabled: true, defaultState: "light" },
    width: {
      enabled: true,
      options: { phone: 390, desktop: 1280 },
      defaultState: 0,
    },
  },
};
