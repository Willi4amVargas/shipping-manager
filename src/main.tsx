import { StrictMode } from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import { NeonAuthUIProvider } from "@neondatabase/neon-js/auth/react";

import { neon } from "./lib/neon";
import { AppSettingsProvider } from "./features/app-settings/context";
import {
  initialAppearance,
  syncAuthThemeStorage,
} from "./features/app-settings/storage";
import "./index.css";
// Import the generated route tree
import { routeTree } from "./routeTree.gen";

// Create a new router instance
const router = createRouter({ routeTree });

// Register the router instance for type safety
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

// Render the app
const rootElement = document.getElementById("root")!;
if (!rootElement.innerHTML) {
  const initialMode = initialAppearance().mode;
  syncAuthThemeStorage(initialMode);
  const root = ReactDOM.createRoot(rootElement);
  root.render(
    <StrictMode>
      <NeonAuthUIProvider
        emailOTP
        authClient={neon.auth}
        defaultTheme={initialMode}
      >
        <AppSettingsProvider>
          <RouterProvider router={router} />
        </AppSettingsProvider>
      </NeonAuthUIProvider>
    </StrictMode>,
  );
}
