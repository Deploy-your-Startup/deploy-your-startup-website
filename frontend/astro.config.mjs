import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { defineConfig } from "astro/config";

export default defineConfig({
  vite: {
    define: {
      __FACTORY_EXAMPLE__: JSON.stringify(parse(readFileSync(new URL("./src/factory/factory.yaml", import.meta.url), "utf8"))),
    },
  },
  site: "https://deploy-your-startup.com",
});
