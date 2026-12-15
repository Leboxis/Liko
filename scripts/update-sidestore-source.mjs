import fs from 'node:fs';
import path from 'node:path';

const [, , versionArg, ipaPathArg] = process.argv;
const root = process.cwd();
const sourcePath = path.join(root, 'sidestore', 'source.json');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = versionArg || pkg.version;
const size = ipaPathArg && fs.existsSync(ipaPathArg) ? fs.statSync(ipaPathArg).size : 0;

const source = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
const app = source.apps[0];
const downloadURL = `https://github.com/Leboxis/Liko/releases/download/v${version}/Liko-${version}.ipa`;

const entry = {
  version,
  date: new Date().toISOString(),
  localizedDescription: `Liko v${version} — Mise à jour automatique.`,
  downloadURL,
  size,
  minOSVersion: '18.0',
};

app.versions = [entry, ...(app.versions || []).filter((v) => v.version !== version)].slice(0, 10);
fs.writeFileSync(sourcePath, `${JSON.stringify(source, null, 2)}\n`, 'utf8');
console.log(`Updated sidestore/source.json for v${version} (${size} bytes)`);
