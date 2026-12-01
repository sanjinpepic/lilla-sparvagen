// the finale and the city portrait
import * as G from "./world.js";
import { DISTRICTS, W } from "./map.js";
import { play, announce } from "./audio.js";
import { MODEL, KIND_LABEL, MODELS, isLocal } from "./fleet.js";
import { pic } from "./icons.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createFinale(ctx) {
// ---------------------------------------------------------------- the finale and the city portrait
function careerStats() {
  const free = (ctx.st.residents ?? []).filter((p) => ["walk", "ride", "bike"].includes(p.mode)).length;
  const best = (ctx.st.weeks ?? []).reduce((a, w) => (!a || w.grade < a ? w.grade : a), null);
  return [
    ["Riders, all told", ctx.st.delivered.toLocaleString("sv-SE")],
    ["Lines", String(ctx.st.lines.length)],
    ["Stations", String(ctx.st.stations.filter(G.isHead).length)],
    ["Vehicles", String(ctx.st.vehicles.length)],
    ["Districts", `${ctx.st.open?.length ?? 0} of ${Object.keys(DISTRICTS).length}`],
    ["Trips without a car", `${Math.round((ctx.st.tripStats?.carFree ?? 0) * 100)}%`],
    ["People who don't need a car", `${free} of ${(ctx.st.residents ?? []).length}`],
    ["Best week", best ?? "—"],
    ["Your legacy", `${G.legacy(ctx.st).total.toLocaleString("sv-SE")} points`],
  ];
}
function finaleCard() {
  play("goal");
  const city = G.CITY.name;
  ctx.chron("🏁", `A century of transit: ${city} from the first electric trams of 1904 to Spårväg City.`);
  const stats = careerStats().map(([k, v]) => `<div class="wk"><small>${ctx.esc(k)}</small><b>${ctx.esc(v)}</b></div>`).join("");
  ctx.showCard(`<h2 class="withIcon">${pic("🏁", 24)} ${ctx.esc(city)}, 1904 to today</h2><p>From the first electric trams through the T-bana, Dagen H and the car boom to Spårväg City: you built ${ctx.esc(city)}'s network for a century. The council has run out of eras to give you.</p>
    <div class="wkGrid">${stats}</div>
    <p class="muted">Keep building as long as you like. New long goals are in the Goals tab, and the city's ambitions and your legacy in the City tab's Town hall: what you build from here still counts.</p>`, [
    { label: "City portrait", cls: "ghost", do: () => { cityPortrait(); setTimeout(finaleCard, 400); } },
    { label: "The chronicle", cls: "ghost", do: () => ctx.chronicleCard(() => finaleCard()) },
    { label: "Keep building", cls: "dark", do: () => {} },
  ], () => {});
}
/** A picture of the city with its stats, saved as a PNG. */
function cityPortrait() {
  let shot;
  try { shot = ctx.R.snapshot(); } catch { return ctx.flashHint("Couldn't take a picture this time."); }
  const img = new Image();
  img.onload = () => {
    const W2 = 1600, H2 = 1000, band = 230;
    const c = document.createElement("canvas");
    c.width = W2; c.height = H2;
    const g = c.getContext("2d");
    const scale = Math.max(W2 / img.width, (H2 - band) / img.height);
    g.drawImage(img, (W2 - img.width * scale) / 2, (H2 - band - img.height * scale) / 2, img.width * scale, img.height * scale);
    g.fillStyle = "#16324f"; g.fillRect(0, H2 - band, W2, band);
    g.fillStyle = "#d2a447"; g.fillRect(0, H2 - band, W2, 6);
    g.fillStyle = "#f4eddc";
    g.font = "64px 'Lilita One', sans-serif";
    g.fillText(`${G.CITY.name}`, 56, H2 - band + 86);
    g.font = "700 26px Nunito, sans-serif";
    g.fillStyle = "#d2a447";
    g.fillText(ctx.st.mode === "career" ? `1904 – ${G.yearOf(ctx.st)} · Lilla Spårvägen` : "Lilla Spårvägen", 60, H2 - band + 128);
    g.fillStyle = "#f4eddc";
    g.font = "700 24px Nunito, sans-serif";
    careerStats().slice(0, 6).forEach(([k, v], i) => {
      const x = 640 + (i % 3) * 320, y = H2 - band + 70 + Math.floor(i / 3) * 80;
      g.globalAlpha = 0.7; g.font = "700 18px Nunito, sans-serif"; g.fillText(k.toUpperCase(), x, y);
      g.globalAlpha = 1; g.font = "36px 'Lilita One', sans-serif"; g.fillText(v, x, y + 40);
    });
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `lilla-sparvagen-${G.CITY.id}-portrait.png`;
    document.body.appendChild(a); a.click(); a.remove();
    ctx.flashHint("Your city portrait is saved as a picture.");
  };
  img.src = shot;
}
/** Long goals after the finale: no more eras, just a better city. */
function longGoalsHtml() {
  if (!ctx.st.history?.finale) return "";
  const res = ctx.st.residents ?? [];
  const goals = [
    ["Nine trips in ten without a car", (ctx.st.tripStats?.carFree ?? 0) / 0.9],
    ["Every resident without a car", res.length ? res.filter((p) => ["walk", "ride", "bike"].includes(p.mode)).length / res.length : 0],
    ["A million riders", ctx.st.delivered / 1e6],
    ["Every district on the map", (ctx.st.open?.length ?? 0) / Object.keys(DISTRICTS).length],
    ["Linked to both other cities", new Set((ctx.st.links ?? []).filter((l) => G.CITIES[l.to]).map((l) => l.to)).size / 2],
  ];
  return `<div class="growCard"><div class="chartTitle">${pic("🏁", 16)} Long goals <span>after the finale</span></div>${goals.map(([t, f]) => `<div class="growRow"><div class="growHead"><b>${t}</b><span>${f >= 1 ? "Done!" : Math.round(Math.min(1, f) * 100) + "%"}</span></div><div class="evBar"><i style="width:${Math.min(100, f * 100)}%"></i></div></div>`).join("")}</div>`;
}

