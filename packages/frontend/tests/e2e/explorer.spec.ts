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

  test("opens a subfolder from the right panel on double click", async ({ page }) => {
    await page.locator("[data-testid=tree-row]", { hasText: "Documents" }).first().click();
    const panel = page.locator("section[aria-label='Folder contents']");
    await panel.locator("[data-testid=content-folder]", { hasText: "Work" }).dblclick();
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
    await expect(panel.locator("[data-testid=breadcrumb]")).toContainText("Reports");
  });

  test("navigates up via the breadcrumb", async ({ page }) => {
    const panel = page.locator("section[aria-label='Folder contents']");
    await page.getByPlaceholder("Search folders").fill("Reports");
    await page.locator("[data-testid=search-result]", { hasText: "Reports" }).click();

    // Breadcrumb is Documents / Work / Reports; jump back up to Work.
    await panel.locator("[data-testid=breadcrumb] button.crumb", { hasText: "Work" }).click();
    await expect(
      panel.locator("[data-testid=content-folder]", { hasText: "Reports" }),
    ).toBeVisible();
  });

  test("multi-selects and bulk-deletes folders", async ({ page }) => {
    const stamp = Date.now();
    const panel = page.locator("section[aria-label='Folder contents']");

    await page.locator("[data-testid=tree-row]", { hasText: "Music" }).first().click();
    for (const suffix of ["A", "B"]) {
      await page.locator("[data-testid=action-new-folder]").click();
      await page.locator("[data-testid=name-modal] input").fill(`Bulk ${suffix} ${stamp}`);
      await page.getByRole("button", { name: "Save" }).click();
      await expect(
        panel.locator("[data-testid=content-folder]", { hasText: `Bulk ${suffix} ${stamp}` }),
      ).toBeVisible();
    }

    await panel.locator("[data-testid=content-folder]", { hasText: `Bulk A ${stamp}` }).click();
    await panel
      .locator("[data-testid=content-folder]", { hasText: `Bulk B ${stamp}` })
      .click({ modifiers: ["ControlOrMeta"] });
    await expect(page.locator("[data-testid=selection-bar]")).toContainText("2 selected");

    await page.locator("[data-testid=delete-selected]").click();
    await page.locator("[data-testid=confirm-ok]").click();
    await expect(
      panel.locator("[data-testid=content-folder]", { hasText: `Bulk A ${stamp}` }),
    ).toHaveCount(0);
    await expect(
      panel.locator("[data-testid=content-folder]", { hasText: `Bulk B ${stamp}` }),
    ).toHaveCount(0);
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

  test("previews an uploaded file in the viewer instead of a new tab", async ({ page }) => {
    const fileName = `view-${Date.now()}.txt`;
    const panel = page.locator("section[aria-label='Folder contents']");

    await page.locator("[data-testid=tree-row]", { hasText: "Downloads" }).first().click();
    await page.locator("[data-testid=file-input]").setInputFiles({
      name: fileName,
      mimeType: "text/plain",
      buffer: Buffer.from("preview me inline"),
    });

    await panel.locator("[data-testid=content-file]", { hasText: fileName }).dblclick();
    const viewer = page.locator("[data-testid=file-viewer]");
    await expect(viewer).toBeVisible();
    await expect(viewer).toContainText("preview me inline");
    await page.locator("[data-testid=viewer-close]").click();
    await expect(viewer).toHaveCount(0);
  });

  test("collapses and expands a folder with arrow keys", async ({ page }) => {
    const docRow = page.locator("[data-testid=tree-row]", { hasText: "Documents" }).first();
    const work = page.locator("[data-testid=tree-row]", { hasText: "Work" });

    await docRow.click();
    await expect(work).toBeVisible();
    await docRow.press("ArrowLeft");
    await expect(work).toHaveCount(0);
    await docRow.press("ArrowRight");
    await expect(work).toBeVisible();
  });

  test("previews JSON pretty-printed", async ({ page }) => {
    const fileName = `data-${Date.now()}.json`;
    const panel = page.locator("section[aria-label='Folder contents']");

    await page.locator("[data-testid=tree-row]", { hasText: "Downloads" }).first().click();
    await page.locator("[data-testid=file-input]").setInputFiles({
      name: fileName,
      mimeType: "application/json",
      buffer: Buffer.from('{"name":"toku","nested":{"ok":true}}'),
    });

    await panel.locator("[data-testid=content-file]", { hasText: fileName }).dblclick();
    const text = page.locator("[data-testid=viewer-text]");
    await expect(text).toBeVisible();
    await expect(text).toContainText('"name": "toku"');
  });

  test("deletes a folder through the context menu and confirm dialog", async ({ page }) => {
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
    await expect(page.locator("[data-testid=confirm-dialog]")).toBeVisible();
    await page.locator("[data-testid=confirm-ok]").click();

    await expect(panel.locator("[data-testid=content-folder]", { hasText: name })).toHaveCount(0);
  });

  test("toggles dark mode", async ({ page }) => {
    await expect(page.locator(".app-root")).not.toHaveClass(/dark/);
    await page.locator("[data-testid=theme-toggle]").click();
    await expect(page.locator(".app-root")).toHaveClass(/dark/);
  });
});
