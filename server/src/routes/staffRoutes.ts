import { Router } from 'express';
import {
  createStaff,
  deleteStaff,
  listStaff,
  updateStaff,
} from '../controllers/staffController';
import { PERMISSIONS } from '../constants/permissions';
import { requireAuth } from '../middleware/auth';
import { requirePermission, requireRole } from '../middleware/rbac';
import { validateBody } from '../middleware/validate';
import { createStaffSchema, updateStaffSchema } from '../validators/staffValidators';

const router = Router();

router.use(requireAuth, requireRole('admin'), requirePermission(PERMISSIONS.STAFF_MANAGE));

router.get('/', listStaff);
router.post('/', validateBody(createStaffSchema), createStaff);
router.patch('/:id', validateBody(updateStaffSchema), updateStaff);
router.delete('/:id', deleteStaff);

export default router;
