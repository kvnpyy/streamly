/**
 * Provider-agnostic country / region vocabulary for IPTV category names.
 *
 * Each row is one country (or a language / regional block) with the words and
 * codes providers use for it: ISO-2, ISO-3, English name, aliases, demonyms and
 * language names. The classifier in category-classifier.ts matches against this
 * table, so supporting a new provider spelling is a data change here.
 */

import type { TvRegion } from "@/lib/geo-continent";

export type RegionOrOther = TvRegion | "Other";

export type CountryRow = {
  /** Stable key (ISO-2 when there is one). */
  key: string;
  /** Display name. */
  name: string;
  region: RegionOrOther;
  /** Short provider codes. Only trusted as a delimited prefix ("PH|", "[PH]"). */
  codes?: string[];
  /** Names, aliases and demonyms matched anywhere in the title (whole words). */
  words?: string[];
};

export const COUNTRY_ROWS: CountryRow[] = [
  // ---- North America
  { key: "US", name: "United States", region: "North America", codes: ["US", "USA"], words: ["USA", "UNITED STATES", "AMERICA", "AMERICAN"] },
  { key: "CA", name: "Canada", region: "North America", codes: ["CA", "CAN"], words: ["CANADA", "CANADIAN", "QUEBEC"] },

  // ---- Latin America / Caribbean
  { key: "MX", name: "Mexico", region: "Latin America", codes: ["MX", "MEX"], words: ["MEXICO", "MEXICANO", "MEXICAN"] },
  { key: "BR", name: "Brazil", region: "Latin America", codes: ["BR", "BRA"], words: ["BRAZIL", "BRASIL", "BRASILEIRO"] },
  { key: "AR", name: "Argentina", region: "Latin America", codes: ["ARG"], words: ["ARGENTINA", "ARGENTINO"] },
  { key: "CO", name: "Colombia", region: "Latin America", codes: ["CO", "COL"], words: ["COLOMBIA", "COLOMBIANO"] },
  { key: "PE", name: "Peru", region: "Latin America", codes: ["PE", "PER"], words: ["PERU", "PERUANO"] },
  { key: "CL", name: "Chile", region: "Latin America", codes: ["CL", "CHI", "CHL"], words: ["CHILE", "CHILENO"] },
  { key: "VE", name: "Venezuela", region: "Latin America", codes: ["VE", "VEN"], words: ["VENEZUELA"] },
  { key: "EC", name: "Ecuador", region: "Latin America", codes: ["EC", "ECU"], words: ["ECUADOR"] },
  { key: "BO", name: "Bolivia", region: "Latin America", codes: ["BO", "BOL"], words: ["BOLIVIA"] },
  { key: "PY", name: "Paraguay", region: "Latin America", codes: ["PY", "PAR"], words: ["PARAGUAY"] },
  { key: "UY", name: "Uruguay", region: "Latin America", codes: ["UY", "URU"], words: ["URUGUAY"] },
  { key: "CR", name: "Costa Rica", region: "Latin America", codes: ["CR", "CRC"], words: ["COSTA RICA"] },
  { key: "GT", name: "Guatemala", region: "Latin America", codes: ["GT", "GTM"], words: ["GUATEMALA"] },
  { key: "CU", name: "Cuba", region: "Latin America", codes: ["CU", "CUB"], words: ["CUBA", "CUBANO"] },
  { key: "DO", name: "Dominican Republic", region: "Latin America", codes: ["DO", "DOM"], words: ["DOMINICANA", "DOMINICAN REPUBLIC", "DOMINICAN"] },
  { key: "HN", name: "Honduras", region: "Latin America", codes: ["HN", "HND"], words: ["HONDURAS"] },
  { key: "PA", name: "Panama", region: "Latin America", codes: ["PA", "PAN"], words: ["PANAMA"] },
  { key: "PR", name: "Puerto Rico", region: "Latin America", codes: ["PR", "PRI"], words: ["PUERTO RICO"] },
  { key: "SV", name: "El Salvador", region: "Latin America", codes: ["SV", "SLV"], words: ["EL SALVADOR", "SALVADOR"] },
  { key: "NI", name: "Nicaragua", region: "Latin America", codes: ["NI", "NIC"], words: ["NICARAGUA"] },
  { key: "JM", name: "Jamaica", region: "Latin America", codes: ["JM", "JAM"], words: ["JAMAICA"] },
  { key: "HT", name: "Haiti", region: "Latin America", codes: ["HT", "HTI"], words: ["HAITI"] },
  { key: "TT", name: "Trinidad and Tobago", region: "Latin America", codes: ["TT", "TTO"], words: ["TRINIDAD"] },
  { key: "SR", name: "Suriname", region: "Latin America", codes: ["SR", "SUR"], words: ["SURINAME"] },
  { key: "GY", name: "Guyana", region: "Latin America", codes: ["GY", "GUY"], words: ["GUYANA"] },
  { key: "CB", name: "Caribbean", region: "Latin America", codes: ["CAR", "CRB"], words: ["CARIBBEAN", "CARRIBEAN", "CARIBBIEAN", "CARIBE", "CARIB"] },
  { key: "LAT", name: "Latin America", region: "Latin America", codes: ["LAT", "LATAM", "LATINO"], words: ["LATINO", "LATINA", "LATIN", "LATAM", "LATIN AMERICA", "HISPANO"] },

  // ---- Europe
  { key: "GB", name: "United Kingdom", region: "Europe", codes: ["UK", "GB", "GBR"], words: ["UNITED KINGDOM", "BRITAIN", "BRITISH", "ENGLAND"] },
  { key: "IE", name: "Ireland", region: "Europe", codes: ["IE", "IRL"], words: ["IRELAND", "IRISH"] },
  { key: "FR", name: "France", region: "Europe", codes: ["FR", "FRA"], words: ["FRANCE", "FRENCH", "FRANCAIS"] },
  { key: "DE", name: "Germany", region: "Europe", codes: ["DE", "GER", "DEU"], words: ["GERMANY", "DEUTSCHLAND", "GERMAN", "DEUTSCH"] },
  { key: "ES", name: "Spain", region: "Europe", codes: ["ES", "ESP"], words: ["SPAIN", "ESPANA", "SPANISH", "ESPANOL"] },
  { key: "IT", name: "Italy", region: "Europe", codes: ["IT", "ITA"], words: ["ITALY", "ITALIA", "ITALIAN", "ITALIANO"] },
  { key: "NL", name: "Netherlands", region: "Europe", codes: ["NL", "NED", "NLD", "HOL"], words: ["NETHERLANDS", "HOLLAND", "NEDERLAND", "DUTCH"] },
  { key: "BE", name: "Belgium", region: "Europe", codes: ["BE", "BEL"], words: ["BELGIUM", "BELGIQUE", "BELGIE"] },
  { key: "CH", name: "Switzerland", region: "Europe", codes: ["CH", "SUI", "CHE"], words: ["SWITZERLAND", "SWISS", "SUISSE", "SCHWEIZ"] },
  { key: "AT", name: "Austria", region: "Europe", codes: ["AT", "AUT"], words: ["AUSTRIA", "OSTERREICH"] },
  { key: "PT", name: "Portugal", region: "Europe", codes: ["PT", "POR", "PRT"], words: ["PORTUGAL", "PORTUGUES"] },
  { key: "PL", name: "Poland", region: "Europe", codes: ["PL", "POL"], words: ["POLAND", "POLSKA", "POLISH"] },
  { key: "RO", name: "Romania", region: "Europe", codes: ["RO", "ROU", "ROM"], words: ["ROMANIA", "ROMANIAN"] },
  { key: "HU", name: "Hungary", region: "Europe", codes: ["HU", "HUN"], words: ["HUNGARY", "MAGYAR"] },
  { key: "GR", name: "Greece", region: "Europe", codes: ["GR", "GRC", "GRE"], words: ["GREECE", "GREEK", "ELLADA"] },
  { key: "CY", name: "Cyprus", region: "Europe", codes: ["CY", "CYP"], words: ["CYPRUS"] },
  { key: "SE", name: "Sweden", region: "Europe", codes: ["SE", "SWE"], words: ["SWEDEN", "SVENSK", "SWEDISH"] },
  { key: "NO", name: "Norway", region: "Europe", codes: ["NO", "NOR"], words: ["NORWAY", "NORWEGIAN", "NORGE"] },
  { key: "DK", name: "Denmark", region: "Europe", codes: ["DK", "DEN", "DNK"], words: ["DENMARK", "DANISH", "DANMARK"] },
  { key: "FI", name: "Finland", region: "Europe", codes: ["FI", "FIN"], words: ["FINLAND", "FINNISH", "SUOMI"] },
  { key: "IS", name: "Iceland", region: "Europe", codes: ["IS", "ISL"], words: ["ICELAND"] },
  { key: "CZ", name: "Czechia", region: "Europe", codes: ["CZ", "CZE"], words: ["CZECH", "CZECHIA"] },
  { key: "SK", name: "Slovakia", region: "Europe", codes: ["SK", "SVK"], words: ["SLOVAKIA", "SLOVAK"] },
  { key: "HR", name: "Croatia", region: "Europe", codes: ["HR", "CRO", "HRV"], words: ["CROATIA", "HRVATSKA"] },
  { key: "RS", name: "Serbia", region: "Europe", codes: ["RS", "SRB", "SER"], words: ["SERBIA", "SRBIJA"] },
  { key: "BA", name: "Bosnia", region: "Europe", codes: ["BA", "BIH", "BOS"], words: ["BOSNIA", "BOSNA"] },
  { key: "SI", name: "Slovenia", region: "Europe", codes: ["SI", "SVN"], words: ["SLOVENIA"] },
  { key: "BG", name: "Bulgaria", region: "Europe", codes: ["BG", "BGR", "BUL"], words: ["BULGARIA"] },
  { key: "MK", name: "North Macedonia", region: "Europe", codes: ["MK", "MKD"], words: ["MACEDONIA"] },
  { key: "ME", name: "Montenegro", region: "Europe", codes: ["MNE", "MNG", "MON"], words: ["MONTENEGRO"] },
  { key: "AL", name: "Albania", region: "Europe", codes: ["AL", "ALB"], words: ["ALBANIA", "SHQIP", "SHQIPERIA", "KOSOVA"] },
  { key: "XK", name: "Kosovo", region: "Europe", codes: ["XK"], words: ["KOSOVO"] },
  { key: "LV", name: "Latvia", region: "Europe", codes: ["LV", "LVA"], words: ["LATVIA"] },
  { key: "LT", name: "Lithuania", region: "Europe", codes: ["LT", "LTU", "LIT"], words: ["LITHUANIA"] },
  { key: "EE", name: "Estonia", region: "Europe", codes: ["EE", "EST"], words: ["ESTONIA"] },
  { key: "LU", name: "Luxembourg", region: "Europe", codes: ["LU", "LUX"], words: ["LUXEMBOURG"] },
  { key: "MT", name: "Malta", region: "Europe", codes: ["MT", "MLT"], words: ["MALTA"] },
  { key: "RU", name: "Russia", region: "Europe", codes: ["RU", "RUS"], words: ["RUSSIA", "RUSSIAN"] },
  { key: "UA", name: "Ukraine", region: "Europe", codes: ["UA", "UKR"], words: ["UKRAINE"] },
  { key: "BY", name: "Belarus", region: "Europe", codes: ["BY", "BLR"], words: ["BELARUS"] },
  { key: "MD", name: "Moldova", region: "Europe", codes: ["MD", "MDA"], words: ["MOLDOVA"] },
  { key: "TR", name: "Turkey", region: "Europe", codes: ["TR", "TUR"], words: ["TURKEY", "TURKIYE", "TURKISH"] },
  { key: "SCT", name: "Scotland", region: "Europe", codes: ["SCO", "SCT"], words: ["SCOTLAND", "SCOTTISH"] },
  { key: "EU", name: "Europe", region: "Europe", codes: ["EU", "EUR", "BLN", "EXYU"], words: ["EUROPE", "EUROPEAN", "BALKAN", "EX YU", "EXYU"] },

  // ---- Middle East / Arabic
  { key: "SA", name: "Saudi Arabia", region: "Middle East", codes: ["KSA", "SAU"], words: ["SAUDI", "SAOUDI", "SAUDI ARABIA"] },
  { key: "AE", name: "UAE", region: "Middle East", codes: ["AE", "UAE", "ARE"], words: ["UAE", "EMIRATES", "ABU DHABI", "DUBAI"] },
  { key: "QA", name: "Qatar", region: "Middle East", codes: ["QA", "QAT"], words: ["QATAR"] },
  { key: "KW", name: "Kuwait", region: "Middle East", codes: ["KW", "KWT"], words: ["KUWAIT"] },
  { key: "BH", name: "Bahrain", region: "Middle East", codes: ["BH", "BHR"], words: ["BAHRAIN"] },
  { key: "OM", name: "Oman", region: "Middle East", codes: ["OM", "OMN"], words: ["OMAN"] },
  { key: "JO", name: "Jordan", region: "Middle East", codes: ["JO", "JOR"], words: ["JORDAN"] },
  { key: "LB", name: "Lebanon", region: "Middle East", codes: ["LB", "LBN"], words: ["LEBANON", "LIBAN"] },
  { key: "SY", name: "Syria", region: "Middle East", codes: ["SY", "SYR"], words: ["SYRIA"] },
  { key: "IL", name: "Israel", region: "Middle East", codes: ["IL", "ISR"], words: ["ISRAEL", "HEBREW"] },
  { key: "IQ", name: "Iraq", region: "Middle East", codes: ["IQ", "IRQ"], words: ["IRAQ"] },
  { key: "IR", name: "Iran", region: "Middle East", codes: ["IR", "IRN"], words: ["IRAN", "PERSIA", "PERSIAN", "FARSI"] },
  { key: "YE", name: "Yemen", region: "Middle East", codes: ["YE", "YEM"], words: ["YEMEN"] },
  { key: "PS", name: "Palestine", region: "Middle East", codes: ["PS", "PSE"], words: ["PALESTINE"] },
  { key: "ARB", name: "Arabic", region: "Middle East", codes: ["AR", "ARB", "ARAB", "ARABIC"], words: ["ARABIC", "ARAB", "MIDDLE EAST", "BEIN", "SHAHID", "MBC", "OSN", "ROTANA"] },
  { key: "KU", name: "Kurdistan", region: "Middle East", codes: ["KU", "KUR"], words: ["KURDISTAN", "KURDISH", "KURD"] },

  // ---- Asia
  { key: "IN", name: "India", region: "Asia", codes: ["IN", "IND"], words: ["INDIA", "INDIAN", "HINDI", "DESI", "BOLLYWOOD", "PUNJABI", "TAMIL", "TELUGU", "MALAYALAM", "KANNADA", "MARATHI", "GUJARATI", "BHOJPURI", "BENGALI"] },
  { key: "PK", name: "Pakistan", region: "Asia", codes: ["PK", "PAK"], words: ["PAKISTAN", "PAKISTANI", "URDU"] },
  { key: "BD", name: "Bangladesh", region: "Asia", codes: ["BD", "BGD", "BAN"], words: ["BANGLADESH", "BANGLA"] },
  { key: "PH", name: "Philippines", region: "Asia", codes: ["PH", "PHI", "PHL"], words: ["PHILIPPINES", "PHILIPPINE", "PHILIPINES", "PHILIPENNES", "FILIPINO", "FILIPINA", "PINOY", "TAGALOG"] },
  { key: "VN", name: "Vietnam", region: "Asia", codes: ["VN", "VNM", "VIE"], words: ["VIETNAM", "VIETNAMESE"] },
  { key: "TH", name: "Thailand", region: "Asia", codes: ["TH", "THA"], words: ["THAILAND", "THAI"] },
  { key: "MY", name: "Malaysia", region: "Asia", codes: ["MY", "MYS", "MAL"], words: ["MALAYSIA", "MALASIA", "MALAY"] },
  { key: "SG", name: "Singapore", region: "Asia", codes: ["SG", "SGP"], words: ["SINGAPORE"] },
  { key: "ID", name: "Indonesia", region: "Asia", codes: ["ID", "IDN"], words: ["INDONESIA", "INDONESIAN"] },
  { key: "MM", name: "Myanmar", region: "Asia", codes: ["MM", "MMR"], words: ["MYANMAR", "BURMA"] },
  { key: "KH", name: "Cambodia", region: "Asia", codes: ["KH", "KHM"], words: ["CAMBODIA", "KHMER"] },
  { key: "LA", name: "Laos", region: "Asia", codes: ["LA", "LAO"], words: ["LAOS"] },
  { key: "MN", name: "Mongolia", region: "Asia", codes: ["MN"], words: ["MONGOLIA"] },
  { key: "NP", name: "Nepal", region: "Asia", codes: ["NP", "NPL"], words: ["NEPAL", "NEPALI"] },
  { key: "LK", name: "Sri Lanka", region: "Asia", codes: ["LK", "LKA"], words: ["SRI LANKA", "SRILANKA", "SINHALA"] },
  { key: "CN", name: "China", region: "Asia", codes: ["CN", "CHN"], words: ["CHINA", "CHINESE", "MANDARIN", "CANTONESE"] },
  { key: "HK", name: "Hong Kong", region: "Asia", codes: ["HK", "HKG"], words: ["HONG KONG", "HONGKONG"] },
  { key: "TW", name: "Taiwan", region: "Asia", codes: ["TW", "TWN"], words: ["TAIWAN"] },
  { key: "JP", name: "Japan", region: "Asia", codes: ["JP", "JPN"], words: ["JAPAN", "JAPANESE", "NIHON"] },
  { key: "KR", name: "Korea", region: "Asia", codes: ["KR", "KOR"], words: ["KOREA", "KOREAN"] },
  { key: "AM", name: "Armenia", region: "Asia", codes: ["ARM"], words: ["ARMENIA", "ARMENIAN", "ARMENIE"] },
  { key: "AZ", name: "Azerbaijan", region: "Asia", codes: ["AZ", "AZE"], words: ["AZERBAIJAN", "AZERI"] },
  { key: "GE", name: "Georgia", region: "Asia", codes: ["GE", "GEO"], words: ["GEORGIA", "GEORGIE", "GEORGIAN"] },
  { key: "KZ", name: "Kazakhstan", region: "Asia", codes: ["KZ", "KAZ"], words: ["KAZAKHSTAN", "KAZAKH"] },
  { key: "UZ", name: "Uzbekistan", region: "Asia", codes: ["UZ", "UZB"], words: ["UZBEKISTAN", "UZBEK"] },
  { key: "KG", name: "Kyrgyzstan", region: "Asia", codes: ["KG", "KGZ"], words: ["KYRGYZSTAN"] },
  { key: "TJ", name: "Tajikistan", region: "Asia", codes: ["TJ", "TJK"], words: ["TAJIKISTAN"] },
  { key: "TM", name: "Turkmenistan", region: "Asia", codes: ["TM", "TKM"], words: ["TURKMENISTAN"] },
  { key: "AF", name: "Afghanistan", region: "Asia", codes: ["AF", "AFG"], words: ["AFGHANISTAN", "AFGHAN", "PASHTO", "DARI"] },
  { key: "ASIA", name: "Asia", region: "Asia", codes: ["AS", "ASIA"], words: ["ASIA", "ASIAN"] },

  // ---- Africa
  { key: "ZA", name: "South Africa", region: "Africa", codes: ["ZA", "RSA", "ZAF"], words: ["SOUTH AFRICA"] },
  { key: "NG", name: "Nigeria", region: "Africa", codes: ["NG", "NGA", "NIG"], words: ["NIGERIA", "NOLLYWOOD"] },
  { key: "KE", name: "Kenya", region: "Africa", codes: ["KE", "KEN"], words: ["KENYA"] },
  { key: "ET", name: "Ethiopia", region: "Africa", codes: ["ET", "ETH"], words: ["ETHIOPIA", "AMHARIC"] },
  { key: "EG", name: "Egypt", region: "Africa", codes: ["EG", "EGY"], words: ["EGYPT", "MASR"] },
  { key: "MA", name: "Morocco", region: "Africa", codes: ["MA", "MAR"], words: ["MOROCCO", "MAROC"] },
  { key: "DZ", name: "Algeria", region: "Africa", codes: ["DZ", "DZA", "ALG"], words: ["ALGERIA", "ALGERIE"] },
  { key: "TN", name: "Tunisia", region: "Africa", codes: ["TN", "TUN"], words: ["TUNISIA", "TUNISIE"] },
  { key: "LY", name: "Libya", region: "Africa", codes: ["LY", "LBY"], words: ["LIBYA"] },
  { key: "SD", name: "Sudan", region: "Africa", codes: ["SD", "SDN"], words: ["SUDAN"] },
  { key: "GH", name: "Ghana", region: "Africa", codes: ["GH", "GHA"], words: ["GHANA"] },
  { key: "SN", name: "Senegal", region: "Africa", codes: ["SN", "SEN"], words: ["SENEGAL"] },
  { key: "CI", name: "Ivory Coast", region: "Africa", codes: ["CI", "CIV"], words: ["IVORY COAST"] },
  { key: "CM", name: "Cameroon", region: "Africa", codes: ["CM", "CMR"], words: ["CAMEROON", "CAMEROUN"] },
  { key: "SO", name: "Somalia", region: "Africa", codes: ["SO", "SOM"], words: ["SOMALIA", "SOMALI"] },
  { key: "TZ", name: "Tanzania", region: "Africa", codes: ["TZ", "TZA"], words: ["TANZANIA"] },
  { key: "UG", name: "Uganda", region: "Africa", codes: ["UG", "UGA"], words: ["UGANDA"] },
  { key: "MR", name: "Mauritania", region: "Africa", codes: ["MR", "MRT"], words: ["MAURITANIA"] },
  { key: "AO", name: "Angola", region: "Africa", codes: ["AO", "AGO"], words: ["ANGOLA"] },
  { key: "NA", name: "Namibia", region: "Africa", codes: ["NAM"], words: ["NAMIBIA"] },
  { key: "AD", name: "Andorra", region: "Europe", codes: ["AD", "AND"], words: ["ANDORRA"] },
  { key: "AFR", name: "Africa", region: "Africa", codes: ["AFR", "AFRICA"], words: ["AFRICA", "AFRICAN"] },

  // ---- Oceania
  { key: "AU", name: "Australia", region: "Oceania", codes: ["AU", "AUS"], words: ["AUSTRALIA", "AUSTRALIAN"] },
  { key: "NZ", name: "New Zealand", region: "Oceania", codes: ["NZ", "NZL"], words: ["NEW ZEALAND"] },
  { key: "FJ", name: "Fiji", region: "Oceania", codes: ["FJ", "FJI"], words: ["FIJI"] },
  { key: "PG", name: "Papua New Guinea", region: "Oceania", codes: ["PG", "PNG"], words: ["PAPUA"] },
];

/**
 * Prefix codes that are a language or a quality tag, not a place. They never
 * decide a country on their own.
 */
export const NON_PLACE_PREFIX_CODES = new Set([
  "EN", "ENG", "MULTI", "INT", "GLOBAL", "VIP", "4K", "HD", "FHD", "UHD", "SD",
  "HEVC", "RAW", "PPV", "XXX", "XX", "18", "TOP", "NEW", "ALL",
]);

/** Ambiguous two-letter prefixes and how to read them when no country name is present. */
export const AMBIGUOUS_PREFIX_DEFAULT: Record<string, string> = {
  // "AM|" is the Americas block on most panels, Armenia on a few.
  AM: "NA_BLOCK",
  // "|NA|" is the North-Americas IPTV block on most panels; ISO NA is Namibia.
  NA: "NA_BLOCK",
  // "AR|" is Arabic on most panels, Argentina on some.
  AR: "ARB",
  // "SA|" is South America on some panels, Saudi Arabia on others.
  SA: "SA",
};