function toast(picture, title, sub, ms = 3400) {
  const icon = pic(picture, 28); // from the icon set, whatever it was called with
  const box = ctx.$("toasts");
  const t = document.createElement("div");
  t.className = "toast";
  t.innerHTML = `<div class="big">${icon}</div><div><h3>${ctx.esc(title)}</h3><p>${ctx.esc(sub ?? "")}</p></div>`;
  box.appendChild(t);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 320); }, ms);
}

function markBuildings(now = false) {
  ctx.buildingsDirty = true;
  if (now) ctx.lastBuildingRebuild = 0;
}

function drainEvents() {
  const cleared = [];
  for (const ev of ctx.st.events.splice(0)) {
    if (ev.type === "coin") {
      ctx.floatAt(ev.station, "coin", `+${ctx.kr(ev.amount)}`);
      play("coin", 140);
      if (Math.random() < 0.08) ctx.floatAt(ev.station, "bubble", ctx.SAY_HAPPY[Math.floor(Math.random() * ctx.SAY_HAPPY.length)]);
    } else if (ev.type === "transfer") {
      ctx.floatAt(ev.station, "coin change", `🔁 ${ev.n} changing`);
    } else if (ev.type === "arrive") {
      const v = ctx.st.vehicles.find((q) => q.id === ev.vehicle);
      const kind = v ? (MODEL[v.type] ?? MODEL.tram).kind : "tram";
      const s = G.stationById(ctx.st, ev.station);
      const f = ctx.R.following;
      if (f && v && f.id === v.id) {
        // riding along: the bell, and in the cab a chime and the next stop
        play({ tram: "bell", metro: "chime", train: "train", bus: "horn", ferry: "ship" }[kind] ?? "ding", 600);
        if (f.cab && ctx.settings.announce) { const next = ctx.nextStopOf(v, G.lineById(ctx.st, v.line)); if (next && next.id !== G.headOf(ctx.st, ev.station)?.id) setTimeout(() => announce(`Nästa: ${next.name}`), 1200); }
      } else if (s && (ev.on || ev.off)) {
        // only stops near the view are heard, and less when zoomed far out
        const d = ctx.R.viewDistance(s.x, s.y);
        if (d.tiles < 12 && d.cam < 40) play({ tram: "bell", metro: "chime", train: "train", bus: "horn", ferry: "ship" }[kind] ?? "ding", 900);
      }
    } else if (ev.type === "grumpy") {
      ctx.floatAt(ev.station, "bubble angry", ctx.SAY_ANGRY[Math.floor(Math.random() * ctx.SAY_ANGRY.length)]);
      play("grumpy", 1500);
      if (Math.random() < 0.15) ctx.news(`${G.headOf(ctx.st, ev.station)?.name ?? "A station"} passengers getting grumpy. "Where are the trams?"`);
    } else if (ev.type === "decline") {
      markBuildings(); // storeys coming down where the service went
    } else if (ev.type === "grow") {
      markBuildings();
      // up it goes: scaffolding, a crane, workers (or just a pop when the city's very busy)
      if (!ctx.R.construct(ev.i, ev.level)) ctx.pendingPops.push(ev.i);
      const at = [ev.i % W, Math.floor(ev.i / W)], d = ctx.R.viewDistance(at[0], at[1]);
      if ((ev.homes || ev.jobs) && d.tiles < 10 && d.cam < 30) ctx.floatAt(null, ev.use ? "coin jobs" : "coin homes", ev.use ? `+${ev.jobs} jobs` : `+${ev.homes} homes`, at);
    } else if (ev.type === "demolish") {
      cleared.push(ev);
    } else if (ev.type === "news") {
      ctx.news(ev.text);
    } else if (ev.type === "hour") {
      const wk = G.timeOf(ctx.st).weekend;
      if (!wk && ev.hour === 7) ctx.news("Morning rush starting: commuters pour out of the homes and the suburbs.");
      if (!wk && ev.hour === 16) ctx.news("Evening rush: everyone heads home at once. Again.");
      if (ev.hour === 0) ctx.news(`${G.WEEKDAYS[G.timeOf(ctx.st).weekday]} begins. ${wk ? `Weekend! ${ctx.parkName()} is expecting crowds.` : "Another day, another million fikas."}`);
      if (ev.hour === 21) ctx.news("Street lamps on, windows glowing. Late trams carry the night owls home.");
    } else if (ev.type === "goal") {
      play("goal");
      toast("🏆", ev.title, ev.unlock === "train" ? `+${ctx.kr(ev.reward)} · metros and trains unlocked 🚆` : ev.reward ? `+${ctx.kr(ev.reward)}` : "");
      ctx.news(`Goal reached: ${ev.title}! The city council applauds, politely.`);
      ctx.chron("🏆", `Goal reached: ${ev.title}.`);
      ctx.renderPanel();
    } else if (ev.type === "district-open") {
      ctx.R.openDistrict(ev.d, ev.via);
      play("goal");
      toast("🏙️", `${ev.name} joins your city!`, `Your stations now cover ${Math.round(G.OPEN_AT * 100)}% of ${DISTRICTS[ev.via]?.name}. The clouds lift.`);
      ctx.news(`The city grows: ${ev.name} is now on the map. Its people want trams too.`);
      ctx.chron("🏙️", `${ev.name} joins the city.`);
      ctx.buildMinimapBase();
      ctx.syncLabels(true);
      ctx.renderPanel();
    } else if (ev.type === "month") {
      const se = G.SEASONS[ev.season];
      const lines = { 11: "December: snow on the rooftops, glögg in every café.", 0: "January: dark, cold and quiet, and the water freezes over. Trams are the warmest place in town; ferries go at icebreaking pace.", 2: "March: the ice on the water starts to creak.", 4: "May: the city wakes up, everyone outdoors.", 5: "June: midsummer is coming, the nights are white.", 6: `July: half of ${G.CITY.name} is in the archipelago.`, 8: "September: back to work, back to the trams.", 9: "October: autumn leaves on every track." };
      ctx.news(lines[ev.month] ?? `${G.MONTHS[ev.month]} in ${G.CITY.name}. ${se.emoji}`);
      // what the month puts up in town, so you go and look
      const deco = {
        3: "Påskris by the shop doors: birch twigs and coloured feathers. Happy Easter!",
        5: "Maypoles are up in the parks. Zoom in by day for the dancing.",
        9: "Paper lanterns along the parks, and marschaller burning by the shop doors at dusk.",
        11: "Advent stars in the windows, lights across the shopping streets, and Lucia walks the squares mornings and evenings.",
      }[ev.month];
      if (deco) ctx.news(deco);
    } else if (ev.type === "mega-start" || ev.type === "mega-open") {
      ctx.R.rebuildBuildings(); // the old houses come down for the site
      ctx.R.rebuildLandmarks(); // the hoardings and the crane, or the new landmark
      if (ev.type === "mega-open" && ev.site != null) { play("goal"); ctx.R.flyTo(ev.site % W, Math.floor(ev.site / W), 10); }
    } else if (ev.type === "repaired") {
      ctx.R.repairDone(ev.vehicle);
    } else if (ev.type === "works") {
      const w = ev.works;
      ctx.news(`Roadworks ${w.where}! The street is dug up until tomorrow morning${ev.lines.length ? `: ${ev.lines.length > 1 ? `lines ${ev.lines.join(" and ")} crawl` : `line ${ev.lines[0]} crawls`} past the cones` : ", and the cars go round"}.`);
      if (ev.lines.length) toast("🚧", `Roadworks ${w.where}`, `${ev.lines.length > 1 ? `Lines ${ev.lines.join(" and ")} crawl` : `Line ${ev.lines[0]} crawls`} past the cones until tomorrow. Pay the crew to hurry in the problems list (P).`);
    } else if (ev.type === "breakdown") {
      ctx.R.sendRepair(ev.vehicle); // here comes the repair truck
      const l = G.lineById(ctx.st, ev.line);
      play("grumpy", 2000);
      ctx.news(`Breakdown on line ${l?.number ?? "?"}! A worn-out vehicle blocks the track. Passengers sigh in unison.`);
      const v = ctx.st.vehicles.find((q) => q.id === ev.vehicle);
      const p = v && G.vehiclePosition(ctx.st, v);
      if (p) ctx.floatAt(G.stationAt(ctx.st, Math.round(p.x), Math.round(p.y))?.id ?? null, "bubble angry", "💥");
    } else if (ev.type === "service") {
      if (ev.missed) ctx.news(`${ev.missed} worn vehicle${ev.missed === 1 ? "" : "s"} couldn't be serviced tonight: no depot in reach, or the depots are full.`);
      else if (Math.random() < 0.4) ctx.news(`The night crew serviced ${ev.n} vehicle${ev.n === 1 ? "" : "s"} for ${ctx.kr(ev.cost)}. Fresh oil, shiny bells.`);
    } else if (ev.type === "traffic-ctl") {
      ctx.R.rebuildTrafficControls();
      if (!ctx.st.backdrop && !ctx.st.tips?.lights) { ctx.st.tips = { ...(ctx.st.tips ?? {}), lights: true }; ctx.news("The city has put up traffic lights at its busiest junctions. Cars take turns there: give your trams and buses priority with the Traffic tools in the Roads menu."); }
    } else if (ev.type === "era") {
      const e = ev.era;
      play("goal");
      ctx.setEraLook();
      ctx.R.rebuildTrack(); // new street surfaces for the new era
      ctx.R.rebuildStations(); // stop shelters in the new style
      ctx.R.rebuildBuildings(); // and the city's new looks (modernist blocks, the Million Programme, eco quarters)
      ctx.showCard(`<h2 class="withIcon">${pic("🗓️", 24)} ${e.year}: ${ctx.esc(e.title)}</h2><p>${ctx.esc(e.text)}</p><p class="muted">New in the shop: ${Object.entries(KIND_LABEL).map(([k, label]) => { const list = MODELS.filter((q) => G.YEAR_OF[q.id] === e.year && q.kind === k).sort((a, b) => (isLocal(a, G.CITY.name) ? 0 : 1) - (isLocal(b, G.CITY.name) ? 0 : 1)); return list.length ? `${label}: ${list.map((q) => `<b>${ctx.esc(q.short ?? q.name)}</b>`).join(", ")}` : ""; }).filter(Boolean).join(" · ")}. More arrive year by year as your city grows, and it grows busier too.</p>`, [
        ...(e.n === 2 ? [{ label: "Show me the tunnels", cls: "dark", do: () => ctx.showUnderground() }] : []),
        { label: "Onwards!", cls: e.n === 2 ? "ghost" : "dark", do: () => {} },
      ], () => {});
      ctx.news(`${e.year}: ${e.title}. ${e.text}`);
      ctx.chron("🗓️", `${e.year}: ${e.title}. ${e.text}`);
      ctx.renderPanel();
    } else if (ev.type === "arrivals") {
      const names = ev.ids.map((id) => MODEL[id]).filter(Boolean).map((m) => `${m.short ?? m.name} (${m.cap})`);
      play("ding");
      toast("🚋", `${ev.year}: new in the shop`, names.join(", "));
      ctx.news(`${ev.year}: new in the shop: ${names.join(", ")}.`);
      ctx.chron("🚋", `${ev.year}: new in the shop: ${names.join(", ")}.`);
      ctx.renderPanel();
    } else if (ev.type === "resident") {
      ctx.news(ev.text);
      ctx.chron("🙂", ev.text);
      toast("🙂", "A new rider", ev.text);
      ctx.renderPanel();
    } else if (ev.type === "history") {
      ctx.historyCard(ev.id, ev.moment);
    } else if (ev.type === "request-new") {
      const q = ev.request;
      if (q.kind === "place") ctx.R.addPlace();
      play("ding");
      toast(q.emoji, `Council request: ${q.title}`, `+${ctx.kr(q.reward)} if done by ${ctx.whenOf(q.deadline)}`);
      ctx.news(`The council asks: ${q.title}. ${q.text}`);
      ctx.renderPanel();
    } else if (ev.type === "request-done") {
      const q = ev.request;
      play("coin");
      toast("✅", `Done: ${q.title}`, `+${ctx.kr(q.reward)} · the council trusts you more`);
      ctx.news(`Promise kept: ${q.title}. The council is pleased.`);
      ctx.chron("✅", `Promise kept: ${q.title}.`);
      ctx.renderPanel();
    } else if (ev.type === "request-failed") {
      const q = ev.request;
      play("grumpy");
      toast("😕", `Missed: ${q.title}`, "The council trusts you less, so your weekly grant shrinks");
      ctx.news(`Deadline missed: ${q.title}. Letters to the editor pour in.`);
      ctx.chron("😕", `Promise broken: ${q.title}.`);
      ctx.renderPanel();
    } else if (ev.type === "event-announced") {
      const e = ev.event;
      play("ding");
      const wx = G.weatherOf(e);
      toast(e.emoji, e.title, wx === "rain" ? `${ctx.whenOf(e.start)} · fewer cyclists, more riders` : e.slow ? `${ctx.whenOf(e.start)} · trams will run slower` : `${ctx.whenOf(e.start)} · bring ${e.target} fans → +${ctx.kr(e.reward)}`);
      ctx.news(wx === "rain" ? `Forecast: rain ${ctx.whenOf(e.start)}. Bring an umbrella, and maybe leave the bike at home.` : e.slow ? `Weather warning: ${e.title.toLowerCase()} expected ${ctx.whenOf(e.start)}. Leave the car at home.` : `Morning paper: ${e.title}, ${ctx.whenOf(e.start)}. The city wants good tram service there.`);
      if (ctx.tab === "city") ctx.renderPanel();
    } else if (ev.type === "event-start") {
      const e = ev.event;
      play("goal");
      const wx = G.weatherOf(e);
      toast(e.emoji, wx === "rain" ? "It's raining" : `${e.title} has begun`, wx === "rain" ? "Bikes stay home and the trams fill up. Whoever doesn't fit under the roof gets wet." : e.slow ? "Snow on the tracks: everything runs slower" : `Crowds are heading to ${DISTRICTS[e.district]?.name}`);
      ctx.news(wx === "rain" ? "Rain over the city. Umbrellas up at every stop; the cycle lanes are empty." : e.slow ? "Snowstorm! Trams crawl, buses give up, everybody takes the tram." : `${e.title} is on! Fans pour onto the platforms.`);
      ctx.renderPanel();
    } else if (ev.type === "event-end") {
      const e = ev.event;
      if (G.weatherOf(e) === "rain") { ctx.news("The rain has stopped. Puddles, wet cobbles, and the bikes come back out."); }
      else if (e.slow) { ctx.news("The snowstorm has passed. The city digs itself out."); }
      else if (e.success) { ctx.chron(e.emoji, `${e.title}: a success, ${e.served} fans came by tram.`); play("coin"); toast("🎉", `${e.title}: a success`, `${e.served} fans by tram · +${ctx.kr(e.reward)} bonus`); ctx.news(`${e.title} was a hit, and the trams got everyone there. The council pays a bonus.`); }
      else { play("grumpy"); toast("😕", `${e.title}: crowds stranded`, `Only ${e.served} of ${e.target} fans got there by tram`); ctx.news(`${e.title}: fans complain about the trams. "We walked the whole way!"`); }
      ctx.renderPanel();
    } else if (ev.type === "week" && ctx.st.mode === "week") {
      ctx.finishWeek(ev.report);
    } else if (ev.type === "week") {
      const r = ev.report;
      for (const v of r.verdict) if (v.kind === "closed" || v.kind === "sold") { ctx.R.rebuildStations(); ctx.syncLabels(true); }
      ctx.news(`Week ${r.week}: ${r.riders.toLocaleString("sv-SE")} riders, grade ${r.grade}. ${r.grant ? `The council pays ${ctx.kr(r.grant)}.` : "No grant from the council this week."}`);
      ctx.chron({ A: "🌟", B: "👍", C: "📋", D: "😬", E: "🌧️" }[r.grade] ?? "📋", `Week ${r.week}: grade ${r.grade}, ${r.riders.toLocaleString("sv-SE")} riders.${r.verdict.some((v) => v.kind === "closed") ? " The council closed a line." : ""}`);
      setTimeout(() => ctx.weekCard(r), 300);
    } else if (ev.type === "interest") {
      if (Math.random() < 0.5) ctx.news(`The bank takes ${ctx.kr(ev.amount)} in interest. Debt is expensive, even in a toy city.`);
    } else if (ev.type === "win") {
      setTimeout(ctx.winCard, 1500);
    }
  }
  // whatever was knocked down this frame: a bulldozer comes along the line, and the city counts the cost
  if (cleared.length) {
    ctx.R.bulldoze(cleared.map((e) => e.i));
    const homes = cleared.reduce((a, e) => a + (e.homes ?? 0), 0), jobs = cleared.reduce((a, e) => a + (e.jobs ?? 0), 0);
    const mid = cleared[Math.floor(cleared.length / 2)].i;
    const bits = [homes ? `−${homes} homes` : "", jobs ? `−${jobs} jobs` : ""].filter(Boolean).join(" · ");
    if (bits) ctx.floatAt(null, "coin lost", bits, [mid % W, Math.floor(mid / W)]);
    markBuildings();
  }
}

  return {
    finaleCard,
    cityPortrait,
    longGoalsHtml,
    toast,
    markBuildings,
    drainEvents,
  };
}
