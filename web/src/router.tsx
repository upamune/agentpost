import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { App } from "./App";
import { folders, type Mailbox, type Folder } from "./mail/model";

interface Search {
  folder?: Folder;
  address?: string;
  message?: string;
}
function parseSearch(input: Record<string, unknown>): Search {
  const folder = folders.find((value) => value === input.folder);
  const address = typeof input.address === "string" ? input.address : undefined;
  // Router parses numeric demo IDs as numbers on reload.
  const message =
    typeof input.message === "string" || typeof input.message === "number"
      ? String(input.message)
      : undefined;
  return { folder, address, message };
}
export function mailRouter(sample: Mailbox) {
  const root = createRootRoute();
  const index = createRoute({
    path: "/",
    getParentRoute: () => root,
    validateSearch: parseSearch,
    component: () => <App sample={sample} />,
  });
  return createRouter({ routeTree: root.addChildren([index]), history: createHashHistory() });
}
declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof mailRouter>;
  }
}
