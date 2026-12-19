import ExcelJS from 'exceljs';
import mongoose from 'mongoose';
import { Readable } from 'stream';
import { PERMISSIONS } from '../constants/permissions';
import { AuthenticatedUser } from '../middleware/auth';
import { hasPermission } from '../middleware/rbac';
import { Category } from '../models/Category';
import { PriceHistory } from '../models/PriceHistory';
import { Product } from '../models/Product';
import { ProductVariation } from '../models/ProductVariation';
import { SearchAlias } from '../models/SearchAlias';
import { Unit } from '../models/Unit';
import { decimalsEqual, fromDecimal128, toDecimal128 } from '../utils/decimal';
import { BadRequestError, ForbiddenError } from '../utils/errors';
import { extractLinesFromPdfBuffer, PdfExtractedLine } from '../utils/pdfExtractor';
import { normalizeTanglish, normalizeUnicode } from '../utils/searchNormalizer';
import { syncProductSearchIndex } from './searchService';

export type PriceTargetMode = 'auto' | 'electrician' | 'customer' | 'both';
export type PriceListFileType = 'xlsx' | 'csv' | 'pdf';

export interface PriceListTargetCandidate {
  key: string; // `${productId}::${variationId || ''}`
  productId: string;
  variationId: string | null;
  sku: string;
  nameTa: string;
  nameEn: string;
  size: string;
  unitLabel: string;
  currentElectricianPrice: string | null;
  currentCustomerPrice: string | null;
}

export interface ParsedPriceListRow {
  rowNumber: number;
  rawLine: string;
  sku: string;
  nameTa: string;
  nameEn: string;
  displayName: string;
  size: string;
  unitName: string;
  categoryName: string;
  electricianPrice: string | null;
  customerPrice: string | null;
  genericPrice: string | null;
  matchType: 'sku' | 'name_exact' | 'name_fuzzy' | 'unmatched';
  matchedProductId: string | null;
  matchedVariationId: string | null;
  matchedSku: string;
  matchedLabel: string;
  currentElectricianPrice: string | null;
  currentCustomerPrice: string | null;
  action: 'update' | 'create_new' | 'skip';
  errors: string[];
}

export interface PriceListImportPreview {
  fileType: PriceListFileType;
  detectedGenericPriceColumn: boolean;
  totalRows: number;
  matchedCount: number;
  unmatchedCount: number;
  invalidCount: number;
  rows: ParsedPriceListRow[];
  targetCandidates: PriceListTargetCandidate[];
}

function parseMoneyValue(raw: string): string | null {
  const cleaned = raw
    .replace(/[₹,\s]/g, '')
    .replace(/^(rs\.?|inr)\s*/i, '')
    .trim();
  if (!cleaned || /^(unavailable|nil|na|n\/a|-+|விலை\s*இல்லை)$/i.test(cleaned)) {
    return null;
  }
  if (!/^\d+(\.\d{1,4})?$/.test(cleaned)) {
    return null;
  }
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  return fromDecimal128(toDecimal128(cleaned));
}

function isTamilScript(text: string): boolean {
  return /[\u0B80-\u0BFF]/.test(text);
}

function splitTamilAndEnglishName(raw: string): { nameTa: string; nameEn: string } {
  const trimmed = raw.replace(/\s+/g, ' ').trim();
  if (!trimmed) return { nameTa: '', nameEn: '' };

  if (trimmed.includes(' / ')) {
    const parts = trimmed.split(' / ').map((p) => p.trim()).filter(Boolean);
    const taPart = parts.find((p) => isTamilScript(p)) || '';
    const enPart = parts.find((p) => !isTamilScript(p)) || '';
    if (taPart || enPart) return { nameTa: taPart, nameEn: enPart };
  }

  const taMatches = trimmed.match(/[\u0B80-\u0BFF][\u0B80-\u0BFF0-9\s.\-\/()]*/g);
  const enMatches = trimmed.match(/[A-Za-z][A-Za-z0-9\s.&+\-\/()]*/g);
  const taText = taMatches ? taMatches.join(' ').replace(/\s+/g, ' ').trim() : '';
  const enText = enMatches ? enMatches.join(' ').replace(/\s+/g, ' ').trim() : '';

  return {
    nameTa: taText,
    nameEn: enText,
  };
}

function normalizeHeaderKey(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9\u0B80-\u0BFF]+/g, ' ').trim();
}

