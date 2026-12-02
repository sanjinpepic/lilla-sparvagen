# Lilla Spårvägen

A cosy 3D tram and train tycoon set in a toy version of Stockholm. Think of it as a small Cities: Skylines that's only about getting people around. The city grows by itself; you plan the network.

## Play

```
bun start
```

Then open http://localhost:3458. Every mode saves automatically in the browser.

## Ways to play

The start screen offers four modes, from a ten-minute puzzle to a long campaign:

| Mode | How long | What it is |
|---|---|---|
| 🏙️ **Grow Stockholm** | Hours | The career, in three save slots. Pick Stockholm, Göteborg or Malmö, start in 1904 with three districts and vintage trams, and grow through the eras. Later, connect other cities by train and plane. A guided tutorial is offered on your first career. |
| 🎯 **Challenges** | 4–12 minutes each | 23 puzzles in three cities, each with three stars to earn: Morning rush, Bottleneck at Slussen, Midsummer at Skansen, Snowstorm Monday, Kista on a budget, Spread the map, Bunched up (timetables), Worn out (depots), Bridge to Lidingö, Island hopper, Derby day, Nobel night, Night owls, and five about traffic and history: Dagen H, Car-free Gamla stan, Oil crisis 1973, Fewer cars into Kista and Bike city. In Göteborg: A wet day (rain all day), Over the älv (a ferry to Lindholmen) and Way Out West. In Malmö: Malmöfestivalen and Out to Turning Torso. The picker groups them by city. The game starts paused, so build first, then start the clock. |
| 📅 **City of the day** | One game week (about 28 minutes at 1×) | A different starting city every day, the same for everyone. Play one week and beat your best score: happy riders count most, profit helps. |
| 🧪 **Free build** | As long as you like | Creative mode: the whole city open (any of the three), every vehicle and feature, money without end, no council. The Goals tab has creative tools: the era the city looks like (1904 to 2002), how fast it grows round your stops (off to very fast), build up or clear a district at a stroke, and city events on or off. |

## Seeing your network

- **Track view:** with Track, Tunnel, Station or Depot in hand, the whole network is drawn over the map: street track in yellow, tunnels in a glowing purple that shows through the ground and the houses, stations as dots. You can see where to join on, underground too.
- **Line view:** with the Line tool (or editing a line), every line's route floats over the city in its own colour, outlined like a transit map, with lines that share a stretch running side by side; every vehicle wears a pulsing ring in its line's colour.
- **Homes and shops (U):** every building painted by what it is, homes orange, shops and offices blue, parks green (see *Homes, shops and the city at work*).

**Stations at junctions:** in a tunnel a station can go right on a junction, in its hall, and every branch stops there. On the street there's no room for platforms on a junction, so clicking one puts the station on the track just beside it (the tooltip says so).

## Seeing what's wrong

Press **P** (or the ⚠ button, which shows how many serious problems there are) for the problems view:
- **Stations:** coloured rings show how full each one is (green, amber, red).
- **Homes:** red tiles are homes no line reaches.
- **Missing links:** glowing arcs show busy trips between districts that no line connects.
- **Vehicles:** red markers float over full ones, and smoke rises from broken-down ones.
- **To-do list:** a short list ranks the worst problems. Click one to fly there.
- **By line:** the *By line* button sorts every problem under the line it's about (and the rest under *Elsewhere*), each with its own fix.
- **One-click fixes:** a packed line or an overflowing station says how many vehicles it needs ("Add 2 to line 3"), and a **Buy** button beside it buys them, the same kind the line already runs. When the line is already full up (see below), the button is **Swap** (bigger vehicles) or **Upgrade** (the crowded stop) instead, and roadworks on one of your lines get a **Hurry** button.

## Weeks and the council (Grow Stockholm)

A player who reacts to the problems list should hold a steady C or B: people who find a platform full squeeze on later (about one in seven gives up and walks), and riders wait a little longer before giving up than they used to (90 seconds at a stop, 125 at a station, 160 at a hub).


Every Sunday night brings a **weekly report**, graded A to E on how happy riders were (A from 90%, B from 78%, C from 64%, D from 50%). On the left, the passengers: riders, happy, gave up, trips without a car, your best line and the station where most people gave up. On the right, the money as a ledger: fares and the council grant in, running costs, building and upkeep out, rewards and refunds, and the week's total under a rule. Then the council's verdict, a tip for next week (*Show me* flies there) and a strip of your grades so far.
- **Grant:** the council pays a weekly grant, a base sum plus a fifth of your fares. You get all of it when people are happy and none below 50%.
- **Bad weeks:** a week below 50% happy is a bad week. Two bad weeks in a row, and the council closes your worst line. A new city gets three weeks to settle in first, and a new era (more riders all at once) a week to catch up: until then the council only warns. When many people give up at full lines, the news says which lines and what helps.
- **Debt:** going into debt costs 2% interest a day. Below −30 000 kr, the council sells vehicles to pay for it.
- **Requests:** now and then the council asks for something with a deadline: link two districts, or serve a new place (a hospital, an arena, a school, offices, a shopping centre or a museum) that appears on the map. From 1950, once cars are on the streets, the council also asks you to **cut car trips into a district** by 30% (say, into Gamla stan), or to **make a street car-free** there. Each traffic request shows its progress in the council panel, and its search button flies you there. Deadlines fit the job: 4 to 8 days. A new request comes every 4 days or so, two at a time at most, and only one while trust is low.
- **Trust:** keeping a promise pays a reward and raises the council's trust by 10; breaking one lowers it by 8. Weeks count too: +7 for an A, +5 for a B, +3 for a C, +1 for a D, and −3 for an E. Low trust creeps back up a little every day (up to 40) as the council forgets. Trust scales the weekly grant from ×0.7 to ×1.5.

## The town hall (City tab)

- **The bank:** borrow 50 000, 100 000 or 200 000 kr, paid back weekly over ten weeks at 12% (up to 300 000 kr owed at once). Cheaper than the red, which costs 2% a day.
- **Elections** every four years in September from 1950: most trips without a car and happy riders win a transit-friendly council (grants +20%); otherwise the car party (grants −10%, and they ask for roads).
- **A rival bus company** may start up between two busy districts you don't link, taking 15% of your fares there until you link them or buy it out.
- **Megaprojects:** four per city, from New Slussen and Citybanan to the new tunnelbana and Norra Djurgårdsstaden (Hisingsbron, Västlänken, Linbanan and Älvstaden in Göteborg; Malmö Live, Citytunneln, new trams and Hyllie in Malmö). Each takes a lot in its district for a building site with hoardings and a crane, and opens weeks later as a new landmark with a lasting effect: more trips in the centre by your network, more trips out to the newer districts, or fewer people keeping a car. The late ones cost up to 900 000 kr: the thing to do with a big bank balance.
- **Ambitions** (from 1968): targets for the whole city. Half the trips without a car, seven in ten, a stop within reach of most homes in every district, four A's in a row, three megaprojects. Met once, they stay met, and the council's trust goes up.
- **Your legacy:** what the career leaves behind, in points: riders carried, trips without a car, good weeks, what you built (megaprojects and station upgrades), ambitions met, and a little for the money in the bank. It's on the finale card too, and it keeps counting after the finale.
- **Wages** rise with the eras (×1.3 from 1950, ×1.75 from 1968, ×1.95 from 2002, over each era's first week), and the council's grant shrinks for a network making a big profit: it subsidises a network, it doesn't reward hoarding. In Malmö, small and dense, a ride pays a quarter less.

## Eras (Grow Stockholm)

| Year | Era | What it brings | To get there |
|---|---|---|---|
| 1904 | Electric trams | Vintage trams. The city looks like an old photo. | The start |
| 1950 | Tunnelbanan | Metros, double-decker buses and flights | 5 districts open, 100 000 riders |
| 1968 | Pendeltåget | Commuter trains and the city buses | 8 districts, 350 000 riders |
| 2002 | Spårväg City | Modern low-floor trams and electric buses | 11 districts, 800 000 riders |

**The years in between:** the clock runs with your city. Within an era the year moves on as your riders add up (and at least once a year by the calendar), from the era's year towards the next one's, and waits the year before the next era until you've earned it. In the last era it runs on to 2026 at 1.8 million riders. New vehicles reach the shop year by year in between: a toast and the newspaper say what's new.

Demand grows with the eras too: the 1904 city is less than half as busy as a modern one, and a career city stays a little calmer than a challenge or free build. Careers also pay a bit less per ride, so money stays worth saving. Districts open at most one every 3.5 game days (about two a week).

Each era also makes the city busier.

## Cities

| City | You start in | Landmarks |
|---|---|---|
| Stockholm | Södermalm, Gamla stan, Norrmalm | City Hall with its three crowns, the palace, Riddarholmen church, Katarina church, Gröna Lund's wheel, the Vasa museum's masts, Kaknäs tower, the Globe, Kista Science Tower |
| Göteborg | Nordstaden, Inom Vallgraven, Haga | The Lipstick tower, the East India House, Feskekôrka, Masthugget church, the Eriksberg crane, Poseidon at Götaplatsen, Gothia Towers, Scandinavium's saddle roof, Liseberg's wheel; Älvsborgsbron over the river mouth |
| Malmö | Gamla staden, Centrum, Davidshall | Turning Torso, Malmöhus castle, S:t Petri, the town hall on Stortorget, the Kockums crane, Ribersborg cold bath house, Hyllie water tower, Malmö Arena; the Öresund bridge off towards Copenhagen |

Landmarks stand on their own tiles: you can't build through them, only tunnel under, and they draw day-trippers. The bridges on the skyline stand out in the sea past the edge of the map, with railings, lamps and traffic: on the Öresund bridge the trains run inside the steel truss under the motorway, out of a tunnel mouth at the Limhamn shore. Older saves get the newer landmarks wherever their tile is still free. Each city's Grand Central looks like its own: Stockholm Central's clock tower, Göteborg C's pediment and clock, Malmö C's brick gable and glass hall.

Each city has its own districts, station names, goals, events, news and boats. Challenges and the city of the day are set in Stockholm.

## Connecting cities

Your Sweden lives at the top of the City tab: a small map with your links.
- **Centralen:** in the Station tab, make one station your Centralen (20 000 kr). Intercity trains arrive there.
- **Airport:** build it at the city's airport site (Bromma, Säve or Bulltofta, 90 000 kr) from 1950, then connect it with a line.
- **Trains out of town** (City tab): real trains on your own track to towns and cities off the map.
  - Each city has its own destinations, each off one edge of the map. Regional: Uppsala, Västerås, Södertälje (Stockholm); Borås, Trollhättan, Kungsbacka (Göteborg); Lund, Helsingborg, Ystad, Copenhagen (Malmö). Intercity: Göteborg, Malmö, Stockholm, Oslo, Copenhagen, Hamburg, Sundsvall, Norrköping.
  - Lay railway from Centralen to that edge and **Open** the route: a signal gantry marks the way out, and a line runs from Centralen to it. Buy trains for it on the route card (the cheapest that seats everyone is marked **Best fit**). They run on your track, leave the map at the edge and are away for the trip there and back (the route shows when each is back), then come home.
  - A route carries its trains' seats a day (17 service hours, an hour's turnaround) up to how many want to travel; the travellers ride your lines into town from Centralen, and people from all over town ride to it. Each pays a fare by the distance; every round trip beyond the edge costs 8 kr a km.
  - More people travel from a bigger city, with more local lines calling at Centralen (up to +40%), and with a line linking the airport and Centralen (+15%, flights too). The City tab shows the multipliers.
  - **High-speed trains** (X2, X55, TGV, ICE, Shinkansen) only run flat out beyond the edge if more than half the line out of town is high-speed track, viaduct or tunnel; otherwise they're held to 160 km/h.
  - Moving Centralen moves the routes with it; a cut line (track or station gone) carries nobody until it's mended. Intercity lines take trains only and stay out of the Lines tab. Old-style intercity services in older saves keep working.
