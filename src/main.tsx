import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./design/fonts.css";
import "./design/tokens.css";
import "./design/global.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element in index.html");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
