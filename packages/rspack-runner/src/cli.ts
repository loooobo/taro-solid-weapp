import { build } from "./index.js";

const args = new Set(process.argv.slice(2));
const watch = args.has("--watch") || args.has("dev");

build({ watch }).catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
