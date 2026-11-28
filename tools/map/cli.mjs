// The map tile pipeline (#99): `node tools/map/cli.mjs <tiles|preview>`, run from the project root
// (npm run map:<command>). Paths are relative to the working directory; see design/map/README.md.
const COMMANDS = {
  tiles: () => {
    throw new Error("not implemented");
  },
  preview: () => {
    throw new Error("not implemented");
  },
};

const [command] = process.argv.slice(2);
if (!Object.hasOwn(COMMANDS, command ?? "")) {
  console.error("usage: node tools/map/cli.mjs <tiles|preview>");
  process.exit(2);
}
try {
  await COMMANDS[command]();
} catch (error) {
  console.error(`map:${command}: ${error.message}`);
  process.exitCode = 1;
}
