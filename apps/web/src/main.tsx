import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/global";
import App from "./App";
import { signInFailure, withoutSignInFailure } from "./lib/auth";
import { watchInstallOffer } from "./lib/install";

const root = document.getElementById("root");
if (!root) throw new Error("The #root element is missing from index.html.");

// A sign-in that came back without a session marks the address (ACC-4, ACC-5).
// Read it once and remove it, so a reload doesn't show the note again.
const landing = new URL(window.location.href);
const failure = signInFailure(landing);
if (failure) window.history.replaceState(null, "", withoutSignInFailure(landing));

// The browser can offer installation right after loading (APP-2).
watchInstallOffer();

createRoot(root).render(
  <StrictMode>
    <App initialFailure={failure} />
  </StrictMode>,
);
