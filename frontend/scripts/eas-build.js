#!/usr/bin/env node
// Sets EAS_NO_VCS=1 so EAS CLI works seamlessly without Git installed
process.env.EAS_NO_VCS = "1";

const { spawn } = require("child_process");
const args = process.argv.slice(2);

const child = spawn("npx", ["--yes", "eas-cli", ...args], {
  stdio: "inherit",
  shell: true,
  env: process.env,
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
