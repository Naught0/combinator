import { Hyperlink } from "./Hyperlink";
import { Waves } from "./Waves";

const ResourceColumn = ({
  children,
  title,
}: React.PropsWithChildren<{ title: string }>) => {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-base font-bold">{title}</h3>
      {children}
    </div>
  );
};

const PoweredBy = ({
  href,
  name,
  role,
  icon,
}: {
  href: string;
  name: string;
  role: string;
  icon: string;
}) => (
  <Hyperlink
    href={href}
    className="flex flex-1 flex-col gap-1 rounded-xl border border-zinc-700 bg-zinc-900/60 px-3 py-3 text-center no-underline transition-colors hover:border-matisse-500 hover:bg-matisse-600/10 hover:no-underline"
  >
    <span className="font-serif text-base font-bold text-zinc-50">
      <img
        src={icon}
        alt=""
        width={16}
        height={16}
        className="mr-1.5 box-content inline-block size-4 select-none rounded bg-white/20 p-0.5 align-[-0.3em]"
      />
      {name}
    </span>
    <span className="text-xs text-zinc-400">{role}</span>
  </Hyperlink>
);

export const Footer = () => {
  return (
    <footer className="mt-12 flex w-full flex-col items-center justify-start bg-zinc-950 pb-36">
      <Waves />

      <div className="flex w-full max-w-screen-md flex-col gap-3 text-sm">
        <div className="flex w-full flex-col gap-6 pt-24 md:pt-36">
          <section className="mx-2 flex flex-col items-center gap-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-zinc-400">
              Powered by
            </h2>
            <div className="flex w-full flex-col gap-3 sm:flex-row">
              <PoweredBy
                href="https://commanderspellbook.com/"
                name="Commander's Spellbook"
                icon="/commanderspellbook-icon.ico"
                role="Every combo you see"
              />
              <PoweredBy
                href="https://moxfield.com/"
                name="Moxfield"
                icon="/moxfield-icon.png"
                role="Your decks & profiles"
              />
              <PoweredBy
                href="https://scryfall.com/"
                name="Scryfall"
                icon="/scryfall-icon.png"
                role="Card data & images"
              />
            </div>
          </section>
          <div className="flex flex-grow flex-row flex-wrap justify-evenly gap-6">
            <ResourceColumn title={"MTG Resources"}>
              <p>
                <Hyperlink href="https://www.mtggoldfish.com/" className="">
                  MTGGoldfish
                </Hyperlink>
              </p>
              <p>
                <Hyperlink href="https://archidekt.com/">Archidekt</Hyperlink>
              </p>
              <p>
                <Hyperlink href="https://edhrec.com/">EDHREC</Hyperlink>
              </p>
              <p>
                <a
                  href="https://mana.andrewgioia.com/index.html"
                  rel="noreferrer"
                  target="_blank"
                >
                  Mana Icons
                </a>
              </p>
            </ResourceColumn>
            <ResourceColumn title={"About"}>
              <p>
                <a href="https://jamese.dev" rel="noreferrer" target="_blank">
                  @naught0 - author
                </a>
              </p>
              <p>
                <Hyperlink href="https://github.com/naught0/combinator">
                  Source
                </Hyperlink>
              </p>
              <p>
                Feedback: <a href="mailto:contact@jamese.dev">email me</a>
              </p>
            </ResourceColumn>
          </div>
        </div>
        <div className="flex flex-col items-center gap-1 p-6">
          <p>
            <b>mtgcombinator</b> is in no way associated with{" "}
            <a href="https://company.wizards.com">Wizards of the Coast</a> nor
            any of the linked MTG Resources
          </p>
        </div>
      </div>
    </footer>
  );
};
