// Owner-run persistent copy; never deletes, moves, signs, publishes or mutates Git.
import { readFileSync, writeFileSync, readdirSync, lstatSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
if (process.argv.length !== 2) throw new Error('Usage: node tools/backup-local-review.mjs');
const target = resolve(root, '..', 'SafePay-review-backup-20261126');
if (target.toLowerCase() === root.toLowerCase() || !relative(root, target).startsWith('..')) throw new Error('Backup must be outside the repository');
if (existsSync(target)) throw new Error('Backup target exists; stop rather than overwrite it');
const policy = JSON.parse(readFileSync(resolve(root, 'tools/repository-content-policy.json')));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const files = [];
function collect(path) {
  const stat = lstatSync(path);
  if (stat.isSymbolicLink()) throw new Error('Unexpected symlink; backup stopped');
  if (stat.isDirectory()) for (const name of readdirSync(path)) collect(resolve(path, name));
  else if (stat.isFile()) files.push(path);
  else throw new Error('Unexpected filesystem entry; backup stopped');
}
for (const path of [...policy.exclude, 'docs/evidence/review-source-hashes.json']) {
  const source = resolve(root, path);
  if (relative(root, source).startsWith('..')) throw new Error('Source escaped repository');
  collect(source);
}
const records = [];
for (const source of [...new Set(files)].sort()) {
  const path = relative(root, source), copy = resolve(target, path);
  mkdirSync(dirname(copy), { recursive: true });
  copyFileSync(source, copy);
  const expected = sha(readFileSync(source));
  if (sha(readFileSync(copy)) !== expected) throw new Error('Backup checksum mismatch: ' + path);
  records.push({ path: path.replaceAll('\\', '/'), sha256: expected });
}
writeFileSync(resolve(target, 'BACKUP-MANIFEST.json'), JSON.stringify({ source: root, recorded_at: new Date().toISOString(), files: records, limitations: 'Same computer; a separate-device copy is needed for device-loss protection.' }, null, 2) + '\n');
console.log(JSON.stringify({ status: 'copied_and_sha256_verified', files: records.length, backup: target }));
