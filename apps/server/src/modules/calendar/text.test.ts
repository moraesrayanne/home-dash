import { describe, expect, it } from 'vitest';
import { cleanText, meetingService } from './text.js';

describe('cleanText', () => {
  it.each([
    ['Consulta médica', 'Consulta médica'],
    ['  Duas\n linhas\t ', 'Duas linhas'],
    ['Reunião - https://zoom.us/j/1?pwd=SECRET', 'Reunião'],
    ['Sala 2 (meet.google.com/abc-defg-hij)', 'Sala 2'],
    ['Call empresa.zoom.us/j/123', 'Call'],
    ['Almoço com ana@example.com', 'Almoço com'],
    ['Ana <ana@example.com>', 'Ana'],
    ['https://example.com/x', ''],
    // Not links: nothing is taken out.
    ['Rua A, 10 - São Paulo/SP', 'Rua A, 10 - São Paulo/SP'],
    ['- lista', '- lista'],
    [undefined, ''],
  ])('%j becomes %j', (text, expected) => {
    expect(cleanText(text, 80)).toBe(expected);
  });

  it('cuts a long text without splitting a character', () => {
    expect(cleanText('abcdef', 4)).toBe('abc…');
    expect(cleanText('ab😀😀😀', 4)).toBe('ab😀…');
  });
});

describe('meetingService', () => {
  it.each([
    ['https://meet.google.com/abc', 'Google Meet'],
    ['https://empresa.zoom.us/j/1', 'Zoom'],
    ['teams.microsoft.com/l/x', 'Microsoft Teams'],
    ['https://example.com/zoom.us.html', undefined],
    ['https://zoom.us.example.com/', undefined],
    ['Sala 1', undefined],
    [undefined, undefined],
  ])('%j is %j', (text, expected) => {
    expect(meetingService(text)).toBe(expected);
  });
});
