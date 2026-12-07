import "server-only";
import ExcelJS from "exceljs";
import type { TemplateCell } from "./formats";

/** An .xlsx with one sheet in Voicollo's template columns; numbers stay numbers. */
export async function templateXlsx(header: readonly string[], rows: TemplateCell[][], sheet = "Бүтээгдэхүүн") {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "ТАЛ";
  workbook.created = new Date(0); // stable bytes for the same catalog
  const ws = workbook.addWorksheet(sheet);
  ws.addRow([...header]);
  ws.getRow(1).font = { bold: true };
  for (const row of rows) ws.addRow(row.map((cell) => (cell === null ? undefined : cell)));
  ws.columns.forEach((column, i) => {
    column.width = Math.min(48, Math.max(10, String(header[i] ?? "").length + 2));
  });
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
