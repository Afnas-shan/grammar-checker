/**
 * Free basic check: an original, on-device rule engine.
 *
 * No API key, no network, no cost — it runs entirely in the visitor's
 * browser, so friends and family can use Bayanly instantly without any
 * setup. It catches everyday spelling, spacing, capitalisation and
 * common grammar mistakes, and flags style suggestions (passive voice,
 * weak words, very long sentences). Deep, context-aware correction is
 * still the AI check's job; this is the honest free layer underneath it.
 *
 * Inspired by the idea behind open-source writing tools that pair a
 * local rule engine with optional AI. All rules and word lists here are
 * original to Bayanly.
 */

import type { CheckResult, Issue, WritingContext } from "./types";

export type { WritingContext };

export interface BasicCheckOutcome {
  result: CheckResult;
  context: WritingContext;
  /** Fixes actually applied to the corrected text. */
  fixedCount: number;
  /** Style suggestions shown but not auto-applied. */
  suggestionCount: number;
}

/* ------------------------------------------------------------------ */
/* Context detection                                                   */
/* ------------------------------------------------------------------ */

/**
 * Guess what kind of writing this is, from simple signals. The Check
 * tab shows it as a badge, the basic engine relaxes style flags for
 * casual/social text, and the AI check receives it so strictness and
 * tone adapt (slang is fine in a chat, not in a formal email).
 */
