import zlib from 'zlib';

export interface PdfTextChunk {
  text: string;
  x: number;
  y: number;
  page: number;
  fontSize: number;
  blockId: number;
}

export interface PdfExtractedLine {
  page: number;
  y: number;
  text: string;
  cells: string[];
}

interface ToUnicodeMap {
  singleByte: boolean;
  codeLengths: number[];
  map: Map<number, string>;
}

const WIN_ANSI_HIGH: Record<number, string> = {
  0x80: '€',
  0x82: '‚',
  0x83: 'ƒ',
  0x84: '„',
  0x85: '…',
  0x86: '†',
  0x87: '‡',
  0x88: 'ˆ',
  0x89: '‰',
  0x8a: 'Š',
  0x8b: '‹',
  0x8c: 'Œ',
  0x8e: 'Ž',
  0x91: '‘',
  0x92: '’',
  0x93: '“',
  0x94: '”',
  0x95: '•',
  0x96: '–',
  0x97: '—',
  0x98: '˜',
  0x99: '™',
  0x9a: 'š',
  0x9b: '›',
  0x9c: 'œ',
  0x9e: 'ž',
  0x9f: 'Ÿ',
};

function decodeHexToUnicode(hex: string): string {
  const clean = hex.replace(/\s+/g, '');
  if (!clean) return '';
  const padded = clean.length % 4 === 0 ? clean : clean.padStart(clean.length + (4 - (clean.length % 4)), '0');
  let out = '';
  for (let i = 0; i < padded.length; i += 4) {
    const code = Number.parseInt(padded.slice(i, i + 4), 16);
    if (!Number.isNaN(code) && code !== 0xfeff && code !== 0x0000) {
      out += String.fromCharCode(code);
    }
  }
  return out;
}

function decodePdfLiteralString(raw: string): Buffer {
  const bytes: number[] = [];
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[++i];
      if (next === 'n') bytes.push(10);
      else if (next === 'r') bytes.push(13);
      else if (next === 't') bytes.push(9);
      else if (next === 'b') bytes.push(8);
      else if (next === 'f') bytes.push(12);
      else if (next === '(' || next === ')' || next === '\\') bytes.push(next.charCodeAt(0));
      else if (next >= '0' && next <= '7') {
        let oct = next;
        for (let k = 0; k < 2 && i + 1 < raw.length && raw[i + 1] >= '0' && raw[i + 1] <= '7'; k++) {
          oct += raw[++i];
        }
        bytes.push(Number.parseInt(oct, 8) & 0xff);
      } else if (next === '\r' || next === '\n') {
        if (next === '\r' && raw[i + 1] === '\n') i++;
      } else {
        bytes.push(next.charCodeAt(0) & 0xff);
      }
    } else {
      bytes.push(ch.charCodeAt(0) & 0xff);
    }
  }
  return Buffer.from(bytes);
}

function decodeLiteralBufferFallback(buf: Buffer): string {
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < buf.length; i += 2) {
      out += String.fromCharCode((buf[i] << 8) | buf[i + 1]);
    }
    return out;
  }
  let out = '';
  for (const b of buf) {
    if (WIN_ANSI_HIGH[b]) out += WIN_ANSI_HIGH[b];
    else out += String.fromCharCode(b);
  }
  return out;
}

