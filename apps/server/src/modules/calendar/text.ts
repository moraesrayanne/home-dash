/**
 * Text of an event, ready for the panel: one line, short, without links and e-mail addresses.
 * People paste invitations into titles and places, and those carry passwords of meetings.
 */

const MEETING_SERVICES: ReadonlyArray<[host: string, name: string]> = [
  ['meet.google.com', 'Google Meet'],
  ['zoom.us', 'Zoom'],
  ['teams.microsoft.com', 'Microsoft Teams'],
  ['teams.live.com', 'Microsoft Teams'],
  ['webex.com', 'Webex'],
];
const hosts = MEETING_SERVICES.map(([host]) => host.replaceAll('.', '\\.')).join('|');

const LINK = /(?:https?:\/\/|www\.)\S+/gi;
/** Also written without `https://`. */
const MEETING_LINK = new RegExp(`(?:[\\w-]+\\.)*(?:${hosts})(?![\\w.-])\\S*`, 'gi');
const EMAIL = /[^\s@<>()[\]]+@[^\s@<>()[\],;]+/g;
const EMPTY_BRACKETS = /\(\s*\)|<\s*>|\[\s*\]/g;
/** Separators left alone at an end after something was taken out. */
const LOOSE_ENDS = /^[\s,;:|·–-]+|[\s,;:|·–([<-]+$/g;

export function cleanText(text: string | undefined, maxLength: number): string {
  if (!text) return '';
  let clean = text.replace(LINK, ' ').replace(MEETING_LINK, ' ').replace(EMAIL, ' ');
  if (clean !== text) clean = clean.replace(EMPTY_BRACKETS, ' ').replace(LOOSE_ENDS, '');
  // `\p{C}`: line breaks, other control characters and invisible marks.
  clean = clean.replace(/[\s\p{C}]+/gu, ' ').trim();
  const characters = [...clean];
  return characters.length <= maxLength
    ? clean
    : `${characters
        .slice(0, maxLength - 1)
        .join('')
        .trimEnd()}…`;
}

/** Name of the meeting service a link in the text leads to. */
export function meetingService(text: string | undefined): string | undefined {
  const link = text?.match(MEETING_LINK)?.[0].toLowerCase();
  return link && MEETING_SERVICES.find(([host]) => link.includes(host))?.[1];
}
