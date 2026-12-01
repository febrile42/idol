#!/usr/bin/env node
/* throwaway: builds tools/shell-harness.html from src/index.html, loading every src file in filename order
   (like build.js) with <link>/<script> tags; the mock goes in just before 99-main.js */
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', 'src');
let html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
const files = fs.readdirSync(src).sort();
const css = files.filter(f => f.endsWith('.css')).map(f => `<link rel="stylesheet" href="../src/${f}">`).join('\n');
const js = files.filter(f => f.endsWith('.js') && f !== '99-main.js').map(f => `<script src="../src/${f}"></script>`).join('\n') +
  '\n<script src="shell-mock.js"></script>\n<script src="../src/99-main.js"></script>';
html = html.replace('<!--CSS-->', css).replace('<!--JS-->', js);
fs.writeFileSync(path.join(__dirname, 'shell-harness.html'), html);
console.log('ok', files.join(' '));
