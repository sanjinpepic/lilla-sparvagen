// Browser smoke test: every city loads, every build menu tile can be picked, every panel tab opens,
// and nothing throws. Uses its own save slot (never your own saves) and its own server port.
// Run: node test/smoke.mjs        (needs Playwright with Chromium; not part of `bun test`)
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // a global install works too
import { startMode } from "../public/js/modes.js";
import { serialize } from "../public/js/world.js";

const PORT = 3499;
const server = spawn("bun", ["src/server.ts"], { env: { ...process.env, PORT: String(PORT) }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1500));

const problems = [];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader"] });
try {
  for (const city of ["stockholm", "goteborg", "malmo"]) {
    const st = startMode("free", { seed: 3, city });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const fail = (what) => problems.push(`${city}: ${what}`);
    page.on("pageerror", (e) => fail(`page error: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error" && !/favicon|fonts\.g/.test(m.text())) fail(`console: ${m.text()}`); });
    page.on("requestfailed", (r) => { if (!/fonts\.g/.test(r.url())) fail(`request failed: ${r.url()}`); });
    await page.addInitScript((s) => { try { localStorage.setItem("lilla.qasmoke.v2", s); } catch {} }, serialize(st));
    await page.goto(`http://localhost:${PORT}/?slot=qasmoke`);
    await page.waitForTimeout(2500);
    await page.locator("button:visible", { hasText: "Play" }).first().click();
    await page.waitForTimeout(2000);
    for (let k = 0; k < 3; k++) { const go = page.locator("button:visible", { hasText: "Let's go" }); if (!(await go.count())) break; await go.first().evaluate((b) => b.click()); await page.waitForTimeout(400); } // (clicked in the page: on a slow machine the card's button is never "stable" enough for a mouse click)
    if (!(await page.evaluate(() => !!window.__lilla?.st))) { fail("game didn't start"); await page.close(); continue; }
    // every tile in every tab of both build menus, and every panel tab: clicked in the page
    // itself (quicker than driving the mouse, and a broken handler throws just the same)
    page.setDefaultTimeout(8000);
    const menuProblems = await page.evaluate(async () => {
      const out = [], wait = (ms) => new Promise((r) => setTimeout(r, ms));
      for (const cat of ["transport", "roads"]) {
        document.querySelector(`.tool.cat[data-cat="${cat}"]`).click();
        await wait(50);
        for (const tab of document.querySelectorAll(`.catGroup[data-cat="${cat}"] .catTab`)) {
          tab.click();
          await wait(30);
          for (const t of document.querySelectorAll(`.catGroup[data-cat="${cat}"] .catTiles[data-sub="${tab.dataset.sub}"] .tool.tile`)) {
            t.click();
            await wait(20);
            if (!document.getElementById("hint")?.textContent.trim()) out.push(`${cat}/${tab.dataset.sub}/${t.dataset.mode ?? t.dataset.tool}: no hint`);
            if (!t.classList.contains("active")) out.push(`${cat}/${tab.dataset.sub}/${t.dataset.mode ?? t.dataset.tool}: not lit up when picked`);
          }
        }
      }
      document.querySelector('.tool[data-tool="look"]').click();
      for (const tab of ["goals", "lines", "info", "stats", "city"]) { document.querySelector(`.tab[data-tab="${tab}"]`)?.click(); await wait(60); }
      document.querySelector('[data-act="netMap"]')?.click();
      await wait(100);
      if (document.querySelector(".netMap") === null && document.querySelector('[data-act="netMap"]')) out.push("network map didn't open");
      document.querySelector("#overlay .btn.dark")?.click();
      return out;
    });
    for (const p of menuProblems) fail(p);
    // the search box (/) and the right-click menu
    await page.keyboard.press("/");
    await page.keyboard.type("a");
    await page.waitForTimeout(150);
    if (!(await page.locator(".searchBox").count())) fail("search box didn't open");
    else if (!(await page.locator(".searchList button").count())) fail("search found nothing for 'a'");
    await page.keyboard.press("Escape");
    await page.mouse.click(640, 420, { button: "right" });
    await page.waitForTimeout(150);
    if (!(await page.locator(".ctxMenu button").count())) fail("right-click menu didn't open");
    await page.keyboard.press("Escape");
    // a little time passing, day and night
    await page.evaluate(() => { const { st, G } = window.__lilla; st.t += 14 * G.GAME_HOUR; });
    await page.waitForTimeout(1500);
    await page.close();
    console.log(`${city}: checked`);
  }
} finally {
  await browser.close();
  server.kill();
}
if (problems.length) { console.log(`\n${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join("\n")}`); process.exit(1); }
console.log("smoke test passed");
