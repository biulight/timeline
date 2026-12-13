import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {fromMarkdown} from 'mdast-util-from-markdown';
import {Prism} from 'prism-react-renderer';
import common from '../src/prism-common.js';
import includeShine from '../src/vendor/shine/prism-shine.js';

// Resolve the same Prism components as Docusaurus, including built-in aliases.
const require = createRequire(import.meta.url);
const preset = createRequire(require.resolve('@docusaurus/preset-classic'));
const theme = createRequire(preset.resolve('@docusaurus/theme-classic'));
globalThis.Prism = Prism;
for (const name of common.additionalLanguages) theme(`prismjs/components/prism-${name}`);
delete globalThis.Prism;
common.includeCommon(Prism);
includeShine(Prism);

let count = 0;
function check(node, file) {
  if (node.type === 'code' && node.lang) {
    count++;
    const lang = node.lang;
    if (!Object.hasOwn(Prism.languages, lang) || typeof Prism.languages[lang] !== 'object') {
      console.error(`${file}:${node.position.start.line}: unsupported Prism language "${lang}"`);
      process.exitCode = 1;
    }
  }
  for (const child of node.children ?? []) check(child, file);
}

for (const dir of ['docs', 'blog']) {
  for (const name of readdirSync(dir, {recursive: true})) {
    if (!/\.mdx?$/i.test(name)) continue;
    const file = join(dir, name);
    check(fromMarkdown(readFileSync(file, 'utf8')), file);
  }
}
console.log(`Checked ${count} labeled code blocks.`);

for (const language of ['bash', 'sh', 'powershell']) {
  const tokens = Prism.tokenize('shine --version\necho shine\n# shine', Prism.languages[language]);
  assert.equal(tokens.filter(token => token.type === 'shine-command').length, 1, language);
}
