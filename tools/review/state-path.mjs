import { codedError } from './safe-errors.mjs';
import { resolve, relative, join, basename, dirname, isAbsolute } from 'node:path';
import { existsSync, realpathSync } from 'node:fs';
import { ROOT } from './core.mjs';
// Canonicalise existing ancestors as well, so a symlink/junction cannot route state into Git.
export function externalStateDirectory(path) {
 if(typeof path!=='string'||!isAbsolute(path))throw codedError('PREFLIGHT_FAILED','Owner-configured absolute external state directory required');
 let parent=resolve(path),tail=[];
 while(!existsSync(parent)){tail.unshift(basename(parent));const next=dirname(parent);if(next===parent)throw codedError('PREFLIGHT_FAILED','State ancestor unavailable');parent=next;}
 const canonical=resolve(realpathSync(parent),...tail),repo=realpathSync(ROOT);
 const rel=relative(repo.toLowerCase(),canonical.toLowerCase());
 if(rel===''||(!rel.startsWith('..')&&!isAbsolute(rel)))throw codedError('EVIDENCE_UNKNOWN','Journal/evidence/plans must be outside the repository');
 return canonical;
}