- **Air routes** (City tab, under your links): once the airport is built, **Open a route** to anywhere on the list: Göteborg, Malmö, Visby, Umeå, Luleå and Kiruna; Oslo, Copenhagen and Helsinki; Berlin, Amsterdam, London and Paris; and long-haul to New York, Tokyo and Bangkok. Opening a route costs a fee by distance, then you buy aircraft for it.
  - **The fleet:** the Saab 90 Scandia and Douglas DC-6 (from 1950), the Caravelle and the Boeing 747 (from 1968), and the Saab 340, ATR 72, Airbus A220, A320 and A350 (from 2002; all of them in free build). Each has its seats, range, speed and price; a plane can only fly routes within its range.
  - **Seats and demand:** a plane flies as many round trips a day as the distance allows (a Scandia hops to Visby seven times a day, a 747 makes one trip to New York), so a route offers seats × trips a day. Each destination has its own number of people who want to fly there. The route carries whichever is smaller, and the City tab shows it: "Well matched", "Half empty: too many seats", or how many a day can't get a seat. The aircraft card marks the **best fit**: the smallest plane that fills the route.
  - **Money:** tickets grow with the distance (150 kr to Visby, over 1 000 kr to New York), paid by each traveller your network carries to or from the airport (about a quarter of those who fly go on by your lines). Every plane costs 10 kr a seat an hour, flying full or not: an oversized plane about breaks even, a well-matched one pays.
  - Each aircraft type has its own toy model in the airline's navy and brass: propellers, jet engines under the wings, the Caravelle's engines at the tail, the 747's hump. They land, turn round and take off at the airport, heading the way their destination lies.
  - Click a plane's chip on a route to sell it (half price back); ✕ closes the route. Flights from older saves turn into planes of the day.
- **More cities:** once a city is linked, **Open operations** there to play it too. Switch between your cities any time. The bank moves with you, and each city keeps its own clock, network and districts.

## Building: track and roads

The hotbar's **Transport** and **Roads** menus open tabs of tiles, all laid out the same way: the ways first, then the stops, then the depot. Each tile shows its price (greyed out when you can't afford one), and its tooltip reads "Name: what it does · the catch". The hint bar shows the tile in use and how to use it; a tool's key again steps through its tiles (2 for track, 9 for roads).

- **Tram:** Street track (along streets, among the cars), Tram street (a new street with track down it), Stop, Depot.
- **Train:** Railway (through the blocks, no cars, level crossings over streets), High-speed (300 kr a tile; never in or across a street, so it goes over or under; drag over railway to upgrade it), Viaduct, Station, Depot.
- **Metro:** Tunnel, Sink track, Station, Depot. **Bus:** Street, Bus lane, Stop. **Ferry:** Pier.
- **Roads:**
  - **Street** (70 kr): two lanes, a raised sidewalk with a granite kerb each side.
  - **One-way** (60 kr): one lane the way you drag it, white arrows; cars only go that way, cyclists both ways.
  - **Boulevard** (240 kr): two lanes each way and a kerbed strip of trees down the middle. Twice the cars, and houses along it grow 60% faster.
  - **Promenade** (260 kr): a boulevard with a paved walk down the middle, lamps, benches and people strolling. Twice the cars; houses and shops along it grow faster, and it counts as somewhere to go.
  - **Highway** (380 kr): darker asphalt, two lanes each way, a steel barrier. Three times the cars and quicker, so the traffic heads for it, but districts with highway drive more (up to +25%) and houses beside it hardly grow. No stops, cyclists, sidewalks or track: trams and trains cross over or under it.
  - **Tram street** (150 kr): a street and its track in one drag.
  - Draw a type over a street of another kind to rebuild it as that. Click a street in Look mode for its kind, its traffic and what it does to its neighbours.
  - The council can ask for an avenue (4 tiles of promenade or boulevard); achievements Avenyn, Motorvägen and Rivningen (tear a highway back down).
