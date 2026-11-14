import "@adamexu/glass/styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { GlassDemo } from "./GlassDemo";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GlassDemo />
  </StrictMode>,
);
