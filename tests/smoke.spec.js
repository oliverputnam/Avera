const { test, expect } = require("@playwright/test");

test("clean-slate bookkeeping flow works end to end", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  await expect(page.getByText("Fresh company file, ready for first entry.")).toBeVisible();

  await createContact(page, {
    name: "Acme Client",
    email: "ap@acme.test",
    type: "Customer"
  });

  await createContact(page, {
    name: "Stationery Supplier",
    email: "billing@stationery.test",
    type: "Supplier"
  });

  await page.getByRole("button", { name: "New invoice" }).click();
  await page.locator("#invoice-contact").selectOption({ label: "Acme Client" });
  await page.locator("#invoice-status").selectOption("sent");
  await page.locator('[data-field="description"]').first().fill("Website retainer");
  await page.locator('[data-field="rate"]').first().fill("1000");
  await page.getByRole("button", { name: "Create invoice" }).click();
  await expect(page.getByText("Invoice created.")).toBeVisible();

  await page.locator('[data-route="invoices"]').click();
  const draftInvoiceRow = page.locator("tr", { hasText: "INV-1001" });
  await draftInvoiceRow.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByText("Tax Invoice preview")).toBeVisible();

  const pdfDownloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  const pdfDownload = await pdfDownloadPromise;
  expect(pdfDownload.suggestedFilename()).toMatch(/\.pdf$/);

  await page.locator(".modal").getByRole("button", { name: "Send invoice" }).click();
  await expect(page.getByRole("heading", { name: "Send invoice" })).toBeVisible();
  const emlDownloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download email draft" }).click();
  const emlDownload = await emlDownloadPromise;
  expect(emlDownload.suggestedFilename()).toMatch(/\.eml$/);
  await page.locator(".modal").getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "New bill" }).click();
  await page.locator("#bill-contact").selectOption({ label: "Stationery Supplier" });
  await page.locator("#bill-status").selectOption("approved");
  await page.locator('[data-field="description"]').first().fill("Office supplies");
  await page.locator('[data-field="rate"]').first().fill("200");
  await page.getByRole("button", { name: "Create bill" }).click();
  await expect(page.getByText("Bill created.")).toBeVisible();

  await page.locator('[data-route="bank"]').click();
  await page.getByRole("button", { name: "New bank transaction" }).click();
  await page.locator("#tx-type").selectOption("money_in");
  await page.locator("#tx-contact").selectOption({ label: "Acme Client" });
  await page.locator("#tx-description").fill("Acme settlement");
  await page.locator("#tx-amount").fill("1100");
  await page.getByRole("button", { name: "Create transaction" }).click();
  await expect(page.getByText("Bank transaction saved.")).toBeVisible();

  await page.getByRole("button", { name: "Match INV-1001" }).click();
  await expect(page.getByText("Transaction reconciled.")).toBeVisible();

  await page.locator('[data-route="invoices"]').click();
  const invoiceRow = page.locator("tr", { hasText: "INV-1001" });
  await expect(invoiceRow).toContainText("paid");

  await page.locator('[data-route="bills"]').click();
  const billRow = page.locator("tr", { hasText: "BILL-2001" });
  await billRow.getByRole("button", { name: "Record payment" }).click();
  await page.getByRole("button", { name: "Save payment" }).click();
  await expect(page.getByText("Payment recorded.")).toBeVisible();

  await page.locator("tr", { hasText: "BILL-2001" }).getByRole("button", { name: "Payments" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Payment removed.")).toBeVisible();

  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator("tr", { hasText: "BILL-2001" })).toContainText("$220.00");

  await page.locator('[data-route="reports"]').click();
  const basPanel = page.locator("section.panel", { hasText: "GST and BAS" });
  await expect(basPanel).toContainText("$1,100.00");
  await expect(basPanel).toContainText("$100.00");
  await expect(basPanel).toContainText("$20.00");
});

async function createContact(page, contact) {
  await page.getByRole("button", { name: "New contact" }).click();
  await page.locator("#contact-name").fill(contact.name);
  await page.locator("#contact-email").fill(contact.email);
  await page.locator("#contact-type").selectOption({ label: contact.type });
  await page.getByRole("button", { name: "Create contact" }).click();
  await expect(page.getByText("Contact created.")).toBeVisible();
}
