import { expect, test } from "@playwright/test";

test.describe("Windows Explorer", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("displays the complete folder structure on the left and nothing on the right", async ({
    page,
  }) => {
    // The whole tree is loaded up front, so nested folders are visible without
    // any further interaction.
    await expect(page.locator("[data-testid=tree-row]", { hasText: "Documents" })).toBeVisible();
    await expect(page.locator("[data-testid=tree-row]", { hasText: "Work" })).toBeVisible();
    await expect(page.locator("[data-testid=tree-row]", { hasText: "Reports" })).toBeVisible();
    await expect(page.getByText("Select a folder to view its contents")).toBeVisible();
  });

  test("collapses and re-expands folders", async ({ page }) => {
    await page.getByRole("button", { name: "Collapse all" }).click();
    await expect(page.locator("[data-testid=tree-row]", { hasText: "Work" })).toHaveCount(0);

    const documentsRow = page.locator("[data-testid=tree-row]", { hasText: "Documents" });
    await documentsRow.locator("[data-testid=tree-toggle]").click();
    await expect(page.locator("[data-testid=tree-row]", { hasText: "Work" })).toBeVisible();
  });

  test("shows direct subfolders in the right panel when a folder is selected", async ({ page }) => {
    await page.locator("[data-testid=tree-row]", { hasText: "Work" }).first().click();

    const panel = page.locator("section[aria-label='Folder contents']");
    await expect(
      panel.locator("[data-testid=content-folder]", { hasText: "Reports" }),
    ).toBeVisible();
  });

  test("opens a subfolder from the right panel", async ({ page }) => {
    await page.locator("[data-testid=tree-row]", { hasText: "Documents" }).first().click();
    const panel = page.locator("section[aria-label='Folder contents']");
    await panel.locator("[data-testid=content-folder]", { hasText: "Work" }).click();
    await expect(
      panel.locator("[data-testid=content-folder]", { hasText: "Reports" }),
    ).toBeVisible();
  });

  test("searches and reveals a folder in the tree", async ({ page }) => {
    await page.getByRole("button", { name: "Collapse all" }).click();
    await page.getByPlaceholder("Search folders").fill("Reports");
    const result = page.locator("[data-testid=search-result]", { hasText: "Reports" });
    await expect(result).toBeVisible();
    await result.click();

    const panel = page.locator("section[aria-label='Folder contents']");
    await expect(panel.locator(".contents-title", { hasText: "Reports" })).toBeVisible();
  });

  test("creates a new folder from the toolbar", async ({ page }) => {
    const name = `E2E Folder ${Date.now()}`;
    const panel = page.locator("section[aria-label='Folder contents']");

    await page.locator("[data-testid=tree-row]", { hasText: "Pictures" }).first().click();
    await page.locator("[data-testid=action-new-folder]").click();
    await page.locator("[data-testid=name-modal] input").fill(name);
    await page.getByRole("button", { name: "Save" }).click();

    await expect(panel.locator("[data-testid=content-folder]", { hasText: name })).toBeVisible();
  });

  test("uploads a file into the selected folder", async ({ page }) => {
    const fileName = `e2e-${Date.now()}.txt`;
    const panel = page.locator("section[aria-label='Folder contents']");

    await page.locator("[data-testid=tree-row]", { hasText: "Downloads" }).first().click();
    await page.locator("[data-testid=file-input]").setInputFiles({
      name: fileName,
      mimeType: "text/plain",
      buffer: Buffer.from("hello from e2e"),
    });

    await expect(panel.locator("[data-testid=content-file]", { hasText: fileName })).toBeVisible();
  });

  test("deletes a folder through the context menu", async ({ page }) => {
    page.on("dialog", (dialog) => dialog.accept());
    const name = `Delete Me ${Date.now()}`;
    const panel = page.locator("section[aria-label='Folder contents']");

    await page.locator("[data-testid=tree-row]", { hasText: "Music" }).first().click();
    await page.locator("[data-testid=action-new-folder]").click();
    await page.locator("[data-testid=name-modal] input").fill(name);
    await page.getByRole("button", { name: "Save" }).click();

    const created = panel.locator("[data-testid=content-folder]", { hasText: name });
    await expect(created).toBeVisible();

    await created.click({ button: "right" });
    await page.getByText("Delete", { exact: true }).click();

    await expect(panel.locator("[data-testid=content-folder]", { hasText: name })).toHaveCount(0);
  });
});
