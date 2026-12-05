// Read-only preview / actual-index validation. Never stages, commits or removes files.
import { readFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
if (args.length > 1 || args.some(arg => arg !== '--staged')) throw new Error('Usage: node tools/check-repository-contents.mjs [--staged]');
const staged = args.includes('--staged');
const policy = JSON.parse(readFileSync(resolve(root, 'tools/repository-content-policy.json')));
const omitted = path => policy.exclude.some(p => path === p || path.startsWith(p + '/'));
const pathspecs = [...policy.include, ...policy.exclude.map(p => ':(top,exclude)' + p)];
const gitArgs = staged ? ['ls-files', '--cached', '-z'] : ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', ...pathspecs];
const query = spawnSync('git', gitArgs, { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
if (query.status !== 0) throw new Error('Cannot enumerate repository contents');
const files = [...new Set(query.stdout.split('\0').filter(Boolean))].sort();
const issues = [];
for (const path of files) {
  if (omitted(path)) issues.push({ path, reason: 'local-only review file' });
  if (!policy.include.some(p => path === p || path.startsWith(p + '/'))) issues.push({ path, reason: 'outside approved include paths' });
  if (/(^|\/)(node_modules|out|cache|\.tools)(\/|$)|(^|\/)\.env(?:\.|$)|\.(exe|key|keystore|pem|p12|pfx)$/i.test(path)) issues.push({ path, reason: 'unexpected dependency, output, binary or sensitive filename' });
  if (!staged && statSync(resolve(root, path)).size > 1024 * 1024) issues.push({ path, reason: 'larger than 1 MiB; review required' });
}
if (staged && files.length === 0) issues.push({ path: null, reason: 'index is empty; no staged list to review' });
const groups = {};
for (const path of files) { const group = path.includes('/') ? path.split('/')[0] : 'root'; groups[group] = (groups[group] ?? 0) + 1; }
console.log(JSON.stringify({ status: issues.length ? 'REVIEW_REQUIRED' : 'PASS_CONTENT_POLICY', scope: staged ? 'actual_index' : 'prospective_only_not_staged', files_count: files.length, groups, issues, files, limitations: 'Path/size inspection only; run secret-scan separately. Prospective list describes current files, not a future index or commit. No Git mutation.' }, null, 2));
process.exitCode = issues.length ? 1 : 0;
