import type { Config } from "tailwindcss";

// Token diambil dari Design System "Premium Blue" aplikasi SPJ
// (administrasi-spj-bos/spj-frontend/tailwind.config.js) sebagai referensi UI.
const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: "#004ac6",
        "primary-hover": "#003ea8",
        "primary-light": "#dbe1ff",
        "primary-container": "#2563eb",
        background: "#f8f9fb",
        surface: "#ffffff",
        "surface-muted": "#f3f4f6",
        "surface-container": "#edeef0",
        outline: "#737686",
        "outline-variant": "#c3c6d7",
        border: "#e2e8f0",
        "text-high": "#111827",
        "text-muted": "#64748b",
        "text-low": "#6b7280",
        danger: "#dc2626",
        warning: "#eab308",
        success: "#059669",
      },
      borderRadius: {
        sm: "8px",
        md: "12px",
        lg: "16px",
        xl: "24px",
      },
      boxShadow: {
        sm: "0 1px 2px rgba(0,0,0,0.04)",
        md: "0 4px 12px rgba(0,0,0,0.06)",
        lg: "0 10px 24px -6px rgba(0,0,0,0.08), 0 4px 12px -4px rgba(0,0,0,0.05)",
        primary: "0 8px 24px rgba(0,74,198,0.18)",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-hanken)", "Inter", "ui-sans-serif", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
