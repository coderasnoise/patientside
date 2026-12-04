import Link from "next/link";
import { RichText } from "@/components/content/rich-text";
import { Badge } from "./badge";
import { PanelMessage, panelButtonClass, panelCardClass, panelFocusRing, panelInputClass, panelSecondaryButtonClass } from "./ui";
import type { HandbookArticle } from "@/lib/handbook/data";
import { MAX_QUERY_LENGTH, groupByCategory, searchArticles, type SnippetPart } from "@/lib/handbook/search";

// Presentational parts of the handbook (/panel/rehber). The pages load the data (RLS-filtered) and pass it in.

const muted = "text-zinc-700 dark:text-zinc-300";
const titleLink = `rounded-md text-base font-semibold text-zinc-900 underline-offset-4 hover:text-blue-800 hover:underline dark:text-zinc-50 dark:hover:text-gold-200 ${panelFocusRing}`;

function Snippet({ parts }: { parts: SnippetPart[] }) {
  if (parts.length === 0) return null;
  return (
    <p className={`break-words text-sm leading-relaxed ${muted}`}>
      {parts.map((p, i) =>
        p.hit ? (
          <mark key={i} className="rounded-sm bg-gold-200 px-0.5 font-semibold text-blue-950 dark:bg-gold-400/30 dark:text-white">
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </p>
  );
}

export function ArticleCard({ article, isAdmin, snippet }: { article: HandbookArticle; isAdmin: boolean; snippet?: SnippetPart[] }) {
  return (
    <li className={`${panelCardClass} flex flex-col gap-2`}>
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/panel/rehber/${article.slug}`} className={titleLink}>
          {article.title}
        </Link>
        {isAdmin && !article.published ? <Badge tone="zinc">Taslak</Badge> : null}
      </div>
      {snippet ? (
        <>
          <p className="text-xs font-semibold uppercase tracking-wide text-gold-700 dark:text-gold-400">{article.category}</p>
          <Snippet parts={snippet} />
        </>
      ) : article.summary ? (
        <p className={`break-words text-sm ${muted}`}>{article.summary}</p>
      ) : null}
    </li>
  );
}

export function HandbookResults({
  articles,
  query,
  isAdmin,
  deleted,
}: {
  articles: HandbookArticle[];
  query: string;
  isAdmin: boolean;
  deleted: boolean;
}) {
  const notice = deleted ? <PanelMessage kind="success">Madde silindi.</PanelMessage> : null;

  if (query) {
    const hits = searchArticles(articles, query);
    return (
      <div className="flex flex-col gap-4">
        {notice}
        <p role="status" className={`text-sm ${muted}`}>
          &quot;{query}&quot; için {hits.length} sonuç.{" "}
          <Link href="/panel/rehber" className="font-semibold underline underline-offset-2">Tüm maddeler</Link>
        </p>
        {hits.length === 0 ? (
          <p className={`text-base ${muted}`}>
            Eşleşen madde yok. Daha kısa ya da farklı bir kelime deneyin.
            {isAdmin ? " Bu konu eksikse yeni bir madde ekleyebilirsiniz." : " Bu konu eksikse yöneticinize iletin."}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {hits.map((h) => (
              <ArticleCard key={h.article.id} article={h.article} isAdmin={isAdmin} snippet={h.snippet} />
            ))}
          </ul>
        )}
      </div>
    );
  }

  if (articles.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {notice}
        <p className={`text-base ${muted}`}>
          {isAdmin ? "Rehberde henüz madde yok. İlk maddeyi ekleyin." : "Rehberde henüz yayınlanmış madde yok."}
        </p>
      </div>
    );
  }

  const groups = groupByCategory(articles);
  return (
    <div className="flex flex-col gap-8">
      {notice}
      {groups.length > 1 ? (
        <nav aria-label="Bölümler" className="flex flex-wrap gap-2">
          {groups.map((g, i) => (
            <a key={g.category} href={`#bolum-${i}`}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full border border-zinc-400 px-4 text-sm font-semibold text-zinc-800 transition-colors duration-300 ease-brand hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-white ${panelFocusRing}`}>
              {g.category}
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{g.articles.length}</span>
            </a>
          ))}
        </nav>
      ) : null}
      {groups.map((g, i) => (
        <section key={g.category} id={`bolum-${i}`} aria-labelledby={`bolum-${i}-h`} className="flex scroll-mt-20 flex-col gap-3">
          <h2 id={`bolum-${i}-h`} className="text-xs font-semibold uppercase tracking-wide text-gold-700 dark:text-gold-400">
            {g.category}
          </h2>
          <ul className="grid gap-3 lg:grid-cols-2">
            {g.articles.map((a) => (
              <ArticleCard key={a.id} article={a} isAdmin={isAdmin} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}


const dateFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeZone: "Europe/Istanbul" });

export function HandbookArticleView({ article, isAdmin }: { article: HandbookArticle; isAdmin: boolean }) {
  return (
    <article className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <p className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gold-700 dark:text-gold-400">
          {article.category}
          {!article.published ? <Badge tone="zinc">Taslak: çalışanlar görmez</Badge> : null}
        </p>
        <h1 className="heading-5 text-balance break-words text-zinc-900 sm:heading-4 dark:text-white">{article.title}</h1>
        {article.summary ? <p className="text-lg text-zinc-800 dark:text-zinc-200">{article.summary}</p> : null}
        <p className={`text-sm ${muted}`}>Son güncelleme: {dateFormat.format(new Date(article.updatedAt))}</p>
      </header>
      <div className={panelCardClass}>
        <RichText body={article.body} />
      </div>
      {isAdmin ? (
        <Link href={`/panel/rehber/${article.slug}/duzenle`} className={`${panelSecondaryButtonClass} self-start`}>
          Düzenle
        </Link>
      ) : null}
    </article>
  );
}

export function HandbookSearchForm({ query }: { query: string }) {
  return (
    <form action="/panel/rehber" method="get" role="search" className="flex flex-col gap-1">
      <label htmlFor="q" className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
        Rehberde ara
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id="q" name="q" type="search" defaultValue={query} maxLength={MAX_QUERY_LENGTH} autoComplete="off"
          aria-describedby="q-h" className={panelInputClass} />
        <button type="submit" className={`${panelButtonClass} shrink-0`}>
          Ara
        </button>
      </div>
      <p id="q-h" className={`text-sm ${muted}`}>Türkçe harf yazmanız gerekmez: &quot;odeme&quot; de &quot;Ödeme&quot;yi bulur.</p>
    </form>
  );
}
