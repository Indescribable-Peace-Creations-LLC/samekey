export type CsvParseResult =
  | { ok: true; headers: string[]; rows: Record<string, string>[] }
  | { ok: false; error: string; row?: number };

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

export function parseCsv(input: string): CsvParseResult {
  const text = stripBom(input);
  if (text.trim() === "") {
    return { ok: true, headers: [], rows: [] };
  }

  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;
  let i = 0;
  let line = 1;

  const pushField = () => {
    row.push(field);
    field = "";
  };
  const pushRow = () => {
    if (row.length === 1 && row[0] === "" && rows.length > 0) {
      row = [];
      return;
    }
    rows.push(row);
    row = [];
  };

  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      if (ch === "\n") line += 1;
      field += ch;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (ch === ",") {
      pushField();
      i += 1;
      continue;
    }
    if (ch === "\r") {
      pushField();
      pushRow();
      i += text[i + 1] === "\n" ? 2 : 1;
      line += 1;
      continue;
    }
    if (ch === "\n") {
      pushField();
      pushRow();
      i += 1;
      line += 1;
      continue;
    }
    field += ch;
    i += 1;
  }

  if (inQuotes) {
    return { ok: false, error: `Unclosed quote in CSV near line ${line}.`, row: line };
  }
  if (field !== "" || row.length > 0) {
    pushField();
    pushRow();
  }

  if (rows.length === 0) {
    return { ok: true, headers: [], rows: [] };
  }

  const headers = rows[0].map((h) => h.trim());
  if (headers.every((h) => h === "")) {
    return { ok: false, error: "CSV header row is empty." };
  }

  const data: Record<string, string>[] = [];
  for (let r = 1; r < rows.length; r += 1) {
    const values = rows[r];
    if (values.every((v) => v.trim() === "")) continue;
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      record[header] = values[idx] ?? "";
    });
    data.push(record);
  }
  return { ok: true, headers, rows: data };
}

export function csvEscape(value: string): string {
  const needsQuotes = /[",\r\n]/.test(value);
  const escaped = value.replace(/"/g, '""');
  return needsQuotes ? `"${escaped}"` : escaped;
}

export function csvSafeCell(value: string): string {
  if (/^[=+\-@]/.test(value)) return `'${value}`;
  return value;
}

export function toCsv(headers: string[], rows: string[][]): string {
  const lines = [
    headers.map(csvEscape).join(","),
    ...rows.map((row) => row.map((cell) => csvEscape(csvSafeCell(cell))).join(",")),
  ];
  return `${lines.join("\r\n")}\r\n`;
}
