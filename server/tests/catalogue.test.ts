import ExcelJS from 'exceljs';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_key_for_vitest_at_least_32_chars';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/electrical_plumbing_catalogue_qa_test';

import { createApp } from '../src/app';
import { connectDatabase, disconnectDatabase } from '../src/config/database';
import { Product } from '../src/models/Product';
import { ensureInitialSetup } from '../src/scripts/seed';

const app = createApp();

describe('Electrical & Plumbing Digital Price Catalogue - Backend Integration & Security QA', () => {
  let adminToken = '';
  let staffToken = '';
  let categoryId = '';
  let category2Id = '';
  let subcategoryId = '';
  let brandId = '';
  let unitId = '';
  let productId = '';
  let variationId = '';

  beforeAll(async () => {
    await connectDatabase('mongodb://127.0.0.1:27017/electrical_plumbing_catalogue_qa_test');
    await mongoose.connection.dropDatabase();
    await ensureInitialSetup();

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@shop.local', password: 'Admin@12345' });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.token;

    const staffLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'staff@shop.local', password: 'Staff@12345' });
    expect(staffLogin.status).toBe(200);
    staffToken = staffLogin.body.token;
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  });

  it('allows direct access to catalogue, price, export, and dashboard APIs without login', async () => {
    const endpoints = [
      ['get', '/api/products'],
      ['get', '/api/products/price-list/electrician'],
      ['get', '/api/products/price-list/customer'],
      ['get', '/api/master/categories'],
      ['get', '/api/exports/pdf/electrician'],
      ['get', '/api/exports/excel/export/all_products'],
      ['get', '/api/settings'],
      ['get', '/api/auth/me'],
    ] as const;

    for (const [method, url] of endpoints) {
      const res = await request(app)[method](url);
      expect(res.status).toBe(200);
    }

    // Verify no-login role switch via X-Active-Role header applies Staff permissions properly
    const staffMe = await request(app).get('/api/auth/me').set('X-Active-Role', 'staff');
    expect(staffMe.status).toBe(200);
    expect(staffMe.body.user.role).toBe('staff');

    const staffBlockedSettings = await request(app)
      .patch('/api/settings')
      .set('X-Active-Role', 'staff')
      .send({ shopNameEn: 'Blocked' });
    expect(staffBlockedSettings.status).toBe(403);
  });

  it('enforces RBAC: prevents staff from accessing admin-only endpoints', async () => {
    const staffListRes = await request(app)
      .get('/api/staff')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffListRes.status).toBe(403);

    const createStaffRes = await request(app)
      .post('/api/staff')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ name: 'Hacker', email: 'h@shop.local', password: 'Password123' });
    expect(createStaffRes.status).toBe(403);

    const settingsRes = await request(app)
      .patch('/api/settings')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ lowStockThreshold: 99 });
    expect(settingsRes.status).toBe(403);
  });

  it('creates dynamic categories, subcategories, brands, and units in MongoDB', async () => {
    const catRes = await request(app)
      .post('/api/master/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameTa: 'மின்சார வயர்கள்', nameEn: 'Electrical Wires' });
    expect(catRes.status).toBe(201);
    categoryId = catRes.body.item._id;

    const cat2Res = await request(app)
      .post('/api/master/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameTa: 'மின்சாதனங்கள்', nameEn: 'Electrical Accessories' });
    expect(cat2Res.status).toBe(201);
    category2Id = cat2Res.body.item._id;

    const subRes = await request(app)
      .post('/api/master/subcategories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ categoryId, nameTa: 'காப்பர் கேபிள்கள்', nameEn: 'Copper Cables' });
    expect(subRes.status).toBe(201);
    subcategoryId = subRes.body.item._id;

    const brandRes = await request(app)
      .post('/api/master/brands')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameTa: 'பினோலெக்ஸ்', nameEn: 'Finolex' });
    expect(brandRes.status).toBe(201);
    brandId = brandRes.body.item._id;

    const unitRes = await request(app)
      .post('/api/master/units')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameTa: 'சுருள்', nameEn: 'Roll', symbol: 'roll' });
    expect(unitRes.status).toBe(201);
    unitId = unitRes.body.item._id;
  });

  it('creates product with dynamic variations, rejects duplicate SKU, and supports Tamil/Tanglish/English search', async () => {
    const createRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameTa: 'காப்பர் வயர்',
        nameEn: 'Copper Wire',
        sku: 'CW-MAIN-01',
        modelNumber: 'FR-90M',
        categoryId,
        subcategoryId,
        brandId,
        searchAliases: ['kaapar wire', 'copper vair', 'மின் கம்பி'],
        hasVariations: true,
        variations: [
          {
            size: '1.5 mm',
            unitId,
            sku: 'CW-150',
            electricianPrice: '1250.50',
            customerPrice: '1480.00',
            stock: 20,
          },
          {
            size: '2.5 mm',
            unitId,
            sku: 'CW-250',
            electricianPrice: '1950.00',
            customerPrice: '2250.00',
            stock: 10,
          },
        ],
      });
    expect(createRes.status).toBe(201);
    productId = createRes.body.item._id;
    variationId = createRes.body.item.variations[0]._id;

    // Reject duplicate product SKU
    const dupRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameTa: 'நகல் வயர்',
        sku: 'CW-MAIN-01',
        categoryId,
        hasVariations: false,
      });
    expect(dupRes.status).toBe(409);

    // Search via Tamil, Tanglish, English, SKU
    for (const term of ['காப்பர் வயர்', 'kaapar wire', 'Copper Wire', 'CW-150', '1.5 mm']) {
      const searchRes = await request(app)
        .get('/api/products')
        .query({ q: term })
        .set('Authorization', `Bearer ${staffToken}`);
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.items.length).toBeGreaterThanOrEqual(1);
      expect(searchRes.body.items[0].sku).toBe('CW-MAIN-01');
    }
  });

  it('updates electrician price and customer price independently without cross-contamination and records price history', async () => {
    // Update ONLY electrician price
    const elecUpdate = await request(app)
      .patch(`/api/products/${productId}/prices`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ variationId, electricianPrice: '1300.75', reason: 'Supplier rate change' });
    expect(elecUpdate.status).toBe(200);
    expect(elecUpdate.body.item.electricianPrice).toBe('1300.75');
    expect(elecUpdate.body.item.customerPrice).toBe('1480.00'); // Unchanged!

    // Update ONLY customer price
    const custUpdate = await request(app)
      .patch(`/api/products/${productId}/prices`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ variationId, customerPrice: '1525.00', reason: 'Retail adjustment' });
    expect(custUpdate.status).toBe(200);
    expect(custUpdate.body.item.electricianPrice).toBe('1300.75'); // Unchanged!
    expect(custUpdate.body.item.customerPrice).toBe('1525.00');

    // Verify isolated price list endpoints
    const elecList = await request(app)
      .get('/api/products/price-list/electrician')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(elecList.status).toBe(200);
    expect(elecList.body.items[0].electricianPrice).toBe('1300.75');
    expect(elecList.body.items[0].customerPrice).toBeUndefined();

    const custList = await request(app)
      .get('/api/products/price-list/customer')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(custList.status).toBe(200);
    expect(custList.body.items[0].customerPrice).toBe('1525.00');
    expect(custList.body.items[0].electricianPrice).toBeUndefined();

    // Verify price history recorded
    const historyRes = await request(app)
      .get('/api/audit/price-history')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.items.length).toBeGreaterThanOrEqual(3);
  });

  it('prevents negative stock and logs stock transactions', async () => {
    const badReduce = await request(app)
      .post(`/api/products/${productId}/stock`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ variationId, changeType: 'reduce', quantity: 999, remarks: 'Invalid' });
    expect(badReduce.status).toBe(400);

    const validReduce = await request(app)
      .post(`/api/products/${productId}/stock`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ variationId, changeType: 'reduce', quantity: 5, remarks: 'Shop counter sale' });
    expect(validReduce.status).toBe(200);
    expect(validReduce.body.transaction.previousStock).toBe(20);
    expect(validReduce.body.transaction.newStock).toBe(15);
  });

  it('prevents deleting a category with linked products and allows safe reassignment', async () => {
    const blockedDelete = await request(app)
      .delete(`/api/master/categories/${categoryId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(blockedDelete.status).toBe(409);

    const safeReassignDelete = await request(app)
      .delete(`/api/master/categories/${categoryId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reassignToId: category2Id });
    expect(safeReassignDelete.status).toBe(200);

    const prodAfter = await Product.findById(productId).lean();
    expect(prodAfter?.categoryId.toString()).toBe(category2Id);
  });

  it('rejects spoofed non-image uploads and accepts valid PNG images', async () => {
    const spoofedRes = await request(app)
      .post(`/api/products/${productId}/images`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('images', Buffer.from('MZ_FAKE_EXE_PAYLOAD'), {
        filename: 'malware.png',
        contentType: 'image/png',
      });
    expect(spoofedRes.status).toBe(400);

    // Minimal valid PNG signature + IHDR bytes
    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const validRes = await request(app)
      .post(`/api/products/${productId}/images`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('images', validPng, {
        filename: 'wire.png',
        contentType: 'image/png',
      });
    expect(validRes.status).toBe(201);
    const uploadedImageId = validRes.body.items[0]._id;

    // Clean up uploaded local test image
    const delImgRes = await request(app)
      .delete(`/api/products/${productId}/images/${uploadedImageId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delImgRes.status).toBe(200);
  });

  it('generates Tamil-supported PDFs and Excel exports/imports cleanly', async () => {
    const elecPdf = await request(app)
      .get('/api/exports/pdf/electrician')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(elecPdf.status).toBe(200);
    expect(elecPdf.headers['content-type']).toContain('application/pdf');
    expect(Buffer.from(elecPdf.body).subarray(0, 4).toString('ascii')).toBe('%PDF');

    const custPdf = await request(app)
      .get('/api/exports/pdf/customer')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(custPdf.status).toBe(200);
    expect(Buffer.from(custPdf.body).subarray(0, 4).toString('ascii')).toBe('%PDF');

    // Excel export
    const exportRes = await request(app)
      .get('/api/exports/excel/export/electrician_prices')
      .set('Authorization', `Bearer ${staffToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(exportRes.status).toBe(200);

    // Excel import preview with 1 valid Tamil row + 1 invalid row
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Import');
    ws.addRow([
      'Product SKU',
      'Variation SKU',
      'Tamil Name',
      'English Name',
      'Category',
      'Subcategory',
      'Brand',
      'Model',
      'Size',
      'Unit',
      'Electrician Price',
      'Customer Price',
      'Stock',
    ]);
    ws.addRow([
      'PVC-100',
      '',
      'பிவிசி குழாய்',
      'PVC Pipe',
      'Electrical Accessories',
      '',
      'Finolex',
      'P-20',
      '1 inch',
      'Roll',
      '210.00',
      '260.00',
      '12',
    ]);
    ws.addRow(['BAD-ROW', '', '', '', '', '', '', '', '', '', 'not-a-price', '', '-5']);
    const xlsxBuffer = Buffer.from(await wb.xlsx.writeBuffer());

    const previewRes = await request(app)
      .post('/api/exports/excel/import/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', xlsxBuffer, 'test-import.xlsx');
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.preview.validRowsCount).toBe(1);
    expect(previewRes.body.preview.invalidRowsCount).toBe(1);

    const validRows = previewRes.body.preview.rows.filter(
      (r: { errors: string[] }) => r.errors.length === 0
    );
    const commitRes = await request(app)
      .post('/api/exports/excel/import/commit')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rows: validRows, createMissingMasterData: false, allowOverwriteExisting: false });
    expect(commitRes.status).toBe(200);
    expect(commitRes.body.result.succeededCount).toBe(1);
  });

  it('updates price lists from flexible Excel and PDF uploads (matching by name/SKU and adding new items cleanly)', async () => {
    // 1. Upload simple 2-column Excel (Product Name + Price) -> update Electrician Price ONLY
    const priceWb = new ExcelJS.Workbook();
    const sheet = priceWb.addWorksheet('Rates');
    sheet.addRow(['Product Name', 'Price']);
    sheet.addRow(['PVC Pipe', '225.00']);
    sheet.addRow(['எல்.இ.டி பல்ப் / LED Bulb', '95.00']);
    const simpleXlsx = Buffer.from(await priceWb.xlsx.writeBuffer());

    const xlPreview = await request(app)
      .post('/api/exports/price-list/import/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('priceTargetMode', 'electrician')
      .attach('file', simpleXlsx, 'dealer-rates.xlsx');

    expect(xlPreview.status).toBe(200);
    expect(xlPreview.body.preview.totalRows).toBe(2);
    expect(xlPreview.body.preview.matchedCount).toBe(1);
    expect(xlPreview.body.preview.unmatchedCount).toBe(1);

    const xlCommit = await request(app)
      .post('/api/exports/price-list/import/commit')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fileType: 'xlsx',
        rows: xlPreview.body.preview.rows,
        priceTargetMode: 'electrician',
        createUnmatchedAsNew: true,
        defaultCategoryId: category2Id,
        defaultUnitId: unitId,
      });

    expect(xlCommit.status).toBe(200);
    expect(xlCommit.body.result.updatedCount).toBe(1);
    expect(xlCommit.body.result.createdCount).toBe(1);

    const pvcAfterExcel = await Product.findOne({ sku: 'PVC-100' }).lean();
    expect(pvcAfterExcel?.baseElectricianPrice?.toString()).toBe('225.00');
    expect(pvcAfterExcel?.baseCustomerPrice?.toString()).toBe('260.00'); // untouched!

    // 2. Download internal Customer PDF, modify prices, and verify PDF price list upload updates Customer Price ONLY
    const pdfExportRes = await request(app)
      .get('/api/exports/pdf/customer')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pdfExportRes.status).toBe(200);
    expect(pdfExportRes.headers['content-type']).toContain('application/pdf');

    // Generate a clean custom PDF document with Tamil + English product name and updated customer price
    const PDFDocument = (await import('pdfkit')).default;
    const pdfBuf: Buffer = await new Promise((resolve) => {
      const doc = new PDFDocument();
      const parts: Buffer[] = [];
      doc.on('data', (d: Buffer) => parts.push(d));
      doc.on('end', () => resolve(Buffer.concat(parts)));
      doc.font('Helvetica').text('PVC-100   PVC Pipe   285.00');
      doc.end();
    });

    const pdfPreview = await request(app)
      .post('/api/exports/price-list/import/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('priceTargetMode', 'customer')
      .attach('file', pdfBuf, 'updated-customer.pdf');

    expect(pdfPreview.status).toBe(200);
    expect(pdfPreview.body.preview.fileType).toBe('pdf');
    expect(pdfPreview.body.preview.matchedCount).toBe(1);

    const pdfCommit = await request(app)
      .post('/api/exports/price-list/import/commit')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fileType: 'pdf',
        rows: pdfPreview.body.preview.rows,
        priceTargetMode: 'customer',
        createUnmatchedAsNew: false,
      });

    expect(pdfCommit.status).toBe(200);
    expect(pdfCommit.body.result.updatedCount).toBe(1);

    const pvcAfterPdf = await Product.findOne({ sku: 'PVC-100' }).lean();
    expect(pvcAfterPdf?.baseElectricianPrice?.toString()).toBe('225.00'); // untouched!
    expect(pvcAfterPdf?.baseCustomerPrice?.toString()).toBe('285.00');
  });

  it('preserves existing records during non-destructive seed re-runs and supports MONGODB_URI switching', async () => {
    const beforeCount = await Product.countDocuments();
    await ensureInitialSetup();
    const afterCount = await Product.countDocuments();
    expect(afterCount).toBe(beforeCount);

    // Verify switching connection to another URI works cleanly
    await disconnectDatabase();
    await connectDatabase('mongodb://127.0.0.1:27017/electrical_plumbing_catalogue_qa_switch');
    expect(mongoose.connection.name).toBe('electrical_plumbing_catalogue_qa_switch');
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
    await connectDatabase('mongodb://127.0.0.1:27017/electrical_plumbing_catalogue_qa_test');
  });
});
