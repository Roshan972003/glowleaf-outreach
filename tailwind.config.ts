import type { Config } from "tailwindcss";
export default {
  content: ["./app/**/*.{ts,tsx}"],
  theme: { extend: { colors: { leaf: { 50: "#f1f8f3", 100: "#dcefe1", 500: "#3f9a5e", 600: "#2f7d49", 700: "#256239", 900: "#14361f" } } } },
  plugins: [],
} satisfies Config;
