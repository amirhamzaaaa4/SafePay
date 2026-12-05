// Deterministic pre-commit triage. Never prints matched secret values.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
if (args.some(arg => arg !== '--check-only') || args.length > 1) throw new Error('Usage: node tools/secret-scan.mjs [--check-only]');
const checkOnly = args.includes('--check-only');
const git = args => spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
const excluded = new Set(['.git', '.tools', 'node_modules', 'work', 'out', 'cache', '.next', 'dist']);
const rules = [
  ['private-key-literal', /(?:private[_-]?key|secret[_-]?key)\s*[=:]\s*["'`]?(?:0x)?[0-9a-fA-F]{64}(?![0-9a-fA-F])/g],
  ['github-token', /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{30,})\b/g],
  ['api-token', /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/g],
  ['pem-private-key', /-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/g],
  ['seed-phrase-literal', /(?:seed[_-]?phrase|mnemonic)\s*[=:]\s*["'`][a-z]+(?: [a-z]+){11,23}["'`]/g],
];
const findings = [];
function scan(path, bytes, scope) {
  if (/(?:^|\/)\.env(?:\.|$)/.test(path) || /\.(?:key|pem|p12|pfx|keystore)$/i.test(path)) findings.push({ scope, path, line: null, rule: 'prohibited-sensitive-file' });
  if (bytes.includes(0)) return; // Binary-content coverage is not claimed.
  const text = bytes.toString('utf8');
  for (const [rule, pattern] of rules) {
    pattern.lastIndex = 0;
    for (const match of text.matchAll(pattern)) findings.push({ scope, path, line: text.slice(0, match.index).split('\n').length, rule });
  }
}
const files = [];
function collect(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (excluded.has(entry.name)) continue;
    const path = resolve(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Unexpected symlink in prospective repository');
    if (entry.isDirectory()) collect(path); else files.push(path);
  }
}
collect(root);
for (const path of files) scan(relative(root, path).replaceAll('\\', '/'), readFileSync(path), 'working-tree-prospective');
const staged = git(['ls-files', '--cached', '-z']);
if (staged.status !== 0) throw new Error('Cannot inspect staged paths');
const stagedPaths = staged.stdout.split('\0').filter(Boolean);
for (const path of stagedPaths) {
  const blob = spawnSync('git', ['show', `:${path}`], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
  if (blob.status !== 0) throw new Error('Cannot inspect staged blob');
  scan(path, blob.stdout, 'staged-index');
}
const history = git(['rev-list', '--all']);
if (history.status !== 0) throw new Error('Cannot inspect history');
const commits = history.stdout.trim().split('\n').filter(Boolean);
const seen = new Set();
for (const commit of commits) {
  const tree = git(['ls-tree', '-r', '-z', commit]);
  if (tree.status !== 0) throw new Error('Cannot inspect history tree');
  for (const item of tree.stdout.split('\0').filter(Boolean)) {
    const [meta, path] = item.split('\t'); const id = meta.split(' ')[2];
    if (seen.has(`${id}:${path}`)) continue; seen.add(`${id}:${path}`);
    const blob = spawnSync('git', ['cat-file', 'blob', id], { cwd: root, maxBuffer: 32 * 1024 * 1024 });
    if (blob.status !== 0) throw new Error('Cannot inspect history blob');
    scan(path, blob.stdout, `history:${commit}`);
  }
}
const result = { recorded_at: new Date().toISOString(), status: findings.length ? 'FAIL' : 'PASS_PATTERN_SCAN', prospective_files: files.length, staged_files: stagedPaths.length, history_commits: commits.length, findings, owner_commit_still_required: commits.length === 0, limitations: 'Pattern-based triage, not proof of absence of secrets. Binary payloads and ignored dependency/tool caches not scanned. Re-run after staging and before first commit. No keys or matched values are printed.' };
if (!checkOnly) {
  mkdirSync(resolve(root, 'docs/evidence'), { recursive: true });
  writeFileSync(resolve(root, 'docs/evidence/secret-scan.json'), JSON.stringify(result, null, 2) + '\n');
}
console.log(JSON.stringify(result, null, 2));
process.exitCode = findings.length ? 1 : 0;
