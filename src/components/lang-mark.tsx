import type { Lang } from "@/lib/engines/types";
import { LANG_META } from "@/lib/langs";

export function LangMark({ lang, size = 28 }: { lang: Lang; size?: number }) {
  const m = LANG_META[lang];
  const text = m.mark;
  return (
    <span
      aria-hidden
      className="inline-grid shrink-0 place-items-center rounded-[28%] font-mono font-bold leading-none"
      style={{
        width: size,
        height: size,
        background: m.color,
        color: "var(--surface)",
        fontSize: size * (text.length > 2 ? 0.3 : text.length > 1 ? 0.4 : 0.5),
        fontStyle: lang === "dax" ? "italic" : undefined,
      }}
    >
      {text}
    </span>
  );
}
