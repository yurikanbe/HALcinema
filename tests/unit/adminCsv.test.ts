import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from '@/lib/admin/csv';

// 管理画面の CSV
describe('csvCell', () => {
  it('カンマ・改行・引用符を含む値は引用符で囲む', () => {
    expect(csvCell('普通の値')).toBe('普通の値');
    expect(csvCell('A1,A2')).toBe('"A1,A2"');
    expect(csvCell('1行目\n2行目')).toBe('"1行目\n2行目"');
    expect(csvCell('「"引用"」')).toBe('"「""引用""」"');
  });

  it('数式として動く記号で始まる文字列は先頭に \' を付ける', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+81')).toBe("'+81");
    expect(csvCell('@user')).toBe("'@user");
  });

  it('数値と空の値はそのまま出す', () => {
    expect(csvCell(-100)).toBe('-100');
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
  });
});

describe('toCsv', () => {
  it('先頭に BOM を付け、行を CRLF でつなぐ', () => {
    expect(toCsv([['a', 1], ['b', 2]])).toBe('\uFEFFa,1\r\nb,2\r\n');
  });
});
