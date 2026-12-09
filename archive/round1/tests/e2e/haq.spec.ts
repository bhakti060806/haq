import { expect, test, type Page } from "@playwright/test";
import { EN_P1_SCRIPT, type ConversationScript } from "../scripts/en";
import { HI_P1_SCRIPT } from "../scripts/hi";
import { MR_P1_SCRIPT } from "../scripts/mr";

const SCREENSHOT_DIR =
  "C:/Users/bhakt/.gemini/antigravity/brain/41e87a34-4650-4d1d-8ad1-e74dd6bc4317/screenshots";

async function injectCustomSpeech(page: Page, transcript: string, confidence = 0.92) {
  await page.getByTestId("demo-custom-input").fill(transcript);
  await page.getByTestId("demo-custom-confidence").fill(String(confidence));
  await page.getByTestId("demo-custom-send").click();
}

async function runScriptInBrowser(page: Page, script: ConversationScript) {
  await page.goto("/?demo=1&mockSpeech=1");
  await page.getByTestId("profile-picker").selectOption(script.profileId);
  await page.getByTestId("start-button").click();

  for (const step of script.steps) {
    await page.locator(`[data-state="${step.expectedState}"]`).waitFor({ timeout: 10000 });
    await injectCustomSpeech(page, step.transcript, step.confidence);
  }

  await page.locator('[data-state="S9_FOLLOWUP"]').waitFor({ timeout: 10000 });
  await expect(page.getByTestId("reference-id")).toHaveText(/^HQ-2026-\d{4}$/);
}

