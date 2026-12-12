import { Router } from 'express';
import {
  getShopSettings,
  updateShopSettings,
  uploadShopLogo,
} from '../controllers/settingsController';
import { PERMISSIONS } from '../constants/permissions';
import { requireAuth } from '../middleware/auth';
import { requirePermission, requireRole } from '../middleware/rbac';
import { imageUpload } from '../middleware/upload';
import { validateBody } from '../middleware/validate';
import { updateShopSettingsSchema } from '../validators/settingsValidators';

const router = Router();

router.use(requireAuth);

router.get('/', getShopSettings);
router.patch(
  '/',
  requireRole('admin'),
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  validateBody(updateShopSettingsSchema),
  updateShopSettings
);
router.post(
  '/logo',
  requireRole('admin'),
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  imageUpload.single('logo'),
  uploadShopLogo
);

export default router;
