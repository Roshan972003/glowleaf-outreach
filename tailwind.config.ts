import type { Config } from "tailwindcss";
const v = (n: string) => `rgb(var(--${n}) / <alpha-value>)`;
export default {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}"],
  theme: { extend: { colors: { ink: v("ink"), surface: v("surface"), canvas: v("canvas"), brand: v("brand"), brandbg: v("brandbg") } } },
  plugins: [],
} satisfies Config;
