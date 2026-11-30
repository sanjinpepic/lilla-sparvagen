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
  // ---- the top bar and toolbox
  "Expected passengers through today. The marker shows now.": "Väntade resenärer i dag. Markören visar nu.",
  "Game speed": "Spelets fart", "Fastest": "Snabbast", "Passengers delivered": "Resenärer framme", "Share of passengers who got where they wanted": "Andelen resenärer som kom dit de ville",
  "Game": "Spel", "Undo": "Ångra", "Redo": "Gör om", "Nothing to undo": "Inget att ångra", "Nothing to redo": "Inget att göra om", "Show problems": "Visa problem", "Close problems": "Stäng problemvyn",
  "Sound and music (M mutes sounds)": "Ljud och musik (M stänger av ljudet)", "Sound and music": "Ljud och musik", "Menu": "Meny", "North": "Norr", "Tools": "Verktyg",
  "Transport": "Kollektivtrafik", "Roads": "Vägar", "Tram & train": "Spårvagn och tåg", "Bus": "Buss", "Street rules": "Gaturegler", "Traffic": "Trafik",
  "Look around · click stations, trams, cars and people": "Titta runt · klicka på stationer, spårvagnar, bilar och folk",
  "Track, stations, tunnels, bus stops and piers": "Spår, stationer, tunnlar, busshållplatser och färjelägen",
  "Roads, bus lanes, car-free streets and traffic": "Vägar, bussfiler, bilfria gator och trafik",
  "Open a station on track · next to one makes a platform": "Öppna en station på spår · bredvid en annan blir den en plattform",
  "Dig a tunnel under the city and the water": "Gräv en tunnel under staden och vattnet",
  "On tunnel track it's an underground station": "På tunnelspår blir det en tunnelbanestation",
  "A bus stop on any street: no track needed": "En busshållplats på vilken gata som helst: inget spår behövs",
  "Draw a road · over water it's a road bridge": "Rita en väg · över vatten blir det en vägbro",
  "A ferry pier on the shore, next to open water": "Ett färjeläge på stranden, vid öppet vatten",
  "Bus & tram lane: they skip the traffic": "Buss- och spårvagnsfil: de slipper trafiken",
  "Car-free street: people stroll, buses and trams still run": "Bilfri gata: folk flanerar, bussar och spårvagnar kör ändå",
  "Green bike lanes: more people cycle": "Gröna cykelbanor: fler cyklar",
  "Back to an ordinary street": "Tillbaka till en vanlig gata",
  "Traffic lights on a junction: cars take turns · click again to remove": "Trafikljus i en korsning: bilarna turas om · klicka igen för att ta bort",
  "Lights that turn green for your trams and buses · click again to remove": "Ljus som slår om till grönt för dina spårvagnar och bussar · klicka igen för att ta bort",
  "A roundabout: no lights, more cars get through · not over track": "En rondell: inga ljus, fler bilar kommer fram · inte över spår",
  "Drag along streets: cars slow down and go round, more people cycle": "Dra längs gator: bilarna saktar ner och åker runt, fler cyklar",
  "Drag along streets: only cars going there come in": "Dra längs gator: bara bilar som ska dit kör in",
  "Drag along streets to take the signs away": "Dra längs gator för att ta bort skyltarna",
  "Drag along streets.": "Dra längs gator.",
  "no goals, no council": "inga mål, inget kommunfullmäktige", "What's new": "Nyheter",
  "Pick the": "Välj verktyget", "tool and click a station to see who's waiting and to upgrade it.": "och klicka på en station för att se vilka som väntar och för att bygga ut den.",
  // ---- the Lines tab
  "Your lines": "Dina linjer", "+ New line": "+ Ny linje", "‹ All lines": "‹ Alla linjer",
  "Track missing": "Spår saknas", "No vehicles": "Inga fordon", "Queueing": "Köar", "Breakdown": "Haveri", "Packed": "Fullpackad", "Running": "I trafik",
  "Click to rename": "Klicka för att byta namn", "Delete line": "Ta bort linjen", "Delete line (half of the vehicles' price back)": "Ta bort linjen (halva fordonspriset tillbaka)",
  "Status": "Status", "A vehicle every": "Ett fordon var", "How full": "Beläggning", "No priority": "Inget företräde", "Priority": "Företräde",
  "Night service: worn vehicles are fixed at 02:00 in a depot connected to the line, for 6% of their price. Off saves money, but worn vehicles break down.": "Nattservice: slitna fordon lagas kl. 02:00 i en depå som linjen når, för 6 % av priset. Av sparar pengar, men slitna fordon går sönder.",
  "Service hours: all day, day only (vehicles rest 01:00–05:00 and cost nothing to run), or night only (a night bus, 23:00–05:00)": "Trafiktider: hela dygnet, bara dagtid (fordonen vilar 01:00–05:00 och kostar inget att köra) eller bara natt (en nattbuss, 23:00–05:00)",
  "Priority at junctions: other lines give way to this one": "Företräde i korsningar: andra linjer väntar in den här",
  "Ride along": "Åk med", "Move to another line": "Flytta till en annan linje", "Sell": "Sälj",
  // ---- the Stats and City tabs
  "Riders today": "Resenärer i dag", "Fares today": "Biljetter i dag", "Fares last hour": "Biljetter senaste timmen", "Changes of line": "Linjebyten", "Gave up waiting": "Tröttnade på att vänta",
  "Riders per hour": "Resenärer per timme", "Fares per hour": "Biljettintäkter per timme", "last 24 h": "senaste 24 h", "now": "nu",
  "Weekdays peak around 08:00 and 17:00. Weekends are calmer mornings and busy afternoons to the parks, the old town and the sights. Running costs keep ticking at night, so don't over-buy.": "Vardagar toppar runt 08.00 och 17.00. Helger har lugnare morgnar och fulla eftermiddagar till parkerna, gamla stan och sevärdheterna. Driftkostnaderna tickar på om natten, så köp inte för mycket.",
  "Homes and shops": "Bostäder och affärer", "Homes": "Bostäder", "Shops and offices": "Affärer och kontor", "Parks": "Parker",
  "Exhaust from cars and lorries:": "Avgaser från bilar och lastbilar:", "a day": "om dagen",
  "the paper announces them each morning": "tidningen berättar om dem varje morgon", "Show on the map": "Visa på kartan",
  "Everyone takes the tram home afterwards too.": "Alla tar spårvagnen hem efteråt också.", "Bring": "Ta hit", "Grown round it": "Har vuxit runt den",
  // ---- the controls sheet
  "Camera": "Kamera", "Drag": "Dra", "Move the map": "Flytta kartan", "Right-drag": "Högerdra", "Turn and tilt": "Vrid och luta", "Scroll": "Scrolla", "Zoom to the cursor": "Zooma mot markören",
  "Move (arrows too)": "Flytta (piltangenterna också)", "Turn": "Vrid", "Zoom (+ and − too)": "Zooma (+ och − också)", "Double-click": "Dubbelklicka", "Fly there": "Flyg dit",
  "Back to the centre": "Tillbaka till mitten", "Minimap": "Minikarta", "Click or drag to jump": "Klicka eller dra för att hoppa",
  "Building": "Bygga", "drag": "dra", "Straight track": "Rakt spår", "Drag back": "Dra tillbaka", "Shorten what you draw": "Korta det du ritar", "Right-click": "Högerklicka",
  "Finish a line or edit": "Avsluta en linje eller ändring", "Cancel, or the menu": "Avbryt, eller menyn",
  "Riding and views": "Åka med och vyer", "Click a vehicle": "Klicka på ett fordon", "Follow it": "Följ det", "The driver's cab": "Förarhytten", "A window seat": "En fönsterplats", "Stop following": "Sluta följa",
  "Problems": "Problem", "Photo mode": "Fotoläge", "Space": "Mellanslag", "Pause and resume": "Pausa och fortsätt", "Slower, faster": "Långsammare, snabbare",
  "Next panel": "Nästa flik", "Fly to the station": "Flyg till stationen", "Mute": "Ljud av", "This sheet": "Den här listan", "Got it": "Uppfattat",
  "Drag to move · two fingers to zoom and turn · tap a tram to ride along.": "Dra för att flytta · två fingrar för att zooma och vrida · tryck på en spårvagn för att åka med.",
  // ---- settings
  "Sharpness": "Skärpa", "Sound": "Ljud",
  "Cars, wagons, cyclists and people out walking. Fewer is faster.": "Bilar, vagnar, cyklister och folk på promenad. Färre går snabbare.",
  "Grass, flowers, falling leaves, fireflies and morning mist. Less is faster.": "Gräs, blommor, fallande löv, eldflugor och morgondimma. Mindre går snabbare.",
  "Bigger or smaller buttons and text.": "Större eller mindre knappar och text.",
  "Motors, doors, building sites, gulls by the water, birds in the parks.": "Motorer, dörrar, byggarbetsplatser, måsar vid vattnet, fåglar i parkerna.",
  "In the cab: a chime and the next stop, spoken.": "I förarhytten: en ljudsignal och nästa hållplats, uppläst.",
  "Music and the main volume are on the speaker button in the top bar.": "Musik och huvudvolym finns på högtalarknappen i toppraden.",
  // ---- the pause menu, photo mode, chronicle, sharing
  "Your city": "Din stad", "Chronicle": "Krönikan", "Keep and share": "Spara och dela", "Share a link": "Dela en länk", "Save a file": "Spara en fil", "Tutorial": "Introduktion", "Portrait": "Porträtt",
  "Photo mode: frame your shot. Esc or Done to go back.": "Fotoläge: komponera bilden. Esc eller Klar för att gå tillbaka.",
  "Miniature": "Miniatyr", "Focus": "Fokus", "Freeze": "Frys", "Save picture": "Spara bilden",
  "Nothing in the archive yet. Build your first line and make the news!": "Inget i arkivet än. Bygg din första linje och kom i tidningen!",
  "Share your city": "Dela din stad", "Share link": "Delningslänk", "Copy link": "Kopiera länken",
  // ---- achievements
  "Not yet": "Inte än", "Run your first line.": "Kör din första linje.", "Lagom perfect": "Lagom perfekt", "Get an A in a weekly report.": "Få ett A i en veckorapport.",
  "Live through Dagen H.": "Upplev Dagen H.", "Kept the trams": "Behöll spårvagnarna", "Keep your trams in the tram vote, and see them proven right in 2002.": "Behåll spårvagnarna i omröstningen och se dem få rätt 2002.",
  "Car-free old town": "Bilfri gamla stan", "Make 6 tiles of an old town car-free.": "Gör 6 rutor av en gamla stan bilfria.",
  "A city for people": "En stad för människor", "Make 80% of all trips possible without a car.": "Gör 80 % av alla resor möjliga utan bil.", "Get 10% of trips cycled.": "Få 10 % av resorna cyklade.",
  "Everyone gets there": "Alla kommer fram", "Every resident of a city gets there without a car (at least 15 of them).": "Alla invånare i en stad kommer fram utan bil (minst 15 av dem).",
  "Reach 2002 in a career.": "Nå 2002 i ett långt spel.", "Have 3 000 000 kr in the bank in a career.": "Ha 3 000 000 kr på banken i ett långt spel.",
  "Open two links to other cities.": "Öppna två förbindelser till andra städer.", "Challenge champion": "Utmaningsmästare", "Earn 30 challenge stars.": "Ta 30 utmaningsstjärnor.",
  // ---- what people say
  "Hej!": "Hej!", "Fika later?": "Fika sen?", "Is it coming?": "Kommer den?", "Lagom crowded": "Lagom trångt", "Ding ding?": "Pling plong?", "I love trams": "Jag älskar spårvagnar", "Ooh, a seagull": "Oj, en mås", "Nice weather, for once.": "Fint väder, för en gångs skull.",
  "Late for work!": "Sen till jobbet!", "Squeeze in!": "Tryck in dig!", "Next one please": "Nästa, tack", "Rush hour, ugh": "Rusningstid, usch",
  "Last tram home?": "Sista vagnen hem?", "So quiet tonight": "Så tyst i kväll", "Look, stars!": "Titta, stjärnor!",
  "Forgot my umbrella!": "Glömde paraplyet!", "Typical Swedish summer": "Typisk svensk sommar", "Splash!": "Plask!", "At least the tram is dry": "Spårvagnen är i alla fall torr", "Move up, I'm getting wet": "Flytta på dig, jag blir blöt",
  "Brr!": "Brr!", "Snow on the rails…": "Snö på spåret…", "My toes!": "Mina tår!", "Is it even running?": "Går den ens?",
  "Late AGAIN": "Sen IGEN", "I'll walk. In the rain.": "Jag går. I regnet.", "Typical!": "Typiskt!", "Grrr": "Grrr", "Where IS it?": "Var ÄR den?", "I'm writing a letter!": "Jag skriver insändare!",
  "Tack!": "Tack!", "Smooth ride!": "Skön resa!", "Right on time": "Prick i tid", "Lovely tram": "Fin spårvagn", "Fika time!": "Fikadags!",
  // ---- city events
  "Book fair at Svenska mässan": "Bokmässan på Svenska mässan", "Christmas at Liseberg": "Jul på Liseberg", "Christmas market in Gamla stan": "Julmarknad i Gamla stan", "Christmas market on Gustav Adolfs torg": "Julmarknad på Gustav Adolfs torg",
  "Concert at the big white ball": "Konsert i det stora vita klotet", "Culture night in Davidshall": "Kulturnatt i Davidshall", "Culture night on Norrmalm": "Kulturnatt på Norrmalm",
  "Fashion night on the Avenue": "Modekväll på Avenyn", "Fashion week on Norrmalm": "Modevecka på Norrmalm", "Football derby at Stadion": "Fotbollsderby på Stadion",
  "Hockey final at Malmö Arena": "Hockeyfinal i Malmö Arena", "Hockey final at Scandinavium": "Hockeyfinal i Scandinavium", "IFK–GAIS derby at Ullevi": "IFK–GAIS-derby på Ullevi",
  "Ice hockey final at the Globe": "Ishockeyfinal i Globen", "Malmö FF at the stadium": "Malmö FF på stadion", "Midsummer at Skansen": "Midsommar på Skansen",
  "Nobel banquet at City Hall": "Nobelfesten i Stadshuset", "Snowstorm": "Snöstorm", "Stockholm Marathon": "Stockholm Marathon", "Stockholm Pride parade": "Prideparaden i Stockholm",
  "Tech fair in Kista": "Teknikmässa i Kista", "Tech fair in Västra hamnen": "Teknikmässa i Västra hamnen", "Way Out West in Slottsskogen": "Way Out West i Slottsskogen",
  "Let's go": "Nu kör vi",
  "Drag along streets. Shift for a straight line. Pick another kind in the Roads menu, Traffic tab.": "Dra längs gator. Shift för en rak linje. Välj en annan sort i menyn Vägar, fliken Trafik.",
  "Click a junction where three or four streets meet. Click it again to take it away. Pick another kind in the Roads menu, Traffic tab.": "Klicka på en korsning där tre eller fyra gator möts. Klicka igen för att ta bort den. Välj en annan sort i menyn Vägar, fliken Trafik.",
  "More won't fit, and none bigger yet: give part of the route its own track as a second line, or upgrade its busiest stops": "Fler får inte plats och större finns inte än: ge en del av sträckan eget spår som en andra linje, eller bygg ut de mest trafikerade hållplatserna",
  "Full up: the vehicles queue nose to tail and none bigger are on sale yet. Give part of the route its own track as a second line.": "Fullt: fordonen köar tätt och större finns inte att köpa än. Ge en del av sträckan eget spår som en andra linje.",
  "Not enough money for the rest.": "Pengarna räcker inte till resten.",
  "Nothing to swap: they're already the biggest you can buy.": "Inget att byta: de är redan de största du kan köpa.",
  "Passengers": "Resenärer", "Money": "Pengar", "Council grant": "Bidrag från kommunen", "This week": "Den här veckan", "Weeks": "Veckor",
  "Best line": "Bästa linjen", "Most give-ups at": "Flest som gav upp vid", "trips": "resor", "breakdown": "haveri", "breakdowns": "haverier",
  "You turned a quiet archipelago into a ding-dinging transit empire.": "Du förvandlade en stilla skärgård till ett plingande trafikimperium.",
  "The city has commissioned a statue of you. It is, unfortunately, of a seagull.": "Staden har beställt en staty av dig. Den föreställer tyvärr en mås.",
  "Rewards and refunds": "Belöningar och återbetalningar", "Other costs": "Övriga kostnader", "Aboard": "Ombord", "Next stop": "Nästa hållplats", "At the stop": "Vid hållplatsen", "Map": "Karta", "Cab": "Hytt", "Seat": "Plats", "View": "Vy",
  "Stop following (Esc)": "Sluta följa (Esc)", "Show the trip": "Visa resan", "Lives in": "Bor i", "From": "Från", "Going to": "Ska till", "To": "Till",
  "The crew is hurrying: done within the hour": "Arbetslaget skyndar: klart inom en timme",
  "The crew speeds up: the street opens within the hour.": "Arbetslaget ökar takten: gatan öppnar inom en timme.",
  "Pay the crew to finish within the hour": "Betala arbetslaget för att bli klara inom en timme",
  "Those roadworks are already done.": "Det vägarbetet är redan klart.", "The crew is already going as fast as it can.": "Arbetslaget jobbar redan så fort det kan.",
  "Drag a stop to move it.": "Dra en hållplats för att flytta den.", "Move": "Flytta",
  "Click where it should go. It keeps its name, its waiting crowd and its lines. Right-click or Esc to cancel.": "Klicka där den ska stå. Den behåller sitt namn, sina väntande och sina linjer. Högerklicka eller Esc för att avbryta.",
  "Drag it to where it should go": "Dra den dit den ska", "Drag it to where it should go.": "Dra den dit den ska.", "Drag along the street track to sink it underground": "Dra längs gatuspåret för att sänka ner det under jord", "Sink track: drag along street track": "Sänk spår: dra längs gatuspår",
  "Sink street track": "Sänk gatuspår", "Sink track": "Sänk spår", "the difference": "mellanskillnaden",
  "Sink street track underground, stations and all: you pay the difference": "Sänk gatuspår under jord, stationer och allt: du betalar mellanskillnaden",
  "Street track and a tunnel can't both run into the same tile there: one of them would have to change level on top of the other.": "Gatuspår och en tunnel kan inte båda gå in i samma ruta där: en av dem skulle behöva byta nivå ovanpå den andra.",
  "There's a tunnel under the tile where the ramp would go.": "Det går en tunnel under rutan där rampen skulle ligga.",
  "A tunnel already runs under this track. Sink the stretch beside it, or move one of them.": "Det går redan en tunnel under det här spåret. Sänk sträckan bredvid, eller flytta en av dem.",
  "Pick it up and click where it should go. Lines follow it over the track.": "Lyft upp den och klicka där den ska stå. Linjerna följer med över spåret.",
  "Drag along existing track to sink it.": "Dra längs befintligt spår för att sänka ner det.", "That's underground already.": "Det ligger redan under jord.",
  "Depots stay above ground: move it off this stretch first.": "Depåer ligger ovan jord: flytta den från sträckan först.", "That's where it is already.": "Där står den redan.",
  "Nothing here to move.": "Inget att flytta här.", "The airport station stays at the airport.": "Flygplatsstationen stannar vid flygplatsen.",
  "Street level": "Gatuplan", "Underground": "Under jord", "Street-level": "Gatuplan",
  "On several levels: passengers change between them here, without going outside.": "På flera plan: resenärerna byter mellan dem här, utan att gå ut.",
  "There's a station on both levels here already.": "Det finns redan en station på båda planen här.",
  "On tunnel track it's an underground station, under street track too: one station on two levels": "På tunnelspår blir det en tunnelbanestation, även under gatuspår: en station på två plan",
  "Viaduct": "Viadukt", "On the ground": "På marken", "Track up on a viaduct, over streets, street track and water": "Spår uppe på en viadukt, över gator, gatuspår och vatten",
  "There's a station on every level here already.": "Det finns redan en station på varje plan här.",
  "Build track (or a tunnel, or a viaduct) here first.": "Bygg spår (eller en tunnel, eller en viadukt) här först.",
  "Two levels of track can't both run into the same tile there: one of them would have to change level on top of the other.": "Två spårnivåer kan inte båda gå in i samma ruta där: en av dem skulle behöva byta nivå ovanpå den andra.",
  "A ramp can't climb and dip at once: leave a straight tile of street track between the tunnel and the viaduct.": "En ramp kan inte både stiga och sjunka: lämna en rak ruta gatuspår mellan tunneln och viadukten.",
  "The tile before a viaduct must be straight track (that's where the ramp climbs).": "Rutan före en viadukt måste vara rakt spår (där klättrar rampen).",
  "There's a viaduct over the tile where the ramp would climb.": "Det går en viadukt över rutan där rampen skulle klättra.",
  "There's a station where the ramp would climb.": "Det står en station där rampen skulle klättra.",
  "That's the ramp up to the viaduct. Put the station one tile further out, or up on the viaduct.": "Det där är rampen upp till viadukten. Sätt stationen en ruta längre ut, eller uppe på viadukten.",
  "That's a council project. Go round it, or tunnel under.": "Det är ett kommunprojekt. Gå runt det, eller gräv under.",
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
  [/^(\d+) houses? rebuilt round it$/, "$1 hus byggs om runt den"],
  [/^(Underground|Street-level|Viaduct) platform of (.+) · change between levels$/, (_m, k, n) => `${k === "Underground" ? "Plattform under jord" : k === "Viaduct" ? "Plattform på viadukten" : "Plattform i gatuplan"} för ${n} · byte mellan planen`],
  [/^(.+) now has a platform on each level\. Passengers change between the street and the tunnel here\.$/, "$1 har nu en plattform på varje plan. Resenärerna byter mellan gatan och tunneln här."],
  [/^(.+) is on the other level of that tile\. To make a two-level station, add the platform with the Station tool\.$/, "$1 ligger på ett annat plan av den rutan. För en station på flera plan, lägg till plattformen med Station-verktyget."],
  [/^Viaduct · (.+)$/, "Viadukt · $1"],
  [/^(\d+) tiles up on the viaduct$/, "$1 rutor uppe på viadukten"],
  [/^over (\d+) tiles? of street track$/, "över $1 rutor gatuspår"],
  [/^Remove viaduct \(\+(.+)\)$/, "Ta bort viadukten (+$1)"],
  [/^Can't build over (.+)\. Go round it, or tunnel under\.$/, "Kan inte bygga över $1. Gå runt, eller gräv under."],
  [/^under (\d+) tiles? of street track$/, "under $1 rutor gatuspår"],
  [/^(\d+) tiles underground$/, "$1 rutor under jord"],
  [/^New tunnel · (.+)$/, "Ny tunnel · $1"],
  [/^Moving (.+)$/, "Flyttar $1"],
  [/^Drag (.+) to move it$/, (_m, n) => `Dra ${n === "the depot" ? "depån" : n} för att flytta den`],
  [/^Move (.+) here · (.+?)( · underground)?$/, (_m, n, c, u) => `Flytta ${n} hit · ${c}${u ? " · under jord" : ""}`],
  [/^(.+) moved for (.+)\.$/, "$1 flyttad för $2."],
  [/^Sink (\d+) tiles? underground · (.+?)( · (a station goes|\d+ stations go) with it)?$/, (_m, n, c, _w, st) => `Sänk ${n} rutor under jord · ${c}${st ? (st.startsWith("a") ? " · en station följer med" : ` · ${parseInt(st)} stationer följer med`) : ""}`],
  [/^(\d+) tiles? of track sunk underground for (.+)\.$/, "$1 rutor spår sänkta under jord för $2."],
  [/^Lines? ([\d and]+) couldn't reach it there: no (track|street|water) from its neighbours\.$/, (_m, n, k) => `Linje ${n.replace(/ and /g, " och ")} skulle inte nå dit: ${{ track: "inget spår", street: "ingen gata", water: "inget vatten" }[k]} från grannarna.`],
  [/^Roadworks (by|in) (.+): lines? ([\d and]+) crawls? past the cones$/, (_m, p, w, n) => `Vägarbete ${p === "by" ? "vid" : "i"} ${w}: ${/and/.test(n) ? "linjerna " + n.replace(/ and /g, " och ") + " kryper" : "linje " + n + " kryper"} förbi konerna`],
  [/^Roadworks (by|in) (.+)$/, (_m, p, w) => `Vägarbete ${p === "by" ? "vid" : "i"} ${w}`],
  [/^For another (\d+) hours?\. Pay the crew to hurry, or wait$/, "I $1 timmar till. Betala arbetslaget för att skynda, eller vänta"],
  [/^Hurry · (.+)$/, "Skynda · $1"],
  [/^(\d+) (breakdowns?)$/, (_m, n, w) => `${n} ${w === "breakdown" ? "haveri" : "haverier"}`],
  [/^(.+) · (\d+) km\/h$/, "$1 · $2 km/h"],
  [/^Upgrade · (.+)$/, "Bygg ut · $1"],
  [/^Swap (\d+) · (.+)$/, "Byt $1 · $2"],
  [/^Swap · (.+)$/, "Byt · $1"],
  [/^Line (\d+) already queues: make it a (station|hub) so people board faster and more fit$/, (_m, n, k) => `Linje ${n} köar redan: gör den till ${k === "hub" ? "en knutpunkt" : "en station"} så går påstigningen fortare och fler får plats`],
  [/^Line (\d+) already queues: swap in bigger (.+)s$/, "Linje $1 köar redan: byt till större $2"],
  [/^Line (\d+) already queues: give part of it its own track as a second line$/, "Linje $1 köar redan: ge en del av den eget spår som en andra linje"],
  [/^More won't fit: swap in bigger (.+)s, or give part of the route its own track$/, "Fler får inte plats: byt till större $1, eller ge en del av sträckan eget spår"],
  [/^Swapped (\d+) on line (\d+) for bigger ones\.(.*)$/, "Bytte $1 på linje $2 mot större.$3"],
  [/^Swapped (\d+) for bigger ones\.(.*)$/, "Bytte $1 mot större.$2"],
  [/^Full up: more vehicles won't fit\. Swap (\d+) for$/, "Fullt: fler fordon får inte plats. Byt $1 mot"],
  [/^\((\d+) each\), the old ones back at half price\.$/, "($1 var), de gamla tillbaka till halva priset."],
  [/^Editing line (\d*)$/, "Ändrar linje $1"],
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
  [/^Your (Stockholm|Göteborg|Malmö|Sweden)$/, (_m, c) => c === "Sweden" ? "Ditt Sverige" : `Ditt ${c}`],
  [/^🔁 (\d+) changing$/, "🔁 $1 byter"],
  [/^Bank balance: (.+) kr\. Below it, the change over the last game hour\.$/, "Saldo: $1 kr. Under: ändringen den senaste speltimmen."],
  [/^(\d+) · (\d+) vehicles?$/, "$1 · $2 fordon"],
  [/^Line (\d+): (\d+) vehicles?, (\d+)% full, (.+)$/, (_m, n, v, p, st) => `Linje ${n}: ${v} fordon, ${p} % fullt, ${tr(st)}`],
  [/^(\d+)% full$/, "$1 % fullt"],
  [/^(\d+) lines? · (\d+) vehicles? · (\d+) stations?$/, "$1 linjer · $2 fordon · $3 stationer"],
  [/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) (\d\d:\d\d) · (.+)$/, (_m, d, h, rest) => `${DAYS[d]} ${h} · ${rest.replace(/^in (.+)$/, "om $1").replace(/(\d+) days?/, "$1 dagar").replace(/(\d+) hours?/, "$1 timmar")}`],
  [/^(\d+) \/ (\d+) aboard$/, "$1 / $2 ombord"],
  [/^Condition (\d+)%$/, "Skick $1 %"],
  [/^Ride along with this (.+)$/, "Åk med den här $1"],
  [/^Sell for (.+)$/, "Sälj för $1"],
  [/^Timetable for line (\d+)$/, "Tidtabell för linje $1"],
  [/^Show (.+)'s trip$/, "Visa $1s resa"],
  [/^(Walk|Bike|Car|Horse and cart|Can't make the trip|Your network): (\d+)%$/, (_m, k, n) => `${{ Walk: "Gå", Bike: "Cykel", Car: "Bil", "Horse and cart": "Häst och vagn", "Can't make the trip": "Kommer inte fram", "Your network": "Ditt nät" }[k]}: ${n} %`],
  [/^(can't get to|drives to|cycles to|takes the horse and cart to|walks to|takes (?:line|bus) \d+ from|rides from) (.+)$/, (m) => svTrip(m)],
  [/^The archive · (\d+) headlines?$/, "Arkivet · $1 rubriker"],
  [/^Achievements (\d+) \/ (\d+)$/, "Utmärkelser $1 / $2"],
  [/^(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4})$/, (_m, d, mo, y) => `${d} ${MONTHS[mo]} ${y}`],
  [/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), day (\d+)\. Your city saves by itself\.$/, (_m, d, n) => `${{ Monday: "Måndag", Tuesday: "Tisdag", Wednesday: "Onsdag", Thursday: "Torsdag", Friday: "Fredag", Saturday: "Lördag", Sunday: "Söndag" }[d]}, dag ${n}. Din stad sparas av sig själv.`],
  [/^All of (.+) is open\. Build whatever you like\. The Stats tab and the problems view \(P\) still help you tune it\.$/, "Hela $1 är öppet. Bygg vad du vill. Fliken Statistik och problemvyn (P) hjälper dig ändå att finjustera."],
  [/^Anyone who opens it gets a copy of (.+) as it is now, to look around or keep playing\. Nothing is uploaded: the whole city is in the link\.$/, "Den som öppnar den får en kopia av $1 som det ser ut nu, att titta runt i eller spela vidare. Inget laddas upp: hela staden finns i länken."],
  [/^fans to (.+) stations for a$/, "fans till stationerna i $1 för en"],
  [/^fans to (.+) stations\. Everyone takes the tram home afterwards too\.$/, "fans till stationerna i $1. Alla tar spårvagnen hem efteråt också."],
  [/^city bonus\. Everyone takes the tram home afterwards too\.$/, "stadsbonus. Alla tar spårvagnen hem efteråt också."],
  [/^(.+) left · \+(.+)$/, (_m, a, b) => `${a.replace(/(\d+) hours?/, "$1 timmar").replace(/(\d+) days?/, "$1 dagar")} kvar · +${b}`],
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

const PLACE_SV = { work: "jobbet", school: "skolan", "the park": "parken", "the shops": "affärerna" };
const WHY_SV = (w) => w.replace(/^your lines don't connect them$/, "dina linjer når inte dit").replace(/^no stop near home in (.+)$/, "ingen hållplats nära hemmet i $1").replace(/^no stop near (work|school|the park|the shops) in (.+)$/, (_m, p, d) => `ingen hållplats nära ${PLACE_SV[p]} i ${d}`);
function svTrip(text) {
  const [trip, ...why] = text.split(" · ");
  const t = trip
    .replace(/^can't get to/, "kommer inte to")
    .replace(/ to (work|school|the park|the shops) in ([^,]+)$/, (_m, p, d) => ` till ${PLACE_SV[p]} i ${d}`)
    .replace(/^kommer inte to/, "kommer inte till").replace(/^drives/, "kör bil").replace(/^cycles/, "cyklar").replace(/^takes the horse and cart/, "tar häst och vagn")
    .replace(/^walks to ([^,]+), /, "går till $1, ").replace(/takes (line|bus) (\d+) from/, (_m, k, n) => `tar ${k === "bus" ? "buss" : "linje"} ${n} från`).replace(/^rides from/, "åker från").replace(/, changes at ([^,]+?) till/, ", byter vid $1 till");
  return [t, ...why.map(WHY_SV)].join(" · ");
}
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
  "Click track, a bend, a bridge or a tunnel. Right beside an existing station, across the track, it becomes another platform. Drag a station to move it. Where a tile has track on more than one level, it goes on this level first; click the station again for a platform on another level, and passengers change between them. Press <kbd>4</kbd> to switch.": "Klicka på spår, en kurva, en bro eller en tunnel. Precis bredvid en befintlig station, tvärs över spåret, blir den en till plattform. Dra en station för att flytta den. Där en ruta har spår på flera plan hamnar den på det här planet först; klicka på stationen igen för en plattform på ett annat plan, och resenärerna byter mellan dem. Tryck <kbd>4</kbd> för att byta.",
  "Draw a viaduct: track up on pillars, over streets, street track and water. Start or end on street track and that tile becomes the ramp up (it has to be straight). Hold <kbd>Shift</kbd> for a straight line. Press <kbd>2</kbd> to switch.": "Rita en viadukt: spår uppe på pelare, över gator, gatuspår och vatten. Börja eller sluta på gatuspår så blir den rutan rampen upp (den måste vara rak). Håll <kbd>Shift</kbd> för en rak linje. Tryck <kbd>2</kbd> för att byta.",
  "Draw track: it follows your mouse tile by tile. Hold <kbd>Shift</kbd> for a straight line, drag back to undo, right-click to cancel. Press <kbd>2</kbd> to switch.": "Rita spår: det följer musen ruta för ruta. Håll <kbd>Shift</kbd> för en rak linje, dra tillbaka för att ångra, högerklicka för att avbryta. Tryck <kbd>2</kbd> för att byta.",
// tool hints with keys in them
  "Add more stations, then <kbd>Enter</kbd>. Click the first station again for a loop.": "Lägg till fler stationer, sedan <kbd>Enter</kbd>. Klicka på första stationen igen för en ringlinje.",
  "Click stations to add them (they slot in where they fit best) or to remove them. <kbd>Enter</kbd> when done.": "Klicka på stationer för att lägga till dem (de hamnar där de passar bäst) eller ta bort dem. <kbd>Enter</kbd> när du är klar.",
  "Click a street to put a bus stop there. Then use the Line tool on bus stops to make a bus line: no track needed. Press <kbd>8</kbd> to switch.": "Klicka på en gata för att sätta en busshållplats där. Använd sedan linjeverktyget på busshållplatser för att göra en busslinje: inget spår behövs. Tryck <kbd>8</kbd> för att byta.",
  "Click the shore next to open water for a pier. Link two piers with the Line tool for a ferry: no bridge needed. Press <kbd>8</kbd> to switch.": "Klicka på stranden vid öppet vatten för ett färjeläge. Koppla ihop två med Linje-verktyget för en färja: ingen bro behövs. Tryck <kbd>8</kbd> för att byta.",
// the What's new card
  "Move stations.": "Flytta stationer.",
  "Drag a station, stop, pier or depot to another tile (or Move on its card): it keeps its name, crowd and lines.": "Dra en station, hållplats, brygga eller depå till en annan ruta (eller Flytta på dess kort): den behåller namn, väntande och linjer.",
  "Sink track.": "Sänk spåret.",
  "Tunnel ▸ Sink track puts street track underground for the difference in price, stations and all.": "Tunnel ▸ Sänk spår lägger gatuspår under jord för mellanskillnaden, stationer och allt.",
  "Viaducts.": "Viadukter.",
  "Track up on pillars, over streets, tram streets and water, with a ramp up from street track and stations on the viaduct. A station can have a platform on all three levels.": "Spår uppe på pelare, över gator, spårvagnsgator och vatten, med en ramp upp från gatuspår och stationer uppe på viadukten. En station kan ha en plattform på alla tre plan.",
  "Tunnels under everything.": "Tunnlar under allt.",
  "Tunnels are their own level now: dig under a tram street, across it or along it, and the street track and its lines stay as they are.": "Tunnlarna är en egen nivå nu: gräv under en spårvagnsgata, tvärs över eller längs med, och gatuspåret och dess linjer får vara kvar som de är.",
  "Roadworks.": "Vägarbeten.",
  "Some mornings a street is dug up for the day: cones, stripy barriers and a little digger. Your trams and buses crawl past; pay the crew to hurry from the problems list.": "Vissa morgnar grävs en gata upp för dagen: koner, randiga bockar och en liten grävmaskin. Dina spårvagnar och bussar kryper förbi; betala arbetslaget för att skynda från problemlistan.",
  "Full-up lines.": "Fullsatta linjer.",
  "When a line's vehicles already queue nose to tail, the game offers bigger ones (swapped in where they stand) or a station upgrade, not more of the same.": "När en linjes fordon redan köar tätt erbjuder spelet större fordon (utbytta där de står) eller en utbyggd station, inte fler av samma sort.",
  "A living city.": "En levande stad.",
  "Lots are homes or shops and grow round your stations: buildings boing up inside toy scaffolding with a crane, and a bulldozer toots along whatever you knock down. People walk to the stop, cafés put tables out, vans deliver, repair trucks fix breakdowns.": "Tomterna är bostäder eller affärer och växer runt dina stationer: husen studsar upp i leksaksställningar med en kran, och en bulldozer tutar fram över det du river. Folk promenerar till hållplatsen, kaféerna ställer ut bord, skåpbilar levererar och servicebilar lagar haverier.",
  "See your network.": "Se ditt nät.",
  "Hold Track or Tunnel and the whole network shows over the map, tunnels in purple. Hold Line and every route floats in its colour, with its vehicles ringed. Press <kbd>U</kbd> for homes and shops.": "Med Spår eller Tunnel valt syns hela nätet över kartan, tunnlarna i lila. Med Linje valt svävar varje linje i sin färg, med fordonen inringade. Tryck <kbd>U</kbd> för bostäder och affärer.",
  "Lights after dark.": "Ljus när det mörknar.",
  "Headlights, tail lights and a pool of light ahead of every tram, train and bus; cars light up too.": "Strålkastare, baklyktor och en ljuskägla framför varje spårvagn, tåg och buss; bilarna tänder också.",
  "Tidier menus.": "Prydligare menyer.",
  "The pause menu in groups, settings with switches, clearer stats and goals, a proper controls sheet, and one icon set throughout.": "Pausmenyn i grupper, inställningar med reglage, tydligare statistik och mål, en ordentlig kontrollista och samma ikoner överallt.",
  "Stations at junctions.": "Stationer vid korsningar.",
  "Underground, right in the junction hall; on the street, just beside it.": "Under jord mitt i korsningshallen; på gatan precis bredvid.",
  "Rain.": "Regn.",
  "Grey skies, wet shiny streets and umbrellas. Cyclists take the tram instead, and whoever doesn't fit under a stop's roof gives up sooner: a good day for station upgrades.": "Grå himmel, blanka våta gator och paraplyer. Cyklisterna tar spårvagnen i stället, och den som inte får plats under hållplatsens tak ger upp fortare: en bra dag att bygga ut stationer.",
  "Ride as a passenger.": "Åk som passagerare.",
  "Follow a tram and press <kbd>V</kbd> for a window seat, among the other riders. <kbd>C</kbd> is still the driver's cab.": "Följ en spårvagn och tryck <kbd>V</kbd> för en fönsterplats bland de andra resenärerna. <kbd>C</kbd> är fortfarande förarhytten.",
  "People at the windows.": "Folk i fönstren.",
  "Zoom in: the riders sit at the windows, as many as are aboard, and show up against the lit windows at night.": "Zooma in: resenärerna sitter vid fönstren, lika många som är ombord, och syns mot de tända fönstren på natten.",
  "Göteborg and Malmö challenges.": "Utmaningar i Göteborg och Malmö.",
  "A ferry over the älv, Way Out West, Malmöfestivalen, a line out to Turning Torso, and a very wet day.": "En färja över älven, Way Out West, Malmöfestivalen, en linje ut till Turning Torso och en väldigt blöt dag.",
  "Build menus.": "Byggmenyer.",
  "Transport and Roads open menus with tabs, like a city builder. Roads ▸ Traffic has lights, roundabouts and signs; the city paints its own crossings.": "Kollektivtrafik och Vägar öppnar menyer med flikar, som i ett stadsbyggarspel. Vägar ▸ Trafik har trafikljus, rondeller och skyltar; staden målar sina egna övergångsställen.",
  "Tunnels and nature.": "Tunnlar och natur.",
  "Lit tunnels from the cab, grass and trees that sway in the wind, a sky dome and morning mist.": "Upplysta tunnlar från förarhytten, gräs och träd som vajar i vinden, en himmel och morgondimma.",
  "Ferries.": "Färjor.",
  "Transport ▸ Ferry: a pier on each shore, link them with the Line tool, and boats sail over the water.": "Kollektivtrafik ▸ Färja: ett färjeläge på varje strand, koppla ihop dem med Linje-verktyget, och båtarna seglar över vattnet.",
  // tool hints
  "Drag to move · right-drag to turn · scroll to zoom · click a tram to ride along. Press <kbd>?</kbd> for all controls.": "Dra för att flytta · högerdra för att vrida · scrolla för att zooma · klicka på en spårvagn för att åka med. Tryck <kbd>?</kbd> för alla kontroller.",
  "Draw track: it follows your mouse tile by tile. Hold <kbd>Shift</kbd> for a straight line, drag back to undo, right-click to cancel.": "Rita spår: det följer musen ruta för ruta. Håll <kbd>Shift</kbd> för en rak linje, dra tillbaka för att ångra, högerklicka för att avbryta.",
  "Draw a tunnel. The city above stays put, street track too: the tunnel passes under it. Start or end on street track to join it (leave one straight tile before the mouth for the ramp). Press <kbd>3</kbd> to switch.": "Rita en tunnel. Staden ovanför står kvar, gatuspår också: tunneln går under dem. Börja eller sluta på gatuspår för att ansluta till det (lämna en rak ruta före mynningen till rampen). Tryck <kbd>3</kbd> för att byta.",
  "Drag along street track to sink it underground. You pay the difference to a tunnel, stations go underground with it, and the lines keep running. Press <kbd>3</kbd> to switch.": "Dra längs gatuspår för att sänka ner det under jord. Du betalar mellanskillnaden mot en tunnel, stationerna följer med ner och linjerna fortsätter gå. Tryck <kbd>3</kbd> för att byta.",
  "Draw a tunnel. The city above stays put. Leave one straight land tile before the mouth for the ramp.": "Rita en tunnel. Staden ovanför står kvar. Lämna en rak markruta före mynningen till rampen.",
  "Click track, a bend, a bridge or a tunnel. Right beside an existing station, across the track, it becomes another platform. Drag a station to move it.": "Klicka på spår, en kurva, en bro eller en tunnel. Precis bredvid en befintlig station, tvärs över spåret, blir den en till plattform. Dra en station för att flytta den.",
  "Click stations in the order trams should visit them, then <kbd>Enter</kbd>.": "Klicka på stationerna i den ordning spårvagnarna ska besöka dem, sedan <kbd>Enter</kbd>.",
  "Click stations to add them (they slot in where they fit best) or to remove them.": "Klicka på stationer för att lägga till dem (de hamnar där de passar bäst) eller ta bort dem.",
  "Click or drag over track and stations to remove them. You get half your money back.": "Klicka eller dra över spår och stationer för att ta bort dem. Du får tillbaka halva summan.",
  "Draw a road: it follows your mouse like track. On a lot it buys out the house, over water it becomes a road bridge. Buses use roads and bridges.": "Rita en väg: den följer musen som spår. På en tomt löser den in huset, över vatten blir den en vägbro. Bussar kör på vägar och broar.",
  "Click a street to put a bus stop there. Then use the Line tool on bus stops to make a bus line: no track needed.": "Klicka på en gata för att sätta en busshållplats där. Använd sedan linjeverktyget på busshållplatser för att göra en busslinje: inget spår behövs.",
  "Click straight track (or the end of a siding) for a depot. Lines connected to it get night service: up to 8 vehicles a night. Drag a depot to move it.": "Klicka på rakt spår (eller slutet av ett sidospår) för en depå. Linjer som når den får nattservice: upp till 8 fordon per natt. Dra en depå för att flytta den.",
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
