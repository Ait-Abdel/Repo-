// Construit bookmarklet.txt à partir de source.js (supprime les commentaires de ligne, met sur une ligne).
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/source.js', 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).map((l) => l.trim()).join(' ');
new Function(src);
fs.writeFileSync(__dirname + '/bookmarklet.txt', 'javascript:' + encodeURIComponent(src));
console.log('bookmarklet.txt :', fs.statSync(__dirname + '/bookmarklet.txt').size, 'caractères');
