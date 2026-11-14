import "@adamexu/glass/styles.css";
import workerUrl from "@adamexu/glass/worker.js?url";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { GlassDemo } from "./GlassDemo";

// ?worker=url serves the map worker from this origin, as a page whose CSP has no `worker-src blob:` would.
const ownWorker = new URLSearchParams(location.search).get("worker") === "url";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <GlassDemo workerUrl={ownWorker ? workerUrl : undefined} />
  </StrictMode>,
);
