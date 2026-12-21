import { testCharacter } from "../visual/fixtures"
import { reload, seedGuest } from "./helpers"
import { test, expect } from "./test"

// The theme chosen on User Settings applies at once and is remembered on this device.

test("the theme chosen on User Settings applies at once, survives a reload, and can follow the system again", async ({ page }) => {
  await seedGuest(page, testCharacter, { theme: "light" })
  await page.emulateMedia({ colorScheme: "light" })
  await page.goto("/settings/user")
  const html = page.locator("html")
  const theme = page.getByRole("group", { name: "Theme" })
  await expect(html).not.toHaveClass(/\bdark\b/)
  await expect(theme.getByRole("radio", { name: "Light", exact: true })).toBeChecked()

  await theme.getByText("Dark", { exact: true }).click()
  await expect(html).toHaveClass(/\bdark\b/)

  await reload(page)
  await expect(html).toHaveClass(/\bdark\b/)
  await expect(theme.getByRole("radio", { name: "Dark", exact: true })).toBeChecked()
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark")

  await theme.getByText("System", { exact: true }).click()
  await expect(html).not.toHaveClass(/\bdark\b/)
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("system")
})
