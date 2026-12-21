import type { Config } from "tailwindcss";

/**
 * Design tokens for the dark Pit wall look.
 * Names describe role, not appearance, so a theme change does not rename everything.
 */
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      screens: {
        /** Room for the analyst beside the page. Keep in step with DOCK_QUERY. */
        dock: "1360px",
      },
      colors: {
        surface: {
          base: "#0C0D15",
          raised: "#14161F",
          inset: "#1A1C28",
          hover: "#222534",
          overlay: "rgba(6,7,13,0.94)",
        },
        line: {
          DEFAULT: "#272A3A",
          strong: "#34384C",
          subtle: "#20232F",
        },
        ink: {
          DEFAULT: "#EEEFF8",
          muted: "#BCBFD3",
          dim: "#A9ACC3",
          faint: "#A0A4BC",
          ghost: "#979BB4",
          trace: "#8387A1",
        },
        accent: {
          DEFAULT: "#FF6240",
          bright: "#FF7E61",
          soft: "#FFA48F",
          /** Text on an accent fill. White on it is too faint. */
          ink: "#1D0700",
        },
        /** The left rail, and the hero that shares its colour. */
        rail: {
          DEFAULT: "#171E7C",
          deep: "#0F145A",
          hover: "#252FA3",
          ink: "#D3D7FF",
          dim: "#AEB5F5",
        },
        link: "#A3ADFF",
        /** Semantic status colours. Never the only signal — always paired with a label. */
        status: {
          ready: "#00D68F",
          pending: "#FFB800",
          idle: "#6B7090",
        },
      },
      fontFamily: {
        display: ["var(--font-body)", "Hanken Grotesk", "system-ui", "sans-serif"],
        body: ["var(--font-body)", "Hanken Grotesk", "system-ui", "sans-serif"],
        // Data: the same face with equal-width digits, so columns of times line up.
        mono: [
          ["var(--font-body)", "Hanken Grotesk", "system-ui", "sans-serif"],
          { fontFeatureSettings: '"tnum"' },
        ],
      },
      keyframes: {
        pulse: {
          "0%,100%": { opacity: "0.5", transform: "scale(0.9)" },
          "50%": { opacity: "1", transform: "scale(1.04)" },
        },
        sweep: {
          "0%": { transform: "translateX(-120%)" },
          "100%": { transform: "translateX(420%)" },
        },
        rise: {
          from: { opacity: "0", transform: "translateY(10px)" },
          to: { opacity: "1", transform: "none" },
        },
        fade: { from: { opacity: "0" }, to: { opacity: "1" } },
        bar: { from: { transform: "scaleX(0)" }, to: { transform: "scaleX(1)" } },
      },
      animation: {
        pulse: "pulse 1.15s ease-in-out infinite",
        "pulse-slow": "pulse 1.6s ease-in-out infinite",
        "sweep-fast": "sweep 2.2s linear infinite",
        rise: "rise 0.4s ease both",
        fade: "fade 0.4s ease both",
        bar: "bar 0.7s cubic-bezier(.2,.8,.2,1) both",
      },
    },
  },
  plugins: [],
};

export default config;
