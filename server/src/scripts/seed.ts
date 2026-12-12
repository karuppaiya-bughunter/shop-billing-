import bcrypt from 'bcrypt';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { env } from '../config/env';
import { ALL_PERMISSIONS, DEFAULT_STAFF_PERMISSIONS } from '../constants/permissions';
import { AdminUser } from '../models/AdminUser';
import { Role } from '../models/Role';
import { ShopSetting } from '../models/ShopSetting';

/**
 * Safe idempotent initial setup script.
 * Creates initial Roles, default ShopSetting, and initial Admin/Staff accounts ONLY if missing.
 * Never deletes or overwrites existing records.
 */
export async function ensureInitialSetup(): Promise<void> {
  // 1. Ensure system roles exist
  let adminRole = await Role.findOne({ name: 'admin' });
  if (!adminRole) {
    adminRole = await Role.create({
      name: 'admin',
      displayNameTa: 'நிர்வாகி',
      displayNameEn: 'Administrator',
      permissions: ALL_PERMISSIONS,
      description: 'Full access to catalogue, pricing, inventory, staff, and shop settings',
      isSystem: true,
    });
    console.log('[Seed] Created role: admin');
  }

  let staffRole = await Role.findOne({ name: 'staff' });
  if (!staffRole) {
    staffRole = await Role.create({
      name: 'staff',
      displayNameTa: 'பணியாளர்',
      displayNameEn: 'Shop Staff',
      permissions: DEFAULT_STAFF_PERMISSIONS,
      description: 'Internal shop staff access according to configured permissions',
      isSystem: true,
    });
    console.log('[Seed] Created role: staff');
  }

  // 2. Ensure default shop settings exist
  const existingSettings = await ShopSetting.findOne({ key: 'default' });
  if (!existingSettings) {
    await ShopSetting.create({
      key: 'default',
      shopNameTa: 'மின்சாரம் & குழாய் பொருட்கள் கடை',
      shopNameEn: 'Electrical & Plumbing Shop',
      currencySymbol: '₹',
      defaultLanguage: 'ta',
      theme: 'light',
      lowStockThreshold: 5,
      allowNegativeStock: false,
      pdfHeaderTa: 'உள் கடை விலை பட்டியல்',
      pdfHeaderEn: 'Internal Shop Price List',
    });
    console.log('[Seed] Created default ShopSetting');
  }

  // 3. Ensure at least one Admin user exists (never overwrites existing admin)
  const existingAdmin = await AdminUser.findOne({ role: 'admin' });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(env.SEED_ADMIN_PASSWORD, 12);
    await AdminUser.create({
      name: env.SEED_ADMIN_NAME,
      email: env.SEED_ADMIN_EMAIL.toLowerCase(),
      passwordHash,
      role: 'admin',
      roleRef: adminRole._id,
      permissions: ALL_PERMISSIONS,
      preferredLanguage: 'ta',
      isActive: true,
    });
    console.log(`[Seed] Created initial Admin account: ${env.SEED_ADMIN_EMAIL}`);
  } else {
    console.log(`[Seed] Admin account already exists (${existingAdmin.email}) - preserved.`);
  }

  // 4. Create initial Staff account only if no staff exists and SEED_STAFF_EMAIL is set
  const existingStaff = await AdminUser.findOne({ role: 'staff' });
  if (!existingStaff && env.SEED_STAFF_EMAIL && env.SEED_STAFF_PASSWORD) {
    const staffHash = await bcrypt.hash(env.SEED_STAFF_PASSWORD, 12);
    await AdminUser.create({
      name: env.SEED_STAFF_NAME,
      email: env.SEED_STAFF_EMAIL.toLowerCase(),
      passwordHash: staffHash,
      role: 'staff',
      roleRef: staffRole._id,
      permissions: DEFAULT_STAFF_PERMISSIONS,
      preferredLanguage: 'ta',
      isActive: true,
    });
    console.log(`[Seed] Created initial Staff account: ${env.SEED_STAFF_EMAIL}`);
  } else if (existingStaff) {
    console.log(`[Seed] Staff account already exists (${existingStaff.email}) - preserved.`);
  }
}

if (require.main === module) {
  (async () => {
    try {
      await connectDatabase();
      await ensureInitialSetup();
      await disconnectDatabase();
      process.exit(0);
    } catch (err) {
      console.error('[Seed] Failed:', err);
      await disconnectDatabase();
      process.exit(1);
    }
  })();
}