export function detectWritingContext(text: string): WritingContext {
  const t = text.trim();
  if (!t) return "Casual";
  const lower = t.toLowerCase();
  const words = lower.split(/\s+/).filter(Boolean);
  const wordCount = Math.max(1, words.length);
  const scores: Record<WritingContext, number> = {
    Email: 0,
    Formal: 0,
    Casual: 0,
    Technical: 0,
    Social: 0,
  };

  // Email signals: greeting, subject line, sign-off, polite formulas.
  if (/^(dear|hello|hi|good (morning|afternoon|evening))\b[^\n]{0,40}[,:]/im.test(t)) scores.Email += 3;
  if (/^subject\s*:/im.test(t)) scores.Email += 4;
  if (/\b(kind regards|best regards|regards|sincerely|yours faithfully|yours truly|thank you for your|thanks for your|please find attached|i am writing to|i'm writing to|looking forward to hearing|please let me know|as discussed|per our conversation)\b/.test(lower)) scores.Email += 3;
  if (/\b(dear (sir|madam|mr|mrs|ms|team|all|hr))\b/.test(lower)) scores.Email += 2;

  // Technical signals: code, APIs, versions, file names, error talk.
  const techHits = (lower.match(/\b(api|sdk|function|variable|database|server|deploy|bug|error|exception|config|endpoint|json|http|https|url|css|html|javascript|typescript|python|sql|git|npm|version|v\d+\.\d+|localhost|stack trace|runtime|compile|syntax)\b/g) ?? []).length;
  scores.Technical += Math.min(6, techHits * 2);
  if (/[{}();=<>]|=>|::|\b\w+\(\)|\b\w+\.(js|ts|tsx|py|json|html|css|md)\b/.test(t)) scores.Technical += 3;
  if (/\b[a-z]+[A-Z][a-zA-Z]*\b/.test(t)) scores.Technical += 1; // camelCase

  // Social signals: hashtags, mentions, emoji, chat slang.
  if (/#\w+/.test(t)) scores.Social += 3;
  if (/@\w+/.test(t)) scores.Social += 2;
  if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(t)) scores.Social += 2;
  if (/\b(lol|lmao|omg|btw|tbh|imo|fyi|idk|gonna|wanna|gotta|yeah|yep|nope|hey+|hi+|yo|haha+|pls|plz|thx|u|ur)\b/.test(lower)) scores.Social += 2;

  // Casual signals: contractions, exclamations, short chatty sentences.
  const contractions = (lower.match(/\b\w+'(t|s|re|ve|ll|d|m)\b/g) ?? []).length;
  if (contractions / wordCount > 0.03) scores.Casual += 2;
  if ((t.match(/!/g) ?? []).length >= 2) scores.Casual += 1;
  if (/\b(hey|hi|hello|thanks|thank you|please|sorry|ok|okay|sure|great|nice|cool)\b/.test(lower)) scores.Casual += 1;

  // Formal signals: formal connectives, no contractions, long sentences.
  if (/\b(furthermore|moreover|therefore|however|consequently|nevertheless|hereby|pursuant|regarding|in accordance|with reference to|it is important to note|in conclusion|subsequently|approximately|sufficient|require|request|inform|advise)\b/.test(lower)) scores.Formal += 3;
  const sentences = t.split(/[.!?]+/).filter((s) => s.trim());
  const avgSentenceWords = wordCount / Math.max(1, sentences.length);
  if (avgSentenceWords >= 18 && contractions === 0) scores.Formal += 2;
  if (wordCount >= 60 && contractions === 0 && scores.Social === 0) scores.Formal += 1;

  let best: WritingContext = "Casual";
  let bestScore = 0;
  (Object.keys(scores) as WritingContext[]).forEach((key) => {
    if (scores[key] > bestScore) {
      best = key;
      bestScore = scores[key];
    }
  });
  if (bestScore === 0) {
    // Neutral prose: longer, contraction-free text reads formal;
    // short everyday text reads casual.
    return avgSentenceWords >= 16 && wordCount >= 30 ? "Formal" : "Casual";
  }
  return best;
}

export const CONTEXT_HINTS: Record<WritingContext, string> = {
  Email: "Looks like an email — polite and clear works best.",
  Formal: "Looks formal — stricter checking applies.",
  Casual: "Looks casual — relaxed checking, slang is okay.",
  Technical: "Looks technical — code and terms are respected.",
  Social: "Looks like a social post — relaxed checking.",
};

/* ------------------------------------------------------------------ */
/* Word lists (original, curated for common everyday mistakes)         */
/* ------------------------------------------------------------------ */

/** Common misspellings and missing-apostrophe contractions. */
const MISSPELLINGS: Record<string, string> = {
  // Missing apostrophes
  dont: "don't", cant: "can't", wont: "won't", didnt: "didn't",
  doesnt: "doesn't", isnt: "isn't",
  arent: "aren't", wasnt: "wasn't", werent: "weren't",
  havent: "haven't", hasnt: "hasn't", hadnt: "hadn't",
  couldnt: "couldn't", wouldnt: "wouldn't", shouldnt: "shouldn't",
  im: "I'm", ive: "I've", ill: "I'll", id: "I'd",
  youre: "you're", youve: "you've", youll: "you'll",
  theyre: "they're", weve: "we've", thats: "that's",
  whats: "what's", heres: "here's", theres: "there's",
  // Everyday misspellings
  teh: "the", adress: "address", recieve: "receive", recieved: "received",
  seperate: "separate", definately: "definitely", grammer: "grammar",
  freind: "friend", freindly: "friendly", vegtables: "vegetables",
  buyed: "bought", alot: "a lot", aswell: "as well", incase: "in case",
  infact: "in fact", ofcourse: "of course", everytime: "every time",
  eachother: "each other", untill: "until", wich: "which",
  thier: "their", beleive: "believe", acheive: "achieve",
  occurr: "occur", occured: "occurred", existance: "existence",
  independant: "independent", enviroment: "environment",
  goverment: "government", managment: "management",
  developement: "development", knowlege: "knowledge",
  libary: "library", publically: "publicly", basicly: "basically",
  finaly: "finally", realy: "really", truely: "truly",
  writen: "written", writting: "writing", comming: "coming",
  begining: "beginning", happyness: "happiness", tommorow: "tomorrow",
  tomorow: "tomorrow", yestarday: "yesterday", becuase: "because",
  becouse: "because", caus: "cause", wichout: "without",
  withing: "within", agian: "again", againt: "against",
  alway: "always", aways: "always", nevermind: "never mind",
  checkin: "checking", msg: "message", pls: "please", plz: "please",
  thx: "thanks", thanx: "thanks", gud: "good", vry: "very",
  moring: "morning", evenig: "evening", afternon: "afternoon",
  collegue: "colleague", colleage: "colleague", emplyee: "employee",
  employe: "employee", salery: "salary", sallary: "salary",
  leav: "leave", vaccation: "vacation", holliday: "holiday",
  metting: "meeting", shedule: "schedule", schedual: "schedule",
  calender: "calendar", documnet: "document", attatch: "attach",
  attatched: "attached", reqest: "request", requst: "request",
  approvel: "approval", aproval: "approval", permision: "permission",
  necesary: "necessary", neccessary: "necessary", importent: "important",
  diffrent: "different", similer: "similar", availble: "available",
  possble: "possible", probelm: "problem", problam: "problem",
  soloution: "solution", informtion: "information",
  quesiton: "question", ansver: "answer", explan: "explain",
  understan: "understand", rember: "remember", rememebr: "remember",
  forgat: "forgot", forgeted: "forgot", bringed: "brought",
  teached: "taught", catched: "caught", goed: "went", comed: "came",
  childs: "children", peoples: "people", mans: "men", womans: "women",
  foots: "feet", tooths: "teeth", lifes: "lives", wifes: "wives",
  informations: "information", advices: "advice", furnitures: "furniture",
  equipments: "equipment", staffs: "staff",
  morehigher: "higher", worser: "worse", bestest: "best",
  gooder: "better", badder: "worse", fastly: "quickly",
  slowely: "slowly", quickely: "quickly", carefull: "careful",
  beautifull: "beautiful", wonderfull: "wonderful", successfull: "successful",
  helpfull: "helpful", usefull: "useful", thankfull: "thankful",
  iwill: "I will", iam: "I am", iwas: "I was", ihave: "I have",
  youare: "you are", weare: "we are", theyare: "they are",
  heis: "he is", sheis: "she is", itis: "it is", thisis: "this is",
  thatis: "that is", thereis: "there is", whatis: "what is",
  tomuch: "too much", tomany: "too many", tolate: "too late",
  verymuch: "very much", somuch: "so much", howmuch: "how much",
  howmany: "how many", atleast: "at least", atlast: "at last",
  infront: "in front", ontop: "on top", inorder: "in order",
  inspite: "in spite", dueto: "due to", becauseof: "because of",
  alotof: "a lot of", kindof: "kind of", sortof: "sort of",
  abit: "a bit", alittle: "a little", afew: "a few",
  nolonger: "no longer", nomore: "no more", anymore: "anymore",
};

// Entries that are real words in other contexts: never auto-fix these.
const NEVER_FIX = new Set(["caus", "id", "ill"]);

const DAYS_MONTHS = [
  "monday", "tuesday", "wednesday", "thursday", "friday", "saturday",
  "sunday", "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
  "english", "arabic", "hindi", "malayalam", "tamil", "urdu",
];

const COMPARATIVES = [
  "better", "worse", "higher", "lower", "bigger", "smaller", "faster",
  "slower", "easier", "harder", "cheaper", "stronger", "weaker",
  "longer", "shorter", "older", "younger", "richer", "poorer",
  "happier", "sadder", "busier", "earlier", "later", "greater",
  "lesser", "further", "farther", "closer", "deeper", "wider",
  "narrower", "thicker", "thinner", "heavier", "lighter", "hotter",
  "colder", "warmer", "cooler", "drier", "wetter", "safer",
];

const SUPERLATIVES = [
  "best", "worst", "highest", "lowest", "biggest", "smallest",
  "fastest", "slowest", "easiest", "hardest", "cheapest", "strongest",
  "longest", "shortest", "oldest", "youngest", "happiest", "earliest",
  "latest", "greatest", "closest", "deepest", "widest", "heaviest",
  "lightest", "hottest", "coldest",
];

const WEAK_WORDS: Record<string, string> = {
  very: "Try a stronger word instead of “very + …” (very big → huge).",
  really: "“Really” rarely adds meaning — consider removing it.",
  just: "“Just” often weakens the sentence — consider removing it.",
  actually: "“Actually” is usually filler — consider removing it.",
  basically: "“Basically” is usually filler — consider removing it.",
  literally: "Use “literally” only when it is truly literal.",
  thing: "“Thing” is vague — name the exact thing if you can.",
  stuff: "“Stuff” is vague — name the exact items if you can.",
  good: "“Good” is vague — a precise word (great, solid, helpful) is stronger.",
  bad: "“Bad” is vague — a precise word (poor, harmful, weak) is stronger.",
  nice: "“Nice” is vague — say what makes it good.",
  a_lot: "“A lot” is informal — “many” or “much” is stronger.",
};

const STATIVE_PARTICIPLES = new Set([
  "tired", "excited", "interested", "worried", "pleased", "surprised",
  "married", "located", "situated", "concerned", "satisfied",
  "disappointed", "amazed", "bored", "confused", "relaxed", "stressed",
  "supposed", "allowed", "required", "involved", "related", "based",
]);

const IRREGULAR_PARTICIPLES = new Set([
  "done", "made", "taken", "given", "seen", "known", "shown", "written",
  "sent", "built", "chosen", "broken", "spoken", "forgotten", "paid",
  "told", "sold", "bought", "brought", "taught", "caught", "kept",
  "left", "held", "found", "read", "set", "put", "cut", "hit",
]);

/* ------------------------------------------------------------------ */
/* Engine                                                              */
/* ------------------------------------------------------------------ */

interface Fix extends Issue {
  applied: boolean;
}

function matchCase(original: string, replacement: string): string {
  if (!replacement) return replacement;
  if (original.length > 1 && original === original.toUpperCase() && /[A-Z]/.test(original)) {
    return replacement.toUpperCase();
  }
  if (/^[A-Z]/.test(original)) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

export function runBasicCheck(
  input: string,
  forcedContext?: WritingContext,
): BasicCheckOutcome {
  const context = forcedContext ?? detectWritingContext(input);
  const relaxed = context === "Casual" || context === "Social";
  const fixes: Fix[] = [];
  let text = input;

  type Replacer = (
    match: string,
    groups: string[],
    offset: number,
    whole: string,
  ) => { text: string; original?: string; replacement?: string } | string | null;

  function transform(
    pattern: RegExp,
    replacer: Replacer,
    category: string,
    explanation: string | ((original: string, replacement: string) => string),
  ) {
    text = text.replace(pattern, (...args: unknown[]) => {
      const match = String(args[0]);
      const whole = String(args[args.length - 1]);
      const offset = Number(args[args.length - 2]);
      const groups = args.slice(1, -2).map((g) => (g == null ? "" : String(g)));
      const out = replacer(match, groups, offset, whole);
      if (out === null) return match;
      const newText = typeof out === "string" ? out : out.text;
      if (newText === match) return match;
      const original = typeof out === "string" ? match : (out.original ?? match);
      const replacement =
        typeof out === "string" ? newText : (out.replacement ?? newText);
      fixes.push({
        original: original.trim(),
        replacement: replacement.trim(),
        category,
        explanation:
          typeof explanation === "function"
            ? explanation(original.trim(), replacement.trim())
            : explanation,
        applied: true,
      });
      return newText;
    });
  }

  function suggest(
    original: string,
    replacement: string,
    category: string,
    explanation: string,
  ) {
    if (fixes.length >= 40) return;
    fixes.push({ original, replacement, category, explanation, applied: false });
  }

  /* --- Common grammar patterns (high confidence only) --- */

  // could of / would of / should of / must of -> have
  transform(
    /\b(could|would|should|must)\s+of\b/gi,
    (m, [verb]) => matchCase(m, `${verb.toLowerCase()} have`),
    "Grammar",
    "“Could of” is a common mistake — the correct form is “could have”.",
  );

  // more better / most easiest
  transform(
    new RegExp(`\\bmore\\s+(${COMPARATIVES.join("|")})\\b`, "gi"),
    (m, [word]) => matchCase(m, word.toLowerCase()),
    "Grammar",
    "Do not use “more” with a comparative word like “better” — one is enough.",
  );
  transform(
    new RegExp(`\\bmost\\s+(${SUPERLATIVES.join("|")})\\b`, "gi"),
    (m, [word]) => matchCase(m, word.toLowerCase()),
    "Grammar",
    "Do not use “most” with a superlative word like “best” — one is enough.",
  );

  // Subject–verb agreement, safe patterns
  const agreement: Array<[RegExp, string, string]> = [
    [/\bI\s+(is|are)\b/gi, "I am", "With “I”, use “am” (I am)."],
    [/\bI\s+has\b/gi, "I have", "With “I”, use “have” (I have)."],
    [/\bI\s+does\b/gi, "I do", "With “I”, use “do” (I do)."],
    [/\b(he|she|it)\s+don't\b/gi, "$1 doesn't", "With he/she/it, use “doesn't”, not “don't”."],
    [/\b(he|she|it)\s+have\b/gi, "$1 has", "With he/she/it, use “has”, not “have”."],
    [/\b(they|we|you)\s+was\b/gi, "$1 were", "With they/we/you, use “were”, not “was”."],
    [/\b(they|we|you)\s+has\b/gi, "$1 have", "With they/we/you, use “have”, not “has”."],
    [/\b(they|we|you)\s+is\b/gi, "$1 are", "With they/we/you, use “are”, not “is”."],
    [/\b(he|she|it)\s+were\b(?!\s+to\b)/gi, "$1 was", "With he/she/it in the past, use “was”."],
  ];
  for (const [pattern, template, explanation] of agreement) {
    transform(
      pattern,
      (m, groups) => {
        let out = template;
        groups.forEach((g, i) => {
          out = out.replace(`$${i + 1}`, g.toLowerCase());
        });
        return matchCase(m, out);
      },
      "Grammar",
      explanation,
    );
  }

  // Plural subject + "was" -> "were" (prices was, things was…),
  // skipping singular words that happen to end in s.
  transform(
    /\b([A-Za-z]{3,}s)\s+was\b/g,
    (m, [subject]) => {
      if (/(ss|us|is|news|series|species)$/i.test(subject)) return null;
      if (["this", "his", "its", "yes"].includes(subject.toLowerCase())) return null;
      return matchCase(m, `${subject} were`);
    },
    "Grammar",
    "With a plural subject (prices, things), use “were”, not “was”.",
  );

  // Comparative + then -> than (higher then last week)
  transform(
    new RegExp(`\\b(${COMPARATIVES.join("|")})\\s+then\\b`, "gi"),
    (m, [word]) => matchCase(m, `${word.toLowerCase()} than`),
    "Grammar",
    "Use “than” for comparisons (higher than), “then” for time.",
  );

  // "Me and him went…" at the start of a sentence -> "He and I went…"
  transform(
    /(^|[.!?]\s+|\n\s*)me and (him|her|them)\b/gi,
    (m, [prefix, pronoun]) => {
      const subject =
        pronoun.toLowerCase() === "him"
          ? "He"
          : pronoun.toLowerCase() === "her"
            ? "She"
            : "They";
      return {
        text: `${prefix}${subject} and I`,
        original: `me and ${pronoun.toLowerCase()}`,
        replacement: `${subject} and I`,
      };
    },
    "Grammar",
    "At the start of a sentence, use “He/She/They and I”, not “me and him/her/them”.",
  );

  // your/you're, their/there, its/it's — only high-confidence contexts
  transform(/\byour welcome\b/gi, (m) => matchCase(m, "you're welcome"), "Grammar",
    "“You're welcome” means “you are welcome”. “Your” shows possession.");
  transform(/\byour (right|wrong|sure|ready|late|early|going|coming|doing|looking)\b/gi,
    (m, [w]) => matchCase(m, `you're ${w.toLowerCase()}`), "Grammar",
    "Here “you're” (you are) is correct, not “your”.");
  transform(/\btheir (is|are|was|were)\b/gi,
    (m, [w]) => matchCase(m, `there ${w.toLowerCase()}`), "Grammar",
    "Use “there” for existence (there is), “their” for possession.");
  transform(/\bits (a|an|the|been|going|not|very|really|so|too|time)\b/gi,
    (m, [w]) => matchCase(m, `it's ${w.toLowerCase()}`), "Grammar",
    "“It's” means “it is”. “Its” shows possession.");

  /* --- Spelling + contractions --- */
  transform(
    /\b[A-Za-z][A-Za-z']*\b/g,
    (m) => {
      const lower = m.toLowerCase();
      if (NEVER_FIX.has(lower)) return null;
      if (lower === "lets") return null; // handled with verb check below
      if (lower === "msg" || lower === "pls" || lower === "plz" || lower === "thx" || lower === "thanx") {
        if (relaxed) return null; // chat shorthand is fine in casual/social
      }
      const fix = MISSPELLINGS[lower];
      if (!fix || fix === lower) return null;
      return matchCase(m, fix);
    },
    "Spelling",
    (o, r) => `“${o}” is spelled “${r}”.`,
  );

  // lets + verb -> let's (lets go / lets do / lets see…)
  transform(
    /\blets\s+(go|do|see|try|start|begin|meet|talk|check|finish|make|take|get|have|be|say|look|wait|move|continue|discuss|plan|book|send|call|ask|help|work|eat|play|watch|read|write)\b/gi,
    (m, [verb]) => matchCase(m, `let's ${verb.toLowerCase()}`),
    "Grammar",
    "“Let's” means “let us”. “Lets” means “allows”.",
  );

  /* --- a / an --- */
  transform(
    /\ba\s+([aeiou][a-z]*)\b/gi,
    (m, [word]) => {
      const w = word.toLowerCase();
      // "a university", "a user", "a one-time" take "a", not "an".
      if (/^(uni|use|user|euro|eu|one|once|ufo)/.test(w)) return null;
      return matchCase(m, `an ${w}`);
    },
    "Grammar",
    "Use “an” before a vowel sound (an apple, an hour).",
  );
  transform(
    /\ban\s+([bcdfgjklmnpqrstvwxyz][a-z]*)\b/gi,
    (m, [word]) => {
      const w = word.toLowerCase();
      if (/^(hour|honest|honour|honor|heir)/.test(w)) return null;
      return matchCase(m, `a ${w}`);
    },
    "Grammar",
    "Use “a” before a consonant sound (a book, a university).",
  );

  /* --- Repeated words --- */
  transform(
    /\b([A-Za-z]{2,})(\s+\1\b)+/gi,
    (m, [word]) => {
      if (["had", "that"].includes(word.toLowerCase())) return null;
      return word;
    },
    "Grammar",
    "The same word was repeated — one is enough.",
  );

  /* --- Spacing and punctuation --- */
  transform(/[ \t]+([,.!?;:])/g, (m, [p]) => p, "Punctuation",
    "No space before punctuation like commas and full stops.");
  transform(/([,;:])(\p{L})/gu, (m, [p, letter]) => `${p} ${letter}`, "Punctuation",
    "Put a space after commas and similar punctuation.");
  transform(/([.!?])(\p{Lu})/gu, (m, [p, letter], offset, whole) => {
    // Skip abbreviations/initials like "U.S.A" or "e.g. This" handled by
    // checking the character before the punctuation is a lone letter.
    const before = whole.slice(0, offset);
    if (/(^|\s)\p{L}$/u.test(before)) return null;
    return `${p} ${letter}`;
  }, "Punctuation", "Put a space after a full stop before the next sentence.");
  transform(/(\p{L})[ \t]{2,}(\p{L})/gu, (m, [a, b]) => `${a} ${b}`, "Punctuation",
    "One space between words is enough.");
  transform(/\(\s+/g, () => "(", "Punctuation", "No space after an opening bracket.");
  transform(/\s+\)/g, () => ")", "Punctuation", "No space before a closing bracket.");

  /* --- Capitalisation --- */
  transform(/\bi\b(?!\.)/g, () => "I", "Grammar",
    "“I” is always a capital letter.");
  transform(
    new RegExp(`\\b(${DAYS_MONTHS.join("|")})\\b`, "gi"),
    (m) => {
      if (/^[A-Z]/.test(m)) return null;
      return m.charAt(0).toUpperCase() + m.slice(1).toLowerCase();
    },
    "Grammar",
    "Days, months and languages start with a capital letter.",
  );
  // Sentence starts
  transform(
    /(^|[.!?]\s+|\n\s*)([a-z][a-z']*)/g,
    (m, [prefix, word], offset, whole) => {
      const before = whole.slice(0, offset + prefix.length);
      // "e.g. this" / "i.e. that" — not a new sentence.
      if (/\b(e\.g|i\.e|etc|vs|mr|mrs|ms|dr|st)\.\s+$/i.test(before)) return null;
      const fixed = word.charAt(0).toUpperCase() + word.slice(1);
      return {
        text: `${prefix}${fixed}`,
        original: word,
        replacement: fixed,
      };
    },
    "Grammar",
    "Start every sentence with a capital letter.",
  );

  /* --- Style suggestions (shown, not auto-applied) --- */
  if (!relaxed) {
    // Passive voice
    const passiveRe =
      /\b(am|is|are|was|were|be|been|being|get|gets|got)\s+(?:\w+ly\s+)?(\w+(?:ed|en))\b/gi;
    let passiveCount = 0;
    for (const match of text.matchAll(passiveRe)) {
      if (passiveCount >= 5) break;
      const participle = match[2].toLowerCase();
      if (STATIVE_PARTICIPLES.has(participle)) continue;
      if (!participle.endsWith("ed") && !IRREGULAR_PARTICIPLES.has(participle)) continue;
      passiveCount++;
      suggest(
        match[0],
        "Consider active voice",
        "Clarity",
        "Passive voice can sound weak. Saying who did it is usually clearer and stronger.",
      );
    }

    // Weak words
    const weakSeen = new Set<string>();
    for (const match of text.matchAll(/\b(very|really|just|actually|basically|literally|thing|stuff|good|bad|nice)\b/gi)) {
      const w = match[1].toLowerCase();
      if (weakSeen.has(w) || weakSeen.size >= 4) continue;
      weakSeen.add(w);
      suggest(match[0], "Stronger word?", "Vocabulary", WEAK_WORDS[w]);
    }
    if (/\ba lot\b/i.test(text) && weakSeen.size < 4) {
      suggest("a lot", "many / much", "Vocabulary", WEAK_WORDS.a_lot);
    }
  }

  // Double negatives (flag in every context except social chat)
  if (context !== "Social") {
    const dn = text.match(
      /\b(don't|doesn't|didn't|can't|cannot|won't|isn't|aren't|wasn't|weren't|never|no one|nobody|nothing)\b[^.!?]{0,40}\b(no|nothing|nobody|nowhere|never|none)\b/i,
    );
    if (dn) {
      suggest(
        dn[0],
        "Use one negative",
        "Grammar",
        "Two negatives in one sentence (double negative) sound wrong in standard English. Keep only one.",
      );
    }
  }

  // Very long sentences
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const count = sentence.trim().split(/\s+/).filter(Boolean).length;
    if (count > 32) {
      suggest(
        `${sentence.trim().slice(0, 60)}…`,
        "Split into two sentences",
        "Clarity",
        `This sentence has ${count} words. Shorter sentences are easier to read.`,
      );
      break;
    }
  }

  // Missing final punctuation in formal/email writing
  const trimmed = text.trim();
  if (
    (context === "Formal" || context === "Email") &&
    trimmed.split(/\s+/).length >= 5 &&
    !/[.!?…]["'”’)]?$/.test(trimmed)
  ) {
    suggest(
      trimmed.slice(-40),
      "Add a full stop at the end",
      "Punctuation",
      "Formal writing ends sentences with a full stop.",
    );
  }

  /* --- Scores, tone, rewrites --- */
  const applied = fixes.filter((f) => f.applied);
  const suggestions = fixes.filter((f) => !f.applied);
  const wordCount = Math.max(1, trimmed.split(/\s+/).filter(Boolean).length);
  const errorRate = applied.length / wordCount;
  const correctness = Math.max(20, Math.round(100 - errorRate * 220 - applied.length * 2));
  const clarity = Math.max(
    30,
    Math.round(96 - suggestions.length * 5 - (wordCount > 200 ? 4 : 0)),
  );
  const engagement = Math.max(35, Math.round(88 - suggestions.length * 3));
  const delivery = Math.max(30, Math.round((correctness + clarity) / 2));
  const overall = Math.round(
    correctness * 0.45 + clarity * 0.25 + engagement * 0.15 + delivery * 0.15,
  );

  const tone =
    context === "Email"
      ? "Professional"
      : context === "Formal"
        ? "Formal"
        : context === "Technical"
          ? "Technical"
          : context === "Social"
            ? "Friendly"
            : "Casual";

  const concise = text
    .replace(/\b(very|really|just|actually|basically|literally)\s+/gi, "")
    .replace(/([.!?]\s+)([a-z])/g, (m, p: string, l: string) => `${p}${l.toUpperCase()}`)
    .replace(/^([a-z])/, (m, l: string) => l.toUpperCase());

  const formalExpansions: Record<string, string> = {
    "don't": "do not", "doesn't": "does not", "didn't": "did not",
    "can't": "cannot", "won't": "will not", "isn't": "is not",
    "aren't": "are not", "wasn't": "was not", "weren't": "were not",
    "haven't": "have not", "hasn't": "has not", "couldn't": "could not",
    "wouldn't": "would not", "shouldn't": "should not", "i'm": "I am",
    "i've": "I have", "i'll": "I will", "you're": "you are",
    "they're": "they are", "we've": "we have", "let's": "let us",
  };
  const formal = text.replace(/\b[A-Za-z]+'[a-z]+\b/g, (m) => {
    const expanded = formalExpansions[m.toLowerCase()];
    return expanded ? matchCase(m, expanded) : m;
  });

  const issues: Issue[] = fixes.slice(0, 30).map((f) => ({
    original: f.original,
    replacement: f.replacement,
    category: f.category,
    explanation: f.explanation,
  }));

  return {
    context,
    fixedCount: applied.length,
    suggestionCount: suggestions.length,
    result: {
      correctedText: text,
      tone,
      scores: { overall, correctness, clarity, engagement, delivery },
      issues,
      rewrites: { formal, friendly: text, concise },
      source: "basic",
      context,
    },
  };
}
