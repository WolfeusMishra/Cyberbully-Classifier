#!/usr/bin/env node
"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const browsers = require("playwright");
const url = pathToFileURL(path.resolve(__dirname, "../app.html")).href;
async function main() {
  for (const name of ["chromium", "firefox", "webkit"]) {
    const browser = await browsers[name].launch({ headless: true });
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await context.newPage(), errors = [], remote = [];
      page.on("pageerror", e => errors.push(e.message));
      page.on("request", r => { if (/^https?:/i.test(r.url())) remote.push(r.url()); });
      try {
        await page.goto(url);
      } catch (error) {
        if (name !== "webkit") throw error;
        // Linux WebKit can reject file URLs in the hosted runner.
        await page.goto("about:blank");
        await page.setContent(fs.readFileSync(path.resolve(__dirname, "../app.html"), "utf8"));
        console.log("webkit used inline HTML after file navigation failed");
      }
      await context.setOffline(true);
      assert.equal(await page.locator("#analyze").isDisabled(), true);
      await page.locator("#example-neutral").click();
      await page.locator("#analyze").click();
      assert.match(await page.locator("#verdict").textContent(), /No strong/);
      await page.locator("#example-flagged").click();
      await page.locator("#input").press("Control+Enter");
      assert.match(await page.locator("#verdict").textContent(), /Potential cyberbullying/);
      await page.locator("#details summary").click();
      assert.equal(await page.locator("#bars .barrow").count(), 6);
      await page.locator("#input").fill("🦄🦄🦄");
      await page.locator("#analyze").click();
      assert.match(await page.locator("#verdict").textContent(), /Insufficient/);
      await page.locator("#input").fill("<img src=x onerror=alert(1)> you are an idiot");
      await page.locator("#analyze").click();
      assert.equal(await page.locator("img").count(), 0);
      await page.locator("#clear").click();
      assert.equal(await page.locator("#input").inputValue(), "");
      assert.equal(await page.locator("#empty").isVisible(), true);
      assert.deepEqual(errors, []);
      assert.deepEqual(remote, []);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
      await context.close();
      console.log(name + " passed offline browser checks");
    } finally { await browser.close(); }
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
