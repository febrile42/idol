#!/usr/bin/env node
/* Inlines src/*.css and src/*.js (filename order) into src/index.html -> dist/idol.html.
   index.html must contain the markers <!--CSS--> and <!--JS-->. */
'use strict';
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, 'src');
const files = fs.readdirSync(src).sort();
const read = f => fs.readFileSync(path.join(src, f), 'utf8');
const css = files.filter(f => f.endsWith('.css')).map(f => `/* ${f} */\n${read(f)}`).join('\n');
const js = files.filter(f => f.endsWith('.js')).map(f => `/* ${f} */\n${read(f)}`).join('\n;\n');
if (/<\/script/i.test(js)) { console.error('build: a JS file contains "</script" — escape it'); process.exit(1); }
let html = read('index.html');
for (const m of ['<!--CSS-->', '<!--JS-->']) if (!html.includes(m)) { console.error('build: index.html lacks ' + m); process.exit(1); }
html = html.replace('<!--CSS-->', () => `<style>\n${css}\n</style>`).replace('<!--JS-->', () => `<script>\n${js}\n</script>`);
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist', 'idol.html'), html);
console.log(`built dist/idol.html  ${(html.length / 1024).toFixed(0)} KB  (${files.length} source files)`);
