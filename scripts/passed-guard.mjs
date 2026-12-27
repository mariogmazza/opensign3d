// Passed-frame guard — design review Round 4 process fix.
//
// Frames the design critic has PASSED live in ../shots/passed/ with an
// md5 manifest (MANIFEST.md5). They are the canonical bytes Mario was
// shown. Check/shot scripts re-render scenes deterministically but a
// camera or copy change can silently regress a passed frame (Round 4:
// the bakery-dusk re-shots lost the passed framing while claiming to
// reproduce it, and the byte-exact backups were gone).
//
// Rule: every script that writes screenshots imports
// restorePassedFrames() and calls it at the end of the run. It copies
// each passed frame back over ../shots/<name> and verifies the md5
// against the manifest — so a check run can NEVER leave a passed
// frame overwritten. Run standalone (`node scripts/passed-guard.mjs`)
// to restore + verify on demand; exit code is non-zero on any
// mismatch, including a corrupt backup.
import { copyFileSync, existsSync, readFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const shotsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../shots');
const passedDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../project/shots/passed');
const manifestPath = path.join(passedDir, 'MANIFEST.md5');

function md5(file) {
  return createHash('md5').update(readFileSync(file)).digest('hex');
}

export function restorePassedFrames() {
  if (!existsSync(manifestPath)) {
    console.log('passed-guard: FAIL — missing shots/passed/MANIFEST.md5');
    return false;
  }
  mkdirSync(shotsDir, { recursive: true });
  let ok = true;
  for (const line of readFileSync(manifestPath, 'utf8').split('\n')) {
    const m = line.trim().match(/^([0-9a-f]{32})\s+\*?(.+)$/);
    if (!m) continue;
    const [, want, name] = m;
    const src = path.join(passedDir, name);
    const dst = path.join(shotsDir, name);
    if (!existsSync(src)) {
      console.log(`passed-guard: FAIL — ${name} missing from shots/passed/`);
      ok = false;
      continue;
    }
    if (md5(src) !== want) {
      console.log(`passed-guard: FAIL — ${name} inside shots/passed/ does not match its manifest entry (backup corrupt)`);
      ok = false;
      continue;
    }
    copyFileSync(src, dst);
    const got = md5(dst);
    if (got !== want) {
      console.log(`passed-guard: FAIL — restored ${name} has md5 ${got}, manifest says ${want}`);
      ok = false;
    } else {
      console.log(`passed-guard: restored ${name} (md5 verified)`);
    }
  }
  console.log(ok ? 'passed-guard: all passed frames restored + md5-verified' : 'passed-guard: FAILURES above');
  return ok;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(restorePassedFrames() ? 0 : 1);
}
