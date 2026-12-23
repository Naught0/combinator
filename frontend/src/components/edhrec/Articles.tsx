import dayjs from "dayjs";
import { HoverableCard } from "@/HoverableCard";
import { Hyperlink } from "@/Hyperlink";
import type { Article } from "@/services/edhrec";
import { cardKey } from "@/util/commander";
import { Panel } from "./Panel";

function ArticleCard({
  article,
  images,
}: {
  article: Article;
  images: Map<string, string>;
}) {
  const more = article.mention_count - article.mentions.length;
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-xl border border-zinc-700 bg-zinc-900 p-3 transition-colors hover:border-zinc-500">
      <Hyperlink
        href={article.url}
        className="group flex gap-3 text-zinc-100 hover:no-underline"
      >
        {article.image && (
          <img
            src={article.image}
            alt=""
            loading="lazy"
            className="size-20 shrink-0 rounded-lg bg-zinc-800 object-cover"
          />
        )}
        <span className="flex min-w-0 flex-col gap-1">
          <span className="line-clamp-3 break-words font-serif text-base font-bold leading-tight group-hover:text-hit-pink-200">
            {article.title}
          </span>
          <span className="text-xs text-zinc-400">
            {[article.author, dayjs(article.published_at).format("MMM D, YYYY")]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
      </Hyperlink>
      {article.excerpt && (
        <p className="line-clamp-2 text-sm text-zinc-300">{article.excerpt}</p>
      )}
      {(article.about_commander || article.mentions.length > 0) && (
        <p className="mt-auto text-xs leading-5 text-zinc-400">
          {article.mentions.length > 0 ? (
            <>
              Mentions{" "}
              {article.mentions.map((name, i) => (
                <span key={name}>
                  {i > 0 && ", "}
                  <HoverableCard
                    cardName={name}
                    image={images.get(cardKey(name))}
                    className="inline"
                  />
                </span>
              ))}
              {more > 0 && ` and ${more} more of your cards`}
            </>
          ) : (
            "Features your commander"
          )}
        </p>
      )}
    </li>
  );
}

export function Articles({
  articles,
  cards,
  loading,
}: {
  articles: Article[];
  cards: DeckCard[];
  loading: boolean;
}) {
  const images = new Map(cards.map((c) => [cardKey(c.name), c.image]));
  return (
    <Panel
      title="Worth a read"
      aside={
        <Hyperlink href="https://edhrec.com/articles">More on EDHREC</Hyperlink>
      }
    >
      {articles.length > 0 ? (
        <ul className="grid list-none grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {articles.map((a) => (
            <ArticleCard key={a.url} article={a} images={images} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-zinc-400">
          {loading
            ? "Looking for articles…"
            : "No recent articles mention this deck's cards"}
        </p>
      )}
    </Panel>
  );
}
