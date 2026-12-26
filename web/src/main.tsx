import { createRoot } from "react-dom/client";
import { App } from "./App";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/figtree/400.css";
import "@fontsource/figtree/600.css";
import "./styles.css";

createRoot(document.getElementById("root")!).render(<App />);
