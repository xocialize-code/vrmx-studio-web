#!/usr/bin/env node
// Before a build: the VRMXG engine is there (engine.mjs check); if it isn't, fetch it at the pinned commit (the engine's
// repository is public). Set VRMXG_ENGINE to use a checkout of your own.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { engineProblems, enginePath } from './engine.mjs';

const problems = engineProblems(enginePath());
if (problems.length) {
  console.log(`[engine] ${problems[0]}: fetching the pinned commit`);
  execFileSync(process.execPath, [fileURLToPath(new URL('./engine.mjs', import.meta.url)), 'fetch'], { stdio: 'inherit' });
}
