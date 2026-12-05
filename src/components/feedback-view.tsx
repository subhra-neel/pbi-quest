import { inline } from "./markdown";

/** The specifics of a wrong answer (what differs) and how to fix it. */
export function FeedbackDetails({ details, tips, className = "" }: { details?: string[]; tips?: string[]; className?: string }) {
  if (!details?.length && !tips?.length) return null;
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
    </div>
  );
}