function parseToUnicodeCMap(cmapText: string): ToUnicodeMap {
  const map = new Map<number, string>();
  const codeLengthsSet = new Set<number>();

  const codeSpaceRegex = /begincodespacerange([\s\S]*?)endcodespacerange/g;
  for (const m of cmapText.matchAll(codeSpaceRegex)) {
    const hexPairs = m[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g);
    for (const pair of hexPairs) {
      codeLengthsSet.add(Math.max(1, Math.floor(pair[1].length / 2)));
    }
  }

  const bfCharRegex = /beginbfchar([\s\S]*?)endbfchar/g;
  for (const block of cmapText.matchAll(bfCharRegex)) {
    const entries = block[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F\s]+)>/g);
    for (const entry of entries) {
      const srcHex = entry[1];
      const dstHex = entry[2];
      const srcCode = Number.parseInt(srcHex, 16);
      codeLengthsSet.add(Math.max(1, Math.floor(srcHex.length / 2)));
      const decoded = decodeHexToUnicode(dstHex);
      if (decoded) map.set(srcCode, decoded);
    }
  }

  const bfRangeRegex = /beginbfrange([\s\S]*?)endbfrange/g;
  for (const block of cmapText.matchAll(bfRangeRegex)) {
    const body = block[1];
    const arrayRanges = body.matchAll(
      /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*\[([\s\S]*?)\]/g
    );
    for (const ar of arrayRanges) {
      const start = Number.parseInt(ar[1], 16);
      const end = Number.parseInt(ar[2], 16);
      codeLengthsSet.add(Math.max(1, Math.floor(ar[1].length / 2)));
      const items = [...ar[3].matchAll(/<([0-9a-fA-F\s]+)>/g)];
      for (let idx = 0; idx <= end - start && idx < items.length; idx++) {
        const decoded = decodeHexToUnicode(items[idx][1]);
        if (decoded) map.set(start + idx, decoded);
      }
    }

    const bodyWithoutArrays = body.replace(
      /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*\[[\s\S]*?\]/g,
      ''
    );
    const linearRanges = bodyWithoutArrays.matchAll(
      /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g
    );
    for (const lr of linearRanges) {
      const start = Number.parseInt(lr[1], 16);
      const end = Number.parseInt(lr[2], 16);
      codeLengthsSet.add(Math.max(1, Math.floor(lr[1].length / 2)));
      const dstBase = Number.parseInt(lr[3], 16);
      const count = Math.min(end - start, 2048);
      for (let offset = 0; offset <= count; offset++) {
        map.set(start + offset, String.fromCodePoint(dstBase + offset));
      }
    }
  }

  const codeLengths = Array.from(codeLengthsSet).sort((a, b) => b - a);
  if (codeLengths.length === 0) codeLengths.push(2, 1);

  return {
    singleByte: codeLengths.every((l) => l === 1),
    codeLengths,
    map,
  };
}

function decodePdfBytesWithCMap(bytes: Buffer, cmap?: ToUnicodeMap): string {
  if (!cmap || cmap.map.size === 0) {
    return decodeLiteralBufferFallback(bytes);
  }

  let out = '';
  const lengths = cmap.codeLengths;
  let i = 0;
  while (i < bytes.length) {
    let matched = false;
    for (const len of lengths) {
      if (i + len <= bytes.length) {
        let code = 0;
        for (let k = 0; k < len; k++) {
          code = (code << 8) | bytes[i + k];
        }
        const mapped = cmap.map.get(code);
        if (mapped !== undefined) {
          out += mapped;
          i += len;
          matched = true;
          break;
        }
      }
    }
    if (!matched) {
      const step = lengths[lengths.length - 1] || 1;
      if (step === 1) {
        const b = bytes[i];
        if (b >= 32 && b < 127) out += String.fromCharCode(b);
        else if (WIN_ANSI_HIGH[b]) out += WIN_ANSI_HIGH[b];
      }
      i += Math.min(step, bytes.length - i);
    }
  }
  return out;
}

interface PdfObjectEntry {
  dict: string;
  streamText: string;
  streamBuffer: Buffer | null;
}

function tryInflateStream(dict: string, rawStream: Buffer): Buffer {
  if (/\/FlateDecode\b/.test(dict)) {
    try {
      return zlib.inflateSync(rawStream);
    } catch {
      try {
        return zlib.inflateRawSync(rawStream);
      } catch {
        return rawStream;
      }
    }
  }
  return rawStream;
}

