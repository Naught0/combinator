import { useMe } from "@/hooks/useMe";
import { getLoginUrl } from "@/services/auth";
import { queryKeys } from "@/services/queryKeys";
import { findDeckFilter } from "@/UserDeck/Filters/deckFilters";
import { Button } from "@/components/ui/button";
import { getMoxfieldUserData, getMoxfieldUserExists } from "@/services";
import { UserDeckFilters, UserDecksContainer } from "@/UserDeck";
import { useQuery } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { useParams, useSearchParams } from "react-router";
import { Paginate } from "@/Paginate/Paginate";
import { useEffect, useState } from "react";
import { Error } from "@/Error";
import { Loading } from "@/Loading";
import {
  applyParams,
  removeDefaultParams,
} from "@/UserDeck/hooks/useRemoveDefaultParams";
import { formats } from "@/util/moxfield";
import { Hyperlink } from "@/Hyperlink";
import { IndexBanner } from "@/components/IndexBanner";
import { defaultFormValues } from "@/UserDeckFilterForm";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowUpRightFromSquare,
  faSpinner,
} from "@fortawesome/free-solid-svg-icons";

export function MoxfieldUser() {
  const { userName } = useParams<{ userName: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: me, isLoading: meLoading } = useMe();

  // One "bracket" picker becomes Moxfield's min/max range.
  const { bracket, ...requestParams }: Record<string, string> =
    Object.fromEntries(searchParams);
  if (bracket && bracket !== "any") {
    requestParams.minBracket = bracket;
    requestParams.maxBracket = bracket;
  }
  // A shared link may carry a sort only logged-in users can use.
  const sortFilter = findDeckFilter(searchParams.get("sortType"));
  if (sortFilter?.requiresLogin && !me) delete requestParams.sortType;
  const sorting = !!findDeckFilter(requestParams.sortType ?? null)
    ?.requiresIndex;

  const {
    isLoading: existsLoading,
    isSuccess: userNameExists,
    error: existsError,
  } = useQuery<boolean, AxiosError>({
    queryKey: ["moxfield-user-exists", userName],
    queryFn: () => getMoxfieldUserExists(userName!),
    enabled: !!userName,
    // A 404 is a real answer. Anything else (timeout, 429, upstream hiccup) is
    // likely transient, so retry before telling the user something is wrong.
    retry: (failureCount, error) =>
      error.response?.status !== 404 && failureCount < 2,
    retryDelay: 500,
  });
  const listKey = {
    userName,
    searchParams: removeDefaultParams(
      new URLSearchParams(requestParams),
    ).toString(),
  };
  const listBody = { ...requestParams, authorUserNames: [userName!] };
  const {
    data: storedData,
    isLoading,
    error,
    refetch,
    isRefetching,
  } = useQuery<MoxfieldDecksResults, AxiosError>({
    queryKey: [...queryKeys.moxfieldDecks, listKey],
    queryFn: () => getMoxfieldUserData(listBody),
    enabled: userNameExists && !meLoading,
    retry: (failureCount, e) =>
      ![401, 404].includes(e.response?.status ?? 0) && failureCount < 1,
  });
  // The server answered from its stored copy: show it, and fetch the live list
  // from Moxfield in the background.
  const { data: liveData, isFetching: updating } = useQuery<
    MoxfieldDecksResults,
    AxiosError
  >({
    queryKey: [...queryKeys.moxfieldDecks, { ...listKey, live: true }],
    queryFn: () => getMoxfieldUserData(listBody, true),
    enabled: !!storedData?.cachedAt,
    retry: false,
  });
  const data = liveData ?? storedData;
  const [totalPages, setTotalPages] = useState(data?.totalPages ?? 1);
  useEffect(() => {
    if (data) {
      setTotalPages(data.totalPages);
    }
  }, [data]);
  // An old link can ask for a page past the end of a now shorter list
  const requestedPage = Number(searchParams.get("pageNumber") ?? 1);
  useEffect(() => {
    if (data && requestedPage > data.totalPages) {
      setSearchParams(
        (prev) => applyParams(prev, { pageNumber: String(data.totalPages) }),
        { replace: true },
      );
    }
  }, [data, requestedPage, setSearchParams]);

  if (existsLoading)
    return <Loading size={"lg"} message={`Searching for user on Moxfield`} />;

  if (existsError) {
    if (existsError.response?.status === 404) {
      return <Error message={"User not found"} />;
    }
    return (
      <Error
        code={existsError.response?.status ?? 500}
        message={"Couldn't reach Moxfield. Try again in a moment"}
      />
    );
  }

  return (
    <div className="flex w-full max-w-screen-2xl flex-col gap-3 sm:gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="font-serif text-xl font-bold sm:text-3xl xl:text-4xl">
          {userName}&apos;s decks
        </h1>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-400">
          {data && (
            <>
              <span>
                {data.totalResults} deck{data.totalResults === 1 ? "" : "s"}
              </span>
              <span aria-hidden>·</span>
            </>
          )}
          <Hyperlink
            href={`https://moxfield.com/users/${userName}`}
            target="_blank"
            className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-200"
          >
            View on Moxfield
            <FontAwesomeIcon
              icon={faArrowUpRightFromSquare}
              className="h-3 w-3"
            />
          </Hyperlink>
          {updating && (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 text-xs text-zinc-500"
            >
              <FontAwesomeIcon icon={faSpinner} spin />
              Updating
            </span>
          )}
        </p>
      </div>
      {userName && <UserDeckFilters formats={formats} />}
      {userName && (
        <IndexBanner
          userName={userName}
          considered={data?.considered}
          totalAvailable={data?.totalAvailable}
          sorting={sorting}
          needsScan={requestParams.sortType === "combos"}
          fmt={requestParams.fmt ?? defaultFormValues.fmt}
        />
      )}
      <UserDecksContainer
        pageSize={parseInt(searchParams.get("pageSize") || "12")}
        decks={data?.data}
        loading={isLoading}
      />
      {error && (
        <DeckListMessage
          status={error.response?.status}
          onRetry={() => refetch()}
          retrying={isRefetching}
        />
      )}
      {!error && data && data.data.length === 0 && <NoDecks />}
      <div className="m-auto mt-2 flex w-fit items-center justify-center rounded-full border border-zinc-700 bg-zinc-950/60 p-1">
        <Paginate
          pageIndex={(data?.pageNumber ?? 1) - 1}
          setIndex={(i) =>
            setSearchParams((prev) =>
              applyParams(prev, { pageNumber: String(i + 1) }),
            )
          }
          totalPages={totalPages}
        />
      </div>
    </div>
  );
}

function Notice({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/80 p-6 text-center">
      <p className="font-serif text-xl font-bold md:text-2xl">{title}</p>
      {children}
    </div>
  );
}

function NoDecks() {
  return (
    <Notice title="No decks found">
      <p className="text-sm text-zinc-400 md:text-base">
        Make sure your decks are public on Moxfield
      </p>
    </Notice>
  );
}

function DeckListMessage({
  status,
  onRetry,
  retrying,
}: {
  status?: number;
  onRetry: () => void;
  retrying: boolean;
}) {
  if (status === 404) return <NoDecks />;
  if (status === 401)
    return (
      <Notice title="Log in to see these decks">
        <Button size="sm" onClick={() => window.location.assign(getLoginUrl())}>
          Log in with Discord
        </Button>
      </Notice>
    );
  return (
    <Notice title="Couldn't load decks, try again">
      <Button size="sm" disabled={retrying} onClick={onRetry}>
        Retry
      </Button>
    </Notice>
  );
}
