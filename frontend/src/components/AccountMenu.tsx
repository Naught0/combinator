import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import useOnclickOutside from "react-cool-onclickoutside";
import { FaDiscord } from "react-icons/fa";
import { toast } from "sonner";
import { useMe } from "../hooks/useMe";
import { loginUrl, logout } from "../services/auth";

export function Avatar({
  url,
  name,
  className = "h-10 w-10",
}: {
  url: string | null;
  name: string;
  className?: string;
}) {
  if (url)
    return (
      <img
        src={url}
        alt=""
        className={`${className} rounded-full object-cover`}
      />
    );
  return (
    <span
      className={`${className} flex items-center justify-center rounded-full bg-matisse-600 font-semibold uppercase text-zinc-50`}
    >
      {name.charAt(0)}
    </span>
  );
}

export function AccountMenu() {
  const { data: me, isLoading } = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const ref = useOnclickOutside(() => setOpen(false));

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
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (isLoading) return null;

  if (!me)
    return (
      <a
        href={loginUrl}
        className="flex h-11 items-center gap-2 rounded-full bg-[#5865F2] px-4 text-sm font-medium text-white no-underline shadow-sm transition-colors hover:bg-[#4752c4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
      >
        <FaDiscord className="h-5 w-5" aria-hidden />
        <span className="hidden sm:inline">Log in with Discord</span>
        <span className="sm:hidden">Log in</span>
      </a>
    );

  const itemClass =
    "block w-full px-4 py-2 text-left text-sm text-zinc-200 no-underline transition-colors hover:bg-zinc-700 hover:text-white focus-visible:bg-zinc-700 focus-visible:outline-none";

  return (
    <div ref={ref} className="relative">
      <button
        aria-label="Account menu"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 w-11 items-center justify-center rounded-full border border-zinc-700 bg-zinc-800 p-0.5 transition-colors hover:border-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
      >
        <Avatar
          url={me.avatar_url}
          name={me.username}
          className="h-full w-full"
        />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-lg border border-zinc-700 bg-zinc-800 shadow-xl"
        >
          <div className="border-b border-zinc-700 px-4 py-3">
            <p className="text-xs text-zinc-400">Signed in as</p>
            <p className="truncate text-sm font-semibold text-zinc-100">
              {me.username}
            </p>
          </div>
          <Link
            role="menuitem"
            to="/account"
            className={itemClass}
            onClick={() => setOpen(false)}
          >
            Account
          </Link>
          <button
            role="menuitem"
            className={itemClass}
            onClick={async () => {
              setOpen(false);
              await logout(queryClient);
              navigate("/");
            }}
          >
            Log out
          </button>
        </div>
      )}
    </div>
  );
}
