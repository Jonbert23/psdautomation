import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/oswald/500.css";
import "@fontsource/oswald/600.css";
import "./index.css";
import "./styles/app-canva.css";

async function boot() {
  // DEV ONLY: lets the renderer open in a plain browser for UI review. Never runs in Electron or a build.
  if (import.meta.env.DEV && !window.api) {
    const { mockApi } = await import("./dev/mockApi");
    window.api = mockApi;
  }
  render();
}

function render() {
  ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
);
}

void boot();
