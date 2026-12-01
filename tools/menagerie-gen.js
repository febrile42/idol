/* throwaway: writes tools/menagerie-harness.html with every src file in filename order, plus the scenario mock before 99-main */
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', 'src');
const files = fs.readdirSync(src).sort();
const css = files.filter(f => f.endsWith('.css')).map(f => `<link rel="stylesheet" href="../src/${f}">`).join('\n');
const js = files.filter(f => f.endsWith('.js') && f !== '99-main.js').map(f => `<script src="../src/${f}"></script>`).join('\n');
let html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
html = html.replace('<!--CSS-->', css).replace('<!--JS-->', js + '\n<script src="menagerie-mock.js"></script>\n<script src="../src/99-main.js"></script>');
fs.writeFileSync(path.join(__dirname, 'menagerie-harness.html'), html);
console.log('harness written, src files:', files.join(' '));
