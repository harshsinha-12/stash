import { execFileSync } from "node:child_process";
import { posix } from "node:path";
import { pathToFileURL } from "node:url";

export function trackedEnvViolations(paths) {
  return paths.filter((path) => {
    const name = posix.basename(path);
    return /^\.env(?:\.|$)/.test(name) && name !== ".env.example";
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const tracked = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" });
  const violations = trackedEnvViolations(tracked.split("\0"));
  for (const path of violations) console.error("Remove local environment file from Git:", path);
  if (violations.length) process.exitCode = 1;
}
