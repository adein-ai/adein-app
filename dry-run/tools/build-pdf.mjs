// Render an HTML report to PDF with the system Chrome. Usage: node build-pdf.mjs in.html out.pdf
import puppeteer from "puppeteer-core";
import { resolve } from "node:path";
const [,, inFile, outFile] = process.argv;
if (!inFile || !outFile) { console.error("usage: build-pdf.mjs in.html out.pdf"); process.exit(1); }
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
try {
  const page = await browser.newPage();
  await page.goto("file://" + resolve(inFile), { waitUntil: "networkidle0" });
  await page.emulateMediaType("print");
  await page.pdf({ path: outFile, width: "1280px", height: "720px", printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
  console.log("wrote", outFile);
} finally { await browser.close(); }
