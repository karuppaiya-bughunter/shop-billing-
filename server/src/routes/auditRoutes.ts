import { Router } from 'express';
import {
  getDashboardStats,
  getInventoryOverview,
  getInventoryTransactions,
  getPriceHistory,
} from '../controllers/auditController';
import { PERMISSIONS } from '../constants/permissions';
import { requireAuth } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';

const router = Router();

router.use(requireAuth);

router.get('/dashboard', requirePermission(PERMISSIONS.CATALOGUE_VIEW), getDashboardStats);
router.get('/price-history', requirePermission(PERMISSIONS.PRICE_HISTORY_VIEW), getPriceHistory);
router.get('/inventory', requirePermission(PERMISSIONS.CATALOGUE_VIEW), getInventoryOverview);
router.get(
  '/inventory/transactions',
  requirePermission(PERMISSIONS.CATALOGUE_VIEW),
  getInventoryTransactions
);

export default router;
