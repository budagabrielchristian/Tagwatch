/**
 * Cuvintele vulgare din căutare. O căutare care conține unul nu pleacă spre server: bara arată un avertisment.
 * Lista e strictă: doar cuvinte care nu sunt și nume de produse. Se compară cuvinte întregi („populară” nu e „pula”,
 * „future” nu e „fut”, „fag” e lemnul de fag, „Niger” e o țară), după ce scoatem diacriticele și cifrele puse în loc de
 * litere („p1zda”). Fiecare cuvânt se încearcă de două ori: așa cum e scris și cu literele repetate strânse într-una
 * („puuula” → „pula”), deci formele de mai jos pot cere litere duble („ass”, „pussy”) fără să prindă „as” sau „pusy”.
 * Steluța ține loc de litere („f*ck”, „sh*t”).
 */
const WORDS: readonly RegExp[] = [
  /^pul(a|e|i|ele|ica|ita)$/,
  /^pizd\w*$/,
  /^muie(i|t)?$/,
  /^muist\w*$/,
  /^fut(e|i|u|ui|ut|uti|ai|aiul|em|eti|ere|ul|ute)?$/,
  /^curv(a|ei|elor|ar|ari|asar)$/,
  /^tarf(a|e|ei|elor)$/,
  /^cacat(ul|i|ului)?$/,
  /^coai(e|ele|elor)$/,
  /^slobo(z|zi|zul)$/,
  /^sugipul\w*$/,
  /^bulangi\w*$/,
  /^poponar\w*$/,
  /^pidosnic\w*$/,
  // Engleză.
  /^\w*fuck\w*$/,
  /^(fuk|fuq|fuc|fck|phuck|phuk)(s|in|ing|er|ers|ed|off|face|head|wit)?$/,
  /^(wtf|stfu|omfg|gtfo)$/,
  /^(bul|holy|horse|dip|ape)?shit(s|y|ty|e|head|heads|show|storm|hole|face|ter|ting|ted)?$/,
  /^bitch\w*$/,
  /^cunt\w*$/,
  /^ass(hole|holes|wipe|hat|clown|es|lick\w*)?$/,
  /^ashole\w*$/,
  /^arse(hole|holes)?$/,
  /^dick(s|head|heads|hole|face|less|wad)?$/,
  /^cocks?(sucker|suckers|sucking|head)?$/,
  /^puss(y|ies)$/,
  /^(tits|titties|titty)$/,
  /^(whore|whores|slut|sluts|slutty|skank\w*)$/,
  /^(bastard|bastards|twat|twats|wank|wanker|wankers|wanking|prick|pricks|douchebag\w*|jackass\w*)$/,
  /^(blowjob\w*|handjob\w*|rimjob\w*|jerkoff|jizz\w*|milf\w*|porn|porno|pornhub|dildo\w*|cumshot\w*)$/,
  /^(retard|retards|retarded)$/,
  /^(nigger|niggers|nigga|niggas|faggot|faggots|chink|chinks|kike|kikes)$/,
];

/** Titluri reale în care apare un cuvânt din listă; se scot din text înainte de verificare. */
const ALLOWED: readonly RegExp[] = [/\bmoby[\s-]+dick\b/g, /\bphilip\s+k\.?\s+dick\b/g, /\bdick\s+(francis|tracy|king-smith|whittington)\b/g, /\bvan\s+dick\b/g];

/** Cuvintele de bază pentru formele cu steluță: „f*ck” e „fuck” cu o literă ascunsă. */
const MASKED = ["fuck", "fucking", "shit", "bitch", "cunt", "dick", "cock", "pussy", "asshole", "whore", "slut", "pula", "pizda", "muie", "cacat", "curva", "futu"];

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "@": "a", $: "s", "5": "s" };

/** Cuvintele unei căutări, cu diacriticele scoase și cifrele întoarse în litere; steluța rămâne. */
function words(text: string): string[] {
  let t = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
  for (const re of ALLOWED) t = t.replace(re, " ");
  return t
    .replace(/[0134@$5]/g, (c) => LEET[c] ?? c)
    .split(/[^a-z*]+/)
    .filter(Boolean);
}

function bad(word: string): boolean {
  if (word.includes("*")) {
    // Cel puțin două litere, ca „*” singură să nu prindă orice.
    if (word.replace(/\*/g, "").length < 2) return false;
    const re = new RegExp("^" + word.replace(/\*+/g, "[a-z]{1,3}") + "$");
    return MASKED.some((m) => re.test(m));
  }
  const short = word.replace(/(.)\1+/g, "$1");
  return WORDS.some((re) => re.test(word) || re.test(short));
}

/** Adevărat dacă textul conține un cuvânt vulgar. */
export function isProfane(text: string): boolean {
  return words(text).some(bad);
}

/** Avertismentul arătat în bara de căutare și trimis de API. */
export const PROFANITY_WARNING = "Fără cuvinte vulgare, te rog. Caută un produs, o marcă sau lipește un link.";