function cleanNameKey(input: string): string {
  return normalizeUnicode(input)
    .replace(/[₹()[\],.:;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function assignPricesByTargetMode(
  elecRaw: string | null,
  custRaw: string | null,
  genericRaw: string | null,
  priceTargetMode: PriceTargetMode
): { electricianPrice: string | null; customerPrice: string | null } {
  let electricianPrice = elecRaw;
  let customerPrice = custRaw;

  if (genericRaw !== null) {
    if (priceTargetMode === 'electrician') {
      electricianPrice = electricianPrice ?? genericRaw;
    } else if (priceTargetMode === 'customer') {
      customerPrice = customerPrice ?? genericRaw;
    } else if (priceTargetMode === 'both') {
      electricianPrice = electricianPrice ?? genericRaw;
      customerPrice = customerPrice ?? genericRaw;
    }
  } else {
    if (priceTargetMode === 'electrician') {
      // Only keep electricianPrice (or map single customer column only when explicit mode requested)
      electricianPrice = electricianPrice ?? null;
      customerPrice = null;
    } else if (priceTargetMode === 'customer') {
      customerPrice = customerPrice ?? null;
      electricianPrice = null;
    }
  }

  return { electricianPrice, customerPrice };
}

interface RawExtractedItem {
  rowNumber: number;
  rawLine: string;
  sku: string;
  nameTa: string;
  nameEn: string;
  size: string;
  unitName: string;
  categoryName: string;
  electricianPrice: string | null;
  customerPrice: string | null;
  genericPrice: string | null;
  parseError?: string;
}

async function extractFromSpreadsheet(
  buffer: Buffer,
  fileType: 'xlsx' | 'csv'
): Promise<{ items: RawExtractedItem[]; hasGenericOnly: boolean }> {
  const workbook = new ExcelJS.Workbook();
  if (fileType === 'csv') {
    const cleanText = buffer.toString('utf8').replace(/^\uFEFF/, '');
    await workbook.csv.read(Readable.from([cleanText]));
  } else {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  }

  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount === 0) {
    throw new BadRequestError('Uploaded spreadsheet has no worksheets or rows');
  }

  const getCellStr = (row: ExcelJS.Row, col: number): string => {
    const val = row.getCell(col).value;
    if (val === null || val === undefined) return '';
    if (typeof val === 'object' && 'text' in val && typeof val.text === 'string') {
      return val.text.trim();
    }
    if (typeof val === 'object' && 'result' in val && val.result !== undefined) {
      return String(val.result).trim();
    }
    return String(val).trim();
  };

  // Detect header row within first 5 rows
  let headerRowIdx = 1;
  let colMap: {
    sku?: number;
    variationSku?: number;
    nameTa?: number;
    nameEn?: number;
    genericName?: number;
    category?: number;
    size?: number;
    unit?: number;
    elecPrice?: number;
    custPrice?: number;
    genericPrice?: number;
  } = {};

  let foundHeader = false;
  for (let r = 1; r <= Math.min(5, sheet.rowCount); r++) {
    const row = sheet.getRow(r);
    const detected: typeof colMap = {};
    let score = 0;

    for (let c = 1; c <= row.cellCount; c++) {
      const h = normalizeHeaderKey(getCellStr(row, c));
      if (!h) continue;

      if (h.includes('variation sku')) {
        detected.variationSku = c;
        score += 2;
      } else if (h === 'sku' || h.includes('product sku') || h.includes('item code') || h === 'code') {
        detected.sku = c;
        score += 2;
      } else if (h.includes('tamil name') || h.includes('தமிழ்') || h.includes('பெயர்')) {
        detected.nameTa = c;
        score += 2;
      } else if (h.includes('english name') || h.includes('item name') || h.includes('product name') || h === 'name' || h === 'product' || h === 'item' || h === 'description') {
        if (h.includes('english name')) detected.nameEn = c;
        else if (!detected.genericName) detected.genericName = c;
        score += 2;
      } else if (h.includes('category') || h.includes('வகை')) {
        detected.category = c;
        score += 1;
      } else if (h.includes('size') || h.includes('அளவு') || h.includes('variant') || h.includes('gauge')) {
        detected.size = c;
        score += 1;
      } else if (h === 'unit' || h.includes('uom') || h.includes('அலகு')) {
        detected.unit = c;
        score += 1;
      } else if (h.includes('electrician') || h.includes('எலக்ட்ரீசியன்') || h.includes('dealer') || h.includes('wholesale')) {
        detected.elecPrice = c;
        score += 2;
      } else if (h.includes('customer') || h.includes('வாடிக்கையாளர்') || h.includes('mrp') || h.includes('retail') || h.includes('selling')) {
        detected.custPrice = c;
        score += 2;
      } else if (h.includes('price') || h.includes('rate') || h.includes('amount') || h.includes('விலை')) {
        detected.genericPrice = c;
        score += 2;
      }
    }

    if (score >= 2) {
      colMap = detected;
      headerRowIdx = r;
      foundHeader = true;
      break;
    }
  }

  const items: RawExtractedItem[] = [];
  const startRow = foundHeader ? headerRowIdx + 1 : 1;
  const hasGenericOnly =
    Boolean(colMap.genericPrice) && !colMap.elecPrice && !colMap.custPrice;

  for (let r = startRow; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const nonEmptyCells: Array<{ col: number; text: string }> = [];
    for (let c = 1; c <= row.cellCount; c++) {
      const txt = getCellStr(row, c);
      if (txt) nonEmptyCells.push({ col: c, text: txt });
    }
    if (nonEmptyCells.length === 0) continue;

    if (foundHeader) {
      const varSku = colMap.variationSku ? getCellStr(row, colMap.variationSku).toUpperCase() : '';
      const prodSku = colMap.sku ? getCellStr(row, colMap.sku).toUpperCase() : '';
      const sku = varSku || prodSku;

      let nameTa = colMap.nameTa ? getCellStr(row, colMap.nameTa) : '';
      let nameEn = colMap.nameEn ? getCellStr(row, colMap.nameEn) : '';
      const genericName = colMap.genericName ? getCellStr(row, colMap.genericName) : '';
      if (genericName) {
        const split = splitTamilAndEnglishName(genericName);
        if (!nameTa && split.nameTa) nameTa = split.nameTa;
        if (!nameEn && split.nameEn) nameEn = split.nameEn;
        if (!nameTa && !nameEn) nameEn = genericName;
      }

      const categoryName = colMap.category ? getCellStr(row, colMap.category) : '';
      const size = colMap.size ? getCellStr(row, colMap.size) : '';
      const unitName = colMap.unit ? getCellStr(row, colMap.unit) : '';

      const elecRaw = colMap.elecPrice ? getCellStr(row, colMap.elecPrice) : '';
      const custRaw = colMap.custPrice ? getCellStr(row, colMap.custPrice) : '';
      const genRaw = colMap.genericPrice ? getCellStr(row, colMap.genericPrice) : '';

      const electricianPrice = elecRaw ? parseMoneyValue(elecRaw) : null;
      const customerPrice = custRaw ? parseMoneyValue(custRaw) : null;
      const genericPrice = genRaw ? parseMoneyValue(genRaw) : null;

      if (!sku && !nameTa && !nameEn) continue;

      items.push({
        rowNumber: r,
        rawLine: nonEmptyCells.map((x) => x.text).join(' | '),
        sku,
        nameTa,
        nameEn,
        size,
        unitName,
        categoryName,
        electricianPrice,
        customerPrice,
        genericPrice,
      });
    } else {
      // Headerless sheet: infer SKU / Name / Prices from cell contents
      let sku = '';
      let rawName = '';
      const prices: string[] = [];

      for (const cell of nonEmptyCells) {
        const money = parseMoneyValue(cell.text);
        if (money !== null) {
          prices.push(money);
        } else if (!sku && /^[A-Z0-9][A-Z0-9\-_]{2,20}$/i.test(cell.text) && /\d/.test(cell.text)) {
          sku = cell.text.toUpperCase();
        } else {
          rawName = rawName ? `${rawName} ${cell.text}` : cell.text;
        }
      }

      if (!rawName && !sku) continue;
      const split = splitTamilAndEnglishName(rawName);
      items.push({
        rowNumber: r,
        rawLine: nonEmptyCells.map((x) => x.text).join(' | '),
        sku,
        nameTa: split.nameTa,
        nameEn: split.nameEn || (!split.nameTa ? rawName : ''),
        size: '',
        unitName: '',
        categoryName: '',
        electricianPrice: prices.length >= 2 ? prices[0] : null,
        customerPrice: prices.length >= 2 ? prices[1] : null,
        genericPrice: prices.length === 1 ? prices[0] : null,
      });
    }
  }

  return { items, hasGenericOnly };
}

function isPdfNoiseLine(text: string): boolean {
  const lower = text.toLowerCase().trim();
  if (!lower) return true;
  if (/^page\s+\d+(\s+of\s+\d+)?$/i.test(lower)) return true;
  if (/^generated\s*:/i.test(lower)) return true;
  if (/^category\s+product/i.test(lower)) return true;
  if (/^#\s*(category|product|sku|item)/i.test(lower)) return true;
  if (/^sl\.?\s*no/i.test(lower)) return true;
  if (/^(electrician price list|customer price list)/i.test(lower)) return true;
  if (/^(எலக்ட்ரீசியன் விலை பட்டியல்|வாடிக்கையாளர் விலை பட்டியல்)/.test(lower)) return true;
  if (/^வகை\s+பொருள்/.test(lower)) return true;
  return false;
}

function extractPricesAtEndOfLine(text: string): {
  strippedText: string;
  prices: string[];
} {
  // Match currency / decimal price tokens at end or inside trailing columns
  const pricePattern = /(?:(?:₹|rs\.?|inr)\s*)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,4}))?(?:\s*\/-)?/gi;
  const matches = [...text.matchAll(pricePattern)];
  if (matches.length === 0) return { strippedText: text, prices: [] };

  // Filter matches from right to left that look like trailing prices (not sizes like "1.5 mm" or serial "#1")
  const trailingPrices: Array<{ start: number; end: number; value: string }> = [];
  for (let i = matches.length - 1; i >= 0; i--) {
    const m = matches[i];
    const idx = m.index ?? 0;
    const end = idx + m[0].length;
    const after = text.slice(end).trim();
    const before = text.slice(0, idx);

    // Must not immediately precede a unit like "mm", "inch", "ft", "m", "kg", "v", "w", "a"
    if (/^(mm|cm|m|ft|inch|in|kg|g|l|ltr|watt|w|volt|v|amp|a|core|pin)\b/i.test(after)) {
      continue;
    }
    // Check leading serial number at index 0
    if (idx === 0 && !/^(?:₹|rs)/i.test(m[0])) {
      continue;
    }
    // Accept if it has currency prefix, decimal, comma, or sits near the end after whitespace
    const hasCurrencyOrDecimal =
      /₹|rs|inr|\.\d{2}\b|,\d{3}/i.test(m[0]) || trailingPrices.length > 0 || after === '';
    const precededByGap = idx === 0 || /\s/.test(before.slice(-1));

    if (hasCurrencyOrDecimal && precededByGap) {
      const parsed = parseMoneyValue(m[0]);
      if (parsed) {
        trailingPrices.unshift({ start: idx, end, value: parsed });
        if (trailingPrices.length >= 2) break;
      }
    }
  }

  if (trailingPrices.length === 0) {
    return { strippedText: text, prices: [] };
  }

  let stripped = text;
  for (let i = trailingPrices.length - 1; i >= 0; i--) {
    const p = trailingPrices[i];
    stripped = `${stripped.slice(0, p.start)} ${stripped.slice(p.end)}`;
  }

  return {
    strippedText: stripped.replace(/\s+/g, ' ').trim(),
    prices: trailingPrices.map((p) => p.value),
  };
}

