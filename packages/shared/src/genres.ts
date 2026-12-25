/**
 * The genre vocabulary (matches the `genres` table: slug is the stable key) and
 * keyword-based genre detection for scraped shows.
 */

export const GENRES = [
    { slug: "alternative", name: "Alternative" },
    { slug: "ambient", name: "Ambient" },
    { slug: "americana", name: "Americana" },
    { slug: "blues", name: "Blues" },
    { slug: "classical", name: "Classical" },
    { slug: "country", name: "Country" },
    { slug: "dance", name: "Dance" },
    { slug: "disco", name: "Disco" },
    { slug: "drum-and-bass", name: "Drum & Bass" },
    { slug: "dubstep", name: "Dubstep" },
    { slug: "electronic", name: "Electronic" },
    { slug: "emo", name: "Emo" },
    { slug: "experimental", name: "Experimental" },
    { slug: "folk", name: "Folk" },
    { slug: "funk", name: "Funk" },
    { slug: "garage-rock", name: "Garage Rock" },
    { slug: "hard-rock", name: "Hard Rock" },
    { slug: "hardcore", name: "Hardcore" },
    { slug: "hip-hop", name: "Hip-Hop" },
    { slug: "house", name: "House" },
    { slug: "indie", name: "Indie" },
    { slug: "jazz", name: "Jazz" },
    { slug: "k-pop", name: "K-Pop" },
    { slug: "latin", name: "Latin" },
    { slug: "metal", name: "Metal" },
    { slug: "noise", name: "Noise" },
    { slug: "pop", name: "Pop" },
    { slug: "psychedelic", name: "Psychedelic" },
    { slug: "punk", name: "Punk" },
    { slug: "r-and-b", name: "R&B" },
    { slug: "reggae", name: "Reggae" },
    { slug: "rock", name: "Rock" },
    { slug: "roots-rock", name: "Roots Rock" },
    { slug: "shoegaze", name: "Shoegaze" },
    { slug: "singer-songwriter", name: "Singer-Songwriter" },
    { slug: "ska", name: "Ska" },
    { slug: "soul", name: "Soul" },
    { slug: "techno", name: "Techno" },
    { slug: "trance", name: "Trance" },
    { slug: "world", name: "World" },
] as const;

export type GenreSlug = (typeof GENRES)[number]["slug"];

/** Whole-word keywords (case-insensitive) that suggest each genre. */
const KEYWORDS: Record<GenreSlug, readonly string[]> = {
    alternative: ["alternative", "alt-rock", "alt rock"],
    ambient: ["ambient"],
    americana: ["americana", "alt-country"],
    blues: ["blues"],
    classical: ["classical", "orchestra", "philharmonic", "symphony", "concerto", "string quartet", "chamber music", "opera"],
    country: ["country", "bluegrass", "honky tonk"],
    dance: ["dance party", "dance night"],
    disco: ["disco", "boogie"],
    "drum-and-bass": ["drum and bass", "drum & bass", "dnb", "jungle"],
    dubstep: ["dubstep", "bass music"],
    electronic: ["electronic", "edm", "synth", "synthwave", "dj set", "djs"],
    emo: ["emo"],
    experimental: ["experimental", "avant-garde"],
    folk: ["folk", "acoustic", "kitchen party", "celtic", "irish", "east coast"],
    funk: ["funk", "funky"],
    "garage-rock": ["garage rock", "garage"],
    "hard-rock": ["hard rock"],
    hardcore: ["hardcore"],
    "hip-hop": ["hip hop", "hip-hop", "rap", "rapper"],
    house: ["house music", "deep house", "tech house"],
    indie: ["indie"],
    jazz: ["jazz", "swing", "big band", "bebop"],
    "k-pop": ["k-pop", "kpop"],
    latin: ["latin", "salsa", "reggaeton", "cumbia", "bachata"],
    metal: ["metal", "metalcore", "doom", "thrash"],
    noise: ["noise rock", "noise"],
    pop: ["pop", "top 40"],
    psychedelic: ["psychedelic", "psych"],
    punk: ["punk", "pop-punk", "pop punk"],
    "r-and-b": ["r&b", "rnb", "r and b"],
    reggae: ["reggae", "dub", "dancehall"],
    rock: ["rock", "rock and roll", "rock 'n' roll", "grunge"],
    "roots-rock": ["roots rock", "roots"],
    shoegaze: ["shoegaze", "dream pop"],
    "singer-songwriter": ["singer-songwriter", "singer/songwriter", "songwriter"],
    ska: ["ska"],
    soul: ["soul", "motown"],
    techno: ["techno"],
    trance: ["trance"],
    world: ["world music", "afrobeat", "flamenco"],
};

function escapeRegExp(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Keywords that are also everyday words ("across the country", "in full swing", "back to
 * his roots", "the parking garage"). Fine in a show title, too noisy in a long description.
 */
const AMBIGUOUS = new Set([
    "country", "swing", "roots", "garage", "east coast", "acoustic", "noise", "dub", "jungle",
    "doom", "psych", "boogie", "soul", "funky", "irish", "celtic", "latin", "house music",
    "rap", "synth", "big band", "opera", "symphony", "dance party",
]);

// Letters/digits on either side mean the keyword is inside another word ("pop" in "popular").
function buildPatterns(keep: (word: string) => boolean) {
    return (Object.entries(KEYWORDS) as [GenreSlug, readonly string[]][])
        .map(([slug, words]) => [slug, words.filter(keep)] as const)
        .filter(([, words]) => words.length > 0)
        .map(
            ([slug, words]) =>
                [slug, new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.map(escapeRegExp).join("|")})(?![\\p{L}\\p{N}])`, "iu")] as const,
        );
}
const PATTERNS = buildPatterns(() => true);
const STRICT_PATTERNS = buildPatterns((w) => !AMBIGUOUS.has(w));

/**
 * Genre slugs whose keywords appear as whole words in the text, in vocabulary order.
 * `strict` skips keywords that are also everyday words: use it for free-text descriptions.
 */
export function detectGenres(text: string, opts: { strict?: boolean } = {}): GenreSlug[] {
    return (opts.strict ? STRICT_PATTERNS : PATTERNS).filter(([, re]) => re.test(text)).map(([slug]) => slug);
}

export function isGenreSlug(value: string): value is GenreSlug {
    return GENRES.some((g) => g.slug === value);
}
