import { TABLES } from "@/lib/data/model";
import { buildReportWorkbook, buildWorkbook, REPORT_NAME, tableToCsv, WORKBOOK_NAME } from "@/lib/data/export";

// Built once at deploy time; served as static files.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return [{ file: WORKBOOK_NAME }, { file: REPORT_NAME }, ...TABLES.map((t) => ({ file: `${t.name}.csv` }))];
}

const COMMON = {
  "Access-Control-Allow-Origin": "*",
  "Cache-Control": "public, max-age=3600",
};

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (file === WORKBOOK_NAME || file === REPORT_NAME) {
    return new Response(Buffer.from(file === REPORT_NAME ? buildReportWorkbook() : buildWorkbook()), {
      headers: {
        ...COMMON,
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${file}"`,
      },
    });
  }
  const table = TABLES.find((t) => `${t.name}.csv` === file);
  if (!table) return new Response("Not found", { status: 404 });
  return new Response(tableToCsv(table), {
    headers: {
      ...COMMON,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `inline; filename="${table.name}.csv"`,
    },
  });
}
