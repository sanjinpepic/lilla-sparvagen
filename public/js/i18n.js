// Lilla Spårvägen in Swedish. The game is written in English; with Svenska chosen, text on screen
// is swapped for its Swedish version as it appears (exact phrases, then a few patterns for
// phrases with numbers and names in them). Longer texts with markup (tool hints, the tutorial)
// are translated where they are made, with tr(). Anything not yet translated stays in English.

let lang = "en";
export const getLang = () => lang;
export function setLang(l) { lang = l === "sv" ? "sv" : "en"; if (typeof document !== "undefined") { document.documentElement.lang = lang; if (lang === "sv") startDom(); } }

const SV = {
  // ---- toolbox, tabs, top bar
  "Look": "Titta", "Track": "Spår", "Tunnel": "Tunnel", "Station": "Station", "Line": "Linje", "Road": "Väg", "Streets": "Gator", "Bus stop": "Busshållplats", "Depot": "Depå", "Bulldoze": "Riv",
  "Goals": "Mål", "Lines": "Linjer", "Stats": "Statistik", "City": "Stad",
  "Bank": "Bank", "Riders": "Resenärer", "Mood": "Humör",
  "Look around · click stations and trams": "Titta runt · klicka på stationer och spårvagnar",
  "Draw double track · Shift for a straight line": "Rita dubbelspår · Shift för en rak linje",
  "Dig a tunnel under the city": "Gräv en tunnel under staden",
  "Open a station · next to one makes a platform": "Öppna en station · bredvid en annan blir den en plattform",
  "Draw a line through stations": "Dra en linje genom stationer",
  "Draw a road · over water it's a road bridge, for buses": "Rita en väg · över vatten blir det en vägbro, för bussar",
  "Bus & tram lanes and car-free streets": "Buss- och spårvagnsfiler och bilfria gator",
  "Bus stop: on any street, no track needed": "Busshållplats: på vilken gata som helst, inget spår behövs",
  "Depot: night service for the lines it connects to": "Depå: nattservice för linjerna den når",
  "Remove track, stations and depots · half refund": "Ta bort spår, stationer och depåer · halva pengarna tillbaka",
  "Pause (Space)": "Pausa (mellanslag)", "Normal speed": "Normal fart", "Pause": "Pausa",
  "Undo (Ctrl+Z)": "Ångra (Ctrl+Z)", "Redo (Ctrl+Y)": "Gör om (Ctrl+Y)", "Controls (?)": "Kontroller (?)", "Menu (Esc)": "Meny (Esc)",
  "Problems: what's wrong, and where (P)": "Problem: vad är fel, och var (P)",
  "Hide panel": "Dölj panelen",
  // ---- times of day, days, months
  "Morning rush": "Morgonrusning", "Midday": "Mitt på dagen", "Evening rush": "Kvällsrusning", "Early birds": "Morgonpigga", "Night owls": "Nattugglor", "Lazy morning": "Lat morgon", "Day trips": "Utflykter", "Evening out": "Kväll på stan", "Evening": "Kväll",
  // ---- menus and cards
  "Paused": "Pausat", "Back to the city": "Tillbaka till stan", "Controls": "Kontroller", "Settings": "Inställningar", "The chronicle": "Krönikan", "Achievements": "Utmärkelser", "Save to a file": "Spara till fil", "Replay the tutorial": "Spela introduktionen igen", "Main menu": "Huvudmeny", "City portrait": "Stadsporträtt",
  "Done": "Klar", "Finish line": "Avsluta linjen", "Cancel": "Avbryt", "All day": "Hela dygnet", "Day only": "Bara dagtid", "Night only": "Bara natt", "Close": "Stäng", "OK": "OK", "Onwards!": "Framåt!", "Keep playing": "Spela vidare", "Keep building": "Bygg vidare", "Lovely": "Härligt", "Keep it": "Behåll den", "Keep my city": "Behåll min stad",
  "Shadows": "Skuggor", "Soft sun shadows. Turn off on slower computers.": "Mjuka solskuggor. Stäng av på långsammare datorer.",
  "Picture": "Bild", "Lower is faster.": "Lägre går snabbare.", "Sharp": "Skarp", "Balanced": "Balanserad", "Fast": "Snabb",
  "Station signs": "Stationsskyltar", "Names and waiting counts over the map.": "Namn och antal väntande över kartan.",
  "Interface size": "Gränssnittets storlek", "Make buttons and text bigger or smaller.": "Gör knappar och text större eller mindre.", "Small": "Liten", "Normal": "Normal", "Large": "Stor",
  "Street life": "Gatuliv", "Cars, wagons, cyclists and people strolling. Fewer is faster.": "Bilar, vagnar, cyklister och flanörer. Färre går snabbare.", "Full": "Fullt", "Light": "Lätt", "Off": "Av",
  "Traffic sound": "Trafikljud", "The engine rumble (or hooves) of busy streets.": "Motorbrummet (eller hovarna) på livliga gator.", "Quiet": "Tyst",
  "Line colours": "Linjefärger", "Colour-blind safe colours keep lines apart for everyone. Recolours this city's lines too.": "Färgblindsäkra färger håller isär linjerna för alla. Färgar om stadens linjer också.", "Classic": "Klassiska", "Colour-blind safe": "Färgblindsäkra",
  "Nature": "Natur", "Grass in the parks, flowers, falling leaves, fireflies and morning mist. Less is faster.": "Gräs i parkerna, blommor, fallande löv, eldflugor och morgondimma. Mindre går snabbare.",
  "City sounds": "Stadens ljud", "Motors, doors, wheels on curves, gulls by the water and birds in the parks.": "Motorer, dörrar, hjul i kurvor, måsar vid vattnet och fåglar i parkerna.",
  "Station announcements": "Hållplatsutrop", "In the cab view: a chime and the next stop, spoken.": "I förarhytten: en ljudsignal och nästa hållplats, uppläst.",
  "Sounds and music": "Ljud och musik", "Use the speaker button in the top bar.": "Använd högtalarknappen i toppraden.",
  "Language": "Språk", "English, or Svenska.": "Engelska eller svenska.",
  // ---- home screen
  "A tiny Swedish tram tycoon. How long have you got?": "Ett litet svenskt spårvägsspel. Hur mycket tid har du?",
  "Grow a city": "Väx en stad", "Challenges": "Utmaningar", "City of the day": "Dagens stad", "Free build": "Fritt bygge",
  "The long game. Pick Stockholm, Göteborg or Malmö, start with three districts in 1904 and grow the network across the whole city. The council judges you every week.": "Det långa spelet. Välj Stockholm, Göteborg eller Malmö, börja med tre stadsdelar 1904 och bygg ut nätet över hela staden. Kommunfullmäktige bedömer dig varje vecka.",
  "Short puzzles of 4–12 minutes. Earn up to three stars.": "Korta pussel på 4–12 minuter. Ta upp till tre stjärnor.",
  "One week on a city that changes every day. Same city for everyone: beat your best score.": "En vecka i en stad som byts varje dag. Samma stad för alla: slå ditt rekord.",
  "A whole city, five million kronor, no council. Just build.": "En hel stad, fem miljoner kronor, inget kommunfullmäktige. Bara bygg.",
  "Play": "Spela", "New": "Ny", "Empty": "Tom", "Continue": "Fortsätt", "Build": "Bygg", "Choose a challenge": "Välj en utmaning", "Play today's city": "Spela dagens stad", "Restart": "Börja om", "Load a city from a file": "Ladda en stad från fil", "Back": "Tillbaka",
  "Choose your city": "Välj din stad", "Each city has its own map, districts, goals and events. Later you can connect cities with trains and planes.": "Varje stad har sin egen karta, stadsdelar, mål och evenemang. Senare kan du koppla ihop städerna med tåg och flyg.",
  // ---- the panel
  "The council": "Kommunfullmäktige", "Getting around": "Att ta sig fram", "The people": "Invånarna", "Trips that still need a car": "Resor som fortfarande kräver bil", "connect these next": "koppla ihop dessa härnäst",
  "of trips possible without a car": "av resorna går att göra utan bil", "walking, cycling, or on your network (short walks between stops count)": "till fots, på cykel eller med ditt nät (korta promenader mellan hållplatser räknas)",
  "Walk": "Gå", "Bike": "Cykel", "Your network": "Ditt nät", "Car": "Bil", "Can't go": "Kommer inte fram", "Horse and cart": "Häst och vagn",
  "Show": "Visa", "Show traffic on the map": "Visa trafiken på kartan", "Hide traffic": "Dölj trafiken", "Show fewer": "Visa färre",
  "No lines yet. Build track, add two stations, then use the Line tool (5).": "Inga linjer än. Bygg spår, lägg till två stationer och använd sedan linjeverktyget (5).",
  "Edit": "Ändra", "Buy vehicle": "Köp fordon", "No depot": "Ingen depå", "As they come": "Allt eftersom", "No vehicles yet": "Inga fordon än",
  "Ticket prices": "Biljettpriser", "Base fare": "Grundtaxa", "Rush-hour extra": "Rusningstillägg", "City events": "Evenemang", "Your Sweden": "Ditt Sverige", "Earlier": "Tidigare",
  "Long goals": "Långa mål", "after the finale": "efter finalen",
  "intercity": "fjärrtrafik", "Centralen:": "Centralen:", "not chosen": "inte vald", "(pick a station in the Station tab)": "(välj en station i fliken Station)", "Airport:": "Flygplats:",
  "Intercity rail": "Fjärrtåg", "Flights": "Flyg", "Build the airport first.": "Bygg flygplatsen först.", "First name a station your Centralen (Station tab).": "Gör först en station till din Centralen (fliken Station).",
  "Cheap night tickets": "Billiga nattbiljetter", "−40% after 22:00, more night owls": "−40 % efter 22.00, fler nattugglor", "Riders per day": "Resenärer per dag", "Fare income per day": "Biljettintäkter per dag",
  "Compared with standard fares, on an uncrowded network. Raise prices when trams are packed and people give up. Lower them to fill empty seats and reach goals faster.": "Jämfört med vanliga priser, på ett nät utan trängsel. Höj priserna när vagnarna är fulla och folk ger upp. Sänk dem för att fylla tomma platser och nå målen snabbare.",
  "Back to standard": "Tillbaka till normalpris", "Open": "Öppna",
  "Nothing on yet. Concerts, derbies, markets and festivals get booked in districts your lines reach. Watch the morning paper.": "Inget på gång än. Konserter, derbyn, marknader och festivaler bokas i stadsdelar som dina linjer når. Håll koll på morgontidningen.",
  "Trams": "Spårvagnar", "Metro": "Tunnelbana", "Trains": "Tåg", "Buses": "Bussar", "Ferries": "Färjor", "Ferry pier": "Färjeläge", "Ferry": "Färja",
  "Click the shore next to open water for a pier. Link two piers with the Line tool for a ferry: no bridge needed.": "Klicka på stranden vid öppet vatten för ett färjeläge. Koppla ihop två med Linje-verktyget för en färja: ingen bro behövs.",
  "Piers go on the shore, next to open water.": "Färjelägen byggs på stranden, vid öppet vatten.", "Piers go on the shore, next to the water.": "Färjelägen byggs på stranden, vid vattnet.", "No open water connects those piers.": "Inget öppet vatten förbinder de färjelägena.", "Ferry lines need boats.": "Färjelinjer behöver båtar.", "Boats run on ferry lines, between piers.": "Båtar går på färjelinjer, mellan färjelägen.", "Buy a vehicle": "Köp ett fordon",
  "Local": "Lokal", "Quick off the mark": "Snabb i starten", "Tilts in bends": "Lutar i kurvor", "Slow to start": "Trög i starten",
  "No requests right now. Once you have a line running, the council will start asking for things.": "Inga önskemål just nu. När du har en linje igång börjar kommunfullmäktige be om saker.",
  "Every trip in the city can be made without a car. Lagom perfect.": "Varje resa i staden går att göra utan bil. Lagom perfekt.",
  "No exhaust yet: the wagons are pulled by horses.": "Inga avgaser än: vagnarna dras av hästar.",
  // ---- weekly report
  "Happy": "Nöjda", "Gave up": "Gav upp", "Fares": "Biljettintäkter", "Running costs": "Driftkostnader", "Built": "Byggt", "Upkeep": "Underhåll", "Breakdowns": "Haverier", "Without a car": "Utan bil",
  "A good week. A few grumbles at the platforms.": "En bra vecka. Lite gnäll på perrongerna.",
  "It worked, mostly. People noticed the waits.": "Det funkade, för det mesta. Folk märkte väntetiderna.",
  "Long queues and short tempers.": "Långa köer och kort stubin.",
  "A rough week. The council is not amused.": "En tuff vecka. Kommunfullmäktige är inte roade.",
  // ---- streets tool
  "Back to normal": "Tillbaka till vanlig", "Bus & tram lane · 150 kr": "Buss- och spårvagnsfil · 150 kr", "Car-free · 300 kr": "Bilfri · 300 kr", "Bike lane · 120 kr": "Cykelbana · 120 kr",
  "Drag along a street: buses and street trams there ignore the traffic. Press": "Dra längs en gata: bussar och spårvagnar där slipper trafiken. Tryck",
  "Drag along a street: cars go round it, buses and trams still run, and people come for a stroll. Press": "Dra längs en gata: bilarna får åka runt, bussar och spårvagnar kör fortfarande, och folk kommer för att flanera. Tryck",
  "Drag along a street: green bike lanes make cycling to and from the district more popular. Press": "Dra längs en gata: gröna cykelbanor gör det populärare att cykla till och från stadsdelen. Tryck",
  "Drag along a street to make it an ordinary street again. Press": "Dra längs en gata för att göra den till en vanlig gata igen. Tryck",
  "to switch.": "för att byta.",
  // ---- history and the finale
  "Scrap the trams": "Skrota spårvagnarna", "Keep the trams": "Behåll spårvagnarna", "Håll höger!": "Håll höger!", "Told you so": "Vad var det jag sa", "Välkomna tillbaka!": "Välkomna tillbaka!", "Heja Göteborg!": "Heja Göteborg!",
  "Riders, all told": "Resenärer totalt", "Stations": "Stationer", "Vehicles": "Fordon", "Districts": "Stadsdelar", "Trips without a car": "Resor utan bil", "People who don't need a car": "Invånare som klarar sig utan bil", "Best week": "Bästa veckan",
  // ---- weather
  "Rainy day": "Regnig dag", "It's raining": "Det regnar",
  "Bikes stay home and the trams fill up. Whoever doesn't fit under the roof gets wet.": "Cyklarna får stå och spårvagnarna fylls. Den som inte får plats under taket blir blöt.",
  "Rain over the city. Umbrellas up at every stop; the cycle lanes are empty.": "Regn över stan. Paraplyerna uppe vid varje hållplats; cykelbanorna är tomma.",
  "The rain has stopped. Puddles, wet cobbles, and the bikes come back out.": "Regnet har slutat. Vattenpölar, blöta kullerstenar, och cyklarna kommer fram igen.",
};
// phrases with numbers or names in them
const SV_PATTERNS = [
  [/^Forecast: rain (.+)\. Bring an umbrella, and maybe leave the bike at home\.$/, "Väderprognos: regn $1. Ta med paraply, och låt kanske cykeln stå hemma."],
  [/^(.+) · fewer cyclists, more riders$/, "$1 · färre cyklister, fler resenärer"],
  [/^Night (Bus|Line|Ferry|Loop) (\d+)$/, (m, k, n) => `Natt${{ Bus: "buss", Line: "linje", Ferry: "färja", Loop: "slinga" }[k]} ${n}`],
  [/^Line (\d+) rests from 01:00 to 05:00: no running costs, but night owls can.t use it\.$/, "Linje $1 vilar 01:00–05:00: inga driftkostnader, men nattugglor kan inte åka med."],
  [/^Line (\d+) is now a night line: it runs from 23:00 to 05:00 only\.$/, "Linje $1 är nu en nattlinje: den går bara 23:00–05:00."],
  [/^Line (\d+) runs all day and all night\.$/, "Linje $1 går hela dygnet."],
  [/^Ferry pier · (.+)$/, "Färjeläge · $1"],
  [/^Ferry (\d+)$/, "Färja $1"],
  [/^(.+) is open\. Add a second pier, then link them with the Line tool \(5\)\.$/, "$1 är öppet. Bygg ett färjeläge till och koppla ihop dem med Linje-verktyget (5)."],
  [/^Buy (\d+) · (.+)$/, "Köp $1 · $2"],
  [/^Add (\d+) more vehicles?, or bigger ones$/, "Lägg till $1 fordon till, eller större"],
  [/^Add (\d+) to line (\d+), or upgrade the station$/, "Lägg till $1 på linje $2, eller bygg ut stationen"],
  [/^Add (\d+) to line (\d+)$/, "Lägg till $1 på linje $2"],
  [/^Bought (\d+) for line (\d+)\.(.*)$/, "Köpte $1 till linje $2.$3"],
  [/^(\d[\d\s]*) waiting$/, "$1 väntar"],
  [/^Week (\d+) report$/, "Vecka $1 – rapport"],
  [/^([\d\s]+) trips a day$/, "$1 resor om dagen"],
  [/^(\d+) of (\d+) get there without a car$/, "$1 av $2 tar sig fram utan bil"],
  [/^from (.+)$/, "från $1"],
  [/^Line (\d+)$/, "Linje $1"],
  [/^Loop (\d+)$/, "Ringlinje $1"],
  [/^Bus (\d+)$/, "Buss $1"],
  [/^Buy · (.+)$/, "Köp · $1"],
  [/^trust (\d+)%$/, "förtroende $1%"],
  [/^Slot (\d)$/, "Plats $1"],
  [/^Show all (\d+)$/, "Visa alla $1"],
  [/^Every (\d+) min$/, "Var $1:e minut"],
  [/^(\d+) of (\d+) districts$/, "$1 av $2 stadsdelar"],
  [/^(.+) · (\d+) left · (.+)$/, "$1 · $2 kvar · $3"],
  [/^ERA (\d) OF 4$/i, "ERA $1 AV 4"],
  [/^Weekly grant ×(.+)$/, "Veckobidrag ×$1"],
  [/^(\d+) of (\d+) stars$/, "$1 av $2 stjärnor"],
  [/^Next: (.+)$/, "Nästa: $1"],
  [/^⭐ (\d+) of (\d+) stars$/, "⭐ $1 av $2 stjärnor"],
  [/^Today: start in (.+)$/, (_m, rest) => "I dag: börja i " + rest.replace(/ with /, " med ").replace(/ on day /g, " dag ")],
  [/^(\d+) \/ (\d+) riders$/, "$1 / $2 resenärer"],
  [/^Your (.+)$/, "Ditt $1"],
  [/^typical ride now (.+)$/i, "en vanlig resa nu $1"],
  [/^Build (.+) airport · (.+)$/, "Bygg $1 flygplats · $2"],
  [/^Open · (.+)$/, "Öppna · $1"],
  [/^Free build: all of (.+) and five million kronor\. Have fun!$/, "Fritt bygge: hela $1 och fem miljoner kronor. Ha så kul!"],
  [/^cover (\d+)% of (.+)$/, "täck $1% av $2"],
  [/^([\d\s]+) a day (drive|go by horse and cart) or stay home · (.+)$/, (_m, n, how, why) => `${n} om dagen ${how === "drive" ? "kör bil" : "tar häst och vagn"} eller stannar hemma · ${why.replace(/^no stop in /, "ingen hållplats i ").replace(/^not connected$/, "inte ihopkopplat").replace(/^too few stops nearby$/, "för få hållplatser i närheten").replace(/(\d+) changes?, few stops nearby/, "$1 byten, få hållplatser i närheten")}`],
  [/^At: (.+)$/, "Vid: $1"],
];
const DAYS = { Mon: "mån", Tue: "tis", Wed: "ons", Thu: "tor", Fri: "fre", Sat: "lör", Sun: "sön" };
const MONTHS = { Jan: "jan", Feb: "feb", Mar: "mar", Apr: "apr", May: "maj", Jun: "jun", Jul: "jul", Aug: "aug", Sep: "sep", Oct: "okt", Nov: "nov", Dec: "dec" };