function extractPdfObjects(pdfBuffer: Buffer): Map<number, PdfObjectEntry> {
  const raw = pdfBuffer.toString('latin1');
  const objects = new Map<number, PdfObjectEntry>();

  const objRegex = /(?:^|[\r\n])\s*(\d+)\s+\d+\s+obj\b([\s\S]*?)endobj\b/g;
  for (const match of raw.matchAll(objRegex)) {
    const objId = Number.parseInt(match[1], 10);
    const body = match[2];
    const streamIdx = body.indexOf('stream');
    if (streamIdx !== -1) {
      const dictPart = body.slice(0, streamIdx).trim();
      let dataStart = streamIdx + 6;
      if (body[dataStart] === '\r' && body[dataStart + 1] === '\n') dataStart += 2;
      else if (body[dataStart] === '\n' || body[dataStart] === '\r') dataStart += 1;

      const endStreamIdx = body.lastIndexOf('endstream');
      if (endStreamIdx > dataStart) {
        let dataEnd = endStreamIdx;
        if (body[dataEnd - 1] === '\n') dataEnd--;
        if (body[dataEnd - 1] === '\r') dataEnd--;
        const streamSlice = Buffer.from(body.slice(dataStart, dataEnd), 'latin1');
        const inflated = tryInflateStream(dictPart, streamSlice);
        objects.set(objId, {
          dict: dictPart,
          streamText: inflated.toString('latin1'),
          streamBuffer: inflated,
        });
        continue;
      }
    }

    objects.set(objId, {
      dict: body.trim(),
      streamText: '',
      streamBuffer: null,
    });
  }

  // Expand /ObjStm (Object Streams used in newer PDF 1.5+ files)
  for (const [, entry] of Array.from(objects.entries())) {
    if (/\/Type\s*\/ObjStm\b/.test(entry.dict) && entry.streamText) {
      const firstMatch = entry.dict.match(/\/First\s+(\d+)/);
      const nMatch = entry.dict.match(/\/N\s+(\d+)/);
      if (!firstMatch || !nMatch) continue;
      const firstOffset = Number.parseInt(firstMatch[1], 10);
      const count = Number.parseInt(nMatch[1], 10);
      const header = entry.streamText.slice(0, firstOffset).trim().split(/\s+/);
      const bodyStr = entry.streamText.slice(firstOffset);

      const pairs: Array<{ id: number; offset: number }> = [];
      for (let i = 0; i + 1 < header.length && pairs.length < count; i += 2) {
        pairs.push({
          id: Number.parseInt(header[i], 10),
          offset: Number.parseInt(header[i + 1], 10),
        });
      }
      for (let i = 0; i < pairs.length; i++) {
        const start = pairs[i].offset;
        const end = i + 1 < pairs.length ? pairs[i + 1].offset : bodyStr.length;
        const inner = bodyStr.slice(start, end).trim();
        if (!objects.has(pairs[i].id)) {
          objects.set(pairs[i].id, { dict: inner, streamText: '', streamBuffer: null });
        }
      }
    }
  }

  return objects;
}

function buildFontCMaps(objects: Map<number, PdfObjectEntry>): Map<string, ToUnicodeMap> {
  const cmapsByFontName = new Map<string, ToUnicodeMap>();
  const cmapByObjId = new Map<number, ToUnicodeMap>();

  for (const [objId, entry] of objects.entries()) {
    if (entry.streamText.includes('begincmap')) {
      cmapByObjId.set(objId, parseToUnicodeCMap(entry.streamText));
    }
  }

  for (const entry of objects.values()) {
    if (/\/ToUnicode\s+(\d+)\s+\d+\s+R/.test(entry.dict)) {
      // Find font references pointing to this font object or resource dictionaries
    }
    const fontEntries = entry.dict.matchAll(/\/([A-Za-z0-9_+.-]+)\s+(\d+)\s+\d+\s+R/g);
    for (const fe of fontEntries) {
      const fontResourceName = `/${fe[1]}`;
      const fontObjId = Number.parseInt(fe[2], 10);
      const fontObj = objects.get(fontObjId);
      if (!fontObj) continue;
      const toUniMatch = fontObj.dict.match(/\/ToUnicode\s+(\d+)\s+\d+\s+R/);
      if (toUniMatch) {
        const cmapObjId = Number.parseInt(toUniMatch[1], 10);
        const cmap = cmapByObjId.get(cmapObjId);
        if (cmap) {
          cmapsByFontName.set(fontResourceName, cmap);
        }
      }
    }
  }

  return cmapsByFontName;
}

type Matrix6 = [number, number, number, number, number, number];

function multiplyMatrix(m1: Matrix6, m2: Matrix6): Matrix6 {
  return [
    m1[0] * m2[0] + m1[1] * m2[2],
    m1[0] * m2[1] + m1[1] * m2[3],
    m1[2] * m2[0] + m1[3] * m2[2],
    m1[2] * m2[1] + m1[3] * m2[3],
    m1[4] * m2[0] + m1[5] * m2[2] + m2[4],
    m1[4] * m2[1] + m1[5] * m2[3] + m2[5],
  ];
}

function transformPoint(m: Matrix6, x: number, y: number): { x: number; y: number } {
  return {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5],
  };
}

