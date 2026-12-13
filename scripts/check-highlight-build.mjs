import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

function check(page, language, pattern) {
  const html = readFileSync(`build/knowledge/${page}/index.html`, 'utf8');
  const blocks = Array.from(html.matchAll(/<pre\b[^>]*>[\s\S]*?<\/pre>/g), ([block]) => block);
  assert.ok(
    blocks.some(block => block.includes(`language-${language}`) && pattern.test(block)),
    `Missing ${language} highlighting in ${page}: ${pattern}`,
  );
}

const colored = /class="token (?!plain)[^"]+" style="color:/;
check('windows-ssh-powershell', 'powershell', colored);
check('windows-ssh-powershell', 'cmd', colored);
check('step-ca-internal-certificate', 'coredns', colored);
check('zerotier-coredns-split-dns', 'dotenv', colored);
check('terminal-proxy-no-proxy-zerotier', 'bash', /class="token shine-command" style="color:#16713b">shine</);
check('terminal-proxy-no-proxy-zerotier', 'bash', /class="token function"[^>]*>env</);
