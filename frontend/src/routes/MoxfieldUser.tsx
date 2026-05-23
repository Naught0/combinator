import { BackToSearch } from "@/BackToSearch";
import { getMoxfieldUserData, getMoxfieldUserExists } from "@/services";
import { UserDeckFilters, UserDecksContainer } from "@/UserDeck";
import { useQuery } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { useParams, useSearchParams } from "react-router";
import { Paginate } from "@/Paginate/Paginate";
import { useEffect, useState } from "react";
import { Error } from "@/Error";
import { Loading } from "@/Loading";
import { removeDefaultParams } from "@/UserDeck/hooks/useRemoveDefaultParams";
import { formats } from "@/util/moxfield";
import { Hyperlink } from "@/Hyperlink";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowUpRightFromSquare } from "@fortawesome/free-solid-svg-icons";

export function MoxfieldUser() {
  const { userName } = useParams<{ userName: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const {
    isLoading: existsLoading,
    isSuccess: userNameExists,
    isError: userNameNotFound,
  } = useQuery({
    queryKey: ["moxfield-user-exists", userName],
    queryFn: () => getMoxfieldUserExists(userName!),
    enabled: !!userName,
  });
  const { data, isLoading, isError } = useQuery<
    MoxfieldDecksResults,
    AxiosError
  >({
    queryKey: [
      "moxfield-decks",
      {
        userName,
        searchParams: removeDefaultParams(
          new URLSearchParams(Object.fromEntries(searchParams)),
        ).toString(),
      },
    ], // TODO: Make this less icky
    queryFn: () =>
      getMoxfieldUserData({
        ...Object.fromEntries(searchParams),
        authorUserNames: [userName!],
      }),
    enabled: userNameExists,
  });
  const [totalPages, setTotalPages] = useState(data?.totalPages ?? 1);
  useEffect(() => {
    if (data) {
      setTotalPages(data.totalPages);
    }
  }, [data]);

  if (existsLoading)
    return <Loading size={"lg"} message={`Searching for user on Moxfield`} />;

  if (userNameNotFound && !data) {
    return <Error message={"User not found"} />;
  }

  return (
    <div className="flex max-w-screen-2xl flex-col gap-3">
      <div>
        <BackToSearch />
      </div>
      <h1 className="font-serif text-3xl xl:text-4xl">{userName}'s decks</h1>
      <div>
        <Hyperlink
          className="inline-flex items-center gap-2 text-sm text-zinc-400"
          href={`https://moxfield.com/users/${userName}`}
          target="_blank"
        >
          <span>View user on Moxfield</span>
          <FontAwesomeIcon
            className="text-sm"
            icon={faArrowUpRightFromSquare}
          />
        </Hyperlink>
      </div>
      {userName && (
        <div className="mb-3">
          <UserDeckFilters formats={formats} />
        </div>
      )}
      <UserDecksContainer
        pageSize={parseInt(searchParams.get("pageSize") || "12")}
        decks={data?.data}
        loading={isLoading}
      />
      {isError && (
        <div>
          <p className="text-xl font-bold md:text-2xl">No decks found</p>
          <p className="text-sm italic text-gray-300 md:text-base">
            Make sure your decks are public on Moxfield
          </p>
        </div>
      )}
      <div className="m-auto mt-6 flex w-fit items-center justify-center rounded-lg border border-zinc-600 bg-zinc-800 p-2">
        <Paginate
          pageIndex={(data?.pageNumber ?? 1) - 1}
          setIndex={(i) =>
            setSearchParams((prev) => {
              const pageNumber = i + 1;
              prev.set("pageNumber", String(pageNumber));
              return prev;
            })
          }
          totalPages={totalPages}
        />
      </div>
    </div>
  );
}
