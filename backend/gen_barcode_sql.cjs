const fs = require('fs');

function ean13(d12) {
  const s = String(d12).padStart(12, '0');
  let t = 0;
  for (let i = 0; i < 12; i++) t += Number(s[i]) * (i % 2 === 0 ? 1 : 3);
  return s + String((10 - t % 10) % 10);
}

// prefix 8935020 (7 chữ số) + 5 chữ số index = 12 → + 1 check = 13
function demoBarcode(index) {
  return ean13('8935020' + String(index).padStart(5, '0'));
}

const lines = [];
for (let i = 1; i <= 1000; i++) {
  const bc = demoBarcode(i);
  const sku = 'DEMO-SKU-' + String(i).padStart(6, '0');
  lines.push(`  ('${sku}', '${bc}')`);
}

const sql = [
  '-- Cap nhat barcode EAN-13 chuan cho 1000 san pham DEMO',
  'UPDATE products AS p',
  'SET barcode = v.barcode',
  'FROM (VALUES',
  lines.join(',\n'),
  ') AS v(sku, barcode)',
  'WHERE p.sku = v.sku;',
].join('\n');

fs.writeFileSync('c:/Foundation/backend/fix_barcodes.sql', sql, 'utf8');
console.log('Done:', lines.length, 'rows');
for (let i = 1; i <= 5; i++) {
  const bc = demoBarcode(i);
  console.log('  DEMO-SKU-' + String(i).padStart(6, '0'), bc, 'len=' + bc.length);
}
