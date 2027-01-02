// Cloudflare Pages runs this for /deck/:source/:deckId. Sites that show link
// previews don't run our JavaScript, so the deck's go in the HTML here.
const API = "https://api.mtgcombinator.com";
const TIMEOUT_MS = 1000;

type Preview = {
  title: string;
  description: string | null;
  image: string | null;
};
type Context = {
  params: { source: string; deckId: string };
  next: () => Promise<Response>;
};
type Element = {
  setAttribute(name: string, value: string): void;
  setInnerContent(text: string): void;
  append(content: string, options: { html: boolean }): void;
};
// Built into Cloudflare's runtime
declare class HTMLRewriter {
  on(selector: string, handler: { element(el: Element): void }): this;
  transform(page: Response): Response;
}

/** Null when we haven't stored the deck, or the server is slow or down */
async function getPreview({ source, deckId }: Context["params"]) {
  const path = [source, deckId].map(encodeURIComponent).join("/");
  try {
    const res = await fetch(`${API}/api/deck/${path}/link-preview`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return res.ok ? ((await res.json()) as Preview) : null;
  } catch {
    return null;
  }
}

export const onRequest = async ({ params, next }: Context) => {
  const [page, deck] = await Promise.all([next(), getPreview(params)]);
  if (!deck) return page;

  const { title, description, image } = deck;
  const content = (value: string | null) => ({
    element: (el: Element) => {
      if (value) el.setAttribute("content", value);
    },
  });
  return new HTMLRewriter()
    .on("title", { element: (el) => el.setInnerContent(title) })
    .on('meta[property="og:title"]', content(title))
    .on('meta[property="og:description"]', content(description))
    .on('meta[name="twitter:card"]', content(image && "summary_large_image"))
    .on("head", {
      element: (el) => {
        if (image)
          el.append(
            `<meta property="og:image" content="${encodeURI(image)}" />`,
            {
              html: true,
            },
          );
      },
    })
    .transform(page);
};
