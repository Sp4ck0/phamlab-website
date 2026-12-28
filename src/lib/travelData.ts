// Reference data for the travel stats page. Countries and territories follow the UN's
// geographic regions; names match world-atlas unless given as "Full name=atlas name".

export const REGIONS = ["Asia", "Europe", "Africa", "Latin America and the Caribbean", "Oceania", "Northern America"] as const;
export type Region = (typeof REGIONS)[number];

const BY_REGION: Record<Region, string> = {
  Asia: "Afghanistan|Armenia|Azerbaijan|Bahrain|Bangladesh|Bhutan|Brunei|Cambodia|China|Cyprus|Georgia|Hong Kong|India|Indonesia|Iran|Iraq|Israel|Japan|Jordan|Kazakhstan|Kuwait|Kyrgyzstan|Laos|Lebanon|Macao|Malaysia|Maldives|Mongolia|Myanmar|Nepal|North Korea|Oman|Pakistan|Palestine|Philippines|Qatar|Saudi Arabia|Singapore|South Korea|Sri Lanka|Syria|Taiwan|Tajikistan|Thailand|Timor-Leste|Turkey|Turkmenistan|United Arab Emirates|Uzbekistan|Vietnam|Yemen",
  Europe: "Albania|Andorra|Austria|Belarus|Belgium|Bosnia and Herzegovina=Bosnia and Herz.|Bulgaria|Croatia|Czech Republic=Czechia|Denmark|Estonia|Faroe Islands=Faeroe Is.|Finland|France|Germany|Gibraltar|Greece|Hungary|Iceland|Ireland|Isle of Man|Italy|Jersey|Kosovo|Latvia|Liechtenstein|Lithuania|Luxembourg|Malta|Moldova|Monaco|Montenegro|Netherlands|North Macedonia=Macedonia|Norway|Poland|Portugal|Romania|Russia|San Marino|Serbia|Slovakia|Slovenia|Spain|Sweden|Switzerland|Ukraine|United Kingdom|Vatican City=Vatican",
  Africa: "Algeria|Angola|Benin|Botswana|Burkina Faso|Burundi|Cabo Verde|Cameroon|Central African Republic=Central African Rep.|Chad|Comoros|Congo|DR Congo=Dem. Rep. Congo|Djibouti|Egypt|Equatorial Guinea=Eq. Guinea|Eritrea|Eswatini=eSwatini|Ethiopia|Gabon|Gambia|Ghana|Guinea|Guinea-Bissau|Ivory Coast=Côte d'Ivoire|Kenya|Lesotho|Liberia|Libya|Madagascar|Malawi|Mali|Mauritania|Mauritius|Mayotte|Morocco|Mozambique|Namibia|Niger|Nigeria|Réunion|Rwanda|Saint Helena|Sao Tome and Principe=São Tomé and Principe|Senegal|Seychelles|Sierra Leone|Somalia|South Africa|South Sudan=S. Sudan|Sudan|Tanzania|Togo|Tunisia|Uganda|Western Sahara=W. Sahara|Zambia|Zimbabwe",
  "Latin America and the Caribbean": "Anguilla|Antigua and Barbuda=Antigua and Barb.|Argentina|Aruba|Bahamas|Barbados|Belize|Bolivia|Bonaire|Brazil|British Virgin Islands=British Virgin Is.|Cayman Islands=Cayman Is.|Chile|Colombia|Costa Rica|Cuba|Curaçao|Dominica|Dominican Republic=Dominican Rep.|Ecuador|El Salvador|Falkland Islands=Falkland Is.|French Guiana|Grenada|Guadeloupe|Guatemala|Guyana|Haiti|Honduras|Jamaica|Martinique|Mexico|Montserrat|Nicaragua|Panama|Paraguay|Peru|Puerto Rico|Saint Kitts and Nevis=St. Kitts and Nevis|Saint Lucia|Saint Vincent and the Grenadines=St. Vin. and Gren.|Sint Maarten|Suriname|Trinidad and Tobago|Turks and Caicos Islands=Turks and Caicos Is.|U.S. Virgin Islands=U.S. Virgin Is.|Uruguay|Venezuela",
  Oceania: "American Samoa|Australia|Cook Islands=Cook Is.|Fiji|French Polynesia=Fr. Polynesia|Guam|Kiribati|Marshall Islands=Marshall Is.|Micronesia|Nauru|New Caledonia|New Zealand|Niue|Northern Mariana Islands=N. Mariana Is.|Palau|Papua New Guinea|Samoa|Solomon Islands=Solomon Is.|Tokelau|Tonga|Tuvalu|Vanuatu|Wallis and Futuna=Wallis and Futuna Is.",
  "Northern America": "Bermuda|Canada|Greenland|Saint Pierre and Miquelon=St. Pierre and Miquelon|United States=United States of America",
};

