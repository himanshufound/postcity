/**
 * Server view of the catalog. Re-exports the SAME self-contained module the
 * browser uses, so prices and product UIDs can never drift between client and
 * server. The server treats these values as authoritative at checkout.
 */
export * from "../../src/features/store/domain/catalog";
