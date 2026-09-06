import puppeteer from "puppeteer-core";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";
const [,, html, outDir] = process.argv;
mkdirSync(outDir, { recursive: true });
const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new", args: ["--no-sandbox"] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1.5 });
  await page.goto("file://" + resolve(html), { waitUntil: "networkidle0" });
  await page.emulateMediaType("print");
  await new Promise(r => setTimeout(r, 1500));
  const pages = await page.$$(".page");
  let i = 0;
  for (const p of pages) { i++; await p.screenshot({ path: resolve(outDir, `p${i}.png`) }); }
  console.log("rendered", i, "pages to", outDir);
} finally { await browser.close(); }
