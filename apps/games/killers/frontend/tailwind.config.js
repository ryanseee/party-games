/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0A0A0C",
        elevated: "#141418",
        chalk: "#F4F4F6",
        crimson: "#E11D48",
        slateblue: "#3B82F6",
        mute: "#8B8B93",
      },
      fontFamily: {
        display: ['"Segoe UI"', "system-ui", "sans-serif"],
        body: ['"Segoe UI"', "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
