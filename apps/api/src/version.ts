// The release version, from the monorepo root package.json (bumped by hand in each
// release-prep PR). esbuild inlines the JSON at build time, so the bundled image
// needs no package.json at runtime.
import rootPackage from "../../../package.json" with { type: "json" };

export const SAGE_VERSION: string = rootPackage.version;