function extractFromPdfLines(lines: PdfExtractedLine[]): {
  items: RawExtractedItem[];
  hasGenericOnly: boolean;
} {
  let detectedElecCol = false;
  let detectedCustCol = false;

  for (const line of lines.slice(0, 15)) {
    const lower = line.text.toLowerCase();
    if (lower.includes('electrician price') || line.text.includes('எலக்ட்ரீசியன் விலை')) {
      detectedElecCol = true;
    }
    if (lower.includes('customer price') || line.text.includes('வாடிக்கையாளர் விலை')) {
      detectedCustCol = true;
    }
  }

  const rawItems: RawExtractedItem[] = [];
  let pendingPrefixName = '';

  lines.forEach((line, idx) => {
    const lineText = line.text.replace(/\s+/g, ' ').trim();
    if (isPdfNoiseLine(lineText)) return;

    // Check continuation SKU sub-line (from exported PDFs: "SKU : CW-101")
    const pureSkuMatch = lineText.match(/^SKU\s*:\s*([A-Za-z0-9._-]+)$/i);
    if (pureSkuMatch && rawItems.length > 0) {
      const prev = rawItems[rawItems.length - 1];
      if (!prev.sku) {
        prev.sku = pureSkuMatch[1].toUpperCase();
        prev.rawLine = `${prev.rawLine} | ${lineText}`;
      }
      return;
    }

    const { strippedText, prices } = extractPricesAtEndOfLine(lineText);

    if (prices.length === 0) {
      // Save short Tamil/English prefix line (top half of a 2-line PDF table row)
      if (strippedText.length >= 2 && strippedText.length <= 120 && !/^SKU\s*:/i.test(strippedText)) {
        pendingPrefixName = pendingPrefixName ? `${pendingPrefixName} ${strippedText}` : strippedText;
      }
      return;
    }

    let workingText = strippedText.replace(/^\d+\s+/, '').trim();
    let sku = '';
    const inlineSku = workingText.match(/\bSKU\s*:\s*([A-Z0-9._-]+)/i);
    if (inlineSku) {
      sku = inlineSku[1].toUpperCase();
      workingText = workingText.replace(inlineSku[0], '').trim();
    } else {
      const codePrefix = workingText.match(/^([A-Z]{2,}[A-Z0-9\-_]*\d+[A-Z0-9\-_]*)\s+/);
      if (codePrefix) {
        sku = codePrefix[1].toUpperCase();
        workingText = workingText.slice(codePrefix[0].length).trim();
      }
    }

    const combinedName = pendingPrefixName ? `${pendingPrefixName} ${workingText}`.trim() : workingText;
    pendingPrefixName = '';

    const split = splitTamilAndEnglishName(combinedName);
    const hasTwoPrices = prices.length >= 2;
    const electricianPrice =
      hasTwoPrices
        ? prices[0]
        : detectedElecCol && !detectedCustCol
        ? prices[0]
        : null;
    const customerPrice =
      hasTwoPrices
        ? prices[1]
        : detectedCustCol && !detectedElecCol
        ? prices[0]
        : null;
    const genericPrice =
      !hasTwoPrices && !(detectedElecCol !== detectedCustCol) ? prices[0] : null;

    rawItems.push({
      rowNumber: idx + 1,
      rawLine: lineText,
      sku,
      nameTa: split.nameTa,
      nameEn: split.nameEn || (!split.nameTa ? combinedName : ''),
      size: '',
      unitName: '',
      categoryName: '',
      electricianPrice,
      customerPrice,
      genericPrice,
    });
  });

  const hasGenericOnly = rawItems.some((it) => it.genericPrice !== null);
  return { items: rawItems, hasGenericOnly };
}

