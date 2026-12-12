import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { BASE_PATH } from "../shared/model.js";
import { SiteProvider, ToastProvider } from "./lib/store.js";
import { App } from "./App.js";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter basename={BASE_PATH}>
      <SiteProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </SiteProvider>
    </BrowserRouter>
  </StrictMode>
);
