import { type Page, expect, test } from "@playwright/test";

/**
 * The independent integration scenario, in a real browser: a host application with its own users, the
 * embedded assistant, and the platform behind it. The sample app's sign-in is a user picker.
 * Tests run in order and share progress, as a real user's visits would.
 */
test.describe.configure({ mode: "serial" });

const signIn = async (page: Page, user: "ada" | "vic") => {
  await page.goto(`/login?as=${user}`);
  await expect(page.getByText("Signed in as")).toBeVisible();
};
const openAssistant = async (page: Page) => {
  await page.getByRole("button", { name: "Ask Lumi" }).click();
  await expect(page.getByPlaceholder("Ask a question…")).toBeVisible();
};
const ask = async (page: Page, question: string) => {
  const box = page.getByPlaceholder("Ask a question…");
  await box.fill(question);
  await box.press("Enter");
};
const openGuide = (page: Page) => page.getByRole("tab", { name: "Guide" }).or(page.getByRole("button", { name: "Guide", exact: true })).first().click();
const progress = (page: Page) => page.getByText(/^\d\/4$/).first();

test("answers an application question from the documentation, with a source", async ({ page }) => {
  await signIn(page, "ada");
  await openAssistant(page);
  await ask(page, "How do I invite a teammate?");
  await expect(page.getByText(/Invite member button/)).toBeVisible();
  await expect(page.getByText("Inviting teammates")).toBeVisible();
});

test("says it doesn't know something the documentation doesn't cover", async ({ page }) => {
  await signIn(page, "ada");
  await openAssistant(page);
  await ask(page, "What is the airspeed of a swallow?");
  await expect(page.getByText(/don't have verified information/)).toBeVisible();
});

test("onboarding: a page visit completes a step", async ({ page }) => {
  await signIn(page, "ada");
  await page.goto("/projects");
  await openAssistant(page);
  await openGuide(page);
  await expect(progress(page)).toHaveText("1/4");
});

test("an action waits for confirmation, changes the host app, and completes the onboarding step", async ({ page }) => {
  await signIn(page, "ada");
  await page.goto("/projects");
  await openAssistant(page);
  await ask(page, 'Create a new project called "Borealis"');
  const confirm = page.getByRole("button", { name: "Confirm" });
  await expect(confirm).toBeVisible();

  const check = await page.context().newPage();
  await check.goto("/projects");
  await expect(check.getByRole("cell", { name: "Borealis" })).toHaveCount(0); // nothing happens before Confirm

  await confirm.click();
  await expect(page.getByText("✓ Done")).toBeVisible();
  await check.reload();
  await expect(check.getByRole("cell", { name: "Borealis" })).toBeVisible();
  await check.close();

  await openGuide(page);
  await expect(progress(page)).toHaveText("2/4");
});

test("a walkthrough highlights each control and finishes", async ({ page }) => {
  await signIn(page, "ada");
  await openAssistant(page);
  await openGuide(page);
  await page.getByText("Tour of Lumen").locator("xpath=ancestor::div[.//button][1]").getByRole("button", { name: "Start" }).click();
  for (const title of ["Your sidebar", "Your team"]) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await page.getByRole("button", { name: "Next" }).click();
  }
  await expect(page.getByRole("heading", { name: "Settings", level: 5 })).toBeVisible();
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByText("✓ Tour of Lumen")).toBeVisible();
});

test("progress survives signing out and back in", async ({ page }) => {
  await signIn(page, "ada");
  await page.goto("/logout");
  await signIn(page, "ada");
  await openAssistant(page);
  await openGuide(page);
  await expect(progress(page)).toHaveText("2/4");
});

test("a viewer is not offered an action they lack permission for", async ({ page }) => {
  await signIn(page, "vic");
  await openAssistant(page);
  await ask(page, 'Create a new project called "Forbidden"');
  await expect(page.getByText('Create a new project called "Forbidden"')).toBeVisible();
  await page.waitForTimeout(2_000); // give a (wrong) confirmation card time to appear
  await expect(page.getByRole("button", { name: "Confirm" })).toHaveCount(0);
});
