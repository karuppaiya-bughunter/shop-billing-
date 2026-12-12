import { expect, test } from '@playwright/test';

test.describe('Internal Digital Price Catalogue E2E', () => {
  test('full shop workflow: auth guard, login, Tamil keyboard, dynamic category/unit, product variations, independent pricing, Tamil/Tanglish search, and mobile layout', async ({
    page,
  }) => {
    // 1. Unauthenticated redirect to /login
    await page.goto('/catalogue');
    await expect(page).toHaveURL(/\/login/);

    // 2. Login as seeded admin
    await page.getByPlaceholder('staff@shop.local').fill('admin@shop.local');
    await page.getByPlaceholder('••••••••').fill('Admin@12345');
    await page.getByRole('button', { name: /உள்நுழைக|Sign In/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // 3. Switch to English UI & verify dashboard
    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await expect(page.getByText('Total Products')).toBeVisible();

    // 4. Open & close Tamil Virtual Keyboard
    await page.getByRole('button', { name: /Show Tamil Keyboard/i }).click();
    await expect(page.getByTestId('tamil-virtual-keyboard')).toBeVisible();
    await page
      .getByTestId('tamil-virtual-keyboard')
      .getByRole('button', { name: /Hide Keyboard/i })
      .click();

    // 5. Create dynamic Category
    await page.goto('/categories');
    const uniqueSuffix = Date.now().toString().slice(-5);
    const catName = `மின்சார வயர் ${uniqueSuffix}`;
    await page.getByPlaceholder('எ.கா. மின்சார பொருட்கள்').fill(catName);
    await page.getByPlaceholder('e.g. Electrical').fill(`Electrical ${uniqueSuffix}`);
    await page.getByRole('button', { name: 'Add' }).click();
    await expect(page.getByText(catName).first()).toBeVisible();

    // 6. Create dynamic Unit
    await page.goto('/units');
    const unitTa = `சுருள் ${uniqueSuffix}`;
    const unitEn = `Roll ${uniqueSuffix}`;
    await page.getByPlaceholder('எ.கா. மீட்டர்').fill(unitTa);
    await page.getByPlaceholder('e.g. Meter').fill(unitEn);
    await page.getByPlaceholder('e.g. m / pcs').fill(`rl${uniqueSuffix}`);
    await page.getByRole('button', { name: 'Add' }).click();
    await expect(page.getByText(unitTa).first()).toBeVisible();

    // 7. Create Product with dynamic Category, Unit, Search Alias, and Variation
    await page.goto('/products/new');
    await page.getByPlaceholder('எ.கா. காப்பர் வயர்').fill('காப்பர் வயர்');
    await page.getByPlaceholder('e.g. Copper Wire').fill('Copper Wire');
    await page.getByPlaceholder('e.g. CW-001').fill(`CW-${uniqueSuffix}`);
    await page.locator('select[name="categoryId"]').selectOption({ label: `Electrical ${uniqueSuffix}` });

    await page.getByPlaceholder('e.g. kaapar wire, copper vair, கம்பி').fill('kaapar wire');
    await page.getByRole('button', { name: 'Add', exact: true }).click();

    await page.getByLabel(/Product has multiple variations/i).check();
    await page.getByRole('button', { name: /Add Variation/i }).click();
    await page.getByPlaceholder('e.g. 1.5 mm').fill('1.5 mm');
    await page.locator('select[name="variations.0.unitId"]').selectOption({ label: unitEn });
    await page.getByPlaceholder('SKU-VAR').fill(`CW-${uniqueSuffix}-15`);
    await page.locator('input[name="variations.0.electricianPrice"]').fill('1200');
    await page.locator('input[name="variations.0.customerPrice"]').fill('1450');
    await page.locator('input[name="variations.0.stock"]').fill('25');

    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page).toHaveURL(/\/products\/[a-f0-9]+$/);
    await expect(page.getByText('₹1200.00')).toBeVisible();
    await expect(page.getByText('₹1450.00')).toBeVisible();

    // 8. Search via Tanglish in Catalogue
    await page.goto('/catalogue');
    await page.getByPlaceholder(/Search in Tamil, Tanglish/i).fill('kaapar wire');
    await expect(page.getByText('காப்பர் வயர்').first()).toBeVisible();

    // 9. Verify Electrician & Customer Price List isolation
    await page.goto('/electrician-price-list');
    await expect(page.getByRole('columnheader', { name: 'Electrician Price' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Customer Price' })).toHaveCount(0);
    await expect(page.getByText('₹1200.00').first()).toBeVisible();

    await page.goto('/customer-price-list');
    await expect(page.getByRole('columnheader', { name: 'Customer Price' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Electrician Price' })).toHaveCount(0);
    await expect(page.getByText('₹1450.00').first()).toBeVisible();

    // 10. Mobile viewport responsiveness (no horizontal overflow)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/dashboard');
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasOverflow).toBe(false);
  });
});
