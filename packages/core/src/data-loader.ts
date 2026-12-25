import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { parse as parseCsv } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import { safeResolve } from './path-safety.js';

export type DataRow = Record<string, string | number | boolean>;

export async function loadCsvData(filePath: string): Promise<DataRow[]> {
  const raw = await readFile(filePath, 'utf-8');
  const records = parseCsv(raw, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as Array<Record<string, string>>;

  return records.map((row) => {
    const out: DataRow = {};
    for (const [k, v] of Object.entries(row)) {
      out[k] = v;
    }
    return out;
  });
}

function cellToPrimitive(value: ExcelJS.CellValue): string | number | boolean {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object' && 'result' in value && value.result !== undefined) {
    return cellToPrimitive(value.result as ExcelJS.CellValue);
  }
  if (typeof value === 'object' && 'text' in value && typeof value.text === 'string') {
    return value.text;
  }
  return String(value);
}

export async function loadExcelData(filePath: string, sheetName?: string): Promise<DataRow[]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const sheet = sheetName ? workbook.getWorksheet(sheetName) : workbook.worksheets[0];
  if (!sheet) {
    throw new Error(`Worksheet "${sheetName ?? '(first)'}" not found in ${filePath}`);
  }

  const headers: string[] = [];
  const headerRow = sheet.getRow(1);
  headerRow.eachCell((cell, colNumber) => {
    headers[colNumber - 1] = String(cellToPrimitive(cell.value)).trim();
  });

  const rows: DataRow[] = [];
  for (let rowIdx = 2; rowIdx <= sheet.rowCount; rowIdx++) {
    const row = sheet.getRow(rowIdx);
    const record: DataRow = {};
    let hasValue = false;
    for (let colIdx = 0; colIdx < headers.length; colIdx++) {
      const header = headers[colIdx];
      if (!header) continue;
      const val = cellToPrimitive(row.getCell(colIdx + 1).value);
      if (val !== '') hasValue = true;
      record[header] = val;
    }
    if (hasValue) rows.push(record);
  }
  return rows;
}

export async function loadTestData(
  projectDir: string,
  relPath: string,
  sheetName?: string,
): Promise<DataRow[]> {
  const fullPath = safeResolve(projectDir, relPath, 'Test Data filePath');
  const ext = extname(fullPath).toLowerCase();
  if (ext === '.csv') {
    return loadCsvData(fullPath);
  }
  if (ext === '.xlsx') {
    return loadExcelData(fullPath, sheetName);
  }
  throw new Error(`Unsupported Test Data format "${ext}". Expected .csv or .xlsx`);
}
