const COLORS = ["bg-orange-100 text-orange-800", "bg-sky-100 text-sky-800", "bg-emerald-100 text-emerald-800", "bg-violet-100 text-violet-800", "bg-rose-100 text-rose-800"];

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("");
  const color = COLORS[name.length % COLORS.length];
  return (
    <span className={`grid shrink-0 place-items-center rounded-full font-semibold ${color}`} style={{ width: size, height: size, fontSize: size / 2.6 }}>
      {initials}
    </span>
  );
}
