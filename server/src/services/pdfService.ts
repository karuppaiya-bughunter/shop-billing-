import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import puppeteer from 'puppeteer-core';
import { env } from '../config/env';
import { ShopSetting } from '../models/ShopSetting';
import { getLocalUploadDir } from './imageService';
import { PriceListRow } from './productService';

const FONT_REGULAR_PATH = path.resolve(process.cwd(), 'assets/fonts/NotoSansTamil-Regular.ttf');
const FONT_BOLD_PATH = path.resolve(process.cwd(), 'assets/fonts/NotoSansTamil-Bold.ttf');

function findBrowserExecutable(): string | null {
  const candidates = [
    env.PUPPETEER_EXECUTABLE_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function resolveLogoDataUri(logoUrl: string, storageProvider: string): Promise<string> {
  if (!logoUrl) return '';
  if (storageProvider === 'local' || logoUrl.startsWith('/api/uploads/')) {
    const filename = path.basename(logoUrl);
    const localPath = path.join(getLocalUploadDir(), filename);
    if (fs.existsSync(localPath)) {
      const buf = fs.readFileSync(localPath);
      const ext = path.extname(filename).toLowerCase();
      const mime =
        ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      return `data:${mime};base64,${buf.toString('base64')}`;
    }
    return '';
  }
  return logoUrl;
}

export async function generatePriceListPdfBuffer(options: {
  priceType: 'electrician' | 'customer';
  rows: PriceListRow[];
  lang: 'ta' | 'en';
  categoryLabel?: string;
}): Promise<Buffer> {
  const settings = await ShopSetting.findOne({ key: 'default' }).lean();
  const currency = settings?.currencySymbol || '₹';
  const shopNameTa = settings?.shopNameTa || 'மின்சாரம் & குழாய் பொருட்கள் கடை';
  const shopNameEn = settings?.shopNameEn || 'Electrical & Plumbing Shop';
  const address = options.lang === 'ta' ? settings?.addressTa || settings?.addressEn || '' : settings?.addressEn || settings?.addressTa || '';
  const contact = [settings?.contactNumber, settings?.email].filter(Boolean).join(' | ');
  const logoSrc = await resolveLogoDataUri(
    settings?.logoUrl || '',
    settings?.logoStorageProvider || 'local'
  );
  const generatedDate = new Date().toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });

  const titleTa =
    options.priceType === 'electrician'
      ? 'எலக்ட்ரீசியன் விலை பட்டியல் (உள் பயன்பாடு)'
      : 'வாடிக்கையாளர் விலை பட்டியல் (உள் பயன்பாடு)';
  const titleEn =
    options.priceType === 'electrician'
      ? 'Electrician Price List (Internal Use)'
      : 'Customer Price List (Internal Use)';

  const browserPath = findBrowserExecutable();

  if (browserPath && env.NODE_ENV !== 'test') {
    try {
      const regularBase64 = fs.existsSync(FONT_REGULAR_PATH)
        ? fs.readFileSync(FONT_REGULAR_PATH).toString('base64')
        : '';
      const boldBase64 = fs.existsSync(FONT_BOLD_PATH)
        ? fs.readFileSync(FONT_BOLD_PATH).toString('base64')
        : regularBase64;

      const rowsHtml = options.rows
        .map((row, idx) => {
          const priceVal =
            options.priceType === 'electrician' ? row.electricianPrice : row.customerPrice;
          const priceText =
            priceVal !== null && priceVal !== undefined
              ? `${escapeHtml(currency)} ${escapeHtml(priceVal)}`
              : options.lang === 'ta'
              ? 'விலை இல்லை'
              : 'Unavailable';
          const unitText = row.unitSymbol || (options.lang === 'ta' ? row.unitNameTa : row.unitNameEn) || '-';
          const catText = options.lang === 'ta'
            ? row.categoryNameTa || row.categoryNameEn
            : row.categoryNameEn || row.categoryNameTa;

          return `
            <tr>
              <td class="num">${idx + 1}</td>
              <td>${escapeHtml(catText)}</td>
              <td>
                <div class="ta-name">${escapeHtml(row.nameTa)}</div>
                ${row.nameEn ? `<div class="en-name">${escapeHtml(row.nameEn)}</div>` : ''}
                <div class="sku-sub">SKU: ${escapeHtml(row.sku)}</div>
              </td>
              <td>${escapeHtml(row.size || '-')}</td>
              <td>${escapeHtml(unitText)}</td>
              <td class="price">${priceText}</td>
            </tr>
          `;
        })
        .join('');

      const html = `<!doctype html>
<html lang="${options.lang}">
<head>
<meta charset="utf-8" />
<style>
  ${regularBase64 ? `@font-face { font-family: 'NotoSansTamil'; src: url(data:font/ttf;base64,${regularBase64}) format('truetype'); font-weight: 400; font-style: normal; }` : ''}
  ${boldBase64 ? `@font-face { font-family: 'NotoSansTamil'; src: url(data:font/ttf;base64,${boldBase64}) format('truetype'); font-weight: 700; font-style: normal; }` : ''}
  * { box-sizing: border-box; }
  body {
    font-family: 'NotoSansTamil', sans-serif;
    color: #0f172a;
    margin: 0;
    padding: 0;
    font-size: 10.5px;
    line-height: 1.45;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 2px solid #1e3a8a;
    padding-bottom: 10px;
    margin-bottom: 12px;
  }
  .brand-left { display: flex; align-items: center; gap: 10px; }
  .logo { width: 46px; height: 46px; object-fit: contain; border-radius: 6px; border: 1px solid #cbd5e1; }
  .shop-ta { font-size: 15px; font-weight: 700; color: #0f172a; }
  .shop-en { font-size: 11px; color: #475569; }
  .meta-right { text-align: right; font-size: 9.5px; color: #334155; }
  .doc-title {
    background: ${options.priceType === 'electrician' ? '#eff6ff' : '#ecfdf5'};
    border-left: 4px solid ${options.priceType === 'electrician' ? '#1d4ed8' : '#047857'};
    padding: 7px 10px;
    margin-bottom: 12px;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .doc-title h1 { margin: 0; font-size: 13px; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  th, td {
    border: 1px solid #cbd5e1;
    padding: 6px 7px;
    vertical-align: top;
    word-wrap: break-word;
    overflow-wrap: break-word;
  }
  th {
    background: #1e293b;
    color: #ffffff;
    font-weight: 700;
    text-align: left;
    font-size: 10px;
  }
  td.num { text-align: center; width: 32px; }
  td.price { text-align: right; font-weight: 700; white-space: nowrap; }
  .ta-name { font-weight: 700; font-size: 10.5px; }
  .en-name { font-size: 9.5px; color: #475569; }
  .sku-sub { font-size: 8.5px; color: #64748b; }
</style>
</head>
<body>
  <div class="header">
    <div class="brand-left">
      ${logoSrc ? `<img class="logo" src="${logoSrc}" alt="Logo" />` : ''}
      <div>
        <div class="shop-ta">${escapeHtml(shopNameTa)}</div>
        <div class="shop-en">${escapeHtml(shopNameEn)}</div>
        ${address ? `<div class="shop-en">${escapeHtml(address)}</div>` : ''}
        ${contact ? `<div class="shop-en">${escapeHtml(contact)}</div>` : ''}
      </div>
    </div>
    <div class="meta-right">
      <div><strong>${options.lang === 'ta' ? 'தேதி:' : 'Date:'}</strong> ${escapeHtml(generatedDate)}</div>
      ${options.categoryLabel ? `<div><strong>${options.lang === 'ta' ? 'வகை:' : 'Category:'}</strong> ${escapeHtml(options.categoryLabel)}</div>` : ''}
      <div><strong>${options.lang === 'ta' ? 'மொத்த உருப்படிகள்:' : 'Items:'}</strong> ${options.rows.length}</div>
    </div>
  </div>
  <div class="doc-title">
    <h1>${escapeHtml(options.lang === 'ta' ? titleTa : titleEn)}</h1>
    <span>${escapeHtml(options.lang === 'ta' ? titleEn : titleTa)}</span>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width: 34px; text-align: center;">#</th>
        <th style="width: 110px;">${options.lang === 'ta' ? 'வகை / Category' : 'Category'}</th>
        <th>${options.lang === 'ta' ? 'பொருள் பெயர் / Product' : 'Product Name'}</th>
        <th style="width: 75px;">${options.lang === 'ta' ? 'அளவு / Size' : 'Size'}</th>
        <th style="width: 65px;">${options.lang === 'ta' ? 'அலகு / Unit' : 'Unit'}</th>
        <th style="width: 90px; text-align: right;">${
          options.priceType === 'electrician'
            ? options.lang === 'ta'
              ? 'எலக்ட்ரீசியன் விலை'
              : 'Electrician Price'
            : options.lang === 'ta'
            ? 'வாடிக்கையாளர் விலை'
            : 'Customer Price'
        }</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || `<tr><td colspan="6" style="text-align:center; padding: 18px;">No records found</td></tr>`}
    </tbody>
  </table>
</body>
</html>`;

      const browser = await puppeteer.launch({
        executablePath: browserPath,
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
      });
      try {
        const page = await browser.newPage();
        await page.setContent(html, { waitUntil: 'load' });
        const pdfUint8 = await page.pdf({
          format: 'A4',
          printBackground: true,
          margin: { top: '14mm', right: '12mm', bottom: '18mm', left: '12mm' },
          displayHeaderFooter: true,
          headerTemplate: '<div></div>',
          footerTemplate: `<div style="font-size:9px; color:#64748b; width:100%; padding:0 12mm; display:flex; justify-content:space-between;">
            <span>${escapeHtml(shopNameEn)} - ${escapeHtml(titleEn)}</span>
            <span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
          </div>`,
        });
        return Buffer.from(pdfUint8);
      } finally {
        await browser.close();
      }
    } catch (err) {
      console.warn('[PDFService] Chromium PDF failed, falling back to PDFKit:', err);
    }
  }

  // Pure Node.js PDFKit fallback (always available in tests/headless containers without Chromium)
  return generatePdfKitFallback({
    priceType: options.priceType,
    rows: options.rows,
    shopNameTa,
    shopNameEn,
    contact,
    currency,
    generatedDate,
  });
}

