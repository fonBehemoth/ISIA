// Copies the static site (../site) and the admin panel into ./public, the Worker's assets folder.
import fs from 'node:fs/promises';
import './gen-strings.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(root, 'public');
await fs.rm(out, { recursive: true, force: true });
await fs.cp(path.resolve(root, '../site'), out, { recursive: true });
await fs.cp(path.join(root, 'admin'), path.join(out, 'admin'), { recursive: true });
// .assetsignore: nothing private lives in site/, but keep editor junk out of the upload.
await fs.writeFile(path.join(out, '.assetsignore'), '.DS_Store\nThumbs.db\n*.map\n');
const count = async dir => (await fs.readdir(dir, { recursive: true, withFileTypes: true })).filter(f => f.isFile()).length;
console.log(`public/: ${await count(out)} files`);
