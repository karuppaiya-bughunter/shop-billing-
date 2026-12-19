import { Router } from 'express';
import {
  adjustStock,
  createProduct,
  deleteProduct,
  deleteProductImage,
  deleteProductVariation,
  getCustomerPriceList,
  getElectricianPriceList,
  getProductById,
  getSearchSuggestions,
  listProducts,
  reorderProductImages,
  replaceProductImage,
  setPrimaryProductImage,
  updatePrices,
  updateProduct,
  uploadProductImages,
} from '../controllers/productController';
import { PERMISSIONS } from '../constants/permissions';
import { requireAuth } from '../middleware/auth';
import { requireAnyPermission, requirePermission } from '../middleware/rbac';
import { imageUpload } from '../middleware/upload';
import { validateBody } from '../middleware/validate';
import {
  adjustStockSchema,
  createProductSchema,
  reorderImagesSchema,
  updatePricesSchema,
  updateProductSchema,
} from '../validators/productValidators';

const router = Router();

router.use(requireAuth);

router.get('/', requirePermission(PERMISSIONS.CATALOGUE_VIEW), listProducts);
router.get('/suggestions', requirePermission(PERMISSIONS.CATALOGUE_VIEW), getSearchSuggestions);
router.get(
  '/price-list/electrician',
  requirePermission(PERMISSIONS.PRICE_VIEW_ELECTRICIAN),
  getElectricianPriceList
);
router.get(
  '/price-list/customer',
  requirePermission(PERMISSIONS.PRICE_VIEW_CUSTOMER),
  getCustomerPriceList
);
router.get('/:id', requirePermission(PERMISSIONS.CATALOGUE_VIEW), getProductById);

router.post(
  '/',
  requirePermission(PERMISSIONS.PRODUCT_CREATE),
  validateBody(createProductSchema),
  createProduct
);
router.patch(
  '/:id',
  requirePermission(PERMISSIONS.PRODUCT_EDIT),
  validateBody(updateProductSchema),
  updateProduct
);
router.delete('/:id', requirePermission(PERMISSIONS.PRODUCT_DELETE), deleteProduct);
router.delete(
  '/:id/variations/:variationId',
  requirePermission(PERMISSIONS.PRODUCT_DELETE),
  deleteProductVariation
);

router.patch(
  '/:id/prices',
  requireAnyPermission(PERMISSIONS.PRICE_EDIT_ELECTRICIAN, PERMISSIONS.PRICE_EDIT_CUSTOMER),
  validateBody(updatePricesSchema),
  updatePrices
);

router.post(
  '/:id/stock',
  requirePermission(PERMISSIONS.STOCK_ADJUST),
  validateBody(adjustStockSchema),
  adjustStock
);

router.post(
  '/:id/images',
  requireAnyPermission(PERMISSIONS.PRODUCT_CREATE, PERMISSIONS.PRODUCT_EDIT),
  imageUpload.array('images', 10),
  uploadProductImages
);
router.put(
  '/:id/images/:imageId',
  requirePermission(PERMISSIONS.PRODUCT_EDIT),
  imageUpload.single('image'),
  replaceProductImage
);
router.patch(
  '/:id/images/:imageId/primary',
  requirePermission(PERMISSIONS.PRODUCT_EDIT),
  setPrimaryProductImage
);
router.post(
  '/:id/images/reorder',
  requirePermission(PERMISSIONS.PRODUCT_EDIT),
  validateBody(reorderImagesSchema),
  reorderProductImages
);
router.delete(
  '/:id/images/:imageId',
  requirePermission(PERMISSIONS.PRODUCT_EDIT),
  deleteProductImage
);

export default router;