/** Translate a text (exact phrase or pattern). Unknown text comes back unchanged. */
export function tr(text) {
  if (lang !== "sv" || !text) return text;
  const key = text.trim();
  if (SV_LONG[key]) return SV_LONG[key];
  if (SV[key]) return text.replace(key, SV[key]);
  for (const [re, out] of SV_PATTERNS) if (re.test(key)) return text.replace(key, key.replace(re, out));
  // the clock's day label: "Mon · May 1904" or "Mon · May · day 3"
  const m = key.match(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) · (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)( · day (\d+)| (\d{4}))$/);
  if (m) return text.replace(key, `${DAYS[m[1]]} · ${MONTHS[m[2]]}${m[4] ? ` · dag ${m[4]}` : ` ${m[5]}`}`);
  return text;
}

// ---- longer texts with markup, translated where they're made
const SV_LONG = {
  // tool hints
  "Drag to move · right-drag to turn · scroll to zoom · click a tram to ride along. Press <kbd>?</kbd> for all controls.": "Dra för att flytta · högerdra för att vrida · scrolla för att zooma · klicka på en spårvagn för att åka med. Tryck <kbd>?</kbd> för alla kontroller.",
  "Draw track: it follows your mouse tile by tile. Hold <kbd>Shift</kbd> for a straight line, drag back to undo, right-click to cancel.": "Rita spår: det följer musen ruta för ruta. Håll <kbd>Shift</kbd> för en rak linje, dra tillbaka för att ångra, högerklicka för att avbryta.",
  "Draw a tunnel. The city above stays put. Leave one straight land tile before the mouth for the ramp.": "Rita en tunnel. Staden ovanför står kvar. Lämna en rak markruta före mynningen till rampen.",
  "Click track, a bend, a bridge or a tunnel. Right beside an existing station, across the track, it becomes another platform.": "Klicka på spår, en kurva, en bro eller en tunnel. Precis bredvid en befintlig station, tvärs över spåret, blir den en till plattform.",
  "Click stations in the order trams should visit them, then <kbd>Enter</kbd>.": "Klicka på stationerna i den ordning spårvagnarna ska besöka dem, sedan <kbd>Enter</kbd>.",
  "Click stations to add them (they slot in where they fit best) or to remove them.": "Klicka på stationer för att lägga till dem (de hamnar där de passar bäst) eller ta bort dem.",
  "Click or drag over track and stations to remove them. You get half your money back.": "Klicka eller dra över spår och stationer för att ta bort dem. Du får tillbaka halva summan.",
  "Draw a road: it follows your mouse like track. On a lot it buys out the house, over water it becomes a road bridge. Buses use roads and bridges.": "Rita en väg: den följer musen som spår. På en tomt löser den in huset, över vatten blir den en vägbro. Bussar kör på vägar och broar.",
  "Click a street to put a bus stop there. Then use the Line tool on bus stops to make a bus line: no track needed.": "Klicka på en gata för att sätta en busshållplats där. Använd sedan linjeverktyget på busshållplatser för att göra en busslinje: inget spår behövs.",
  "Click straight track (or the end of a siding) for a depot. Lines connected to it get night service: up to 8 vehicles a night.": "Klicka på rakt spår (eller slutet av ett sidospår) för en depå. Linjer som når den får nattservice: upp till 8 fordon per natt.",
};

