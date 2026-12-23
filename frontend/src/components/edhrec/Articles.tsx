import dayjs from "dayjs";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faUpRightFromSquare } from "@fortawesome/free-solid-svg-icons";
import { HoverableCard } from "@/HoverableCard";
import { Hyperlink } from "@/Hyperlink";
import type { Article } from "@/services/edhrec";
import { cardKey } from "@/util/commander";
import { Panel } from "./Panel";

function ArticleCard({ article, image }: { article: Article; image?: string }) {
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-xl border border-zinc-700 bg-zinc-900 p-3">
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
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-hit-pink-200">
            EDHREC article
            <FontAwesomeIcon
              icon={faUpRightFromSquare}
              className="h-2.5 w-2.5"
            />
          </span>
          <span className="line-clamp-3 break-words font-serif text-base font-bold leading-tight group-hover:underline">
            {article.title}
          </span>
          <span className="text-xs text-zinc-400">
            {[
              article.author && `By ${article.author}`,
              dayjs(article.published_at).format("MMM D, YYYY"),
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
      </Hyperlink>
      {article.excerpt && (
        <p className="line-clamp-2 text-sm text-zinc-300">{article.excerpt}</p>
      )}
      <p className="mt-auto text-xs text-zinc-400">
        Related to{" "}
        <HoverableCard
          cardName={article.about}
          image={image}
          className="inline"
        />
      </p>
    </li>
  );
}

export function Articles({
  articles,
  cards,
}: {
  articles: Article[];
  cards: DeckCard[];
}) {
  if (articles.length === 0) return null;
  const images = new Map(cards.map((c) => [cardKey(c.name), c.image]));
  return (
    <Panel
      title="Articles from EDHREC"
      aside="Written by EDHREC's authors, about cards in your deck"
    >
      <ul className="grid list-none grid-cols-1 gap-3 md:grid-cols-2">
        {articles.map((a) => (
          <ArticleCard
            key={a.url}
            article={a}
            image={images.get(cardKey(a.about))}
          />
        ))}
      </ul>
    </Panel>
  );
}
