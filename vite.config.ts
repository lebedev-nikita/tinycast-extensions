import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: {
    printWidth: 110,
    ignorePatterns: ["**/dist/**", "**/raycast-env.d.ts", "bun.lock", "skills-npm-lock.json"],
  },
  lint: {
    ignorePatterns: ["**/dist/**", "**/raycast-env.d.ts"],
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  test: {
    include: ["extensions/*/test/**/*.test.{ts,tsx}"],
  },
});
