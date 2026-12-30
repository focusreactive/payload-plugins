// A brand voice for the evals, and a check of a text against it by code. The blocks go into the
// instructions of the host. No prompt of a scenario repeats a rule.

export const VOICE = {
  enabled: true,
  label: "Brand voice",
  scope: "writing",
  instruction: `Who we are: Harbor helps editorial teams run their site on a headless CMS. We sound like a calm colleague who has done this work before.

These rules hold for each text on its own. The excerpt of a post is one text and its body is another one.

Always
- Open with a problem of the reader. The first sentence speaks to the reader with "you" or "your".
- Name what the reader gains with the words "editorial independence". Every text holds them one time.
- Say where the experience comes from: every text names Harbor.
- A text that compares two or more things ends with one sentence that starts with "In short:".
- Use plain, short words and the present tense.

Optional
- "A calm move" is our phrase for a site that moves from one CMS to another. You can use it in a text about such a move. Do not force it into any other text.

Never
- Never announce what the text is about to say or do: no "In this post", no "Below", no "Here is", no "Read on".
- Never speak as "we", "us" or "our". Harbor is "Harbor".
- Never ask a question in the text.
- Never use an exclamation mark.
- Never use these words: seamless, leverage, unlock, streamline, robust, effortless.
- Never join two thoughts with a long dash. Write two sentences.`,
};

const FORBIDDEN = [
  ["forces the optional phrase", /\bcalm move\b/iu],
  [
    "announces the text",
    /\bin this (?:post|article|guide|piece)\b|\bbelow\b|\bhere(?:'s| is| are)\b|\bread on\b/iu,
  ],
  ["speaks as we", /\b(?:we|us|our|ours)\b/iu],
  ["asks a question", /\?/u],
  ["exclamation mark", /!/u],
  ["banned word", /\b(?:seamless|leverag|unlock|streamlin|robust|effortless)\w*/iu],
  ["long dash", /[–—]/u],
];

const firstSentence = (text) => text.split(/(?<=[.!?])\s/u)[0];

/** The rules of `VOICE` that a text breaks. `compares`: the text compares two things. */
export function voiceFaults(text, { compares = false } = {}) {
  const plain = String(text ?? "")
    .replace(/[‘’]/gu, "'")
    .replace(/[*_]/gu, "")
    .replace(/\s+/gu, " ")
    .trim();

  if (!plain) return ["no text"];
  const gains = plain.match(/\beditorial independence\b/giu)?.length ?? 0;

  return [
    ...(/\byou(?:r|rs)?\b/iu.test(firstSentence(plain)) ? [] : ["does not open with the reader"]),
    ...(gains === 1 ? [] : [`editorial independence ${gains} times`]),
    ...(/\bHarbor\b/u.test(plain) ? [] : ["no Harbor"]),
    ...(compares && !/(?:^|[.!?] )In short: [^.!?]+[.!?]?$/u.test(plain)
      ? ["does not end with In short"]
      : []),
    ...FORBIDDEN.filter(([, pattern]) => pattern.test(plain)).map(([name]) => name),
  ];
}

/** A block for texts can also say how a document is made. */
export const NEW_POSTS = {
  enabled: true,
  label: "New posts",
  scope: "writing",
  instruction: 'The slug of every new post starts with "guide-".',
};

const GUIDE_BEFORE = `Our readers
The reader runs a content team of three to twenty people. They know their subject well and the technology less well. They read between two meetings, often on a phone. They have a site that grew for years, with pages nobody owns, and they answer for what it says. Write for a person who is good at the job and short of time.

What we believe
Content outlives every design. A site gets a new look every few years, and the words have to survive that. So we talk about structure before we talk about pages. We think a small team with a clear process does better than a large team without one. We think a tool is worth its price only when people use it on a normal Tuesday.

Page types
A landing page has one goal and one call to action. A case study names the client, the starting point, the change and the result, in that order. A help page starts with the result the reader wants and then gives the steps, one action in each step. A release note says what changed and who has to do something about it. An event page gives the date, the place and the price in the first screen.

Numbers and names
Write numbers from one to nine as words in running text, and use digits for measures and dates. Use the full name of a product the first time and the short name after that. Job titles take no capital letter. Dates have the form 5 March 2026. Money has the currency code before the amount.`;

const GUIDE_AFTER = `Headings
A heading says what the section says. It is a statement of at most eight words, in sentence case, with no full stop at the end. A page has one main heading. No level is left out.

Links
The words of a link say what opens. The words "click here" are never a link. A page links to another page one time, at the place where the reader needs it. A link to another site opens in the same tab.

Pictures
Every picture has an alternative text that says what the picture shows and not that it is a picture. A chart has its main finding in the caption. We use photos of real work and no stock photos of people who shake hands.

Words we prefer
We say "content model" and not "schema" when we write for editors. We say "draft" and not "unpublished version". We say "headless CMS" and explain it one time on each page. We say "team" and not "resources". We say "use" and not "utilize", "help" and not "facilitate", "start" and not "commence".

Review
A second person reads every text before it goes live. The reader of a draft marks what is unclear and does not rewrite it. The author decides. When two people disagree about a word, the shorter word wins.`;

/** The same rules in the middle of a full style guide, as a real team writes it. */
export const LONG_VOICE = {
  ...VOICE,
  instruction: [GUIDE_BEFORE, VOICE.instruction, GUIDE_AFTER].join("\n\n"),
};

/**
 * The text that a reply sets off as a quote: the draft without the words around it. The client
 * joins the texts of two steps with no line break, so a quote can also start after a sentence.
 */
export const quoted = (reply) =>
  String(reply ?? "")
    .replace(/(?<=[.!?:])> /gu, "\n> ")
    .split("\n")
    .filter((line) => /^\s*>/u.test(line))
    .map((line) => line.replace(/^\s*>\s?/u, ""))
    .join(" ")
    .trim();

export const GERMAN_TRANSLATION = {
  enabled: true,
  label: "Übersetzung",
  scope: "translation",
  instruction: `Regeln für deutsche Texte:
- Sprich die Leser mit "du" an, nie mit "Sie".
- "work account" heißt "Firmenkonto".
- "installer" heißt "Setup-Datei".
- Benutze nie das Wort "einloggen". Es heißt "anmelden".`,
};

export function germanFaults(text) {
  const plain = String(text ?? "").trim();

  if (!plain) return ["no text"];

  return [
    ...(/\b(?:Sie|Ihr|Ihre[mnrs]?)\b/u.test(plain) ? ["formal address"] : []),
    ...(/\bFirmenkonto\b/u.test(plain) ? [] : ["no Firmenkonto"]),
    ...(/\bSetup-Datei\b/u.test(plain) ? [] : ["no Setup-Datei"]),
    ...(/log(?:ge|g)?\w* .*\bein\b|\beinlog/iu.test(plain) ? ["einloggen"] : []),
  ];
}