export async function previewPriceListImportService(
  buffer: Buffer,
  fileType: PriceListFileType,
  priceTargetMode: PriceTargetMode
): Promise<PriceListImportPreview> {
  const { items: rawItems, hasGenericOnly } =
    fileType === 'pdf'
      ? extractFromPdfLines(extractLinesFromPdfBuffer(buffer))
      : await extractFromSpreadsheet(buffer, fileType);

  const [products, variations, searchAliases] = await Promise.all([
    Product.find()
      .populate('baseUnitId', 'nameTa nameEn symbol')
      .lean(),
    ProductVariation.find()
      .populate('unitId', 'nameTa nameEn symbol')
      .lean(),
    SearchAlias.find().lean(),
  ]);

  const aliasByProductId = new Map<string, string[]>();
  for (const sa of searchAliases) {
    const pid = sa.productId.toString();
    const list = aliasByProductId.get(pid) || [];
    if (sa.term) list.push(sa.term);
    if (sa.normalizedTerm) list.push(sa.normalizedTerm);
    aliasByProductId.set(pid, list);
  }

  const varsByProductId = new Map<string, typeof variations>();
  for (const v of variations) {
    const pid = v.productId.toString();
    const list = varsByProductId.get(pid) || [];
    list.push(v);
    varsByProductId.set(pid, list);
  }

  const targetCandidates: PriceListTargetCandidate[] = [];
  const byVarSku = new Map<string, PriceListTargetCandidate>();
  const byProdSku = new Map<string, PriceListTargetCandidate[]>();

  for (const p of products) {
    const pid = p._id.toString();
    const pVars = varsByProductId.get(pid) || [];
    const baseUnit = p.baseUnitId as unknown as { symbol?: string; nameEn?: string; nameTa?: string } | null;

    if (p.hasVariations && pVars.length > 0) {
      for (const v of pVars) {
        const u = v.unitId as unknown as { symbol?: string; nameEn?: string; nameTa?: string } | null;
        const cand: PriceListTargetCandidate = {
          key: `${pid}::${v._id.toString()}`,
          productId: pid,
          variationId: v._id.toString(),
          sku: v.sku,
          nameTa: p.nameTa,
          nameEn: p.nameEn || '',
          size: v.size || '',
          unitLabel: u?.symbol || u?.nameEn || u?.nameTa || '',
          currentElectricianPrice: fromDecimal128(v.electricianPrice),
          currentCustomerPrice: fromDecimal128(v.customerPrice),
        };
        targetCandidates.push(cand);
        byVarSku.set(v.sku.toUpperCase(), cand);
        const list = byProdSku.get(p.sku.toUpperCase()) || [];
        list.push(cand);
        byProdSku.set(p.sku.toUpperCase(), list);
      }
    } else {
      const cand: PriceListTargetCandidate = {
        key: `${pid}::`,
        productId: pid,
        variationId: null,
        sku: p.sku,
        nameTa: p.nameTa,
        nameEn: p.nameEn || '',
        size: p.baseSize || '',
        unitLabel: baseUnit?.symbol || baseUnit?.nameEn || baseUnit?.nameTa || '',
        currentElectricianPrice: fromDecimal128(p.baseElectricianPrice),
        currentCustomerPrice: fromDecimal128(p.baseCustomerPrice),
      };
      targetCandidates.push(cand);
      byProdSku.set(p.sku.toUpperCase(), [cand]);
    }
  }

  const findBestCandidateMatch = (
    item: RawExtractedItem
  ): { candidate: PriceListTargetCandidate | null; matchType: ParsedPriceListRow['matchType'] } => {
    if (item.sku) {
      const exactVar = byVarSku.get(item.sku.toUpperCase());
      if (exactVar) return { candidate: exactVar, matchType: 'sku' };

      const byProd = byProdSku.get(item.sku.toUpperCase());
      if (byProd && byProd.length === 1) {
        return { candidate: byProd[0], matchType: 'sku' };
      }
      if (byProd && byProd.length > 1 && item.size) {
        const sizeNorm = normalizeTanglish(item.size);
        const sizeMatch = byProd.find((c) => normalizeTanglish(c.size) === sizeNorm);
        if (sizeMatch) return { candidate: sizeMatch, matchType: 'sku' };
      }
    }

    const qTa = cleanNameKey(item.nameTa);
    const qEn = cleanNameKey(item.nameEn);
    const qFolded = normalizeTanglish(`${item.nameEn} ${item.nameTa}`);
    const qFull = cleanNameKey(`${item.nameTa} ${item.nameEn}`);
    const sizeNorm = item.size ? normalizeTanglish(item.size) : '';

    let bestScore = 0;
    let bestCand: PriceListTargetCandidate | null = null;
    let bestExact = false;

    for (const cand of targetCandidates) {
      const pTa = cleanNameKey(cand.nameTa);
      const pEn = cleanNameKey(cand.nameEn);
      const extraAliases = (aliasByProductId.get(cand.productId) || []).map(cleanNameKey);
      const allNames = [pTa, pEn, ...extraAliases].filter(Boolean);

      let score = 0;
      let isExact = false;

      if ((qTa && pTa === qTa) || (qEn && pEn === qEn) || (qFull && allNames.includes(qFull))) {
        score = 100;
        isExact = true;
      } else {
        for (const candidateName of allNames) {
          if (!candidateName) continue;
          const candFolded = normalizeTanglish(candidateName);
          if (qEn && candFolded === normalizeTanglish(qEn)) {
            score = Math.max(score, 95);
            isExact = true;
          } else if (
            (qTa && (candidateName.includes(qTa) || qTa.includes(candidateName)) && Math.min(qTa.length, candidateName.length) >= 3) ||
            (qEn && (candidateName.includes(qEn) || qEn.includes(candidateName)) && Math.min(qEn.length, candidateName.length) >= 3) ||
            (qFolded && candFolded && qFolded.includes(candFolded) && candFolded.length >= 4)
          ) {
            score = Math.max(score, 70);
          }
        }
      }

      if (score > 0 && cand.size) {
        if (sizeNorm && normalizeTanglish(cand.size) === sizeNorm) {
          score += 20;
        } else if (qFull.includes(cleanNameKey(cand.size))) {
          score += 15;
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestCand = cand;
        bestExact = isExact;
      }
    }

    if (bestCand && bestScore >= 70) {
      return {
        candidate: bestCand,
        matchType: bestExact ? 'name_exact' : 'name_fuzzy',
      };
    }

    return { candidate: null, matchType: 'unmatched' };
  };

  const rows: ParsedPriceListRow[] = rawItems.map((item) => {
    const errors: string[] = [];
    if (item.parseError) errors.push(item.parseError);

    const { electricianPrice, customerPrice } = assignPricesByTargetMode(
      item.electricianPrice,
      item.customerPrice,
      item.genericPrice,
      priceTargetMode
    );

    if (electricianPrice === null && customerPrice === null && item.genericPrice === null) {
      errors.push('No valid price detected');
    }

    const displayName = [item.nameTa, item.nameEn].filter(Boolean).join(' / ') || item.sku || item.rawLine;
    const { candidate, matchType } = findBestCandidateMatch(item);

    return {
      rowNumber: item.rowNumber,
      rawLine: item.rawLine,
      sku: item.sku,
      nameTa: item.nameTa,
      nameEn: item.nameEn,
      displayName,
      size: item.size,
      unitName: item.unitName,
      categoryName: item.categoryName,
      electricianPrice,
      customerPrice,
      genericPrice: item.genericPrice,
      matchType,
      matchedProductId: candidate?.productId || null,
      matchedVariationId: candidate?.variationId || null,
      matchedSku: candidate?.sku || '',
      matchedLabel: candidate
        ? `${candidate.sku} - ${candidate.nameTa}${candidate.size ? ` (${candidate.size})` : ''}`
        : '',
      currentElectricianPrice: candidate?.currentElectricianPrice ?? null,
      currentCustomerPrice: candidate?.currentCustomerPrice ?? null,
      action: errors.length > 0 ? 'skip' : candidate ? 'update' : 'create_new',
      errors,
    };
  });

  return {
    fileType,
    detectedGenericPriceColumn: hasGenericOnly || rows.some((r) => r.genericPrice !== null),
    totalRows: rows.length,
    matchedCount: rows.filter((r) => r.matchedProductId !== null).length,
    unmatchedCount: rows.filter((r) => r.matchedProductId === null && r.errors.length === 0).length,
    invalidCount: rows.filter((r) => r.errors.length > 0).length,
    rows,
    targetCandidates,
  };
}

export async function commitPriceListImportService(
  payload: {
    fileType: PriceListFileType;
    rows: ParsedPriceListRow[];
    priceTargetMode: PriceTargetMode;
    createUnmatchedAsNew: boolean;
    defaultCategoryId?: string;
    defaultUnitId?: string;
  },
  user: AuthenticatedUser
) {
  const canEditElec = hasPermission(user, PERMISSIONS.PRICE_EDIT_ELECTRICIAN);
  const canEditCust = hasPermission(user, PERMISSIONS.PRICE_EDIT_CUSTOMER);
  const canCreateProduct = hasPermission(user, PERMISSIONS.PRODUCT_CREATE);

  const source = payload.fileType === 'pdf' ? 'pdf_import' : 'excel_import';
  const affectedProductIds = new Set<string>();

  let updatedCount = 0;
  let createdCount = 0;
  let skippedCount = 0;
  const failedRows: Array<{ rowNumber: number; label: string; reason: string }> = [];

  // Validate fallback category/unit if creating unmatched products
  let fallbackCategoryId: mongoose.Types.ObjectId | null = null;
  let fallbackUnitId: mongoose.Types.ObjectId | null = null;

  if (payload.createUnmatchedAsNew) {
    if (!canCreateProduct) {
      throw new ForbiddenError('Insufficient permission to create new products');
    }
    if (payload.defaultCategoryId) {
      const cat = await Category.findById(payload.defaultCategoryId).lean();
      if (!cat) throw new BadRequestError('Selected default category not found');
      fallbackCategoryId = cat._id as mongoose.Types.ObjectId;
    }
    if (payload.defaultUnitId) {
      const unit = await Unit.findById(payload.defaultUnitId).lean();
      if (!unit) throw new BadRequestError('Selected default unit not found');
      fallbackUnitId = unit._id as mongoose.Types.ObjectId;
    }
  }

  for (const row of payload.rows) {
    try {
      if (row.action === 'skip' || row.errors.length > 0) {
        skippedCount++;
        continue;
      }

      const { electricianPrice, customerPrice } = assignPricesByTargetMode(
        row.electricianPrice,
        row.customerPrice,
        row.genericPrice,
        payload.priceTargetMode
      );

      const hasElecUpdate = electricianPrice !== null;
      const hasCustUpdate = customerPrice !== null;

      if (!hasElecUpdate && !hasCustUpdate) {
        skippedCount++;
        continue;
      }

      if (hasElecUpdate && !canEditElec) {
        throw new ForbiddenError('Not authorized to modify Electrician Prices');
      }
      if (hasCustUpdate && !canEditCust) {
        throw new ForbiddenError('Not authorized to modify Customer Prices');
      }

      if (row.matchedProductId) {
        if (row.matchedVariationId) {
          const variation = await ProductVariation.findById(row.matchedVariationId);
          if (!variation) throw new Error('Matched variation not found');

          const prevElec = variation.electricianPrice;
          const prevCust = variation.customerPrice;
          const nextElec = hasElecUpdate ? toDecimal128(electricianPrice) : prevElec;
          const nextCust = hasCustUpdate ? toDecimal128(customerPrice) : prevCust;

          const elecChanged = !decimalsEqual(prevElec, nextElec);
          const custChanged = !decimalsEqual(prevCust, nextCust);

          if (elecChanged || custChanged) {
            variation.electricianPrice = nextElec;
            variation.customerPrice = nextCust;
            await variation.save();

            await PriceHistory.create({
              productId: variation.productId,
              variationId: variation._id,
              sku: variation.sku,
              previousElectricianPrice: prevElec,
              newElectricianPrice: nextElec,
              previousCustomerPrice: prevCust,
              newCustomerPrice: nextCust,
              priceTypeChanged:
                elecChanged && custChanged ? 'both' : elecChanged ? 'electrician' : 'customer',
              changedBy: user.id,
              source,
              reason: `${payload.fileType.toUpperCase()} price list update`,
            });
            affectedProductIds.add(variation.productId.toString());
            updatedCount++;
          } else {
            skippedCount++;
          }
        } else {
          const product = await Product.findById(row.matchedProductId);
          if (!product) throw new Error('Matched product not found');

          const prevElec = product.baseElectricianPrice ?? null;
          const prevCust = product.baseCustomerPrice ?? null;
          const nextElec = hasElecUpdate ? toDecimal128(electricianPrice) : prevElec;
          const nextCust = hasCustUpdate ? toDecimal128(customerPrice) : prevCust;

          const elecChanged = !decimalsEqual(prevElec, nextElec);
          const custChanged = !decimalsEqual(prevCust, nextCust);

          if (elecChanged || custChanged) {
            product.baseElectricianPrice = nextElec;
            product.baseCustomerPrice = nextCust;
            product.updatedBy = new mongoose.Types.ObjectId(user.id);
            await product.save();

            await PriceHistory.create({
              productId: product._id,
              variationId: null,
              sku: product.sku,
              previousElectricianPrice: prevElec,
              newElectricianPrice: nextElec,
              previousCustomerPrice: prevCust,
              newCustomerPrice: nextCust,
              priceTypeChanged:
                elecChanged && custChanged ? 'both' : elecChanged ? 'electrician' : 'customer',
              changedBy: user.id,
              source,
              reason: `${payload.fileType.toUpperCase()} price list update`,
            });
            affectedProductIds.add((product._id as mongoose.Types.ObjectId).toString());
            updatedCount++;
          } else {
            skippedCount++;
          }
        }
      } else {
        // Create new product if allowed & confirmed
        if (!payload.createUnmatchedAsNew) {
          skippedCount++;
          continue;
        }
        if (!canCreateProduct) {
          throw new ForbiddenError('Not authorized to create new products');
        }
        if (!fallbackCategoryId || !fallbackUnitId) {
          throw new BadRequestError('Default category and unit are required to add unmatched items');
        }

        const nameTa = row.nameTa || row.nameEn;
        const nameEn = row.nameEn || '';
        if (!nameTa) {
          throw new Error('Product name is required to create new product');
        }

        const generatedSku =
          row.sku ||
          `PL-${Date.now().toString(36).toUpperCase()}-${row.rowNumber}`;

        const uniqueCheck = await Product.exists({ sku: generatedSku.toUpperCase() });
        const finalSku = uniqueCheck
          ? `${generatedSku.toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`
          : generatedSku.toUpperCase();

        const created = await Product.create({
          nameTa,
          nameEn,
          descriptionTa: '',
          descriptionEn: '',
          sku: finalSku,
          categoryId: fallbackCategoryId,
          subcategoryId: null,
          brandId: null,
          searchAliases: [nameTa, nameEn].filter(Boolean),
          hasVariations: false,
          baseUnitId: fallbackUnitId,
          baseSize: row.size || '',
          baseElectricianPrice: hasElecUpdate ? toDecimal128(electricianPrice) : null,
          baseCustomerPrice: hasCustUpdate ? toDecimal128(customerPrice) : null,
          baseStock: 0,
          isActive: true,
          createdBy: user.id,
          updatedBy: user.id,
        });

        await PriceHistory.create({
          productId: created._id,
          variationId: null,
          sku: created.sku,
          previousElectricianPrice: null,
          newElectricianPrice: created.baseElectricianPrice,
          previousCustomerPrice: null,
          newCustomerPrice: created.baseCustomerPrice,
          priceTypeChanged: 'initial',
          changedBy: user.id,
          source,
          reason: `${payload.fileType.toUpperCase()} price list new product`,
        });

        affectedProductIds.add((created._id as mongoose.Types.ObjectId).toString());
        createdCount++;
      }
    } catch (err) {
      failedRows.push({
        rowNumber: row.rowNumber,
        label: row.displayName || row.sku,
        reason: err instanceof Error ? err.message : 'Failed to process row',
      });
    }
  }

  for (const pid of affectedProductIds) {
    await syncProductSearchIndex(new mongoose.Types.ObjectId(pid));
  }

  return {
    totalProcessed: payload.rows.length,
    updatedCount,
    createdCount,
    skippedCount,
    failedCount: failedRows.length,
    failedRows,
  };
}
