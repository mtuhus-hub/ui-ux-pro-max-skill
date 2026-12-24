// Habits to choose from. Every one has a small version that still counts, and a moment it hangs on.
// days is a bit for each weekday, Monday first. slot is morning, day or evening.

const WORK = 31, ALL = 127;

export const IDEAS = [
  { group: 'Kropp', items: [
    { name: 'Styrke', full: '45 minutter styrke', lay: '10 armhevinger', icon: 'barbell', color: 'rod', slot: 1, days: 21, cue: 'jobb' },
    { name: 'Løpetur', full: '30 minutter i rolig tempo', lay: '10 minutters gange', icon: 'person-simple-run', color: 'oransje', slot: 1, days: 42, cue: 'jobb' },
    { name: 'Mobilitet', full: '10 minutter hofter og brystrygg', lay: '2 minutter hofter', icon: 'person-simple-tai-chi', color: 'mint', slot: 0, days: ALL, cue: 'tannpussen' },
    { name: 'Gåtur', full: '30 minutter ute', lay: 'Rundt kvartalet', icon: 'person-simple-walk', color: 'mint', slot: 1, days: ALL, cue: 'lunsj' },
    { name: 'Grønt på fatet', full: 'Grønt til to måltider', lay: 'Én gulrot', icon: 'carrot', color: 'oransje', slot: 1, days: ALL, cue: '' },
  ] },
  { group: 'Golf', items: [
    { name: 'Putting', full: '15 minutter på teppet', lay: '10 putter', icon: 'golf', color: 'gul', slot: 2, days: ALL, cue: 'middag' },
    { name: 'Svingtrening', full: '50 svinger foran speilet', lay: '10 rolige svinger', icon: 'target', color: 'sjo', slot: 2, days: 85, cue: 'middag' },
  ] },
  { group: 'Hode', items: [
    { name: 'Lesing', full: '20 sider', lay: '1 side', icon: 'book-open-text', color: 'bla', slot: 2, days: ALL, cue: 'at du har lagt deg' },
    { name: 'I seng i tide', full: 'Lyset av før 22:30', lay: 'Skjermen av før 22:30', icon: 'moon-stars', color: 'lilla', slot: 2, days: 79, cue: '' },
    { name: 'Pust', full: '10 minutter i ro', lay: '10 rolige pust', icon: 'brain', color: 'sjo', slot: 0, days: ALL, cue: 'at du har stått opp' },
    { name: 'Dagbok', full: '5 linjer om dagen', lay: '1 linje', icon: 'notebook', color: 'rosa', slot: 2, days: ALL, cue: 'kveldskaffen' },
    { name: 'Språk', full: '10 minutter', lay: '5 ord', icon: 'translate', color: 'mint', slot: 1, days: ALL, cue: 'lunsj' },
  ] },
  { group: 'Jobb', items: [
    { name: 'Planlegg dagen', full: 'Tre prioriteringer på papir', lay: 'Den ene viktigste', icon: 'list-checks', color: 'bla', slot: 0, days: WORK, cue: 'første kaffe' },
    { name: 'Konkret ros', full: 'Si til én hva som var bra, og hvorfor', lay: 'Send én setning', icon: 'chat-circle-text', color: 'rosa', slot: 1, days: WORK, cue: 'lunsj' },
    { name: 'Én coachingsamtale', full: '10 minutter der du mest spør', lay: 'Spør én: Hva står i veien?', icon: 'users-three', color: 'lilla', slot: 1, days: WORK, cue: '' },
  ] },
  { group: 'Hjemme', items: [
    { name: 'Telefonfri middag', full: 'Telefonen i skuffen til bordet er ryddet', lay: '20 minutter uten', icon: 'device-mobile-slash', color: 'rod', slot: 2, days: ALL, cue: 'jobb' },
    { name: 'Rydd ti minutter', full: 'Klokka på, 10 minutter', lay: 'Kjøkkenbenken', icon: 'broom', color: 'gul', slot: 2, days: ALL, cue: 'middag' },
  ] },
];

// Ways to begin what you would rather not. Short, direct, and possible to say out loud.
export const OPENINGS = [
  'Jeg vil snakke med deg om noe som ikke fungerer.',
  'Svaret er nei, og her er grunnen.',
  'Jeg har bestemt meg, og du får vite det først.',
  'Jeg trenger et svar fra deg innen fredag.',
];
