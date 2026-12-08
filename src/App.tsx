import { Suspense, lazy, useEffect, useRef, type ElementType } from "react";
import { Link } from "./router/Link";
import { usePath } from "./router/history";
import { NAV_ROUTES, findRoute, type RouteId } from "./routes";
import Compose from "./screens/Compose";
import Count from "./screens/Count";
import Evidence from "./screens/Evidence";
import Hear from "./screens/Hear";
import History from "./screens/History";
import Meru from "./screens/Meru";
import NotFound from "./screens/NotFound";

// Dev-only: Vite replaces import.meta.env.DEV with a constant, so production builds drop this chunk.
const GlyphCheck: ElementType = import.meta.env.DEV
  ? lazy(() => import("./components/GlyphCheck"))
  : () => null;

const SCREENS: Record<RouteId, ElementType> = {
  hear: Hear,
  count: Count,
  meru: Meru,
  compose: Compose,
  history: History,
  evidence: Evidence,
  glyphs: GlyphCheck,
};

export default function App() {
  const path = usePath();
  const route = findRoute(path);
  const Screen = route ? SCREENS[route.id] : undefined;
  const mainRef = useRef<HTMLElement>(null);
  const previousPath = useRef(path);

  useEffect(() => {
    document.title = route ? `${route.title} · Meru` : "Page not found · Meru";
  }, [route]);

  // After an in-app navigation, move focus to the new content so keyboard and screen-reader users
  // start at the top of the screen. Skip the first render, so loading a page never steals focus.
  useEffect(() => {
    if (previousPath.current === path) return;
    previousPath.current = path;
    mainRef.current?.focus();
    window.scrollTo(0, 0);
  }, [path]);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="site-header">
        <Link to="/" className="wordmark" markCurrent={false}>
          Meru
        </Link>
        <nav aria-label="Main">
          <ul>
            {NAV_ROUTES.map((navRoute) => (
              <li key={navRoute.id}>
                <Link to={navRoute.path}>{navRoute.title}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main id="main" ref={mainRef} tabIndex={-1}>
        <Suspense fallback={null}>
          {Screen ? <Screen /> : <NotFound path={path} />}
        </Suspense>
      </main>
    </>
  );
}
