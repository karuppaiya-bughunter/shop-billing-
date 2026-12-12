import { NextFunction, Request, Response } from 'express';
import { verifyXlsxMagicBytes } from '../middleware/upload';
import { Category } from '../models/Category';
import {
  commitExcelImportService,
  exportExcelBufferService,
  generateImportTemplateBuffer,
  previewExcelImportService,
} from '../services/excelService';
import { generatePriceListPdfBuffer } from '../services/pdfService';
import { getIsolatedPriceListService } from '../services/productService';
import { BadRequestError } from '../utils/errors';

export async function downloadPriceListPdf(
  priceType: 'electrician' | 'customer',
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const lang = req.query.lang === 'en' ? 'en' : 'ta';
    const categoryId = req.query.categoryId ? String(req.query.categoryId) : undefined;
    const subcategoryId = req.query.subcategoryId ? String(req.query.subcategoryId) : undefined;
    const brandId = req.query.brandId ? String(req.query.brandId) : undefined;
    const q = req.query.q ? String(req.query.q) : undefined;

    let categoryLabel: string | undefined;
    if (categoryId) {
      const cat = await Category.findById(categoryId).lean();
      if (cat) categoryLabel = lang === 'ta' ? cat.nameTa : cat.nameEn || cat.nameTa;
    }

    const rows = await getIsolatedPriceListService(priceType, {
      q,
      categoryId,
      subcategoryId,
      brandId,
    });

    const pdfBuffer = await generatePriceListPdfBuffer({
      priceType,
      rows,
      lang,
      categoryLabel,
    });

    const filename = `${priceType}-price-list-${new Date().toISOString().slice(0, 10)}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
}

export async function downloadExcelTemplate(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const buffer = await generateImportTemplateBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="catalogue-import-template.xlsx"');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function previewExcelImport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.file) throw new BadRequestError('Please upload an .xlsx Excel file');
    if (!verifyXlsxMagicBytes(req.file.buffer)) {
      throw new BadRequestError('Uploaded file is not a valid .xlsx Excel workbook');
    }

    const preview = await previewExcelImportService(req.file.buffer);
    res.json({ success: true, preview });
  } catch (err) {
    next(err);
  }
}

export async function commitExcelImport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const {
      rows,
      createMissingMasterData = false,
      allowOverwriteExisting = false,
      allowPriceOverwrite = false,
      categoryMappings,
      subcategoryMappings,
      brandMappings,
      unitMappings,
    } = req.body;

    if (!Array.isArray(rows) || rows.length === 0) {
      throw new BadRequestError('No import rows provided');
    }

    const result = await commitExcelImportService(
      {
        rows,
        createMissingMasterData: Boolean(createMissingMasterData),
        allowOverwriteExisting: Boolean(allowOverwriteExisting),
        allowPriceOverwrite: Boolean(allowPriceOverwrite),
        categoryMappings,
        subcategoryMappings,
        brandMappings,
        unitMappings,
      },
      req.user!
    );

    res.json({ success: true, result });
  } catch (err) {
    next(err);
  }
}

export async function exportExcel(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const mode = String(req.params.mode || 'all_products') as
      | 'all_products'
      | 'electrician_prices'
      | 'customer_prices'
      | 'inventory';

    if (!['all_products', 'electrician_prices', 'customer_prices', 'inventory'].includes(mode)) {
      throw new BadRequestError('Invalid Excel export mode');
    }

    const buffer = await exportExcelBufferService(mode, req.user!);
    const filename = `${mode}-${new Date().toISOString().slice(0, 10)}.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}