// ---- the tutorial in Swedish (titles and texts by step, in order)
export const TUTORIAL_SV = [
  ["Välkommen till {city}, 1904", "Du sköter stadens spårvagnar. Vi bygger din första linje här. Dra i kartan för att flytta den, scrolla för att zooma och högerdra för att vrida."],
  ["Lägg lite spår", "Välj <b>Spår</b> (tangent <kbd>2</kbd>) och rita längs den lysande gatan. Gator är det billigaste stället för spår."],
  ["Två stationer", "Välj <b>Station</b> (<kbd>4</kbd>) och klicka på ditt nya spår nära varje ände. Varje station betjänar hem och arbetsplatser inom tre rutor."],
  ["Gör det till en linje", "Välj <b>Linje</b> (<kbd>5</kbd>), klicka på stationerna i den ordning spårvagnarna ska åka, och tryck sedan <kbd>Enter</kbd>."],
  ["Köp en spårvagn", "I fliken <b>Linjer</b>, tryck på <b>Köp fordon</b>. År 1904 finns veteranvagnar: Classic A25 är ett fint första val."],
  ["Låt den rulla", "Se till att klockan går (<kbd>mellanslag</kbd> pausar). Titta när folk kliver på: varje biljett dyker upp som ett mynt. Klicka på en spårvagn för att åka med, <kbd>C</kbd> för förarplatsen."],
  ["Vad är fel?", "Tryck <kbd>P</kbd> (eller varningsskylten högst upp). Röda ringar är trånga stationer, röda rutor är hem ingen spårvagn når, och bågar är resor folk vill göra men inte kan."],
  ["En spårvagn till", "Rusningstiderna blir fulla. Lägg till en andra spårvagn med knappen <b>+1</b> på linjekortet, eller i butiken."],
  ["En depå för natten", "Spårvagnar slits. Rita två rutor spår från slutet av linjen (de lysande rutorna), välj sedan <b>Depå</b> (<kbd>7</kbd>) och klicka på änden. Linjer som når en depå lagas varje natt."],
  ["Att ta sig fram utan bil", "Alla vill till något: jobbet, parken, stan. Öppna fliken <b>Stad</b>. <b>Att ta sig fram</b> visar hur många resor som går att göra utan bil, och vilka som fortfarande kräver en. Tryck <b>Visa</b> på en för att se den, och <kbd>T</kbd> för trafiken på kartan."],
  ["Gator för människor", "Verktyget <b>Gator</b> (<kbd>0</kbd>) målar buss- och spårvagnsfiler, där dina fordon slipper trafiken, och bilfria gator, där folk flanerar. Längre fram under seklet kommer kommunfullmäktige att be om båda."],
  ["Staden växer", "Täck 30% av en stadsdel med stationer på en linje så kommer grannarna fram ur molnen, även över vattnet. Fliken <b>Mål</b> visar vad som öppnas härnäst och hur nära du är."],
  ["Söndagskvällar", "Varje söndag får du ett betyg. Nöjda resenärer ger större bidrag från kommunfullmäktige, och de kommer att be dig om saker också. Bygg ut nätet, nå tunnelbanan 1950 och bli Spårvägskung. Lycka till!"],
];

// ---- translating the page as it changes
const ATTRS = ["title", "aria-label", "data-tip", "placeholder"];
function translateNode(node) {
  if (node.nodeType === 3) {
    const v = node.nodeValue;
    if (v && v.trim()) { const t = tr(v); if (t !== v) node.nodeValue = t; }
    return;
  }
  if (node.nodeType !== 1 || node.tagName === "SCRIPT" || node.tagName === "STYLE" || node.tagName === "CANVAS") return;
  for (const a of ATTRS) { const v = node.getAttribute?.(a); if (v) { const t = tr(v); if (t !== v) node.setAttribute(a, t); } }
  for (const c of node.childNodes) translateNode(c);
}
let observer = null;
function startDom() {
  if (observer || typeof document === "undefined") return;
  translateNode(document.body);
  observer = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "characterData") translateNode(m.target);
      else if (m.type === "attributes") translateNode(m.target);
      else for (const n of m.addedNodes) translateNode(n);
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
