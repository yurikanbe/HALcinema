// 予約をカレンダーに追加するための .ics（ブラウザとサーバーの両方で使う）

export interface CalendarEventInput {
  bookingNumber: string;
  movieTitle: string;
  startTime: Date | string;
  endTime: Date | string;
  location: string;
  seatLabels: string[];
  url?: string | null;
}

/** Date を .ics の UTC 時刻（20261213T010000Z）にする */
function icsTime(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** .ics の文字列として使えるように記号を逃がす */
function escapeText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
}

/** 75バイトを超える行を折り返す（日本語が途中で切れないよう文字単位で数える） */
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > (parts.length === 0 ? 75 : 74)) {
      parts.push(current);
      current = '';
      bytes = 0;
    }
    current += char;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

/** 予約1件分の .ics を作る */
export function buildBookingIcs(input: CalendarEventInput, now: Date = new Date()): string {
  const start = new Date(input.startTime);
  const end = new Date(input.endTime);
  const description = [
    `予約番号: ${input.bookingNumber}`,
    `座席: ${input.seatLabels.join(' ')}`,
    '当日は電子チケットの QR コードを入口でご提示ください。',
    ...(input.url ? [input.url] : []),
  ].join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HAL CINEMA//Booking//JA',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${input.bookingNumber}@halcinema`,
    `DTSTAMP:${icsTime(now)}`,
    `DTSTART:${icsTime(start)}`,
    `DTEND:${icsTime(end)}`,
    `SUMMARY:${escapeText(`【HAL CINEMA】${input.movieTitle}`)}`,
    `LOCATION:${escapeText(input.location)}`,
    `DESCRIPTION:${escapeText(description)}`,
    ...(input.url ? [`URL:${input.url}`] : []),
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:上映開始の1時間前です',
    'TRIGGER:-PT1H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

/** .ics のファイル名 */
export function bookingIcsFileName(bookingNumber: string): string {
  return `halcinema-${bookingNumber}.ics`;
}

/** ブラウザで .ics をダウンロードさせる */
export function downloadBookingIcs(input: CalendarEventInput): void {
  const blob = new Blob([buildBookingIcs(input)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = bookingIcsFileName(input.bookingNumber);
  document.body.appendChild(link);
  link.click();
  link.remove();
  // すぐ無効にすると Safari でダウンロードされないため少し待つ
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
