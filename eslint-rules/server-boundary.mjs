// The server/client import boundary (AGENTS.md C1), as two lint rules.
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SERVER_DIR = path.join(ROOT, "src", "server");
const CLIENT_DIR = path.join(ROOT, "src", "client");

function inside(file, dir) {
  return file === dir || file.startsWith(dir + path.sep);
}

function hasUseClient(program) {
  for (const node of program.body) {
    if (node.type !== "ExpressionStatement" || typeof node.directive !== "string") return false;
    if (node.directive === "use client") return true;
  }
  return false;
}

function isServerImport(source, file) {
  if (source === "@/server" || source.startsWith("@/server/")) return true;
  if (source.startsWith(".")) return inside(path.resolve(path.dirname(file), source), SERVER_DIR);
  return false;
}

const noServerImportInClient = {
  meta: {
    type: "problem",
    docs: { description: "Client code (src/client/** and \"use client\" files) must not import src/server/**" },
    messages: {
      serverImport:
        "Client code can't import server code (AGENTS.md C1): \"{{source}}\" is in src/server/. " +
        "Call a route handler in src/app/api/ or pass data down from a Server Component instead; " +
        "shared types and schemas go in contracts/.",
    },
    schema: [],
  },
  create(context) {
    const file = context.filename;
    if (!inside(file, CLIENT_DIR) && !hasUseClient(context.sourceCode.ast)) return {};
    function check(node) {
      const source = node.source;
      if (!source || source.type !== "Literal" || typeof source.value !== "string") return;
      if (isServerImport(source.value, file)) {
        context.report({ node: source, messageId: "serverImport", data: { source: source.value } });
      }
    }
    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
    };
  },
};

const serverOnlyImport = {
  meta: {
    type: "problem",
    docs: { description: "Every module in src/server/** imports \"server-only\"" },
    messages: {
      missing:
        "Modules in src/server/ must import \"server-only\" (AGENTS.md C1). " +
        "Add `import \"server-only\";` as the first line, so a client bundle that imports this module fails to build.",
    },
    schema: [],
  },
  create(context) {
    const file = context.filename;
    if (!inside(file, SERVER_DIR) || /\.test\.[cm]?[jt]sx?$/.test(file)) return {};
    return {
      Program(program) {
        const found = program.body.some((node) => node.type === "ImportDeclaration" && node.source.value === "server-only");
        if (!found) context.report({ node: program, messageId: "missing" });
      },
    };
  },
};

const plugin = {
  meta: { name: "server-boundary" },
  rules: {
    "no-server-import-in-client": noServerImportInClient,
    "server-only-import": serverOnlyImport,
  },
};

export default plugin;
