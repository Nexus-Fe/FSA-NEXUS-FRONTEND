// The two seller registration forms (new seller; a buyer who becomes a seller). Neither case submits a registration: the checks stop at the
// review step and at the state of the submit button, so no account or application is created.
import { config, PLACE } from './config.mjs';
import { launch, uiLogin, chooseAddress, runSpec } from './fixtures.mjs';

await runSpec('registration', async ({ check, skipped }) => {
const { open } = await launch();

// ---- registration page: unified 2-step account form + seller intent toggle
{
  const { context, page } = await open();
  await page.goto(config.baseUrl + '/register');
  await page.waitForSelector('#register-username');
  const stepCount = await page.locator('.registration-stepper li').count();
  check('registration uses the unified 2-step stepper', stepCount === 2);
  const sellerCheckbox = page.locator('#register-wants-seller');
  check('seller intent checkbox is unchecked by default on /register', !(await sellerCheckbox.isChecked()));
  check('default CTA prompts account creation and OTP', (await page.locator('button[type="submit"]').innerText()).includes('Tạo tài khoản và gửi OTP'));
  await sellerCheckbox.check();
  check('checking seller intent updates CTA to continue to shop setup', (await page.locator('button[type="submit"]').innerText()).includes('Tạo tài khoản & tiếp tục mở Shop'));
  await page.goto(config.baseUrl + '/register?role=seller');
  await page.waitForSelector('#register-wants-seller');
  check('/register?role=seller pre-checks seller intent', await page.locator('#register-wants-seller').isChecked());
  await context.close();
}

// ---- a buyer who becomes a seller
if (!config.newBuyerEmail) {
  skipped('become-a-seller form', 'E2E_NEW_BUYER_EMAIL is not set');
} else {
  const { context, page } = await open();
  await uiLogin(page, config.newBuyerEmail);
  await page.goto(config.baseUrl + '/buyer/become-seller');
  await page.waitForSelector('#buyer-seller-shopName');
  await page.waitForSelector('select[name="province"]');
  check('the become-a-seller form starts with no province chosen (no default address)', (await page.locator('select[name="province"]').inputValue()) === '' && (await page.locator('select[name="ward"]').inputValue()) === '');
  const submit = page.getByRole('button', { name: /Nộp hồ sơ/ });
  await page.fill('#buyer-seller-identityCardNumber', '012345678901');
  await page.fill('#buyer-seller-shopName', 'E2E Become Shop');
  await page.fill('#buyer-seller-hotline', '0912345678');
  await page.fill('#buyer-seller-businessEmail', 'e2e.become@example.test');
  await page.fill('#buyer-seller-streetAddress', '12 Nguyen Hue');
  await page.waitForTimeout(500);
  check('"Nộp hồ sơ" stays disabled until an address is confirmed by the GHN lists', await submit.isDisabled());
  await chooseAddress(page, PLACE);
  check('with the address chosen from the GHN lists "Nộp hồ sơ" is enabled', !(await submit.isDisabled()));
  await context.close();
}

});
