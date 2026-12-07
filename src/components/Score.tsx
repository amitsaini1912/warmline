export function Score({ value }: { value: number }) {
  const tone = value >= 40 ? "bg-green-50 text-green-700 border-green-200" : value >= 20 ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-stone-50 text-stone-500 border-line";
  return <span className={`inline-flex h-fit min-w-11 justify-center self-start rounded-md border px-2 py-1 text-sm font-semibold tabular-nums ${tone}`}>{value}</span>;
}
