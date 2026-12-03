export function FormattingHelp() {
  return (
    <details className="rounded-lg border border-zinc-300 p-4 text-sm text-zinc-800 dark:border-zinc-700 dark:text-zinc-200">
      <summary className="cursor-pointer font-medium text-zinc-900 dark:text-zinc-100">
        Desteklenen biçimlendirme
      </summary>
      <div className="mt-3 flex flex-col gap-2">
        <p>Yalnızca aşağıdakiler çalışır. Başka her şey düz yazı olarak gösterilir (HTML dahil).</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Paragraflar: aralarında boş satır bırakın.</li>
          <li>
            Başlıklar: satır başına <code>## Başlık</code> veya <code>### Alt başlık</code> yazın (diyezden sonra boşluk).
          </li>
          <li>
            Madde listesi: her satır <code>- </code> (tire ve boşluk) ile başlar.
          </li>
          <li>
            Kalın: <code>**kalın yazı**</code>
          </li>
          <li>
            Bağlantı: <code>[bağlantı metni](https://ornek.com)</code>. Yalnızca http ve https adresleri çalışır.
          </li>
        </ul>
        <p>Kaydetmeden önce sayfayı kaydedip &quot;Önizleme&quot; ile kontrol edebilirsiniz.</p>
      </div>
    </details>
  );
}
