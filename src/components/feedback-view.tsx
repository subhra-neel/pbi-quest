import { inline } from "./markdown";

/** The specifics of a wrong answer (what differs) and how to fix it. */
export function FeedbackDetails({ details, tips, glossaryHref, className = "" }: { details?: string[]; tips?: string[]; glossaryHref?: string; className?: string }) {
  if (!details?.length && !tips?.length && !glossaryHref) return null;
  return (
    <div className={`flex max-w-[72ch] flex-col gap-2 text-[14px] ${className}`}>
      {details && details.length > 0 && (
        <ul className="flex list-disc flex-col gap-1 pl-5 prose-lite">
          {details.map((d, i) => (
            <li key={i}>{inline(d)}</li>
          ))}
        </ul>
      )}
      {tips && tips.length > 0 && (
        <div>
          <div className="text-[13px] font-semibold">How to fix it</div>
          <ul className="mt-0.5 flex list-disc flex-col gap-1 pl-5 text-muted prose-lite">
            {tips.slice(0, 4).map((t, i) => (
              <li key={i}>{inline(t)}</li>
            ))}
          </ul>
        </div>
      )}
      {glossaryHref && (
        <a href={glossaryHref} target="_blank" rel="noopener" className="text-[13px] font-semibold underline underline-offset-2">
          More on this error: why it happens and how to fix it (opens the error glossary)
        </a>
      )}
    </div>
  );
}
