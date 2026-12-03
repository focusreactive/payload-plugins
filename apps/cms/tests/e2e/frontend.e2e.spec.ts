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
  test("shows its login form", async ({ page }) => {
    const response = await page.goto("/admin/login");

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/Login/);
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
    await expect(page.getByRole("button", { name: "Login" })).toBeVisible();
  });
});
