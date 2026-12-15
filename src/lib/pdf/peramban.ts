import "server-only";
import type { Browser } from "puppeteer-core";

/**
 * Peramban tanpa layar untuk membuat PDF di server (unduh laporan tanpa
 * dialog cetak browser, yang lambat untuk dokumen puluhan halaman).
 *
 * - Di Vercel: Chromium ringkas dari `@sparticuz/chromium` (dibongkar ke /tmp
 *   saat fungsi pertama kali jalan).
 * - Lokal/CI: Chromium terpasang, dari env `PDF_CHROMIUM_PATH`.
 */
export async function bukaPeramban(): Promise<Browser> {
  const puppeteer = (await import("puppeteer-core")).default;
  const lokal = process.env.PDF_CHROMIUM_PATH;
  if (lokal || !process.env.VERCEL) {
    if (!lokal) throw new Error("PDF_CHROMIUM_PATH belum diisi (pembuatan PDF lokal).");
    return puppeteer.launch({ executablePath: lokal, headless: true, args: ["--no-sandbox"] });
  }
  const chromium = (await import("@sparticuz/chromium")).default;
  return puppeteer.launch({
    executablePath: await chromium.executablePath(),
    args: chromium.args,
    headless: true,
    defaultViewport: { width: 1200, height: 900 },
  });
}
