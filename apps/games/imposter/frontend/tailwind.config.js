/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#090A0F",
        elevated: "#13151E",
        surface: "#1B1E2B",
        chalk: "#F4F5F8",
        crimson: "#E11D48",
        emeraldword: "#10B981",
        violetaccent: "#8B5CF6",
        amberaccent: "#F59E0B",
        mute: "#8C92A4",
      },
      fontFamily: {
        display: ['"Inter"', '"Segoe UI"', "system-ui", "sans-serif"],
        body: ['"Inter"', '"Segoe UI"', "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
