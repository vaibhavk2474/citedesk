import { spawn, type ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";

const children = new Set<ChildProcess>();
let stopping = false;

function stop(exitCode: number) {
  if (stopping) return;

  stopping = true;
  process.exitCode = exitCode;
  for (const child of children) child.kill("SIGTERM");

  // Leave time before Render's shutdown deadline.
  setTimeout(() => {
    for (const child of children) child.kill("SIGKILL");
  }, 25_000).unref();
}

function start(name: string, entry: string) {
  const path = fileURLToPath(new URL(entry, import.meta.url));
  const child = spawn(process.execPath, [path], { stdio: "inherit" });
  children.add(child);

  child.on("error", () => {
    console.error(`${name} process failed.`);
    stop(1);
  });
  child.once("close", (code, signal) => {
    children.delete(child);
    if (stopping) return;

    console.error(`${name} exited unexpectedly (${signal ?? code}).`);
    stop(1);
  });
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

start("Express", "./server.js");
start("Document worker", "./worker.js");
