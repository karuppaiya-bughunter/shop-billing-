import { NextFunction, Request, Response } from 'express';
import {
  verifyCsvTextBuffer,
  verifyPdfMagicBytes,
  verifyXlsxMagicBytes,
} from '../middleware/upload';
import { Category } from '../models/Category';
import {
  commitExcelImportService,
  exportExcelBufferService,
  generateImportTemplateBuffer,
  previewExcelImportService,
} from '../services/excelService';
import { generatePriceListPdfBuffer } from '../services/pdfService';
import {
  commitPriceListImportService,
  previewPriceListImportService,
  PriceListFileType,
  PriceTargetMode,
} from '../services/priceListImportService';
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

export async function previewPriceListImport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.file) {
      throw new BadRequestError('Please upload an .xlsx, .csv, or .pdf price list file');
    }
    const lower = req.file.originalname.toLowerCase();
    let fileType: PriceListFileType;

    if (lower.endsWith('.pdf')) {
      if (!verifyPdfMagicBytes(req.file.buffer)) {
        throw new BadRequestError('Uploaded file is not a valid PDF document');
      }
      fileType = 'pdf';
    } else if (lower.endsWith('.csv')) {
      if (!verifyCsvTextBuffer(req.file.buffer)) {
        throw new BadRequestError('Uploaded file is not a valid CSV text file');
      }
      fileType = 'csv';
    } else if (lower.endsWith('.xlsx')) {
      if (!verifyXlsxMagicBytes(req.file.buffer)) {
        throw new BadRequestError('Uploaded file is not a valid .xlsx Excel workbook');
      }
      fileType = 'xlsx';
    } else {
      throw new BadRequestError('Only .xlsx, .csv, or .pdf files are supported');
    }

    const rawMode = String(req.body?.priceTargetMode || 'auto');
    const priceTargetMode: PriceTargetMode = ['auto', 'electrician', 'customer', 'both'].includes(
      rawMode
    )
      ? (rawMode as PriceTargetMode)
      : 'auto';

    const preview = await previewPriceListImportService(req.file.buffer, fileType, priceTargetMode);
    res.json({ success: true, preview });
  } catch (err) {
    next(err);
  }
}

export async function commitPriceListImport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const {
      fileType,
      rows,
      priceTargetMode = 'auto',
      createUnmatchedAsNew = false,
      defaultCategoryId,
      defaultUnitId,
    } = req.body;

    if (!['xlsx', 'csv', 'pdf'].includes(fileType)) {
      throw new BadRequestError('Invalid price list fileType');
    }
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new BadRequestError('No rows provided to update');
    }
    const mode: PriceTargetMode = ['auto', 'electrician', 'customer', 'both'].includes(
      String(priceTargetMode)
    )
      ? (String(priceTargetMode) as PriceTargetMode)
      : 'auto';

    const result = await commitPriceListImportService(
      {
        fileType,
        rows,
        priceTargetMode: mode,
        createUnmatchedAsNew: Boolean(createUnmatchedAsNew),
        defaultCategoryId: defaultCategoryId ? String(defaultCategoryId) : undefined,
        defaultUnitId: defaultUnitId ? String(defaultUnitId) : undefined,
      },
      req.user!
    );

    res.json({ success: true, result });
  } catch (err) {
    next(err);
  }
}
