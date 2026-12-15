import { expect, test } from "@playwright/test";

test.describe("the site", () => {
  test("answers a path without a page with its not-found page and a way home", async ({ page }) => {
    const response = await page.goto("/no-page-has-this-path");

    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Go to Homepage" })).toHaveAttribute("href", "/");
  });
});

test.describe("the admin", () => {
  test("asks for an email and a password, to sign in or to create the first user", async ({
    page,
  }) => {
    const response = await page.goto("/admin");

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/Login|Create first user/u);
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByRole("textbox", { name: /^(New )?Password/u })).toBeVisible();
  });
});
