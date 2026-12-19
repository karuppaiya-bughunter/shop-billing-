import { NextFunction, Request, Response, Router } from 'express';
import {
  commitExcelImport,
  commitPriceListImport,
  downloadExcelTemplate,
  downloadPriceListPdf,
  exportExcel,
  previewExcelImport,
  previewPriceListImport,
} from '../controllers/exportController';
import { PERMISSIONS } from '../constants/permissions';
import { requireAuth } from '../middleware/auth';
import { hasPermission, requireAnyPermission, requirePermission } from '../middleware/rbac';
import { excelUpload, priceListUpload } from '../middleware/upload';
import { ForbiddenError } from '../utils/errors';

const router = Router();

router.use(requireAuth);

router.get(
  '/pdf/electrician',
  requirePermission(PERMISSIONS.PDF_DOWNLOAD_ELECTRICIAN, PERMISSIONS.PRICE_VIEW_ELECTRICIAN),
  (req, res, next) => downloadPriceListPdf('electrician', req, res, next)
);

router.get(
  '/pdf/customer',
  requirePermission(PERMISSIONS.PDF_DOWNLOAD_CUSTOMER, PERMISSIONS.PRICE_VIEW_CUSTOMER),
  (req, res, next) => downloadPriceListPdf('customer', req, res, next)
);

router.get(
  '/excel/template',
  requireAnyPermission(PERMISSIONS.EXCEL_IMPORT, PERMISSIONS.EXCEL_EXPORT),
  downloadExcelTemplate
);

router.post(
  '/excel/import/preview',
  requirePermission(PERMISSIONS.EXCEL_IMPORT),
  excelUpload.single('file'),
  previewExcelImport
);

router.post(
  '/excel/import/commit',
  requirePermission(PERMISSIONS.EXCEL_IMPORT),
  commitExcelImport
);

router.post(
  '/price-list/import/preview',
  requireAnyPermission(
    PERMISSIONS.EXCEL_IMPORT,
    PERMISSIONS.PRICE_EDIT_ELECTRICIAN,
    PERMISSIONS.PRICE_EDIT_CUSTOMER
  ),
  priceListUpload.single('file'),
  previewPriceListImport
);

router.post(
  '/price-list/import/commit',
  requireAnyPermission(
    PERMISSIONS.EXCEL_IMPORT,
    PERMISSIONS.PRICE_EDIT_ELECTRICIAN,
    PERMISSIONS.PRICE_EDIT_CUSTOMER
  ),
  commitPriceListImport
);

router.get(
  '/excel/export/:mode',
  requirePermission(PERMISSIONS.EXCEL_EXPORT),
  (req: Request, res: Response, next: NextFunction) => {
    const mode = String(req.params.mode);
    if (
      mode === 'electrician_prices' &&
      !hasPermission(req.user, PERMISSIONS.PRICE_VIEW_ELECTRICIAN)
    ) {
      return next(new ForbiddenError('Insufficient permissions to export electrician prices'));
    }
    if (
      mode === 'customer_prices' &&
      !hasPermission(req.user, PERMISSIONS.PRICE_VIEW_CUSTOMER)
    ) {
      return next(new ForbiddenError('Insufficient permissions to export customer prices'));
    }
    return exportExcel(req, res, next);
  }
);

export default router;
