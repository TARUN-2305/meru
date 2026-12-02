// Worker entry point. Only the default export lives here: Workers treat every named export as an entrypoint.
import { handle, type Env } from "./handler";

export default {
  fetch: (request: Request, env: Env) => handle(request, env),
};
