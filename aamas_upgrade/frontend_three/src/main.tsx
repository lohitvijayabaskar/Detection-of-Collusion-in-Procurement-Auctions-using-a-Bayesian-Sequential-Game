import React from "react";
import ReactDOM from "react-dom/client";

import App from "./App";
import { STATIC } from "./api";
import Demo from "./Demo";
import ErrorBoundary from "./ErrorBoundary";
import Explore from "./Explore";
import "./styles.css";

// ?demo=1 opens the hands-free demonstration instead of the interactive desk
const params = new URLSearchParams(window.location.search);
const explore = params.get("explore") === "1"; // ?explore=1: pick a scheme and a seed and play the market yourself
const demo = STATIC || new URLSearchParams(window.location.search).get("demo") === "1"; // the hosted page is the demo only

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>{explore ? <Explore /> : demo ? <Demo /> : <App />}</ErrorBoundary>
  </React.StrictMode>,
);