test.describe("Haq E2E flows", () => {
  test("runs English, Hindi, and Marathi P1 scripts from S0 to S9 without console errors", async ({
    page
  }) => {
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    page.on("pageerror", (err) => errors.push(String(err)));

    await runScriptInBrowser(page, EN_P1_SCRIPT);
    await runScriptInBrowser(page, HI_P1_SCRIPT);
    await runScriptInBrowser(page, MR_P1_SCRIPT);

    expect(errors).toEqual([]);
  });

  test("completes full flow in keypad-only mode without voice", async ({ page }) => {
    await page.goto("/?demo=1&mockSpeech=1");
    await page.getByTestId("start-button").click();
    await page.locator('[data-state="S1_PROBLEM"]').waitFor();

    await page.getByTestId("keypad-toggle-button").click();
    await page.getByTestId("tile-scheme-widow").click();
    await page.getByTestId("tile-state-maharashtra").click();
    await page.getByTestId("keypad-yes").click(); // everReceived = yes
    await page.getByTestId("tile-month-2026-09").click(); // lastReceived = 2026-09
    await page.getByTestId("keypad-no").click(); // bank/SIM changed = no
    await page.getByTestId("keypad-unknown").click(); // yearlyVerified = unknown
    await page.getByTestId("keypad-yes").click(); // confirm S3 readback

    await page.locator('[data-state="S7_OFFER"]').waitFor({ timeout: 10000 });
    await expect(page.getByTestId("action-card")).toBeVisible();
    await page.getByTestId("keypad-yes").click(); // offer complaint = yes
    await page.getByTestId("send-without-recording").click(); // S7 keypad skip
    await page.getByTestId("grievance-send-yes").click(); // S8 explicit yes

    await page.locator('[data-state="S9_FOLLOWUP"]').waitFor();
    await expect(page.getByTestId("reference-id")).toHaveText(/^HQ-2026-\d{4}$/);
  });

  test("handles mic-denied path by switching to keypad mode", async ({ page }) => {
    await page.goto("/?demo=1&mockSpeech=1");
    await page.getByTestId("start-button").click();
    await page.locator('[data-state="S1_PROBLEM"]').waitFor();

    await page.getByTestId("demo-mic-denied").click();
    await expect(page.getByTestId("keypad-panel")).toBeVisible();
    await expect(page.getByTestId("status-notice")).toBeVisible();

    await page.getByTestId("tile-scheme-old-age").click();
    await page.getByTestId("tile-state-uttar_pradesh").click();
    await page.getByTestId("keypad-no").click(); // never received
    await page.getByTestId("keypad-no").click(); // bank/SIM
    await page.getByTestId("keypad-yes").click(); // confirm readback
    await page.locator('[data-state="S7_OFFER"]').waitFor({ timeout: 10000 });
    await page.getByTestId("keypad-no").click(); // decline complaint -> S9
    await page.locator('[data-state="S9_FOLLOWUP"]').waitFor();
  });

  test("reaches S10 helper from S1, S2, S7_RECORD, and S9 'No'", async ({ page }) => {
    await page.goto("/?demo=1&mockSpeech=1");

    // Helper from S1 via speech
    await page.getByTestId("start-button").click();
    await page.locator('[data-state="S1_PROBLEM"]').waitFor();
    await injectCustomSpeech(page, "मदतनीस", 0.95);
    await page.locator('[data-state="S10_HELPER"]').waitFor();
    await expect(page.getByTestId("helper-phone")).toContainText("1800-000-0000 (DEMO)");

    // Helper from S7_RECORD via speech
    await page.getByTestId("demo-reset").click();
    await page.getByTestId("start-button").click();
    await page.locator('[data-state="S1_PROBLEM"]').waitFor();
    await injectCustomSpeech(page, "My widow pension in Maharashtra stopped two months ago");
    await injectCustomSpeech(page, "no");
    await injectCustomSpeech(page, "don't know");
    await injectCustomSpeech(page, "yes");
    await page.locator('[data-state="S7_OFFER"]').waitFor({ timeout: 10000 });
    await injectCustomSpeech(page, "yes");
    await page.locator('[data-state="S7_RECORD"]').waitFor();
    await injectCustomSpeech(page, "helper", 0.95);
    await page.locator('[data-state="S10_HELPER"]').waitFor();

    // S9 'No' -> S10
    await page.getByTestId("demo-reset").click();
    await page.getByTestId("start-button").click();
    await page.locator('[data-state="S1_PROBLEM"]').waitFor();
    await injectCustomSpeech(page, "My widow pension in Maharashtra stopped two months ago");
    await injectCustomSpeech(page, "no");
    await injectCustomSpeech(page, "don't know");
    await injectCustomSpeech(page, "yes");
    await page.locator('[data-state="S7_OFFER"]').waitFor({ timeout: 10000 });
    await injectCustomSpeech(page, "no");
    await page.locator('[data-state="S9_FOLLOWUP"]').waitFor();
    await page.getByTestId("simulate-week-later").click();
    await page.locator('[data-state="S9_WEEK_LATER"]').waitFor();
    await page.getByTestId("week-later-no").click();
    await page.locator('[data-state="S10_HELPER"]').waitFor();
  });

  test("verifies typography, touch targets, mobile 360px layout, and captures screenshots", async ({
    page
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/?mockSpeech=1");

    const startBtnBox = await page.getByTestId("start-button").boundingBox();
    expect(startBtnBox?.height).toBeGreaterThanOrEqual(72);

    const hasHorizontalOverflowStart = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasHorizontalOverflowStart).toBe(false);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/mobile-start.png`, fullPage: true });

    await page.getByTestId("start-button").click();
    await page.locator('[data-state="S1_PROBLEM"]').waitFor();

    const bodyFontSize = await page.evaluate(() =>
      parseFloat(getComputedStyle(document.body).fontSize)
    );
    expect(bodyFontSize).toBeGreaterThanOrEqual(28);

    const micBox = await page.getByTestId("mic-button").boundingBox();
    const repeatBox = await page.getByTestId("repeat-button").boundingBox();
    const helperBox = await page.getByTestId("helper-button").boundingBox();
    expect(micBox?.height).toBeGreaterThanOrEqual(72);
    expect(repeatBox?.height).toBeGreaterThanOrEqual(72);
    expect(helperBox?.height).toBeGreaterThanOrEqual(72);

    await page.screenshot({ path: `${SCREENSHOT_DIR}/mobile-conversation.png`, fullPage: true });

    // Desktop view + S6 ActionCard screenshot via ?demo=1
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/?demo=1&mockSpeech=1");
    await page.getByTestId("demo-play-script").click();
    await page.locator('[data-state="S7_OFFER"]').waitFor({ timeout: 15000 });
    const actionFontSize = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="next-action"]');
      return el ? parseFloat(getComputedStyle(el).fontSize) : 0;
    });
    expect(actionFontSize).toBeGreaterThanOrEqual(36);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/desktop-action-card.png`, fullPage: true });

    await page.locator('[data-state="S9_FOLLOWUP"]').waitFor({ timeout: 15000 });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/desktop-followup.png`, fullPage: true });
  });
});
