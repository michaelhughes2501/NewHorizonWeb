import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { createApp } from "./server/app.js";
import { createPool } from "./server/db.js";
import { createTokenVerifier } from "./server/auth.js";
import { createEventHub, listenForEvents } from "./server/events.js";
import { createAvatarStorage } from "./server/storage.js";
import { resolveDatabaseUrl, resolveDirectUrl, resolveAuthBaseUrl, resolveAuthJwksUrl, settingsProblem } from "./server/env.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

// Fail fast: a deployed server with no database or auth settings would serve
// a site whose every sign-in and save silently fails. Plain or NHWEB_*
// prefixed names both count (see server/env.js).
const problem = settingsProblem(process.env);
if (problem) {
  console.error(problem);
  process.exit(1);
}

const db = createPool(resolveDatabaseUrl(process.env));
const verifyToken = createTokenVerifier({
  jwksUrl: resolveAuthJwksUrl(process.env),
  baseUrl: resolveAuthBaseUrl(process.env),
});
const hub = createEventHub();
const stopListening = listenForEvents(
  hub,
  resolveDirectUrl(process.env),
);
const storage = createAvatarStorage(process.env);

const app = createApp({ db, verifyToken, hub, storage, distDir: join(__dirname, "dist") });
const server = app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

const shutdown = () => {
  server.close(async () => {
    await stopListening();
    await db.end();
    process.exit(0);
  });
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
