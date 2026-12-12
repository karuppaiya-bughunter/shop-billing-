import { Router } from 'express';
import {
  createBrand,
  createCategory,
  createSubcategory,
  createUnit,
  deleteBrand,
  deleteCategory,
  deleteSubcategory,
  deleteUnit,
  listBrands,
  listCategories,
  listSubcategories,
  listUnits,
  reorderCategories,
  reorderSubcategories,
  updateBrand,
  updateCategory,
  updateSubcategory,
  updateUnit,
  uploadCategoryImage,
} from '../controllers/masterDataController';
import { PERMISSIONS } from '../constants/permissions';
import { requireAuth } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { imageUpload } from '../middleware/upload';
import { validateBody } from '../middleware/validate';
import {
  brandSchema,
  brandUpdateSchema,
  categorySchema,
  categoryUpdateSchema,
  deleteWithReassignSchema,
  reorderSchema,
  subcategorySchema,
  subcategoryUpdateSchema,
  unitSchema,
  unitUpdateSchema,
} from '../validators/masterDataValidators';

const router = Router();

router.use(requireAuth);

// Categories
router.get('/categories', listCategories);
router.post(
  '/categories',
  requirePermission(PERMISSIONS.CATEGORY_MANAGE),
  validateBody(categorySchema),
  createCategory
);
router.post(
  '/categories/reorder',
  requirePermission(PERMISSIONS.CATEGORY_MANAGE),
  validateBody(reorderSchema),
  reorderCategories
);
router.patch(
  '/categories/:id',
  requirePermission(PERMISSIONS.CATEGORY_MANAGE),
  validateBody(categoryUpdateSchema),
  updateCategory
);
router.post(
  '/categories/:id/image',
  requirePermission(PERMISSIONS.CATEGORY_MANAGE),
  imageUpload.single('image'),
  uploadCategoryImage
);
router.delete(
  '/categories/:id',
  requirePermission(PERMISSIONS.CATEGORY_MANAGE),
  validateBody(deleteWithReassignSchema),
  deleteCategory
);

// Subcategories
router.get('/subcategories', listSubcategories);
router.post(
  '/subcategories',
  requirePermission(PERMISSIONS.CATEGORY_MANAGE),
  validateBody(subcategorySchema),
  createSubcategory
);
router.post(
  '/subcategories/reorder',
  requirePermission(PERMISSIONS.CATEGORY_MANAGE),
  validateBody(reorderSchema),
  reorderSubcategories
);
router.patch(
  '/subcategories/:id',
  requirePermission(PERMISSIONS.CATEGORY_MANAGE),
  validateBody(subcategoryUpdateSchema),
  updateSubcategory
);
router.delete(
  '/subcategories/:id',
  requirePermission(PERMISSIONS.CATEGORY_MANAGE),
  validateBody(deleteWithReassignSchema),
  deleteSubcategory
);

// Brands
router.get('/brands', listBrands);
router.post(
  '/brands',
  requirePermission(PERMISSIONS.BRAND_MANAGE),
  validateBody(brandSchema),
  createBrand
);
router.patch(
  '/brands/:id',
  requirePermission(PERMISSIONS.BRAND_MANAGE),
  validateBody(brandUpdateSchema),
  updateBrand
);
router.delete('/brands/:id', requirePermission(PERMISSIONS.BRAND_MANAGE), deleteBrand);

// Units
router.get('/units', listUnits);
router.post(
  '/units',
  requirePermission(PERMISSIONS.UNIT_MANAGE),
  validateBody(unitSchema),
  createUnit
);
router.patch(
  '/units/:id',
  requirePermission(PERMISSIONS.UNIT_MANAGE),
  validateBody(unitUpdateSchema),
  updateUnit
);
router.delete(
  '/units/:id',
  requirePermission(PERMISSIONS.UNIT_MANAGE),
  validateBody(deleteWithReassignSchema),
  deleteUnit
);

export default router;
