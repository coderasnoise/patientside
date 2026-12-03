import { describe, expect, it } from "vitest";
import { parseTcmbXml } from "./tcmb";

// SYNTHETIC fixture: the structure mirrors the TCMB today.xml format, but the numbers are invented
// (no live call was made). Thursday 3 December 2026.
const FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<?xml-stylesheet type="text/xsl" href="isokur.xsl"?>
<Tarih_Date Tarih="03.12.2026" Date="12/03/2026" Bulten_No="2026/230">
  <Currency CrossOrder="0" Kod="USD" CurrencyCode="USD">
    <Unit>1</Unit>
    <Isim>ABD DOLARI</Isim>
    <CurrencyName>US DOLLAR</CurrencyName>
    <ForexBuying>43.1234</ForexBuying>
    <ForexSelling>43.2012</ForexSelling>
    <BanknoteBuying>43.0903</BanknoteBuying>
    <BanknoteSelling>43.4083</BanknoteSelling>
    <CrossRateUSD/>
    <CrossRateOther/>
  </Currency>
  <Currency CrossOrder="9" Kod="EUR" CurrencyCode="EUR">
    <Unit>1</Unit>
    <Isim>EURO</Isim>
    <CurrencyName>EURO</CurrencyName>
    <ForexBuying>46.5011</ForexBuying>
    <ForexSelling>46.5850</ForexSelling>
    <BanknoteBuying>46.4700</BanknoteBuying>
    <BanknoteSelling>46.7100</BanknoteSelling>
    <CrossRateUSD>1.0783</CrossRateUSD>
    <CrossRateOther/>
  </Currency>
  <Currency CrossOrder="10" Kod="GBP" CurrencyCode="GBP">
    <Unit>1</Unit>
    <Isim>İNGİLİZ STERLİNİ</Isim>
    <CurrencyName>POUND STERLING</CurrencyName>
    <ForexBuying>54.2210</ForexBuying>
    <ForexSelling>54.4388</ForexSelling>
    <BanknoteBuying>54.0600</BanknoteBuying>
    <BanknoteSelling>54.7900</BanknoteSelling>
    <CrossRateUSD>1.2571</CrossRateUSD>
    <CrossRateOther/>
  </Currency>
  <Currency CrossOrder="15" Kod="JPY" CurrencyCode="JPY">
    <Unit>100</Unit>
    <Isim>JAPON YENİ</Isim>
    <CurrencyName>JAPENESE YEN</CurrencyName>
    <ForexBuying>28.1000</ForexBuying>
    <ForexSelling>28.2000</ForexSelling>
  </Currency>
</Tarih_Date>`;

describe("parseTcmbXml", () => {
  it("extracts GBP and EUR (ForexBuying / Unit) and the date inside the file", () => {
    expect(parseTcmbXml(FIXTURE)).toEqual({ rateDate: "2026-12-03", rates: { GBP: 54.221, EUR: 46.5011 } });
  });

  it("divides by Unit", () => {
    const xml = `<Tarih_Date Tarih="03.12.2026"><Currency Kod="EUR" CurrencyCode="EUR"><Unit>100</Unit><ForexBuying>4650.11</ForexBuying></Currency></Tarih_Date>`;
    expect(parseTcmbXml(xml).rates).toEqual({ EUR: 46.5011 });
  });

  it("defaults the Unit to 1 when missing", () => {
    const xml = `<Tarih_Date Tarih="03.12.2026"><Currency CurrencyCode="GBP"><ForexBuying>54.5</ForexBuying></Currency></Tarih_Date>`;
    expect(parseTcmbXml(xml).rates).toEqual({ GBP: 54.5 });
  });

  it("is tolerant of a missing currency or missing fields", () => {
    const xml = `<Tarih_Date Tarih="03.12.2026"><Currency CurrencyCode="GBP"><Unit>1</Unit><ForexSelling>54.4</ForexSelling></Currency><Currency CurrencyCode="EUR"><Unit>1</Unit><ForexBuying>46.5</ForexBuying></Currency></Tarih_Date>`;
    expect(parseTcmbXml(xml)).toEqual({ rateDate: "2026-12-03", rates: { EUR: 46.5 } });
  });

  it("rejects non-positive, NaN, empty and non-decimal values", () => {
    for (const bad of ["0", "0.0000", "-5", "NaN", "Infinity", "", "1e3", "abc", "1,5"]) {
      const xml = `<Tarih_Date Tarih="03.12.2026"><Currency CurrencyCode="GBP"><Unit>1</Unit><ForexBuying>${bad}</ForexBuying></Currency></Tarih_Date>`;
      expect(parseTcmbXml(xml).rates).toEqual({});
    }
    const emptyTag = `<Tarih_Date Tarih="03.12.2026"><Currency CurrencyCode="GBP"><Unit>1</Unit><ForexBuying/></Currency></Tarih_Date>`;
    expect(parseTcmbXml(emptyTag).rates).toEqual({});
  });

  it("rejects a non-positive Unit", () => {
    const xml = `<Tarih_Date Tarih="03.12.2026"><Currency CurrencyCode="GBP"><Unit>0</Unit><ForexBuying>54</ForexBuying></Currency></Tarih_Date>`;
    expect(parseTcmbXml(xml).rates).toEqual({});
  });

  it("falls back to the US-format date attribute and rejects impossible dates", () => {
    expect(parseTcmbXml(`<Tarih_Date Date="12/03/2026"></Tarih_Date>`).rateDate).toBe("2026-12-03");
    expect(parseTcmbXml(`<Tarih_Date Tarih="31.02.2026" Date="02/31/2026"></Tarih_Date>`).rateDate).toBeNull();
    expect(parseTcmbXml(`<Tarih_Date></Tarih_Date>`).rateDate).toBeNull();
  });

  it("returns nothing for garbage input", () => {
    expect(parseTcmbXml("")).toEqual({ rateDate: null, rates: {} });
    expect(parseTcmbXml("<html>502 Bad Gateway</html>")).toEqual({ rateDate: null, rates: {} });
  });
});
