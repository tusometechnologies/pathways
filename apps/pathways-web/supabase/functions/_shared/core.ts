// The shared engine and rules, imported from the workspace package. If a
// Supabase CLI version refuses files outside supabase/, run
// `npm run functions:prepare` (copies the package next to this file as
// the "core" folder) and point the export below at that copy.
export * from "../../../../../packages/pathways-core/src/index.ts";
