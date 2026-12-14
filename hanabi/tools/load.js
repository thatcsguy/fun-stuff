// Loads the pure logic files (10-60) into Node, unchanged. Returns the H namespace.
const path = require('path'), fs = require('fs');
const dir = path.join(__dirname, '..', 'src');
for (const f of fs.readdirSync(dir).sort()) {
  if (/^[1-6]\d_.*\.js$/.test(f)) require(path.join(dir, f));
}
module.exports = globalThis.H;
