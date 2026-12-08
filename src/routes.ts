export type RouteId =
  "hear" | "count" | "meru" | "compose" | "history" | "evidence" | "glyphs";

export type RouteDef = {
  id: RouteId;
  path: string;
  /** Used for the nav label and the document title. */
  title: string;
  /** Shown in the top bar (HANDOFF §6: Hear · Count · Compose · Evidence, plus History for saved runs). */
  inNav: boolean;
  /** Only served by the dev server. */
  devOnly?: boolean;
};

export const ROUTES: readonly RouteDef[] = [
  { id: "hear", path: "/", title: "Hear", inNav: true },
  { id: "count", path: "/count", title: "Count", inNav: true },
  { id: "meru", path: "/meru", title: "Meru triangle", inNav: false },
  { id: "compose", path: "/compose", title: "Compose", inNav: true },
  { id: "history", path: "/history", title: "History", inNav: true },
  { id: "evidence", path: "/evidence", title: "Evidence", inNav: true },
  {
    id: "glyphs",
    path: "/glyphs",
    title: "Glyph check",
    inNav: false,
    devOnly: true,
  },
];

export function findRoute(
  path: string,
  isDev: boolean = import.meta.env.DEV,
): RouteDef | undefined {
  return ROUTES.find(
    (route) => route.path === path && (isDev || !route.devOnly),
  );
}

export const NAV_ROUTES = ROUTES.filter((route) => route.inNav);
