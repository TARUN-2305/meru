import { Link } from "../router/Link";

export default function NotFound({ path }: { path: string }) {
  return (
    <section aria-labelledby="screen-title">
      <h1 id="screen-title">Page not found</h1>
      <p>There is no page at {path}.</p>
      <p>
        <Link to="/">Go to Hear</Link>
      </p>
    </section>
  );
}