export type Country = { name: string; region: Region; shape: string };

export const COUNTRIES: Country[] = REGIONS.flatMap((region) =>
  BY_REGION[region].split("|").map((entry) => {
    const [name, shape = name] = entry.split("=");
    return { name, region, shape };
  }),
);

export const NORDIC = ["Denmark", "Finland", "Iceland", "Norway", "Sweden"];

/** Other spellings people type, lowercased. */
const ALIASES: Record<string, string> = {
  usa: "United States", us: "United States", "united states of america": "United States",
  uk: "United Kingdom", england: "United Kingdom", scotland: "United Kingdom", wales: "United Kingdom",
  czechia: "Czech Republic", macau: "Macao", "türkiye": "Turkey", turkiye: "Turkey", uae: "United Arab Emirates",
  "viet nam": "Vietnam", korea: "South Korea", burma: "Myanmar", holland: "Netherlands", "cape verde": "Cabo Verde",
  "côte d'ivoire": "Ivory Coast", swaziland: "Eswatini", vatican: "Vatican City", "east timor": "Timor-Leste",
};

const BY_NAME = new Map(COUNTRIES.map((c) => [c.name.toLowerCase(), c]));

export function findCountry(name: string): Country | undefined {
  const key = name.trim().toLowerCase();
  return BY_NAME.get((ALIASES[key] ?? key).toLowerCase());
}

/** The 50 states and DC. */
export const US_STATES = "Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|District of Columbia|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming".split("|");

export function findState(name: string): string | undefined {
  const key = name.trim().toLowerCase();
  if (key === "washington dc" || key === "washington d.c." || key === "dc") return "District of Columbia";
  return US_STATES.find((s) => s.toLowerCase() === key);
}

const lines = (rows: string) => rows.split("|").map((r) => r.replace("=", "\t\t")).join("\n");

/** Starting points for a new checklist, as the text the list editor takes: name, visited, place. */
export const LIST_TEMPLATES: { name: string; text: string }[] = [
  {
    name: "US National Parks",
    text: lines("Acadia=Maine|American Samoa=American Samoa|Arches=Utah|Badlands=South Dakota|Big Bend=Texas|Biscayne=Florida|Black Canyon of the Gunnison=Colorado|Bryce Canyon=Utah|Canyonlands=Utah|Capitol Reef=Utah|Carlsbad Caverns=New Mexico|Channel Islands=California|Congaree=South Carolina|Crater Lake=Oregon|Cuyahoga Valley=Ohio|Death Valley=California, Nevada|Denali=Alaska|Dry Tortugas=Florida|Everglades=Florida|Gates of the Arctic=Alaska|Gateway Arch=Missouri|Glacier=Montana|Glacier Bay=Alaska|Grand Canyon=Arizona|Grand Teton=Wyoming|Great Basin=Nevada|Great Sand Dunes=Colorado|Great Smoky Mountains=North Carolina, Tennessee|Guadalupe Mountains=Texas|Haleakalā=Hawaii|Hawaii Volcanoes=Hawaii|Hot Springs=Arkansas|Indiana Dunes=Indiana|Isle Royale=Michigan|Joshua Tree=California|Katmai=Alaska|Kenai Fjords=Alaska|Kings Canyon=California|Kobuk Valley=Alaska|Lake Clark=Alaska|Lassen Volcanic=California|Mammoth Cave=Kentucky|Mesa Verde=Colorado|Mount Rainier=Washington|New River Gorge=West Virginia|North Cascades=Washington|Olympic=Washington|Petrified Forest=Arizona|Pinnacles=California|Redwood=California|Rocky Mountain=Colorado|Saguaro=Arizona|Sequoia=California|Shenandoah=Virginia|Theodore Roosevelt=North Dakota|Virgin Islands=U.S. Virgin Islands|Voyageurs=Minnesota|White Sands=New Mexico|Wind Cave=South Dakota|Wrangell–St. Elias=Alaska|Yellowstone=Wyoming, Montana, Idaho|Yosemite=California|Zion=Utah"),
  },
  {
    name: "New 7 Wonders",
    text: lines("Great Wall of China=China|Chichén Itzá=Mexico|Petra=Jordan|Machu Picchu=Peru|Christ the Redeemer=Brazil|Colosseum=Italy|Taj Mahal=India"),
  },
  { name: "Blank list", text: "" },
];
