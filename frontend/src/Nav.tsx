import { Link } from "react-router";
import logo from "./images/logo.svg";
import { useQueryClient } from "@tanstack/react-query";
import { SettingsButton } from "./SettingsButton";
import { Button } from "./components/ui/button";
import { useMe } from "./hooks/useMe";
import { loginUrl, logout } from "./services/auth";

export default function Nav() {
  const { data: me, isLoading } = useMe();
  const queryClient = useQueryClient();

  return (
    <div className="relative flex w-full flex-row flex-wrap items-center justify-center gap-3 px-14">
      <div className="absolute right-0 top-0 flex flex-row items-center gap-2">
        {!isLoading &&
          (me ? (
            <>
              {me.avatar_url && (
                <img
                  src={me.avatar_url}
                  alt=""
                  className="h-8 w-8 rounded-full"
                />
              )}
              <span className="hidden text-sm text-zinc-200 sm:inline">
                {me.username}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => logout(queryClient)}
              >
                Log out
              </Button>
            </>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={() => window.location.assign(loginUrl)}
            >
              Log in with Discord
            </Button>
          ))}
        <SettingsButton />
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
