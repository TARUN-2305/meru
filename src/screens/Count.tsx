import { Link } from "../router/Link";

export default function Count() {
  return (
    <section aria-labelledby="screen-title">
      <h1 id="screen-title">Count</h1>
      <p>
        Piṅgala's procedures: list every pattern, find the row of a pattern, and
        find the pattern at a row.
      </p>
      <p>
        <Link to="/meru">See the patterns counted as a triangle</Link>
      </p>
    </section>
  );
}