function generatePdfKitFallback(params: {
  priceType: 'electrician' | 'customer';
  rows: PriceListRow[];
  shopNameTa: string;
  shopNameEn: string;
  contact: string;
  currency: string;
  generatedDate: string;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 36, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    if (fs.existsSync(FONT_REGULAR_PATH)) {
      doc.registerFont('NotoTamil', FONT_REGULAR_PATH);
    }
    if (fs.existsSync(FONT_BOLD_PATH)) {
      doc.registerFont('NotoTamilBold', FONT_BOLD_PATH);
    }

    const useFont = fs.existsSync(FONT_REGULAR_PATH) ? 'NotoTamil' : 'Helvetica';
    const useBold = fs.existsSync(FONT_BOLD_PATH) ? 'NotoTamilBold' : useFont;

    doc.font(useBold).fontSize(14).text(params.shopNameTa);
    doc.font(useFont).fontSize(10).text(`${params.shopNameEn}${params.contact ? ` | ${params.contact}` : ''}`);
    doc.moveDown(0.3);
    const listTitle =
      params.priceType === 'electrician'
        ? 'Electrician Price List (Internal) / எலக்ட்ரீசியன் விலை பட்டியல்'
        : 'Customer Price List (Internal) / வாடிக்கையாளர் விலை பட்டியல்';
    doc.font(useBold).fontSize(11).text(`${listTitle} — ${params.generatedDate}`);
    doc.moveDown(0.6);

    for (let i = 0; i < params.rows.length; i++) {
      const row = params.rows[i];
      if (doc.y > 740) {
        doc.addPage();
      }
      const priceVal =
        params.priceType === 'electrician' ? row.electricianPrice : row.customerPrice;
      const priceStr =
        priceVal !== null && priceVal !== undefined ? `${params.currency} ${priceVal}` : 'Unavailable';
      const unitStr = row.unitSymbol || row.unitNameEn || row.unitNameTa || '-';

      doc
        .font(useFont)
        .fontSize(9.5)
        .text(
          `${i + 1}. ${row.nameTa}${row.nameEn ? ` (${row.nameEn})` : ''} | ${row.size || '-'} ${unitStr} | SKU: ${row.sku} | ${priceStr}`
        );
    }

    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      doc
        .font(useFont)
        .fontSize(8)
        .text(`Page ${i + 1} of ${range.count}`, 36, 800, { align: 'right', width: 520 });
    }

    doc.end();
  });
}
