/**
 * Countries as ISO 3166-1 alpha-2 codes.
 *
 * The code is what the database stores and what an e-invoice needs: EN 16931
 * carries `BT-40` and `BT-55` as alpha-2, and a validator rejects anything else.
 * The German name is only ever a label, resolved by ICU rather than typed out
 * here, so a country rename arrives with the next CLDR update.
 *
 * XK is not assigned by ISO but is the de-facto code for Kosovo and CLDR knows
 * it; without it a business could not address a customer there at all.
 */

export const DEFAULT_COUNTRY = "DE";

const ISO_3166_ALPHA2 = `AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ
BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ
CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ
DE DJ DK DM DO DZ
EC EE EG EH ER ES ET
FI FJ FK FM FO FR
GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY
HK HM HN HR HT HU
ID IE IL IM IN IO IQ IR IS IT
JE JM JO JP
KE KG KH KI KM KN KP KR KW KY KZ
LA LB LC LI LK LR LS LT LU LV LY
MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ
NA NC NE NF NG NI NL NO NP NR NU NZ
OM
PA PE PF PG PH PK PL PM PN PR PS PT PW PY
QA
RE RO RS RU RW
SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ
TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ
UA UG UM US UY UZ
VA VC VE VG VI VN VU
WF WS
XK
YE YT
ZA ZM ZW`.split(/\s+/);

const displayNames = new Intl.DisplayNames(["de"], { type: "region" });

/** The German label for a country code; the code itself when ICU has no name. */
export function getCountryName(code: string): string {
  try {
    return displayNames.of(code) ?? code;
  } catch {
    return code;
  }
}

const countries = ISO_3166_ALPHA2.map((code) => ({
  code,
  name: getCountryName(code),
}));

const germany = countries.find((country) => country.code === DEFAULT_COUNTRY);

/** Germany first — it is the default and by far the most common — then A–Z. */
export const COUNTRIES: readonly (typeof countries)[number][] = germany
  ? [
      germany,
      ...countries
        .filter((country) => country.code !== DEFAULT_COUNTRY)
        .sort((a, b) => a.name.localeCompare(b.name, "de")),
    ]
  : [...countries].sort((a, b) => a.name.localeCompare(b.name, "de"));

const codes = new Set(ISO_3166_ALPHA2);

export const isCountryCode = (value: string): boolean => codes.has(value);

/** Umlauts should not stand between someone typing "Osterreich" and Austria. */
const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

export const matchesCountry = (
  country: { code: string; name: string },
  query: string,
): boolean => {
  const needle = fold(query);
  if (!needle) return true;

  return (
    fold(country.name).includes(needle) ||
    country.code.toLowerCase().startsWith(needle)
  );
};

/**
 * Resolves what someone typed — a code, a German name or a name with the
 * diacritics left out — to a country.
 */
export const findCountry = (input: string) => {
  const needle = fold(input);
  if (!needle) return undefined;

  return COUNTRIES.find(
    (country) =>
      country.code.toLowerCase() === needle || fold(country.name) === needle,
  );
};
