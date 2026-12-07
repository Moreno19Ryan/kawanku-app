/**
 * Rapikan penulisan nama orang (murni, browser & server): spasi dirapikan,
 * huruf awal setiap kata kapital dan sisanya kecil, termasuk sesudah tanda
 * hubung ("muhammad al-fatih" → "Muhammad Al-Fatih", "M. RIZKY" → "M. Rizky").
 * Huruf sesudah apostrof tetap kecil ("Nur'aini"). Aturan yang sama dipakai
 * migrasi 20261207100000_rapikan_nama_kuesioner untuk data lama.
 */
export function rapikanNamaOrang(v: unknown): string {
  if (typeof v !== "string") return "";
  return v
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((kata) =>
      kata
        .split("-")
        .map((b) => b.charAt(0).toLocaleUpperCase("id-ID") + b.slice(1).toLocaleLowerCase("id-ID"))
        .join("-"),
    )
    .join(" ");
}
