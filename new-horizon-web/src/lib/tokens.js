// Design tokens shared by the member app and its pages (moved out of App.jsx
// so the feature pages in src/pages can use the same palette).
// ─── DESIGN TOKENS ────────────────────────────────────────────────────────────
export const T = {
  cream: "#F5F0E8",
  ivory: "#FAF8F4",
  gold: "#B8975A",
  goldL: "#D4B07A",
  // Deeper gold for text, buttons and focus rings on light backgrounds:
  // 5.2:1 on cream, 5.6:1 on ivory, 5.9:1 under white text (WCAG AA). Keep gold/goldL
  // for decoration and for gold on the dark panels.
  goldDeep: "#7D5F28",
  charcoal: "#1C1C1E",
  slate: "#4A4A52",
  mist: "#E8E4DC",
  white: "#FFFFFF",
  success: "#3D7A5F",
  successL: "#EAF3E8",
  rose: "#8B4A5A",
  roseL: "#F5EAE8",
  info: "#2C6FAC",
  infoL: "#E8F0FA",
  warn: "#7A6530",
  warnL: "#FDF6E8",
};
