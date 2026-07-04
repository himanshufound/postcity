/**
 * Loads .env into process.env before any other server module reads it.
 * Import this FIRST in the entry point. Uses Node's built-in env-file loader
 * (Node ≥ 20.12) — no dependency. In production, real environment variables are
 * already set, so a missing .env is fine.
 */
try {
  process.loadEnvFile(".env");
} catch {
  // No .env file present — rely on the ambient environment.
}
