import "@fontsource/newsreader/400-italic.css";
import "@fontsource/newsreader/600-italic.css";
import "@fontsource/instrument-sans/400.css";
import "@fontsource/instrument-sans/500.css";
import "@fontsource/instrument-sans/600.css";
import "./home.css";

// Follow the system theme (the map page also has a manual toggle and remembers it).
let mode = "system";
try { mode = localStorage.getItem("theme") ?? "system"; } catch { /* storage unavailable */ }
const dark = mode === "dark" || (mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
document.documentElement.dataset.theme = dark ? "dark" : "light";
