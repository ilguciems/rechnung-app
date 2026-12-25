import { expect, type Page } from "@playwright/test";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

export async function uploadLogo(page: Page) {
  await page.locator("#file").setInputFiles({
    name: "logo.png",
    mimeType: "image/png",
    buffer: TINY_PNG,
  });
  await page.getByRole("button", { name: "Hochladen", exact: true }).click();
  await expect(page.getByText("Logo hochgeladen!")).toBeVisible();
}
