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
