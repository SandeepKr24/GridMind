import type { Config } from "tailwindcss";

/**
 * Design tokens for the Pit wall look. The values that differ between the dark
 * and light themes are CSS variables, set in app/globals.css.
 * Names describe role, not appearance, so a theme change does not rename everything.
 */
const themed = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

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
          base: themed("surface-base"),
          raised: themed("surface-raised"),
          inset: themed("surface-inset"),
          hover: themed("surface-hover"),
          overlay: "var(--overlay)",
        },
        line: {
          DEFAULT: themed("line"),
          strong: themed("line-strong"),
          subtle: themed("line-subtle"),
        },
        ink: {
          DEFAULT: themed("ink"),
          muted: themed("ink-muted"),
          dim: themed("ink-dim"),
          faint: themed("ink-faint"),
          ghost: themed("ink-ghost"),
          trace: themed("ink-trace"),
        },
        accent: {
          DEFAULT: "#FF6240",
          /** A filled button under the pointer. */
          hover: "#FF7E61",
          /** Accent-coloured text. */
          bright: themed("accent-bright"),
          soft: themed("accent-soft"),
          /** Text on an accent fill. White on it is too faint. */
          ink: "#1D0700",
        },
        /** The left rail, and the hero that shares its colour. The same in both themes. */
        rail: {
          DEFAULT: "#171E7C",
          deep: "#0F145A",
          hover: "#252FA3",
          ink: "#D3D7FF",
          dim: "#AEB5F5",
        },
        link: themed("link"),
        /** Semantic status colours. Never the only signal — always paired with a label. */
        status: {
          ready: themed("status-ready"),
          pending: themed("status-pending"),
          idle: themed("status-idle"),
        },
      },
      boxShadow: {
        float: "0 8px 24px var(--shadow)",
        dialog: "0 20px 60px var(--shadow)",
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
