import { ReactNode } from "react";
import { fmtUnits } from "@/lib/review";

export interface MistakeRow {
  key: string | number;
  situation: ReactNode;
  given: string;
  correct: string;
  ev?: number;
  /** one more column, when the table is given a name for it; on a narrow page it goes under the situation */
  extra?: ReactNode;
  title?: string;
}

/** What came up, what you did and what was right, as printed on the receipt at the end of a session. */
export function MistakeTable({ rows, extra, large }: { rows: MistakeRow[]; extra?: string; large?: boolean }) {
  const costed = rows.some((r) => r.ev !== undefined);
  return (
    <table
      className={`w-full text-left [&_td:not(:last-child)]:pr-3 [&_td]:align-baseline [&_th:not(:last-child)]:pr-3 [&_th]:font-normal ${
        large ? "text-sm @lg:text-base [&_td]:py-2 [&_th]:pb-2 [&_th]:text-sm [&_tr]:border-b [&_tr]:border-dashed [&_tr]:border-ink/35 [&_tbody_tr:last-child]:border-0" : "text-xs [&_td]:py-1 [&_th]:pb-1"
      }`}
    >
      <thead className="text-ink/75">
        <tr>
          <th>Situation</th>
          <th>You</th>
          <th>Correct</th>
          {extra && <th className="hidden @lg:table-cell">{extra}</th>}
          {costed && <th className="whitespace-nowrap text-right">EV lost</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} title={r.title}>
            <td>
              {r.situation}
              {extra && r.extra && <div className="text-xs text-ink/75 @lg:hidden">{r.extra}</div>}
            </td>
            <td className="text-neg">{r.given}</td>
            <td className="font-semibold text-pos">{r.correct}</td>
            {extra && <td className="hidden text-sm text-ink/75 @lg:table-cell">{r.extra}</td>}
            {costed && <td className={`whitespace-nowrap text-right font-pencil leading-none ${large ? "text-xl @lg:text-2xl" : "text-base"}`}>{r.ev === undefined ? "" : fmtUnits(r.ev)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
