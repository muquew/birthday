import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { BASE_PATH } from "../shared/types.js";
import { App } from "./App.js";
import "./styles/01-base.css";
import "./styles/02-home-and-controls.css";
import "./styles/03-public-theatre.css";
import "./styles/04-refinements.css";
import "./styles/05-final-passes.css";
import "./styles/themes.css";
import "./styles/06-polish.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter basename={BASE_PATH}>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
