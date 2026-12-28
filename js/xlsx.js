/* Reads and writes simple Excel workbooks (.xlsx) in the browser, with no outside library.
   PackingXlsx.read(arrayBuffer) -> [{ name, rows: [[text, ...], ...] }]
   PackingXlsx.write([{ name, rows, widths, lists }]) -> Blob */
(() => {
'use strict';
const MAX_UNPACKED = 40e6; // bytes for one part of the file, so a damaged or hostile file can't fill the memory

/* ---------------- reading ---------------- */
async function unzip(buffer) {
  const bytes = new Uint8Array(buffer), view = new DataView(buffer), files = new Map();
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not-xlsx');
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('not-xlsx');
    const nameLen = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));
    files.set(name.replace(/^\//, ''), { method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), start: view.getUint32(at + 42, true) });
    at += 46 + nameLen + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return async name => {
    const f = files.get(name); if (!f) return null;
    const from = f.start + 30 + view.getUint16(f.start + 26, true) + view.getUint16(f.start + 28, true);
    const packed = bytes.subarray(from, from + f.size);
    if (f.method === 0) return new TextDecoder().decode(packed);
    if (f.method !== 8) throw new Error('not-xlsx');
    if (typeof DecompressionStream === 'undefined') throw new Error('old-browser');
    const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const decoder = new TextDecoder(); let text = '', total = 0;
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      total += value.length; if (total > MAX_UNPACKED) { reader.cancel(); throw new Error('too-big'); }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  };
}
const parse = text => new DOMParser().parseFromString(text, 'application/xml');
const tags = (node, name) => [...node.getElementsByTagNameNS('*', name)];
const relId = el => [...el.attributes].find(a => a.localName === 'id' && a.prefix)?.value;
/* Text of a cell or shared string, leaving out phonetic hints */
const textOf = node => tags(node, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
const column = ref => { let n = 0; for (const ch of ref) { const c = ch.charCodeAt(0) - 64; if (c < 1 || c > 26) break; n = n * 26 + c; } return n - 1; };

async function read(buffer) {
  const file = await unzip(buffer);
  const book = await file('xl/workbook.xml'), links = await file('xl/_rels/workbook.xml.rels');
  if (!book || !links) throw new Error('not-xlsx');
  const targets = Object.fromEntries(tags(parse(links), 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
  const sharedText = await file('xl/sharedStrings.xml');
  const shared = sharedText ? tags(parse(sharedText), 'si').map(textOf) : [];
  const out = [];
  for (const sheet of tags(parse(book), 'sheet')) {
    const target = targets[relId(sheet)]; if (!target) continue;
    const xml = await file(target.startsWith('/') ? target.slice(1) : 'xl/' + target); if (!xml) continue;
    const rows = tags(parse(xml), 'row').map(row => {
      const cells = [];
      tags(row, 'c').forEach((c, i) => {
        const ref = c.getAttribute('r'), type = c.getAttribute('t'), v = tags(c, 'v')[0]?.textContent ?? '';
        const value = type === 's' ? shared[Number(v)] ?? '' : type === 'inlineStr' ? textOf(c) : type === 'b' ? (v === '1' ? 'yes' : 'no') : type === 'e' ? '' : v;
        const col = ref ? column(ref) : i; if (col >= 0 && col < 200) cells[col] = value.trim();
      });
      return Array.from(cells, x => x ?? '');
    });
    out.push({ name: sheet.getAttribute('name') || '', rows: rows.filter(r => r.some(Boolean)) });
  }
  return out;
}

/* ---------------- writing ---------------- */
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = bytes => { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(entries) {
  const enc = new TextEncoder(), parts = [], index = []; let offset = 0;
  const block = fields => { const v = new DataView(new ArrayBuffer(fields.reduce((n, [size]) => n + size, 0))); let p = 0; fields.forEach(([size, x]) => { if (size === 2) v.setUint16(p, x, true); else v.setUint32(p, x, true); p += size; }); return new Uint8Array(v.buffer); };
  entries.forEach(([name, text]) => {
    const n = enc.encode(name), data = enc.encode(text);
    const common = [[2, 20], [2, 0x0800], [2, 0], [2, 0], [2, 0x21], [4, crc32(data)], [4, data.length], [4, data.length], [2, n.length], [2, 0]];
    parts.push(block([[4, 0x04034b50], ...common]), n, data);
    index.push(block([[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), n);
    offset += 30 + n.length + data.length;
  });
  const size = index.reduce((s, b) => s + b.length, 0);
  return [...parts, ...index, block([[4, 0x06054b50], [2, 0], [2, 0], [2, entries.length], [2, entries.length], [4, size], [4, offset], [2, 0]])];
}
// Control characters aren't allowed in XML
const x = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PKG = 'http://schemas.openxmlformats.org/package/2006';

/* The first row of each sheet is a bold heading. lists: [{ col: 'C', source: 'Options!$A$2:$A$5' }] adds a drop-down that still accepts other values. */
function write(sheets) {
  const sheetXml = s => `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    + `<cols>${s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
    + `<sheetData>${s.rows.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => v === '' || v == null ? '' : `<c r="${String.fromCharCode(65 + c)}${i + 1}" t="inlineStr"${i ? '' : ' s="1"'}><is><t xml:space="preserve">${x(v)}</t></is></c>`).join('')}</row>`).join('')}</sheetData>`
    + (s.lists?.length ? `<dataValidations count="${s.lists.length}">${s.lists.map(l => `<dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="${l.col}2:${l.col}2000"><formula1>${x(l.source)}</formula1></dataValidation>`).join('')}</dataValidations>` : '')
    + '</worksheet>';
  const entries = [
    ['[Content_Types].xml', `${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${PKG}/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]),
  ];
  return new Blob(zip(entries), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
window.PackingXlsx = { read, write };
})();
