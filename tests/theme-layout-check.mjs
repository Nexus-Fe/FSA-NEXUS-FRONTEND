import { chromium } from "playwright-core";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const baseUrl = process.env.THEME_BASE_URL ?? "http://localhost:3000";
const output = process.env.THEME_OUTPUT ?? "build/theme-layout";
const routes = (process.env.THEME_ROUTES ?? "/,/catalog,/auctions,/login").split(",");
const widths = (process.env.THEME_WIDTHS ?? "375,768,1024,1440").split(",").map(Number);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const results = [];
try {
  await mkdir(output, { recursive: true });
  for (const route of routes) {
    for (const width of widths) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const response = await page.goto(new URL(route, baseUrl).href, { waitUntil: "domcontentloaded" });
      await page.locator("body").waitFor();
      await page.locator("h1").first().waitFor({ timeout: 5000 }).catch(() => {});
      const layout = await page.evaluate(() => ({
        title: document.title,
        viewport: document.documentElement.clientWidth,
        content: document.documentElement.scrollWidth,
        headings: [...document.querySelectorAll("h1")].map((node) => node.textContent?.trim()),
        overflowNodes: [...document.querySelectorAll("body *")].filter((node) => node.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 8).map((node) => ({ tag: node.tagName, className: typeof node.className === "string" ? node.className : "", right: Math.round(node.getBoundingClientRect().right) })),
      }));
      const id = `${route.replaceAll("/", "-") || "home"}-${width}`;
      await page.screenshot({ path: path.join(output, `${id}.png`), fullPage: true });
      results.push({ route, width, status: response?.status(), ...layout, overflow: layout.content > layout.viewport, errors });
      await page.close();
    }
  }
  await writeFile(path.join(output, "results.json"), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
  if (results.some((result) => result.overflow || result.errors.length || !result.status || result.status >= 500)) process.exitCode = 1;
} finally {
  await browser.close();
}
