import { useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import useOnclickOutside from "react-cool-onclickoutside";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faGear } from "@fortawesome/free-solid-svg-icons";
import { faDiscord } from "@fortawesome/free-brands-svg-icons";
import { toast } from "sonner";
import { useMe } from "../hooks/useMe";
import { getLoginUrl, logout } from "../services/auth";
import { SettingsDialog } from "../SettingsDialog";
import { Avatar } from "./Avatar";

export function AccountMenu() {
  const { data: me, isLoading, isError, refetch } = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const ref = useOnclickOutside(() => setOpen(false));
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const logoutMutation = useMutation({
    mutationFn: () => logout(queryClient),
    onSuccess: () => navigate("/"),
    onError: () => toast.error("Couldn't log out"),
  });

  useEffect(() => {
    const login = params.get("login");
    if (login !== "deleted" && login !== "failed") return;
    if (login === "deleted") toast.info("That account was deleted");
    else toast.error("Discord login didn't complete");
    const next = new URLSearchParams(params);
    next.delete("login");
    setParams(next, { replace: true });
  }, [params, setParams]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (isLoading) return null;

  if (isError)
    return (
      <button
        onClick={() => refetch()}
        className="flex h-11 items-center gap-2 rounded-full border border-zinc-700 bg-zinc-800 px-4 text-sm text-zinc-200 transition-colors hover:border-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
      >
        Couldn&apos;t load account. Retry
      </button>
    );

  const itemClass =
    "block w-full px-4 py-2 text-left text-sm text-zinc-200 no-underline transition-colors hover:bg-zinc-700 hover:text-white focus-visible:bg-zinc-700 focus-visible:outline-none";

  return (
    <div ref={ref} className="relative">
      <button
        ref={triggerRef}
        aria-label={me ? "Account menu" : "Menu"}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 w-11 items-center justify-center rounded-full border border-zinc-700 bg-zinc-800 p-0.5 text-xl text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
      >
        {me ? (
          <Avatar
            url={me.avatar_url}
            name={me.username}
            className="h-full w-full"
          />
        ) : (
          <FontAwesomeIcon icon={faGear} />
        )}
      </button>
      {open && (
        <div
          id={menuId}
          className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-lg border border-zinc-700 bg-zinc-800 shadow-xl"
        >
          {me ? (
            <>
              <div className="border-b border-zinc-700 px-4 py-3">
                <p className="text-xs text-zinc-400">Signed in as</p>
                <p className="truncate text-sm font-semibold text-zinc-100">
                  {me.username}
                </p>
              </div>
              <Link
                to="/my-decks"
                className={itemClass}
                onClick={() => setOpen(false)}
              >
                My Decks
              </Link>
              <Link
                to="/account"
                className={itemClass}
                onClick={() => setOpen(false)}
              >
                Account
              </Link>
            </>
          ) : (
            <a
              href={getLoginUrl()}
              className={`${itemClass} flex items-center gap-2 text-white`}
            >
              <FontAwesomeIcon
                icon={faDiscord}
                className="h-4 w-4 text-[#7983f5]"
              />
              Log in with Discord
            </a>
          )}
          <button
            className={itemClass}
            onClick={() => {
              setOpen(false);
              setSettingsOpen(true);
            }}
          >
            Settings
          </button>
          {me && (
            <button
              className={itemClass}
              onClick={() => {
                setOpen(false);
                logoutMutation.mutate();
              }}
            >
              Log out
            </button>
          )}
        </div>
      )}
      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
