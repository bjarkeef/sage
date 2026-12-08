import { createAuthClient } from "better-auth/react";
import { runtimeConfig } from "./runtime-config";

/** Created when this module first loads. In the browser that is after
 *  `/runtime-config.js` has run (the root layout loads it before interactive
 *  code), so the URL is the one the server is configured with now. */
export const authClient = createAuthClient({
  baseURL: runtimeConfig().apiUrl,
});
