import { defineConfig, globalIgnores } from "eslint/config";
import nextConfig from "@cinc-console/eslint-config";

const eslintConfig = defineConfig([
  ...nextConfig,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // A git worktree checked out here is a second copy of this repo; linting it
    // reports the same files twice and drowns real findings.
    ".claude/**",
  ]),
]);

export default eslintConfig;
