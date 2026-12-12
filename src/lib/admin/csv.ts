// 管理画面の CSV 出力

export type CsvValue = string | number | null | undefined;

/** CSV の1セルを作る（数式として解釈されないようにし、必要なら引用符で囲む） */
export function csvCell(value: CsvValue): string {
  if (value === null || value === undefined) return '';
  let s = String(value);
  // 表計算ソフトで数式として動かないよう、記号で始まる文字列の先頭に ' を付ける
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** 行の一覧を CSV にする（Excel で文字化けしないよう先頭に BOM を付ける） */
export function toCsv(rows: CsvValue[][]): string {
  return '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** CSV をダウンロードさせる応答 */
export function csvResponse(body: string, fileName: string): Response {
  return new Response(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Cache-Control': 'no-store',
    },
  });
}