- **Overhead wires:** street track gets a contact wire on span wires, hung from the facades where houses stand at the pavement and from poles where they don't; railway gets catenary on steel portals. Where another street crosses, the poles stand back on the corners of the pavement (or the wire goes to the corner of a house) and the span comes in on the diagonal, so nothing stands in the road. Off in Settings ▸ Picture if you like.
- **Underground** (the hotbar's tunnel button, or `B`): the city above is put away (houses, street furniture, lamps, everyone in the streets) and the whole network shows, tunnels glowing purple. Track draws tunnel, the Station tool builds below the street, and the Traffic tool sets **signals** where tunnels meet: each click gives the next line through the junction right of way (1 500 kr the first time, changing it is free), then nobody. A ring in that line's colour marks the junction. `B` again comes back up.

## The network map

Lines tab ▸ **Map**: your lines as a transit diagram in the style of the SL and Västtrafik maps. Stations where they are in the city, routes straightened to 90° and 45°, lines sharing a stretch side by side, interchanges as bigger rings, ferries dotted, intercity lines dashed, the water shaded, a numbered badge at each end of a line and a legend. **Download SVG** to keep it.

## Getting around without a car

Every day, people in each district want to get to every other one: to work, to the park, into town. The aim of the game: **every trip possible without a car**.

- **How they go:**
  - Short hops they walk.
  - If your network connects the two districts, they ride. Good coverage and fewer changes win more riders.
  - Otherwise they drive. In 1904 almost nobody owns a car, so most of those trips simply can't be made.
- **Walking between stops counts:** stops within 3 tiles of each other are a short walk apart. A trip can start at a nearby stop, change by walking from a bus stop to the metro, or end with a short walk. Riders really do walk over to the right stop.
- **Getting around** (City tab): the share of trips possible without a car, a bar of walk / your network / car / can't go, and the exhaust from cars and lorries. It also lists the **trips that still need a car**, worst first, with why (no stop, not connected, too few stops). Press **Show** to fly there.
- **Traffic:**
  - Car trips and goods deliveries fill the streets they use. The city's own bridges carry cars between islands.
  - Busy streets slow buses and trams that run on the street, worst at rush hour, by up to half their speed.
  - Tunnels, track on its own land, metros and trains don't feel it.
  - The weekly report shows how car-free the city is.
- **Traffic through the eras:**
  - 1904: horse-drawn wagons and carriages, and the odd early motor car.
  - 1950: humpback cars, Beetles and delivery trucks.
  - 1968: boxy saloons, VW vans and lorries, the smokiest of all.
  - 2002: hatchbacks, estates, SUVs and vans.
  - Cars puff exhaust and you hear a low engine rumble when the view is busy; in 1904 you hear hooves instead.
- **Bus and tram lanes** (Streets tool, 0): red lanes with white edges. Buses and trams on them ignore the traffic, while the cars beside them squeeze up.
- **Car-free streets:** paved, with planters, trees and benches, and people strolling about (busy by day, quiet at night). Cars have to go round them, or can't get there at all, so people need your network. Buses and trams still run, and the stroll draws leisure riders to stations nearby.
- **Cycling:** short trips are often cycled: common before the car boom, rarer in 1968, popular again by 2002. Cycling counts as a trip without a car. **Bike lanes** (Streets tool, 120 kr a tile) paint green lanes along the kerbs and make cycling to and from the district more popular. Cyclists ride along the kerbs, on car-free streets too.
- **Traffic view** (<kbd>T</kbd>, or the button in Getting around): busy streets glow amber, jammed ones red. **Show** on a trip that still needs a car flies there and draws an arc from where people live to where they want to go.

## The people

Each open district has a few named residents, such as Astrid from Hammarby, each with a home, a daily trip (to work, school, the park or the shops) and their own way of getting there.
- **City tab, The people:** who gets there without a car, and who still drives or can't get there at all, with the reason ("no stop near home in Bromma", "your lines don't connect them"). Riders get the line, the station to board at, where to change and any short walk.
- **Show** flies to their trip and draws an arc from home to where they're going.
- **When your network connects them,** they leave the car at home (or in 1904, sell the horse), and the paper tells the story.

## History

A career lives through real moments as the eras pass:
- **Left-hand traffic:** Sweden drove on the left until 1967, so trams, buses and cars keep left in 1904 and 1950.
- **Dagen H, 3 September 1967:** half a day into the 1968 era, all traffic switches to the right overnight. For a day street vehicles crawl while everyone gets used to it.
- **The tram vote:**
  - Stockholm (1967) and Malmö (1973) scrapped their trams for buses. Here it's your choice.
  - **Scrap them:** the council pays 4 000 kr per tram and trusts you more, but no new trams until 2002. Metros, trains and buses carry on.
  - **Keep them:** the council is annoyed (trust −20) until 2002, when the city that kept its trams is proven right (+50 000 kr, trust +20).
  - Göteborg kept its trams, and so it does here.
- **The oil crisis (1973):** a week into the 1968 era, petrol runs short for three days. Half the cars stay home and more people ride.
- **Spårväg City (2002):** trams return to the inner city.
- **Each city's own moments:**
  - Stockholm: the T-bana's opening day (1950, two days of extra riders) and Citybanan (2002 era, 80 000 kr towards your tunnels).
  - Göteborg: the Tingstad road tunnel (1968, more people buy cars) and Västlänken (80 000 kr towards tunnels).
  - Malmö: the Öresund bridge (2000, three days of travellers, trust +10) and the City Tunnel (80 000 kr towards tunnels).
- **Streets through the eras:**
  - 1904: cobbles in town, gravel and dirt lanes outside it.
  - 1950: asphalt in the centre.
  - From 1968: asphalt with centre lines nearly everywhere.
  - The old town keeps its cobbles.

## Ferries

Stockholm, Göteborg and Malmö are water cities, so some trips are best by boat. Pick **Transport ▸ Ferry ▸ Pier** (or press **8** twice) to put a **pier** on the shore next to open water (2 500 kr): a red ticket hut, a gangway and a floating pontoon. Link two piers with the Line tool for a ferry line.
- **The Strömmen ferry:** a Stockholm career starts with an old steam ferry already running between Norrmalm and Södermalm. It doesn't count towards your first line.
- **A hint:** the first time water splits a busy trip, the paper suggests a ferry, and the problems list says "a ferry needs no bridge" for trips across the water.
- **History:** the Djurgården ferries (Stockholm, 1904), the hydrofoils to Copenhagen (Malmö) and Älvsnabben (Göteborg, 2002) each come with council money towards piers or a rush of riders.
- **Routes:** ferries sail over open water and under bridges, from berth to berth, so they link islands with no bridge or tunnel to build. The route shows as a dashed line on the water.
- **Boats:** the Djurgården steam ferry (from 1904: tall black funnel, lots of smoke), the Waxholm boat (1950: yellow funnel, bigger and quicker) and Göteborg's quick Älvsnabben (2002).
- **On the water:** boats bob and roll gently, smoke from the funnel, leave a white wake when under way, and sound their horn as they arrive.
- **Upkeep:** boats are looked after at the boatyard, so no depot is needed.

## Traffic control (Roads ▸ Traffic)

**Tram roundabouts:** a roundabout over tram track is split along the tracks: the trams cross straight through the middle with priority, and a red light at every entry holds the cars while one crosses. It carries a little less car traffic than a plain roundabout.

Junctions and streets can be managed, and the cars on the map follow the rules:
- **Traffic lights** (2 000 kr, on a junction where three or four streets meet): cars take turns, and a busy junction carries a quarter more traffic. Four signal poles show red, amber and green, zebra crossings go over each arm, and people wait at the corners and cross while the cars on their side are stopped.
- **Lights with transit priority** (3 500 kr): the lights turn green for your trams and buses, so they never wait there in traffic.
- **Roundabout** (4 000 kr, not over track): no lights, a grassy island, and 60% more cars get through. Cars swing round the island, two at a time from any direction.
- **30 zone** (40 kr a tile, drag along streets): cars slow down and route round it, more people cycle in the district, and fewer drive there. "30" is painted on the road, with a sign where the zone starts.
- **No through traffic** (60 kr a tile): only cars going there come in; the rest find another way.
- **No sign** takes signs away again, and clicking a junction's lights or roundabout again removes it for half back.

**The city's own crossings and lights (from 1950):**
- **Övergångsställen:** zebra crossings on every arm of the junctions in town districts, and across the street next to every tram stop and bus stop on a street. People cross at the ones by the stops now and then, and cars give way while they do.
- **The city's traffic lights:** the busiest town junctions get lights as traffic grows (up to 6 in 1950, 14 in 1968 and 24 from 2002). The paper tells you when they go up. They work just like yours, with people crossing on their green. You can't take them down, but you can upgrade them to transit priority or swap them for a roundabout.

## Buses

The Bus stop tool (8) puts stops on any street.
- **Lines:** a line between bus stops is a bus line. It follows the roads, crosses water on bridges, and needs no track.
- **One stop for trams and buses:** a tram stop down on a street is a bus stop too. A bus line (any line with a bus stop in it) can call at it, and passengers change between tram and bus on the same platform. The Bus stop tool on a street tram stop says so. The Station tool on a bus stop with tram track under it makes it one shared stop, keeping its name, its waiting crowd and its bus lines.
- **On the map:** each bus line shows as a coloured stripe on the street, and buses queue with trams on shared streets.
- **Upkeep:** buses are serviced at the bus garage, so no depot is needed.
- **Roads:** the Road tool (9) draws new streets and road bridges. Buses that cross a tunnel stay on the street above it.
- **Vehicles:**
  - Stockholm: a 1930s Scania-Vabis with a bonnet, a red Leyland double-decker (1950) and the red SL city bus (1968). From 2002 come the blue SL articulated bus, the SL electric bus and the blue SL double-decker.
  - Göteborg: the light blue and white GS city bus (1968), and the pale mint ElectriCity bus of line 55 (2002).
  - Malmö: the green Malmö Lokaltrafik bus (1968), then the Skåne city bus and the 24-metre lime-green MalmöExpressen (2002).
- **Balance:** buses are cheap to buy and need no track. In return, they cost more per seat to run than a tram of the same era.

## The fleet

Every vehicle is modelled after a real one, toy-sized: rounded bodies, windows with frames, doors with seams and steps, bogies with wheels and springs, single-arm pantographs, mirrors, wipers, destination signs, and head and tail lights.

**Alive on the line:**
- **Doors:** at each stop the doors slide open onto a doorway lit like the windows (warm at night), then shut just before the vehicle pulls away.
- **Bus exhaust:** diesel buses puff from the tail pipe: a little while idling, a thick cloud as they pull away, most from the old ones with chrome grilles. Electric buses run clean.
- **Sparks:** now and then a blue spark flashes where a pantograph, bow or trolley pole meets the wire, more often on frosty winter wires.
- **Physics:** vehicles pull away smoothly (the push builds up over half a second), dip their nose when braking and squat a little pulling away, and lean out in curves. Buses lean and bounce the most. The X2 tilts *into* bends, like the real tilting train.
- **Street traffic:** cars on a street keep their distance and drive at one pace: the slowest sets it, so a horse and cart holds everyone up. Each car brakes for the one ahead in its lane.
- **Junctions:** cars and cyclists take turns at crossings. Traffic along one street holds the crossing while it's busy, the cross street waits at the stop line, and as soon as someone is waiting the next ones let it clear. Nobody drives into a crossing without room to get out the other side (the yellow box), so the grid never locks up.
- **No teleporting:** when the traffic is worked out again every two game hours, cars and cyclists already out there stay where they are; only the number on each street changes, and newcomers join as they turn round at a street's end, where there's a gap.

| Kind | Swedish | From abroad |
|---|---|---|
| Trams | Stockholm A25 "Mustang", the Lidingöbanan train and A32. A 1920s motor car and trailer. Malmö Mustang (green). Göteborg M4 (1902), M25, M29, M31, M32 Sirio and M33 Flexity | Lisbon Remodelado, Melbourne W-class, Milan Ventotto, Toronto PCC, Düwag GT6, Amsterdam Werkspoor 3G and 15G, Tatra T3, K2 and KT8D5, Zürich Tram 2000, Brussels PCC 7000 and T4000, Vienna ULF, Škoda 14T and 15T ForCity, Paris Citadis |
| Metro | SL Cx (green), C20 (stainless), C30 (with LED strips beside the windscreen, red at the back) | London Tube (1973 stock), Moscow 81-717, Copenhagen Metro (no driver), Amsterdam M5, Paris MP 89 |
| Trains | X60 Pendeltåg, SJ Rc6 with coaches, SJ X2 (tilts in bends), SJ X40 double-decker, SJ X55, Skåne's purple Pågatåg X61, Öresundståg | Shinkansen 0 series and E5 Hayabusa, TGV Sud-Est, ICE 1, Desiro AM08, Dutch Sprinter, RER MI 09 |
| Buses | Stockholm, Göteborg and Malmö buses (see Buses above), the 1940s Scania-Vabis Bulldog | Paris Renault TN6, London Routemaster and New Routemaster, Budapest's Ikarus 280 bendy bus, Mercedes O405, the tram-like Van Hool Exqui.City |
| Ferries | Djurgården steam ferry, Waxholm boat, Göteborg's Älvsnabben, Stockholm's electric hydrofoil Candela P-12 | Venice Vaporetto, Hong Kong's Star Ferry, the Staten Island Ferry |

In a career, each one arrives in its own year, a few years apart:
- **1904–1949:** the vintage trams, then the motor car and trailer (1910), W-class (1918), Ventotto (1924), Lidingöbanan train (1930), PCC streamliner (1937) and Malmö Mustang (1944).
- **1950–1967:** the Cx and the Waxholm boat (1950), PCC 7000 (1952), Düwag GT6 (1955), M25 (1957), Werkspoor 3G (1959), Tatra T3 (1961), MP 89 (1963), the Shinkansen 0 series (1964) and the Tatra K2 (1966).
- **1968–2001:** the X60, Rc6 and city buses (1968), M29, the Tube (1974), Tram 2000 (1976), AM08, 81-717, TGV (1981), M31, KT8D5 (1986), MI 09, X2 (1990), ICE (1991), Sprinter and C20 (1997).
- **2002 on:** the A32, Copenhagen Metro and Öresundståg (2002), then the ULF, M5, X40, Citadis, M32, Škoda 14T (2006), X61, E5 and 15T (2011), X55, T4000, 15G, and the M33 and C30 (2020).
- **Buses and ferries:** the Scania-Vabis and the steam ferry (1904), the Vaporetto (1925), Renault TN6 (1932), Bulldog (1946), the double-decker and Waxholm boat (1950), Routemaster (1956), Star Ferry (1958), the city buses (1968–72), Ikarus (1975), Staten Island Ferry (1981), O405 (1987), then the modern buses from 2002, the New Routemaster (2012), the electric buses (2015), Exqui.City (2017) and the P-12 (2023).

**Railway and street track:** track laid in a street is street track, shared with the cars: trams and buses only. Track off the street (through plots and parks, over water, in tunnels and up on viaducts) is railway: fenced off, no cars, full speed. Metros and trains run on railway only; their lines keep to it. Where railway meets a street it crosses it straight, at a level crossing: red-and-white booms come down while a train or tram goes over, and the cars wait. Long trains take a 90° bend slowly (metros a little faster, trams faster still), so high speed pays on long straight runs. The track tool's tip says how many tiles are railway, street track and level crossings. In older saves, trains still in the street crawl along it.

**Platform length:** a platform runs 1 to 6 tiles along the track either side of its stop (straight track, no junctions, ramps, crossings or other stops in the way; a terminus grows back along its track). A vehicle calls only where it fits, overhanging the ends a little: every tram fits one tile, metros need two or three, regional trains three and high-speed trains four. Lengthen a platform on the station card (+1 tile, 1 200 kr), or a whole line's at once from the shop ("Lengthen + buy") or the line page. Coupled pairs need room for their own length. Older saves keep the platform lengths their vehicles need.

**Interchanges and the Grand Central:** where two or more kinds of transport call at one station (its own platforms, plus bus stops and piers right beside them), it's an interchange: people wait 15% longer and 15% more come. A Hub where trains, the metro, and trams or buses all call can become the city's one Grand Central (80 000 kr): a stone hall with a clock tower beside the tracks, after Stockholm Central (Göteborg and Malmö in their own stone), room for 400, boarding almost three times as fast, a 5-tile reach, 70% more riders, and it becomes your Centralen for the intercity trains.

**Stations in any order:** build the street track, the tunnel or the viaduct first, in any order. A drag that starts or ends on another level's track joins it with a ramp only where that track comes to a dead end; where it runs on through (or has a station), the new track passes over or under, and the Station tool then adds a platform on that level. A stop right on a street crossing is drawn as painted waiting areas level with the road, so the cross street stays open. Bus stops can go over a tunnel too. Lines pick each stop's platform by the shortest way along their own track, over the whole line at once: a street line stays on the street and a tunnel line in the tunnel, whichever platform you clicked. If a line passes a station on a level where it has no platform yet, the platform is added for the usual price. Stations under a street get a way in on each side (a door in a house, or a kiosk on the grass), at a crossing on two opposite corners, never in the road; a viaduct station's lift tower stands on the side that isn't street.

**Coupled sets:** a full-up line can couple its trams, metros or trains in pairs (Lines tab, under Vehicles): twice the room, one driver (so 15% cheaper to run than two), and only one slot on the track, so the line carries more without queueing. A pair needs longer platforms: every stop on the line a Station for trams, a Hub for metros and trains. Coupling costs 400 kr a pair; Uncouple splits them again. Locomotive-hauled trains (Rc6, X2, TGV, ICE), buses and ferries don't couple.

**Choosing:**
- **Shop:** it opens on the kind your line runs and shows your city's own vehicles first, tagged **Local**. **New** marks what just arrived. Cards show the price per seat.
- **Handling:** some vehicles drive differently. The MP 89 is quick off the mark, the X2 takes bends faster and the Rc6 is slow to get going.

## Tutorial

On your first career, a coach walks you through the basics in 13 steps:
1. Look around the map.
2. Draw track along a glowing street.
3. Place two stations.
4. Make a line.
5. Buy a tram.
6. Watch people ride.
7. Open the problems view.
8. Add a second tram.
9. Build a depot on a siding.
10. Getting around without a car: the City tab and the traffic view.
11. Streets for people: bus lanes and car-free streets.
12. Learn how the city grows.
13. Meet the council's Sunday report.

Each step lights up the button to use and moves on by itself once you've done it. Replay it from the menu (Esc).

## On an Android phone

`android/` wraps the game as an Android app: the files in `public/` are packed into the app and shown full screen (the phone's Back button works as Esc). Saves stay on the phone, in the app. To build it you need Java 17 or newer and the Android SDK (platform 35):

```
cd android
echo "sdk.dir=/path/to/android-sdk" > local.properties   # or set ANDROID_HOME
gradle assembleDebug
```

The APK lands in `android/app/build/outputs/apk/debug/app-debug.apk`. It's debug-signed: install it by opening it on the phone (allow installing from that app when asked).

## Settings and saves

- **Share as a link** (menu, Esc): the whole city goes into the link itself (nothing is uploaded), and the link is copied for you. Whoever opens it gets a copy to look around or keep playing. A small city makes a link of about 20 KB and a big one about 40 KB; waiting crowds and riders on board are left out to keep it short.
- **Big screens:** Interface size starts on *Auto*: the menus, panel and hotbar grow on wide screens (1.2× from 2200 pixels across, 1.5× from 3200), and there are Larger and Huge sizes too. The 3D view never draws more pixels than about a 4K screen's, however dense the monitor.
- **Save size:** a save keeps every waiting passenger and rider on board, packed as short lists of numbers, so even a big city (thousands of passengers) stays under half a megabyte. Saves from before still load.
- **Save to a file** (menu, Esc) and **Load a city from a file** (main menu): back up a city or send it to a friend. A city from a file or a link goes into an empty slot, or asks before replacing one of yours.
- **Photo mode** (`K`, or the menu): the interface steps aside. Frame your shot, set the light to any hour, blur the edges for a miniature tilt-shift look (*Miniature* and *Focus*), freeze the moment, and **Save picture**. **Postcard** flies to the city's sights one after another, from a low angle; **Golden hour** sets the warm light just before sunset. `Esc` or *Done* to go back.
- **Achievements** (menu, or the main menu): 53 to unlock across all your games, in six sections: getting going (Första linjen, Lagom perfect, Kept the trams, Cykelstaden…), building (an underground station, a viaduct station, one station on all three levels, a Hub, 10 tiles over water, 10 lines, ferries and buses, a metro under a tram line, signals where tunnels meet, a line that comes round to a stop twice, a driverless metro, 10 lines in free build), riders and the council (100 000 and a million riders, 95% happy, three A's running, 10 promises kept, trust 90), through the years (1950, 1968, 2026, a pre-1930 tram still running in 2002, careers in Göteborg and Malmö), the fleet (50 vehicles, a coupled set, 12 models, 8 countries, a Tatra, a Shinkansen) and flying (a route, a 747, long-haul, 8 routes). The ones you count towards show a progress bar for the city you're playing.
- **Settings** (menu, Esc): shadows, picture quality, station signs on or off, interface size, **street life** (full, light or off: cars, wagons, cyclists and strollers), **traffic sound** (normal, quiet or off), **station announcements** (on or off), **line colours** (classic, or colour-blind safe: a palette after Okabe and Ito that keeps lines apart for everyone, and recolours the city's lines), **language**, **hint text** size, **calmer motion** (fewer bounces; also on when your system asks for reduced motion), the **performance readout** (also `F3`: frames a second, milliseconds a frame, draw calls and triangles, in a corner) and **Keys**: click an action's key and press a new one (a key already taken swaps over; *Reset keys* puts them back).
- **What's new:** after an update, a short card lists what's changed the first time you open a city (and the main menu has a *What's new* button).
- **Svenska:** switch the language to Swedish in Settings. Menus, panels, tool hints and the tutorial switch over as you play.
- **Renaming:** click a line's or a station's name in the panel to rename it. Click a line's number chip to pick its colour.
- **Save formats:** every save carries its format number; an older one is brought up to date step by step as it loads, and one from a newer version of the game is refused rather than garbled.
- **Saves:** careers have three save slots. Other modes keep one save each. When all three are full, **Replace slot N** starts a new career over an old one (it asks first).
- **Extra slots:** add `?slot=name` to the address for a separate set of saves, for trying things out.

## Upkeep and depots

**Every line starts from a depot (new games).** In a career, free build or city of the day, a line needs a depot it can reach before it can have vehicles: trams, metros and trains one on track joined to the line (an underground line reaches it up its ramp), buses a **bus garage** (the Depot tool on a lot beside a street) or a tram depot by a street, on streets that lead to the line. New vehicles roll out of the depot and drive along the track or the streets to the nearest stop, then go into service. Ferries need none. Older saves and the challenges keep the old way (vehicles appear at a stop). The problems list (P) shows any line without one.

Vehicles wear as they run (a thin bar under each one in the Lines tab), faster in winter. Below 50% they can **break down**: they stop where they are and block the line for a while, with smoke rising.
- **Depots:** build them with the Depot tool (7), on straight track or at the end of a siding (6 000 kr). A line gets serviced only if its track connects to a depot.
- **Capacity:** each depot services up to 8 vehicles a night, the most worn first, so a big fleet needs more than one.
- **Night service:** each line has a night service toggle (wrench icon, on by default). At 02:00 it fixes worn vehicles for 6% of their price.
- **Service hours** (clock button on a line): *All day* (the default), *Day only* (the vehicles finish their trip, then rest in the depot from 01:00 to 05:00 and cost nothing to run, but night owls can't use the line), or *Night only*, a **night line** like SL's nattbussar, running 23:00 to 05:00.
- **Turning it off:** this saves money, but your vehicles will break down.

## The Lines tab

- **The overview:** one row per line: its number, name, end stops, how many vehicles it has, a meter for how full they are, and its state in a word (Running, Packed, Queueing, Breakdown, No depot, No vehicles, Track missing). The heritage ferry the city came with sits under its own heading. *+ New line* picks the Line tool.
- **A line's page:** click a row. At the top its stops, how it's doing, the timetable and its settings (night service, hours, priority, show on the map); below, its vehicles, one per row, with how many are aboard, a condition meter, a button to ride along, and *Sell*. A new line opens its page straight away, ready to buy a vehicle.
- **Moving vehicles between lines:** each vehicle's *Move to…* lists the lines it can run on (trams and trains on track, buses on bus lines, boats on ferry lines). Whoever's aboard gets off at the nearest stop to wait for the next one, and it rolls out of the new line's depot.

- **Line numbers on the map:** every line's number rides along its route as a small tag in its colour (about one every 16 tiles), so a busy network reads at a glance. Off in Settings (Line numbers).
- **Journey planner:** *Plan a trip* on a station's page (or right-click a stop) and click another stop: the way a rider would go is drawn on the map, and the hint bar lists the lines, where to change and roughly how long it takes (waiting about half a line's interval, riding, a few minutes per change). Click more stops to try others; Esc when done.
- **Each line's books:** a line's page shows last week's fares and running cost and what's left, and the Lines overview has the result on every row and a **Sort by** (number, riders, how full, money: the ones losing most first). A rider who changes lines shares their fare between every line they rode.
- **Riders a week:** a line's page shows its riders week by week for the last twelve weeks (hover a bar for the number), and how many so far this week. A station's page shows where its riders go and where its riders come from (the five biggest, as shares of the last few days' trips): click one to go there.
- **Line tools:** on a line's page, **Copy** makes a new line calling at the same stops (no vehicles yet), to edit into a variant, and **Join with line N** appears for each line that meets it at an end: the two run as one, the other's vehicles joining. Editing a line, the ✂ on a stop splits it there (a new line runs on from that stop, with half the vehicles), and dragging the line between two stops onto other track sends it that way (**Shortest way again** forgets those).

## Timetables

Each line can run "a vehicle every N minutes" (20 to 120 game minutes; a game day is 4 real minutes).
- **Even gaps:** vehicles wait at the ends of the line so they leave evenly spaced instead of bunching up.
- **Fleet size:** the line card shows how many vehicles the timetable needs. **Match fleet** buys or sells to fit.

## Junctions

- **Yellow box:** junctions get a painted yellow box and a signal. A vehicle won't drive into a junction it can't get out of, so crossing traffic never gets stuck behind it. The signal turns red while someone waits.
- **Priority:** give a line ⭐ priority on its card, and other lines give way to it at junctions.
- **A metro under a full line:** when a tram line's vehicles queue nose to tail and they're packed, its problem gets a **Metro under it** button. It shows what it takes (a tunnel under the line's route, an underground platform right under each of its stops so people change on the spot, an underground depot on a siding past the end, and two trains) and builds it all in one go. **Express** in the hint bar makes it stop only at both ends and every other stop between: faster for the long trips, and cheaper.
- **Driverless metros:** from 2002 (any time in free build), a metro or train line that never runs in a street can go driverless (the button on its line page: 150 000 kr plus 20 000 kr a station for platform doors). Its trains then cost 40% less to run, for good: the late game's answer to rising wages.
- **Underground depots:** the Depot tool on a tunnel (straight, or the end of a siding) builds a depot down there: metros on lines joined to it by tunnel roll out of it and are serviced there. The Underground view marks it with a purple square.
- **Signals at metro junctions:** in the Underground view, the Traffic tool gives one line right of way at a single tunnel junction. The others give way to it there, as they do to a priority line: never for longer than a couple of seconds, so nobody is starved.
- **Busy junctions:** if vehicles keep queueing at one, it shows up in the problems view (P).

## Street life and the year's lights

- **Streets:** raised sidewalks, bikes leant on the facades, benches and bins along the parks, yellow post boxes, chalkboards and blade signs outside the shops, newspaper kiosks and green advertising columns on park corners. Shop signs, rooftop signs and kiosk windows light up after dark.
- **Districts:** Gamla stan in tall narrow merchant houses with the odd gränd and Stortorget's well; Haga (and much of Majorna and Linné) in landshövdingehus; Möllevången in red brick around a market square. The old towns have wall lanterns.
- **The water:** sailboats on fine days (many in summer, none in winter), little archipelago ferries shuttling between town quays (fewer as you run your own), quays with bollards and moored boats. In January and February the water freezes: ferries go at half speed.
- **Weather:** snow settles white on the land and grey as slush on the ploughed streets; after rain the streets shine and puddles dry off slowly.
- **People about town:** buskers on the shopping streets on fine afternoons, dog walkers mornings and evenings, school children in little groups at 8 and 15 on weekdays, joggers along the quays. People on foot and on bikes wait at level-crossing booms while a train goes by.
- **Era looks:** as the decades pass, districts change: modernist blocks and tower slabs downtown in the 1960s, the Million Programme's long slabs in the suburbs, eco quarters with green roofs by 2002. Plain stops change with them: a timber shelter with a green gabled roof in 1904, a concrete slab on stout posts in the fifties and sixties, steel and glass today.
- **Roadworks:** rebuilding a street as another road type puts up barriers and a digger along it for three hours; traffic crawls past.
- **Landmarks** are floodlit at night, and the Ferris wheel's bulbs turn with it.
- **The year:** påskris in April, maypoles with dancers in June, paper lanterns and marschaller in October and November, and in December Advent stars in the windows, lights across the shopping streets, Christmas trees on the squares and Lucia walking the squares in the morning and evening. The news says when they go up.

## Seasons

Each game week is a month. Grow Stockholm starts in May 1904; City of the day and Free build use today's month.

| Season | Look | Effect |
|---|---|---|
| Spring | Blossom in the parks, fresh green grass with flowers, petals drifting by | |
| Summer | White nights (in June the sky never gets darker than a deep blue, with a pink glow where the sun hides), long light evenings, deep green grass, golden dust in the sun, fireflies over the parks at night | A few fewer commuters |
| Autumn | Orange trees, yellowing grass, falling leaves | |
| Winter | Snow on the ground and roofs (the grass under it), short days, northern lights low in the north on some clear nights | A few more riders (nobody cycles in the snow), more wear on vehicles, snowstorms |

**Grass and air:** low-poly grass grows in every park, courtyard and lawn and sways in the wind, and the trees sway too, each on its own beat (a little windier in autumn, blustery in a snowstorm), shadows and all. Overhead is a sky dome, deeper blue above and paler at the horizon, with a glow round the sun: pink and orange at sunrise and sunset, deep blue at night. You see it when you tilt the camera, from the cab, and in photo mode. The distance fades into the horizon's colour, mist lies on the water around sunrise, and the **Nature** setting (full, light or off) turns it down on slower computers.

**Rain:** from April to November a rainy day comes along now and then, announced the morning before. The sky goes grey and low, slanting rain falls round the view, the streets go dark and shiny (and dry off slowly afterwards), the trees toss in the wind, and you hear it: a hiss over the city, and drumming on the roof in the cab. While it rains:
- most cyclists (two in three) and some walkers take the tram or bus instead: about 10% more riders, and the cycle lanes empty;
- wet rails make everything run 6% slower;
- whoever doesn't fit under the stop's roof opens an umbrella and gives up 20% sooner. A plain stop's canopy keeps 16 dry, a bus shelter 4, a pier nobody; an upgraded station's long canopy, or a metro platform, keeps everyone dry. Rainy days are when station upgrades pay off.

Seasonal events come at their time of year: Midsummer in June, the Christmas market and the Nobel banquet in December, Pride in August, Culture night in April, the Marathon in June, ice hockey in spring.

## Music

The soundtrack is "Tiny Puzzle BGM Loops Vol.1" by yema7582 (CC0, see `public/music/LICENSE-music.txt`). Loops crossfade to fit the moment:

| Moment | Loop |
|---|---|
| Start screen | Tide Pool |
| Daytime | Glass Maze, Moss Garden and Tea Time, a different one each day |
| Rush hour | Quiet Gears |
| Evening | Star Chart |
| Night | Paper Lanterns or Deep Library |
| Snowstorm | Rain Window |
| A live city event, a challenge's final hours | Last Piece |
| Vehicle shop | Tea Time |

The speaker button has separate **Sounds** and **Music** sliders. If a browser can't play the files, a simple generated soundtrack plays instead.

**Through the eras:** the music sounds like its time: a crackly gramophone in 1904, a warm radio in 1950 and 1968, crisp from 2002.

**Sounds on the line:**
- **Arrivals:** stops near the view are heard as each vehicle arrives: a tram's bell, the metro's door chime, a train's two-tone and a bus's polite horn.
- **Cab view:** riding along, you hear a chime and a spoken "Nästa: Slussen" before each stop (a Swedish voice if your browser has one). Turn it off under **Station announcements** in Settings.
- **Motors:** zoomed in, electric trams, metros and trains hum past, rising in pitch as they speed up (lower and growlier in the old eras). Diesel buses rumble, and electric buses whine quietly. In the cab view you sit right on top of the motor.
- **Doors:** power doors hiss open and close with a thud, after a warning (three beeps on the metro and trains, two on trams, one on a bus). Buses kneel with a "pssht", and the old trams' doors just clack.
- **Curves:** tram wheels squeal round tight bends.

**City sounds:**
- **By the water:** waves lap at the quay, gulls cry by day, and now and then a boat sounds its horn.
- **Parks and courtyards:** birds sing by day, most in spring, none in the snow.
- **Setting:** **City sounds** in Settings (normal, quiet or off) covers the motors, doors, curves, gulls and birds.

## The chronicle and the finale (Grow Stockholm)

- **The chronicle** (menu, Esc): every headline your city made, dated, from the first line to the tram vote.
- **The finale:** a week into the 2002 era, the council runs out of eras to give you. A card sums up your century, and you can keep building.
- **City portrait:** after the finale, save a picture of your city with its stats as a PNG.
- **Long goals:** after the finale, the Goals tab sets five more: nine trips in ten without a car, every resident without a car, a million riders, every district on the map, and links to both other cities.

**Build menus:** the toolbar holds Look, **Transport ▴**, Line, **Roads ▴** and Bulldoze. Transport and Roads open a panel of tools in tabs, with prices: *Tram & train* (track, station, depot), *Metro* (tunnel, station, depot), *Bus* (bus stop, road) and *Ferry* (pier); *Roads* (road), *Street rules* (bus lane, car-free, bike lane, normal) and *Traffic* (lights, roundabouts, signs). The number keys still pick tools directly and open their menu.

| Key | Tool | What it does |
|---|---|---|
| 1 | Look | Drag to pan, scroll to zoom, right-drag to tilt. Click a station for details. |
| 2 | Track | Draw double track: it follows your mouse tile by tile, and dragging back undoes. Streets are cheapest (80 kr). Going through a house means buying it out (+180 kr). Water tiles become bridges (700 kr). |
| 3 | Tunnel | Draw underground (450 kr, 850 kr under water). Houses stay, and you can pass under water and landmarks. The land tile before a tunnel mouth must be straight track: trams run down an open cutting there. A bridge can run straight into a tunnel mouth in the rock. |
| 4 | Station | Click track, a bend, a bridge or a tunnel. Junctions and tunnel ramps aren't allowed. Stations on tunnels are underground, with a T entrance. Each station serves everyone within 3 tiles. |
| 5 | Line | Click stations in order, then *Create line*. Click the first station again to make a loop. |
| 6 | Bulldoze | Gives half your money back. Also removes depots. |
| 7 | Depot | Build a tram depot on straight track or a siding. Lines connected to it get night service. |
| 8 | Bus stop | Put a bus stop on any street. Bus stops make bus lines: no track needed. |
| 0 | Streets | Drag along streets to paint a bus and tram lane (150 kr a tile) or make them car-free (300 kr), or put them back to normal. Press 0 again to switch between the three. |
| 9 | Road | Draw a road like track. On a lot it buys out the house; over water it builds a road bridge, so buses can reach the islands. Bulldoze takes it away again. |

**Editing lines:** press *Edit* on a line in the Lines panel, then click stations on the map. Stations not on the line get added where they fit best; stations already on it get removed. You can also toggle loop or reverse the order. Vehicles keep running while you edit.

Every track is double track, and vehicles keep right, so trains in opposite directions pass each other. Vehicles going the same way queue behind each other. New vehicles wait in the depot until their first stop is clear.

## Homes, shops and the city at work

Every lot is **homes** or **shops and offices**. A homes lot has lots of homes and a corner shop's worth of jobs; a shops lot the other way round. Each district starts with its own mix (Norrmalm mostly shops and offices, Södermalm mostly homes). Shops get striped awnings over glazed shopfronts, office windows in ribbons, flat roofs and now and then a sign on top; out in the suburbs they're a low shopping centre, among the villas a little corner shop.

**The city grows round your stations.** Busy stations make the lots around them build up a storey at a time, or build anew on a cleared lot. Right by a station it's usually shops; further off, whatever the neighbourhood is short of, homes or jobs. Every new storey shows its **+homes** or **+jobs**.

**Reach:** a station that can reach many jobs within about half an hour on your network (changing lines costs a few minutes) grows its neighbourhood up to twice as fast; a dead end grows at half speed. Interchanges and good corridors boom.

**Decline:** the storeys your network built need it. When a lot loses its service (its line closed, or no running line within reach), its shop closes first, then those storeys come down one by one, and the people who came with the line go with them. The city as it stood before you came stays.

**The growth view** (`U`, fifth view): green where your network built, deeper the more storeys; red where it was lost again when service went. **Replay** plays it back from the first storey to today in ten seconds.

**Building sites:** up goes candy-coloured scaffolding with a stripy net, a cement mixer and a pile of bricks; taller buildings get a chunky striped crane swinging a stack of toy blocks on its rope, and little hard-hat workers hop about. The building boings up a storey at a time, overshooting and wobbling into place, then the scaffolding comes down with a pop of confetti.

**Knocking things down:** track, roads, stations or piers over houses cost those homes and jobs (the price tooltip says how many first). A little bulldozer toots, pops into view and trundles along the line, swinging round corners and leaning into the bends like a tram. Each house in the way jiggles nervously as it comes close, then flops flat in a big cartoon POOF, and toy blocks in its colours tumble out. **−homes · −jobs** float up, and the district's car and tram trips shrink with it.

**Streets full of life:** people bob along the pavement between their front doors and the nearest stop (out of the homes in the morning, home again in the evening, more of them at a busy stop), with umbrellas in the rain. On fine days in spring and summer the shops put café tables out, with people having a fika. Little delivery vans trundle up to the shops in the morning, park, and a courier hops a parcel to the door. A breakdown brings an orange repair truck with a flashing light; the mechanic bangs on the vehicle with a wrench (stars fly) until it's fixed. At night, soap bubbles drift up from the depots while the trams get washed. You can hear it all: hammers on the building sites, the bulldozer chugging, shop-door bells, and the old town's church bell on the hour.

**Lights after dark:** trams, trains and buses have headlights and red tail lights and throw a pool of light on the road ahead (in the tunnels too); cars have headlights and tail lights.

**When a line is full up:** if a line's vehicles spend much of their time queueing nose to tail, more of them won't help, and the game stops offering to buy more. Instead:
- **Swap for bigger ones:** when a roomier vehicle of the same kind is on sale (at least a fifth bigger), the problems list and the line's page offer to swap the small ones for it, right where they stand, passengers and all. The old ones go back at half price.
- **Upgrade the stop:** a crowded station on a full-up line offers its upgrade instead of more vehicles: people board faster, so vehicles spend less time at the platform and the queue behind them shrinks.
- **Its own track:** when there's nothing bigger yet (1904's trams are all small), the advice is to give part of the route its own track as a second line.

A junction that keeps vehicles waiting names the lines squeezing through it and the station it's by.

**Roadworks:** some mornings the city digs up a stretch of busy street for a day, often one your trams or buses run along. Up go stripy barriers, orange cones and a warning sign; a little yellow digger digs while the crew hops about. Cars turn round before the cones, and your vehicles crawl past at about a third of their speed until the next morning. The paper and a toast tell you where. In the problems list, **Hurry** pays the crew 2 500 kr (and a box of cinnamon buns) to finish within the hour. When they're done the whole lot vanishes in a POOF of confetti. No roadworks in the first week of a career, in challenges or during the tutorial.

## A growing Stockholm

The map is shaped like the real city:
- **Södermalm** is a long island from Långholmen and Hornstull to Danvikstull, with Tantolunden and Vitabergsparken.
- **Gamla stan** and Riddarholmen sit across the water at Slussen, with Skeppsholmen beside them.
- **Kungsholmen** lies between Mälaren and Klara sjö.
- **North of the water:** Norrmalm (with Kungsträdgården), Vasastan (Vasaparken), and Östermalm out to Gärdet.
- **Further out:** Norra Djurgården and Brunnsviken, Djurgården, Lidingö across Lilla Värtan, and Solna, Kista, Bromma, Hammarby and Liljeholmen.

You start with **Södermalm, Gamla stan and Norrmalm**. The rest of the city lies under clouds:
- **Opening a district:** stations on a line cover the area around them. When they cover 30% of a district, its neighbours join the map, across the water too.
- **The reveal:** the clouds lift, the houses grow up in a wave, and the camera can roam further.
- **Your progress:** the Goals tab shows what opens next and how close you are.
- **Reaching the goals:** Kista and Lidingö are a long way off, so getting there means growing the network outward district by district.

The bigger map needs a fresh city. A save from the old map is kept in the browser under `lilla.save.v2.old`.

## Days, nights and rush hours

A game day lasts 4 minutes, starting Monday 06:00, and each day plays out like this:
- **Weekday rushes:** people go from home to work around 08:00 and back home around 17:00.
- **Middays** are calm and **nights** nearly empty.
- **Weekends** are slow mornings, then afternoon trips to Djurgården, Gamla stan and the sights.
- **Day and night look:** the sun crosses the sky and windows light up at dusk. Street lamps, station canopies, tram cabins and headlights glow at night.

The top bar shows the day, the clock, what's happening now ("Morning rush"), and today's demand curve. The Stats tab charts riders and fares per hour.

## Stations: platforms, upgrades and changing lines

- **Platforms:** place a station right beside an existing one, across a parallel track, and it becomes another platform of the same station. Route different lines through different platforms (Edit) so they stop queueing behind each other.
- **Upgrades:** Stop → Station (6 000 kr) → Hub (18 000 kr). Each level gives more waiting room, faster boarding and more patient passengers. Hubs also reach further and draw more riders.
- **Changing lines:** passengers change lines at shared stations, up to two changes, so the network works as a whole.
- **Bridges into tunnels:** a bridge can run straight into a tunnel mouth in the rock, like at Slussen. On land, the tile before a tunnel mouth is a straight ramp down through a cutting.
- **Moving a station:** with the Station tool (or the bus stop or depot tool) in hand, drag a station, bus stop, pier or depot to another tile. Or press **Move** on a station's card and click where it should go. It keeps its name, its waiting crowd, its upgrades and its place on every line; the lines find their way to the new spot over the track. Moving costs a quarter of a new one (450 kr for a station), plus buying out a house if it goes underground under one. A move that would cut a line off (no track from its neighbours), or would split a platform from the rest of its station, is refused and says why. Undo puts it back.
- **Stations on several levels:** where a tile has track on more than one level (a tunnel, the street, a viaduct), it can hold a station on each, as one station with a platform per level. With the Station tool, click the tile once for one level, then click the station again for the next: the tooltip says which ("Underground platform of …", "Street-level platform of …"). The Station tool in the Tram tab puts the street level first and the one in the Metro tab the underground first; the buttons in the hint (Street level, Viaduct, Underground), or `4` again, switch. The platforms share a name, a waiting crowd and upgrades, so passengers change between the viaduct, the street and the tunnel like at any other station. A line calls at whichever level its track reaches, so you can click any of them with the Line tool. The station card lists each platform with its level.
- **Tunnels are their own level:** the tunnels are a level below the street that works just like it. Every tile can carry street track and tunnel track at once, each with its own connections, and they only meet at a ramp. A tunnel can cross under a tram street, or run right underneath one; the street track, its stations and its lines stay as they are, and the tooltip says how many tiles of street track the tunnel passes under. To join a tunnel to street track, start or end the drag on the street track (that tile becomes the ramp: it has to be straight, with no station on it and no tunnel under it). Street track drawn over a tunnel goes on top the same way. Lines find their way on both levels, and vehicles only meet vehicles on their own level: a metro under the street doesn't queue behind the tram above, and street junctions, cars, traffic lights and roadworks don't slow it. In the track view a tunnel under street track shows as a purple band round the yellow. Bulldozing a tile takes the street track first and leaves the tunnel; bulldoze again for the tunnel.
- **Viaducts (level +1):** the Track tool has a **Viaduct** mode (the Viaduct tile in the Tram & train menu, `2` again, or the button in the hint): track up on pillars, 400 kr a tile (800 over water, a high bridge). It goes over streets, tram streets, junctions and water, and over houses too: a house in the way stays, rebuilt round the viaduct for 150 kr, with its homes and jobs. A low house keeps going under the deck (a pitched roof in the way becomes a flat one); a taller one keeps its storeys above and below, and the train runs through a passage in it, with walls either side holding the storeys up (a taller passage where there is a station on the viaduct). Over a street the pillars stand at its edges, so trams, buses and cars carry on underneath. Start or end the drag on street track and that tile becomes the ramp up: a concrete embankment that climbs the whole tile (it has to be straight, with no station on it and no viaduct over it, and cars can't use it). Stations go up on the viaduct too, with a lift tower down to the street, and a tile can have a station on all three levels. Trains on the viaduct don't wait for the street's junctions, cars or roadworks, and only meet vehicles up on the viaduct. In the track view viaducts show in sky blue over the yellow street track. The bulldozer takes the viaduct first, then the street track, then the tunnel.
- **Sinking track into a tunnel:** pick **Sink track** in the Metro menu (or press `3` again with the Tunnel tool, or the button in the hint), then drag along street track to sink it underground. You pay only the difference to a tunnel (370 kr a tile under a street, 330 under a lot, 150 under water instead of a bridge). Stations on the stretch become underground stations, the lines keep running, the street above gets its cobbles back, and cleared lots can be built on again. The usual tunnel rules apply: the tile before each mouth must be straight track with no station on it. Bridge stations, depots, bus stops, and track with a tunnel already under it have to move first. The Tunnel tool always starts in **New tunnel** mode, so it never sinks anything by surprise.

## Ticket prices and city events (City tab)

- **Base fare (50–200%):**
  - Dearer tickets earn more per ride but scare riders off faster than cheap ones win them back. On a quiet network, standard fares earn the most.
  - When trams are packed and people give up, raising prices pays off. Lowering them fills empty seats and reaches goals faster.
- **Rush-hour extra (0–60%):** commuters have to travel anyway, so this costs fewer riders and spreads the rush.
- **Cheap night tickets:** 40% off after 22:00 and more night owls.
- **Forecast:** the panel shows what your settings do to riders and fare income over a day.

The morning paper books **city events** a day or two ahead, in districts your stations reach:
- **The events:** a concert at the Globe, a football derby, Midsummer at Skansen, the Christmas market in Gamla stan, fashion week, the Kista tech fair, the Nobel banquet at City Hall, Stockholm Pride, an ice hockey final, Culture night and the Stockholm Marathon. Seasonal ones only come at their time of year.
- **Fans and bonus:** while an event runs, crowds from all over the city travel to it. Bring enough fans by tram and the city pays a bonus. Targets and bonuses grow with your network.
- **The trip home:** everyone heads home again afterwards.
- **Snowstorms:** these slow every vehicle down, but more people leave the car at home.

You can see it all on the map:
- **Venues:** a stage with moving spotlights, market stalls round a Christmas tree, a maypole with ring dancing, a fan zone with floodlights.
- **Crowds:** they walk from the district's stations to the venue and back.
- **Decorations:** bunting goes up across the streets.
- **Weather:** falling snow, and white streets during a storm.

## Riding along

Click any tram or train to follow it. The bar at the top shows the line, the vehicle and its speed, how full it is (a small meter), its next stop, and a **Map / Cab / Seat** switch. Press **C** (or *Cab*) to sit in the driver's seat: a first-person view down the track with a dashboard. Drag to look around. The view follows the track's own heading a little way ahead, so it turns smoothly through bends and tilts gently on ramps.

**Inside the tunnels:** arched concrete tunnels with rails, lamps every half tile and pools of light on the walls. Underground stations have white tiled walls, a band in the line's colour, platforms with yellow edges, the station's name on blue boards, benches, a clock, splashes of cave art, and as many people waiting as wait up top. Where a tunnel splits there's a hall with an opening into each branch, and a dead end finishes at a wall with red buffer lamps.

**A window seat:** press **V** (or *Seat*) to ride as a passenger instead. The carriage you're in swaps its shell for its inside: a floor, seats facing forward at every window, pillars, a ceiling with a strip of lights, yellow poles by the doors, and as many fellow riders as are aboard. You sit by a window, looking out and a little ahead; drag to look around.

**People at the windows:** zoomed in, every tram, train and bus shows its riders sitting at the windows, as many as it carries (the same people keep the same seats). By day they're in their own colours; at night they're dark shapes against the warm lit windows.

Press **C** or **V** again for the map, or **Esc** to stop following.

## Who's that? (click a car, a cyclist or a rider)

In Look mode, click any car, cyclist, delivery van or person waiting at a stop:
- **Who they are:** a name, where they live and where they're going (work, school, the shops, the park), drawn as an arc on the map, with a marker over them as they go.
- **Drivers:** how they could go by tram or bus instead, or why they can't yet, and what would win them over ("a stop near home in Solna").
- **Deliveries:** where the goods come from and go to.
- **Riders:** where they boarded, where they're heading, and how long they've waited.

## Station looks

Upgrades show on the map, in the style of the district: copper and brick in Gamla stan, steel and glass downtown, timber in the new districts, red wood in the villa suburbs.
- **Station:** gets full-length canopies, benches, clocks and ticket machines.
- **Hub:** gets a glass train shed over both tracks and a clock tower.
- **Underground and bend stations:** get a ticket hall or a station house.

**Underground entrances fit their street.** An underground station under a street keeps the street clear: cars, cyclists and crossings carry on over it. Its way in goes beside the street, to suit what's there:
- **A park or courtyard:** a kiosk on the grass, with a path out to the street.
- **A town house** (inner city, old town, modern centre): a doorway in the ground floor, with the blue T on a bracket over the pavement.
- **Anywhere else, or an upgraded station:** a small square with the entrance building (an upgraded station's bigger hall needs the room).
- **Under a junction:** the entrance goes on one of the corner plots. With nowhere at all beside it, a small entrance stands in the corner of the pavement.

The people waiting for it gather at the entrance.

New buildings grow up out of the ground when you upgrade.

## Controls

Press `?` in the game for the full sheet.

| Action | Controls |
|---|---|
| Camera | Drag or middle-drag to move, right-drag to turn and tilt, scroll to zoom toward the cursor. Also `WASD`/arrows, `Q`/`E` to turn, `Z`/`X` to zoom, `Home` to reset, double-click to fly there, click the minimap to jump. |
| Building | Keys `1`–`9` and `0` pick tools (`8` again switches bus stop and ferry pier, `0` again cycles street types). `Shift`+drag draws straight track. Right-click cancels. `Ctrl+Z`/`Ctrl+Y` undo and redo. `Enter` (or *Finish line*) finishes a line. |
| Touch screens | One finger moves the map (or draws, with a building tool), two fingers pinch to zoom and turn the map (or pan, while building). Buttons grow bigger for fingers, and *Finish line* and *Done* buttons replace the keyboard. |
| Game | `Space` pauses, `,`/`.` change speed, `Tab` switches panels, `F` flies to the selected station, `P` shows problems, `N` flies to the next problem (`Shift+N` the one before), `T` the traffic view, `B` the Underground view, `G` the signals tool down there, `R` drafts a metro under the fullest line, `K` photo mode, `M` mutes (the speaker button has a volume slider), `/` finds a station, line, district or sight, right-click (in Look) opens a menu of what you can do there, `Esc` opens the menu (with the way back to the start screen). |
| Riding along | Click a vehicle to follow it, `C` for the cab view, drag to look around, `Esc` to stop. |

## Vehicles

Press **🛒 Buy vehicle** on a line. The shop has 46 vehicles inspired by real ones (see The fleet), each in its own livery, with a thin roof stripe in the line's colour so you can tell lines apart from above:

| Type | Vehicles | Trade-off |
|---|---|---|
| Vintage trams | Lisbon Remodelado, Stockholm A25, Malmö Mustang, Göteborg M4, Melbourne W-class, Brussels PCC 7000 | Cheap to buy and run, small and slow |
| Modern trams | Stockholm A32, Göteborg M29 to M33, Vienna ULF, Amsterdam 15G, Brussels T4000, Paris Citadis 402 | Longer means more seats, but costs more to buy and run |
| Metro | Stockholm Cx, C20 and C30, Amsterdam M5, Paris MP 89 | Big and fast. In a career they arrive from 1950; in other modes, Över vattnet (or the mode) unlocks them |
| Trains | X60, SJ Rc6, X2, X40 and X55, Pågatåg X61, Öresundståg, Desiro AM08, Sprinter, RER MI 09 | The biggest and fastest, and the priciest to run |
| Buses | Eleven buses across the three cities | Cheap to start a line with and no track needed, but dearer per seat to run |

The catalog lives in `public/js/fleet.js`: add a vehicle there and it appears in the shop and in 3D.

Open `http://localhost:3458/?sandbox` to play in a separate save slot without touching your city.

## Goals (Grow Stockholm)

| Goal | What to do | Reward |
|---|---|---|
| Första linjen | First line with a tram | 3 000 kr |
| Över vattnet | Link Södermalm with Gamla stan or Norrmalm | 8 000 kr |
| Under jord | An underground station on a running line | 8 000 kr |
| Rusningstrafik | Deliver 500 passengers | 10 000 kr |
| Söndagsutflykt | Reach Djurgården | 8 000 kr |
| Kista express | Run a train to Kista | 15 000 kr |
| Bron till Lidingö | Reach Lidingö | 15 000 kr |
| Spårvägskung | 3 000 000 kr in the bank | You win |

## Code

- `public/js/map.js`: the toy Stockholm map: districts, street grid, courtyards, station names
- `public/js/world.js`: all the rules: track, tunnels, stations, lines, vehicles and queueing, passengers, money, the growing city, events, weeks, upkeep and saving. It has no graphics, so it can be tested. Some parts live in their own files and world.js re-exports them, so everything still imports from `world.js`: `lines.js` (lines, their routes, buying and coupling vehicles, platform lengths), `simulation.js` (the clock step: vehicles, boarding, new passengers, the books), `timetables.js` (timetables and depots), `landvalue.js` (land value, noise and air), `urban.js` (reach, decline and the growth log), `council.js` (requests and eras), `problems.js`, `townhall.js` (loans, elections, the rival, megaprojects), `intercity.js` (Centralen, the airport, intercity trains, freight, airlines), `carflow.js` (private traffic), `disruptions.js` (roadworks, strikes, ploughs), `people.js` (history and the city's people) and `junctions.js` (traffic control). They import from `world.js` in turn, so none of them may use a world.js value at load time (only inside functions).
- `public/js/modes.js`: the ways to play: challenges and their stars, the city of the day, free build
- `public/js/tutorial.js`: the tutorial steps
- `test/playtest.ts`: a bot that plays the career for a few weeks and reports on pacing (`bun test/playtest.ts 5`)
- `test/regression.ts`: the bot plays four weeks in every city and checks riders and vehicles against `test/regression-baseline.json` (`bun test/regression.ts`; add `update` to store a new baseline after a deliberate balance change)
- `.github/workflows/ci.yml`: on every push, the unit tests, a build check, the browser smoke test and the regression run
- `test/smoke.mjs`: a browser smoke test (`npm run smoke`, needs Playwright with Chromium): loads all three cities on its own save slot and port, picks every build tile, opens every tab and the network map, and fails on any page error, console error or failed request
- `public/vendor/three/`: three.js 0.160.1 and the add-ons the game uses, served with the game (no CDN needed)
- `public/js/render.js`: the three.js diorama's core: scene, camera, lights, water, day and night, and the update loop. Each part of the city is its own module, built once by the renderer with a small `ctx` object that reads the renderer's live state:
  - `ground.js` (street surfaces, land, lamps), `cityscape.js` (buildings, seasons, grass, sky and air), `landmarks.js`, `tracks.js`, `tunnels.js` (road bridges and tunnel insides), `stations.js` (stations, bus stops, piers, the airport)
  - `traffic.js` (cars, bikes, people, vehicles, city sound), `streetControl.js` (signals, roundabouts, signs, zebra crossings), `follow.js` (following and the cab view), `passengers.js`, `events.js` (city events, snow, rain, ice), `growth.js`, `overlays.js` (junction boxes, tutorial glow, smoke, the problems view), `ambient.js` (gulls)
  - `furniture.js` (street furniture, lit signs, the squares), `waterlife.js` (sailboats, quay ferries, bollards), `seasonal.js` (the year's lights and customs), `townlife.js` (buskers, dog walkers, school children, joggers), `aurora.js` (northern lights)
- `public/js/netmap.js`: the network map (SVG), and `airlines.js` (the aircraft and train cards)
  - `vehicleGeo.js` (tram, bus, train and boat bodies) and `geo.js` (shared constants and geometry helpers)
- `public/js/main.js`: tools, pointer and keyboard input, the HUD and the game loop. Its interface pieces live beside it: `panels.js`, `cards.js`, `buildMenus.js`, `shop.js`, `minimap.js`, `finale.js`, `achievements.js`, `cityFiles.js` (files and share links) and `extras.js` (photo mode, what's new, the unit card) and `interface.js` (the right-click menu, the search box, key rebinding). The boot lines sit at the very end of `main.js`, once every piece above exists.
- `test/lint.test.ts`: catches the mistakes that have broken the game before: a function declared twice in one scope, a local name hiding an import, a name that refers to nothing, and startup code that reaches a `let`/`const` before its line has run. It uses `test/scope.ts`, a small scope resolver over the [acorn](https://github.com/acornjs/acorn) parser (`bun install` once).
- `public/js/audio.js`: synthesized bells and coin sounds, and the music player
- `public/js/icons.js`: the interface's icon set (inline SVG)
- `public/music/`: the soundtrack (CC0)

## Look and feel

The interface is dressed like Stockholm's old trams and stations:
- **Materials:** enamel-navy sign plates, the cream and blue of the Djurgården tram livery, brass for whatever you're holding, verdigris green for good news, and signal red for trouble.
- **Type:** Lilita One for titles and dials, Nunito for reading, and Barlow Condensed for sign labels.
- **Layout:** a dashboard across the top, a toolbox hotbar along the bottom, and a timetable board on the right. Station names float over the map as little enamel signs.
- **Menus:** grouped and plain, like a timetable board: the pause menu in labelled groups, settings in three sections with brass switches, figures as small labelled tiles, bars with their words beside them, and one hand-drawn icon set everywhere (no emoji), so it looks the same on every computer.

```
bun test
```