function parseContentStreamTokens(content: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  const len = content.length;

  while (i < len) {
    const ch = content[i];
    if (ch <= ' ') {
      i++;
      continue;
    }
    if (ch === '%') {
      while (i < len && content[i] !== '\n' && content[i] !== '\r') i++;
      continue;
    }
    if (ch === '(') {
      let depth = 1;
      let tok = '(';
      i++;
      while (i < len && depth > 0) {
        const c = content[i];
        tok += c;
        if (c === '\\' && i + 1 < len) {
          tok += content[++i];
        } else if (c === '(') {
          depth++;
        } else if (c === ')') {
          depth--;
        }
        i++;
      }
      tokens.push(tok);
      continue;
    }
    if (ch === '<') {
      if (content[i + 1] === '<') {
        tokens.push('<<');
        i += 2;
      } else {
        const end = content.indexOf('>', i + 1);
        if (end === -1) {
          tokens.push(content.slice(i));
          break;
        }
        tokens.push(content.slice(i, end + 1));
        i = end + 1;
      }
      continue;
    }
    if (ch === '>') {
      if (content[i + 1] === '>') {
        tokens.push('>>');
        i += 2;
      } else {
        tokens.push('>');
        i++;
      }
      continue;
    }
    if (ch === '[' || ch === ']') {
      tokens.push(ch);
      i++;
      continue;
    }
    if (ch === '/') {
      let start = i++;
      while (i < len && !' \t\r\n\f[]<>()/{}%'.includes(content[i])) i++;
      tokens.push(content.slice(start, i));
      continue;
    }
    let start = i;
    while (i < len && !' \t\r\n\f[]<>()/{}%'.includes(content[i])) i++;
    tokens.push(content.slice(start, i));
  }
  return tokens;
}

function decodeOperandString(token: string, cmap?: ToUnicodeMap): string {
  if (token.startsWith('<') && token.endsWith('>')) {
    const hex = token.slice(1, -1).replace(/\s+/g, '');
    if (!hex) return '';
    const bytes = Buffer.from(hex.length % 2 === 0 ? hex : `${hex}0`, 'hex');
    return decodePdfBytesWithCMap(bytes, cmap);
  }
  if (token.startsWith('(') && token.endsWith(')')) {
    const inner = token.slice(1, -1);
    const bytes = decodePdfLiteralString(inner);
    return decodePdfBytesWithCMap(bytes, cmap);
  }
  return '';
}

function extractActualTextFromDictTokens(tokens: string[], startIdx: number): string | null {
  for (let i = startIdx; i < tokens.length - 1; i++) {
    if (tokens[i] === '/ActualText') {
      const valTok = tokens[i + 1];
      if (valTok.startsWith('<') && valTok.endsWith('>')) {
        const hex = valTok.slice(1, -1);
        return decodeHexToUnicode(hex);
      }
      if (valTok.startsWith('(') && valTok.endsWith(')')) {
        return decodeLiteralBufferFallback(decodePdfLiteralString(valTok.slice(1, -1)));
      }
    }
  }
  return null;
}

