import { Link } from "react-router";
import logo from "./images/logo.svg";
import { AccountMenu } from "./components/AccountMenu";

export default function Nav() {
  return (
    <div className="relative flex w-full flex-col items-start gap-1 pr-14 sm:flex-row sm:flex-wrap sm:items-center sm:justify-center sm:gap-3 sm:px-14">
      <div className="absolute right-0 top-0 flex flex-row items-center gap-2">
        <AccountMenu />
      </div>
      <div className="flex flex-row items-center gap-2">
        <Link
          to="/"
          className="inline-flex font-serif text-2xl font-medium text-white no-underline sm:text-3xl md:text-4xl"
        >
          <span className="inline-flex flex-wrap items-center">
            <span className="inline-flex items-center gap-1">
              <img className="w-5 sm:w-9" src={logo} alt="" width={32} />
              <span className="text-hit-pink-300">mtg</span>
            </span>
            <wbr />
            combinator
          </span>
        </Link>
      </div>
      <p className="text-sm italic text-zinc-300 sm:text-base">
        infinite combos, finite brain cells
      </p>
    </div>
  );
}