function extractChunksFromContentStream(
  content: string,
  pageNumber: number,
  fontCMaps: Map<string, ToUnicodeMap>
): PdfTextChunk[] {
  const tokens = parseContentStreamTokens(content);
  const chunks: PdfTextChunk[] = [];

  const ctmStack: Matrix6[] = [];
  let ctm: Matrix6 = [1, 0, 0, 1, 0, 0];
  let tm: Matrix6 = [1, 0, 0, 1, 0, 0];
  let lineMatrix: Matrix6 = [1, 0, 0, 1, 0, 0];
  let leading = 0;
  let currentFont = '';
  let currentFontSize = 12;
  let currentBlockId = 0;

  const spanStack: Array<{
    actualText: string | null;
    capturedPos: { x: number; y: number; fontSize: number; blockId: number } | null;
    emitted: boolean;
  }> = [];

  const stack: string[] = [];

  const currentPos = () => {
    const p = transformPoint(ctm, tm[4], tm[5]);
    const ctmScale = Math.hypot(ctm[0], ctm[1]) || 1;
    const tmScale = Math.hypot(tm[0], tm[1]) || 1;
    return { x: p.x, y: p.y, fontSize: Math.max(6, currentFontSize * ctmScale * tmScale), blockId: currentBlockId };
  };

  for (let idx = 0; idx < tokens.length; idx++) {
    const tok = tokens[idx];

    if (tok === '[') {
      const arr: string[] = [];
      idx++;
      let depth = 1;
      while (idx < tokens.length && depth > 0) {
        if (tokens[idx] === '[') depth++;
        else if (tokens[idx] === ']') {
          depth--;
          if (depth === 0) break;
        }
        arr.push(tokens[idx]);
        idx++;
      }
      stack.push(JSON.stringify(arr));
      continue;
    }

    if (tok === '<<') {
      const dictToks: string[] = [];
      let depth = 1;
      idx++;
      while (idx < tokens.length && depth > 0) {
        if (tokens[idx] === '<<') depth++;
        else if (tokens[idx] === '>>') {
          depth--;
          if (depth === 0) break;
        }
        dictToks.push(tokens[idx]);
        idx++;
      }
      const actualText = extractActualTextFromDictTokens(dictToks, 0);
      stack.push(actualText !== null ? `__ACTUAL_TEXT__:${actualText}` : '__DICT__');
      continue;
    }

    if (tok === 'q') {
      ctmStack.push([...ctm]);
      stack.length = 0;
      continue;
    }
    if (tok === 'Q') {
      const prev = ctmStack.pop();
      if (prev) ctm = prev;
      stack.length = 0;
      continue;
    }
    if (tok === 'cm' && stack.length >= 6) {
      const nums = stack.slice(-6).map(Number);
      if (nums.every((n) => !Number.isNaN(n))) {
        ctm = multiplyMatrix(nums as Matrix6, ctm);
      }
      stack.length = 0;
      continue;
    }
    if (tok === 'BT') {
      currentBlockId++;
      tm = [1, 0, 0, 1, 0, 0];
      lineMatrix = [1, 0, 0, 1, 0, 0];
      stack.length = 0;
      continue;
    }
    if (tok === 'ET') {
      stack.length = 0;
      continue;
    }
    if (tok === 'BDC') {
      const top = stack[stack.length - 1] || '';
      const actual = top.startsWith('__ACTUAL_TEXT__:') ? top.slice('__ACTUAL_TEXT__:'.length) : null;
      spanStack.push({ actualText: actual, capturedPos: null, emitted: false });
      stack.length = 0;
      continue;
    }
    if (tok === 'BMC') {
      spanStack.push({ actualText: null, capturedPos: null, emitted: false });
      stack.length = 0;
      continue;
    }
    if (tok === 'EMC') {
      const sp = spanStack.pop();
      if (sp && sp.actualText && !sp.emitted) {
        const pos = sp.capturedPos || currentPos();
        chunks.push({
          text: sp.actualText,
          x: pos.x,
          y: pos.y,
          page: pageNumber,
          fontSize: pos.fontSize,
          blockId: pos.blockId,
        });
      }
      stack.length = 0;
      continue;
    }
    if (tok === 'Tf' && stack.length >= 2) {
      currentFont = stack[stack.length - 2];
      const sz = Number(stack[stack.length - 1]);
      if (!Number.isNaN(sz) && sz > 0) currentFontSize = sz;
      stack.length = 0;
      continue;
    }
    if (tok === 'TL' && stack.length >= 1) {
      leading = Number(stack[stack.length - 1]) || 0;
      stack.length = 0;
      continue;
    }
    if (tok === 'Tm' && stack.length >= 6) {
      const nums = stack.slice(-6).map(Number);
      if (nums.every((n) => !Number.isNaN(n))) {
        tm = nums as Matrix6;
        lineMatrix = [...tm];
      }
      stack.length = 0;
      continue;
    }
    if ((tok === 'Td' || tok === 'TD') && stack.length >= 2) {
      const tx = Number(stack[stack.length - 2]) || 0;
      const ty = Number(stack[stack.length - 1]) || 0;
      if (tok === 'TD') leading = -ty;
      const trans: Matrix6 = [1, 0, 0, 1, tx, ty];
      lineMatrix = multiplyMatrix(trans, lineMatrix);
      tm = [...lineMatrix];
      stack.length = 0;
      continue;
    }
    if (tok === 'T*') {
      const trans: Matrix6 = [1, 0, 0, 1, 0, -leading];
      lineMatrix = multiplyMatrix(trans, lineMatrix);
      tm = [...lineMatrix];
      stack.length = 0;
      continue;
    }

    if ((tok === 'Tj' || tok === "'" || tok === '"') && stack.length >= 1) {
      if (tok === "'" || tok === '"') {
        const trans: Matrix6 = [1, 0, 0, 1, 0, -leading];
        lineMatrix = multiplyMatrix(trans, lineMatrix);
        tm = [...lineMatrix];
      }
      const strTok = stack[stack.length - 1];
      const activeActualSpan = [...spanStack].reverse().find((s) => s.actualText !== null);
      const pos = currentPos();

      if (activeActualSpan) {
        if (!activeActualSpan.capturedPos) activeActualSpan.capturedPos = pos;
      } else {
        const decoded = decodeOperandString(strTok, fontCMaps.get(currentFont));
        if (decoded) {
          chunks.push({
            text: decoded,
            x: pos.x,
            y: pos.y,
            page: pageNumber,
            fontSize: pos.fontSize,
            blockId: pos.blockId,
          });
        }
      }
      stack.length = 0;
      continue;
    }

    if (tok === 'TJ' && stack.length >= 1) {
      const rawArr = stack[stack.length - 1];
      const activeActualSpan = [...spanStack].reverse().find((s) => s.actualText !== null);
      const pos = currentPos();

      if (activeActualSpan) {
        if (!activeActualSpan.capturedPos) activeActualSpan.capturedPos = pos;
      } else if (rawArr.startsWith('[')) {
        try {
          const items = JSON.parse(rawArr) as string[];
          const cmap = fontCMaps.get(currentFont);
          let combined = '';
          for (const item of items) {
            if (item.startsWith('<') || item.startsWith('(')) {
              combined += decodeOperandString(item, cmap);
            } else {
              const adj = Number(item);
              if (!Number.isNaN(adj) && adj < -180 && !combined.endsWith(' ')) {
                combined += ' ';
              }
            }
          }
          if (combined) {
            chunks.push({
              text: combined,
              x: pos.x,
              y: pos.y,
              page: pageNumber,
              fontSize: pos.fontSize,
              blockId: pos.blockId,
            });
          }
        } catch {
          // Ignore malformed TJ array
        }
      }
      stack.length = 0;
      continue;
    }

    // Ignore unknown operators vs operand tokens
    if (
      /^[A-Za-z*'"]+$/.test(tok) &&
      !['true', 'false', 'null'].includes(tok) &&
      tok.length <= 4
    ) {
      stack.length = 0;
    } else {
      stack.push(tok);
    }
  }

  return chunks;
}

function getOrderedPageContentStreams(objects: Map<number, PdfObjectEntry>): string[][] {
  const pages: Array<{ objId: number; contentsIds: number[] }> = [];

  for (const [objId, entry] of objects.entries()) {
    if (/\/Type\s*\/Page\b/.test(entry.dict) && !/\/Type\s*\/Pages\b/.test(entry.dict)) {
      const single = entry.dict.match(/\/Contents\s+(\d+)\s+\d+\s+R/);
      const multi = entry.dict.match(/\/Contents\s*\[([\s\S]*?)\]/);
      const contentsIds: number[] = [];
      if (multi) {
        for (const r of multi[1].matchAll(/(\d+)\s+\d+\s+R/g)) {
          contentsIds.push(Number.parseInt(r[1], 10));
        }
      } else if (single) {
        contentsIds.push(Number.parseInt(single[1], 10));
      }
      if (contentsIds.length > 0) {
        pages.push({ objId, contentsIds });
      }
    }
  }

  if (pages.length > 0) {
    pages.sort((a, b) => a.objId - b.objId);
    return pages.map((p) =>
      p.contentsIds.map((cid) => objects.get(cid)?.streamText || '').filter(Boolean)
    );
  }

  // Fallback: inspect any stream that contains BT/ET text operators
  const fallbackStreams: string[] = [];
  for (const entry of objects.values()) {
    if (entry.streamText.includes('BT') && (entry.streamText.includes('Tj') || entry.streamText.includes('TJ'))) {
      fallbackStreams.push(entry.streamText);
    }
  }
  return fallbackStreams.map((s) => [s]);
}

function normalizeVisualTamilOrder(text: string): string {
  // Some PDF engines emit pre-base Tamil vowel signs (ெ, ே, ை) before the consonant glyph
  // without an /ActualText logical string. Fix `(^|[^\u0B95-\u0BB9])([ெேை])([\u0B95-\u0BB9])`.
  return text
    .replace(/(^|[^\u0B95-\u0BB9])([ெேை])([\u0B95-\u0BB9])/g, '$1$3$2')
    .normalize('NFC');
}

function estimateChunkWidth(chunk: PdfTextChunk): number {
  const baseLen = chunk.text.replace(/[\u0B82\u0BBE-\u0BCD\u0BD7]/g, '').length;
  return Math.max(3, baseLen * chunk.fontSize * 0.48);
}

function groupChunksIntoLines(chunks: PdfTextChunk[]): PdfExtractedLine[] {
  if (chunks.length === 0) return [];

  const byPage = new Map<number, PdfTextChunk[]>();
  for (const c of chunks) {
    const clean = c.text.replace(/\u0000/g, '');
    if (!clean) continue;
    const list = byPage.get(c.page) || [];
    list.push({ ...c, text: clean });
    byPage.set(c.page, list);
  }

  const lines: PdfExtractedLine[] = [];

  for (const [page, pageChunks] of Array.from(byPage.entries()).sort((a, b) => a[0] - b[0])) {
    let ascCount = 0;
    let descCount = 0;
    for (let i = 1; i < pageChunks.length; i++) {
      const dy = pageChunks[i].y - pageChunks[i - 1].y;
      if (dy > 1) ascCount++;
      else if (dy < -1) descCount++;
    }
    const yDescending = descCount > ascCount;

    const sortedByY = [...pageChunks].sort((a, b) => (yDescending ? b.y - a.y : a.y - b.y));
    const rows: Array<{ y: number; items: PdfTextChunk[] }> = [];
    const yTolerance = 4.5;

    for (const chunk of sortedByY) {
      const existing = rows.find((r) => Math.abs(r.y - chunk.y) <= yTolerance);
      if (existing) {
        existing.items.push(chunk);
      } else {
        rows.push({ y: chunk.y, items: [chunk] });
      }
    }

    for (const row of rows) {
      row.items.sort((a, b) => a.x - b.x);
      const cells: string[] = [];
      let currentCell = '';
      let prevChunk: PdfTextChunk | null = null;

      for (const item of row.items) {
        if (!prevChunk) {
          currentCell = item.text;
          prevChunk = item;
          continue;
        }

        const estEnd = prevChunk.x + estimateChunkWidth(prevChunk);
        const gapFromEstEnd = item.x - estEnd;
        const unit = Math.max(8, item.fontSize);

        // Large horizontal jump between table columns -> new cell
        if (gapFromEstEnd > unit * 1.15 && currentCell.trim()) {
          cells.push(normalizeVisualTamilOrder(currentCell.trim()));
          currentCell = item.text;
        } else {
          const isNewBlock = item.blockId !== prevChunk.blockId;
          const alreadyHasSpace =
            currentCell.endsWith(' ') || item.text.startsWith(' ');
          if (!alreadyHasSpace && isNewBlock && gapFromEstEnd > 1) {
            currentCell += ' ';
          }
          currentCell += item.text;
        }
        prevChunk = item;
      }
      if (currentCell.trim()) {
        cells.push(normalizeVisualTamilOrder(currentCell.trim()));
      }

      if (cells.length > 0) {
        lines.push({
          page,
          y: row.y,
          cells,
          text: cells.join('   ').replace(/\s+/g, ' ').trim().normalize('NFC'),
        });
      }
    }
  }

  return lines;
}

export function extractLinesFromPdfBuffer(pdfBuffer: Buffer): PdfExtractedLine[] {
  const objects = extractPdfObjects(pdfBuffer);
  const fontCMaps = buildFontCMaps(objects);
  const pageStreams = getOrderedPageContentStreams(objects);

  const allChunks: PdfTextChunk[] = [];
  pageStreams.forEach((streams, pageIdx) => {
    const combinedContent = streams.join('\n');
    const chunks = extractChunksFromContentStream(combinedContent, pageIdx + 1, fontCMaps);
    allChunks.push(...chunks);
  });

  return groupChunksIntoLines(allChunks);
}
