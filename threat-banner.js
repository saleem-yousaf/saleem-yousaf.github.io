/* threat-banner.js
 *
 * The BreachForge Threat Calendar as a Dynamic Island. Dropped onto another site
 * with one <div id="bf-threat-banner"> and this <script>.
 *
 * COLLAPSED is always visible and clearly named: a compact pill reading
 * "Threat Calendar" with a live count, so a first-time visitor knows what it is
 * and that it is interactive.
 *
 * EXPANDED pops the pill out into a stats panel: the headline numbers, a few
 * recent entries, a button to collapse back to the pill, and a button to the
 * full calendar on BreachForge.
 *
 * ALWAYS VISIBLE, even when the feed fails. An earlier version called
 * host.remove() on any fetch error, so a single blocked or slow request made the
 * whole bar disappear ("missing all together"). The brief is a bar that is always
 * there, so now the pill renders first and the live numbers fill in afterwards;
 * if the feed never answers, the pill stays, just without counts, and still links
 * to the full calendar. Only a missing host div or an already-built root stops it.
 *
 * WHY A SHADOW ROOT. It runs inside sites with different design systems, so the
 * shadow root stops its CSS and theirs from touching each other.
 *
 * Per-site settings on the host div:
 *   data-accent  brand accent, chrome only. Confirmed stays orange, claimed
 *                outlined, on every site, so the editorial signal never changes.
 *   data-home    BreachForge origin, defaults to https://breachforge.co.uk.
 */
(function () {
  "use strict";
  var host = document.getElementById("bf-threat-banner");
  if (!host || host.shadowRoot) return;
  var ACCENT = host.getAttribute("data-accent") || "#2dd4bf";
  var BASE = (host.getAttribute("data-home") || "https://breachforge.co.uk").replace(/\/$/, "");

  var CONFIRMED = "#ff6a38";
  var MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  var DAY_MS = 86400000;

  function iso(s){ s = String(s||""); var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[0] : null; }
  function esc(s){ return String(s==null?"":s).replace(/[&<>"]/g,function(m){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m];}); }

  var CSS =
  ":host{all:initial}"+
  "*{box-sizing:border-box;margin:0;padding:0;font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}"+
  ".host{display:flex;justify-content:center}"+
  // collapsed island
  ".island{display:inline-flex;align-items:center;gap:11px;cursor:pointer;background:linear-gradient(180deg,#151c28,#0e1420);"+
    "border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:9px 10px 9px 15px;color:#e9eef6;"+
    "box-shadow:0 6px 22px rgba(0,0,0,.45);transition:transform .18s,box-shadow .18s,border-color .18s}"+
  ".island:hover{transform:translateY(-1px);box-shadow:0 10px 28px rgba(0,0,0,.55);border-color:"+ACCENT+"}"+
  ".island:focus-visible{outline:2px solid "+ACCENT+";outline-offset:2px}"+
  ".dot{width:8px;height:8px;border-radius:50%;background:"+CONFIRMED+";flex:none;box-shadow:0 0 0 0 rgba(255,106,56,.5);animation:pulse 2.2s infinite}"+
  "@keyframes pulse{0%{box-shadow:0 0 0 0 rgba(255,106,56,.5)}70%{box-shadow:0 0 0 8px rgba(255,106,56,0)}100%{box-shadow:0 0 0 0 rgba(255,106,56,0)}}"+
  "@media(prefers-reduced-motion:reduce){.dot{animation:none}}"+
  ".itext{display:flex;flex-direction:column;gap:1px;align-items:flex-start}"+".iline{display:flex;align-items:center;gap:9px}"+".iname{font-weight:700;font-size:13.5px;color:#fff;white-space:nowrap;letter-spacing:.01em}"+".isub{font-size:10px;color:#8c99ab;white-space:nowrap;letter-spacing:.01em}"+
  ".idiv{width:1px;height:16px;background:rgba(255,255,255,.16)}"+
  ".idiv.hide,.istat.hide{display:none}"+
  ".istat{font-family:ui-monospace,monospace;font-size:12px;color:#aeb9c9;white-space:nowrap}"+
  ".istat b{color:"+CONFIRMED+";font-weight:700}"+
  ".iopen{display:inline-flex;align-items:center;gap:5px;font-family:ui-monospace,monospace;font-size:9.5px;font-weight:700;letter-spacing:.06em;"+
    "text-transform:uppercase;color:"+ACCENT+";border:1px solid "+ACCENT+";border-radius:999px;padding:5px 9px;white-space:nowrap}"+
  ".iopen svg{width:9px;height:9px}"+
  // expanded panel
  ".panel{display:none;background:linear-gradient(180deg,#10151e,#161d28);border:1px solid rgba(255,255,255,.16);"+
    "border-radius:16px;box-shadow:0 14px 40px rgba(0,0,0,.5);padding:15px 17px;text-align:left;color:#cfd8e4;"+
    "animation:pop .2s ease both}"+
  "@keyframes pop{from{opacity:0;transform:scale(.98) translateY(-4px)}to{opacity:1;transform:none}}"+
  "@media(prefers-reduced-motion:reduce){.panel{animation:none}}"+
  ".b.open .island{display:none}"+
  ".b.open .panel{display:block}"+
  ".phead{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:13px}"+
  ".ptitle{display:inline-flex;align-items:center;gap:9px;font-weight:700;font-size:14px;color:#fff}"+
  ".close{display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-family:ui-monospace,monospace;font-size:10px;font-weight:700;"+
    "letter-spacing:.06em;text-transform:uppercase;color:"+ACCENT+";background:none;border:1px solid "+ACCENT+";border-radius:999px;padding:6px 11px}"+
  ".close svg{width:10px;height:10px;transform:rotate(180deg)}"+
  ".tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin-bottom:13px}"+
  ".tile{background:#0b0f1a;border:1px solid rgba(255,255,255,.07);border-radius:10px;padding:11px 13px}"+
  ".tile .n{font-weight:800;font-size:22px;color:#f3f6fb;line-height:1;font-variant-numeric:tabular-nums}"+
  ".tile.hot .n{color:"+CONFIRMED+"}"+
  ".tile .l{font-size:10.5px;color:#8c99ab;margin-top:5px;line-height:1.3}"+
  ".strip{display:flex;gap:2px;align-items:flex-end;height:22px;margin-bottom:13px}"+
  ".strip.hide,.feed.hide,.note.hide{display:none}"+
  ".bar{flex:1 1 0;min-width:2px;border-radius:2px 2px 0 0;height:16%;background:#1b2330}"+
  ".bar.s{background:rgba(255,176,103,.14);border:1px solid rgba(255,176,103,.5)}"+
  ".bar.c{background:"+CONFIRMED+"}"+
  ".feed{display:grid;gap:6px;margin-bottom:13px}"+
  ".it{display:grid;grid-template-columns:58px 1fr auto;gap:10px;align-items:center;background:#0b0f1a;border:1px solid rgba(255,255,255,.06);"+
    "border-left:3px solid "+CONFIRMED+";border-radius:8px;padding:8px 11px;text-decoration:none}"+
  ".it.s{border-left-color:rgba(255,176,103,.5)}"+
  ".it .dt{font-family:ui-monospace,monospace;font-size:10px;color:#5a6676}"+
  ".it .tx{font-size:12.5px;color:#dbe2ec;line-height:1.3;display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden}"+
  ".it .tg{font-family:ui-monospace,monospace;font-size:8.5px;letter-spacing:.05em;text-transform:uppercase;padding:3px 7px;border-radius:999px;white-space:nowrap}"+
  ".it .tg.c{background:"+CONFIRMED+";color:#140a05}"+
  ".it .tg.s{background:rgba(255,176,103,.12);color:#ffb067;border:1px solid rgba(255,176,103,.5)}"+
  ".note{font-size:12px;color:#8c99ab;margin-bottom:13px}"+
  ".cta{display:block;text-align:center;font-weight:700;font-size:13px;color:#140a05;background:"+CONFIRMED+";"+
    "padding:11px 16px;border-radius:10px;text-decoration:none}"+
  "@media(max-width:520px){.it{grid-template-columns:1fr auto}.it .dt{grid-column:1/-1}}";

  var CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M6 9l6 6 6-6"/></svg>';

  // Render the island + panel shell straight away, so the bar is on the page
  // before (and regardless of) the feed. populate() fills the live numbers in.
  var root = host.attachShadow({mode:"open"});
  var st = document.createElement("style"); st.textContent = CSS; root.appendChild(st);
  var b = document.createElement("div"); b.className = "b host";
  b.innerHTML =
    '<button class="island" aria-expanded="false" aria-label="Open the Threat Calendar">'+
      '<span class="dot"></span>'+
      '<span class="itext">'+
        '<span class="iline"><span class="iname">Threat Calendar</span><span class="idiv hide"></span><span class="istat hide"></span></span>'+
        '<span class="isub">Live global breach tracker</span>'+
      '</span>'+
      '<span class="iopen">Open'+CHEV+'</span>'+
    '</button>'+
    '<div class="panel" role="region" aria-label="Threat Calendar summary">'+
      '<div class="phead">'+
        '<span class="ptitle"><span class="dot"></span>Global Threat Calendar</span>'+
        '<button class="close">Collapse'+CHEV+'</button>'+
      '</div>'+
      '<div class="tiles">'+
        '<div class="tile hot"><div class="n" data-n="confirmed">&bull;</div><div class="l">confirmed incidents</div></div>'+
        '<div class="tile"><div class="n" data-n="cases">&bull;</div><div class="l">full case files</div></div>'+
        '<div class="tile"><div class="n" data-n="signal">&bull;</div><div class="l">Signal rulings</div></div>'+
      '</div>'+
      '<div class="strip hide" aria-hidden="true"></div>'+
      '<div class="feed hide"></div>'+
      '<div class="note hide">Live figures are updating. Open the calendar for the full picture.</div>'+
      '<a class="cta" href="'+BASE+'/threat-calendar/">Open the full Threat Calendar</a>'+
    '</div>';
  root.appendChild(b);

  var island = b.querySelector(".island"), closeBtn = b.querySelector(".close");
  island.addEventListener("click", function(){ b.classList.add("open"); island.setAttribute("aria-expanded","true"); });
  closeBtn.addEventListener("click", function(){ b.classList.remove("open"); island.setAttribute("aria-expanded","false"); island.focus(); });

  function degrade(){ b.querySelector(".note").classList.remove("hide"); } // feed failed, pill stays, panel shows a short note

  function populate(cases, signal){
    var events = [];
    cases.forEach(function(c){ var d=iso(c.published); if(d) events.push({date:d,confirmed:true,title:(c.name||c.org||c.slug),href:BASE+"/breaches/#case/"+encodeURIComponent(c.slug)}); });
    signal.forEach(function(s){ var d=iso(s.sortDate)||iso(s.date); if(d) events.push({date:d,confirmed:(s.verdict==="confirmed"),title:(s.headline||s.id),href:BASE+"/intel/signal/"}); });
    if(!events.length){ degrade(); return; }
    events.sort(function(a,b){return a.date<b.date?1:-1;}); // newest first

    var confirmed = events.filter(function(e){return e.confirmed;}).length;
    b.querySelector('[data-n="confirmed"]').textContent = confirmed;
    b.querySelector('[data-n="cases"]').textContent = cases.length;
    b.querySelector('[data-n="signal"]').textContent = signal.length;

    if(confirmed){ var stat=b.querySelector(".istat"); stat.innerHTML='<b>'+confirmed+'</b> confirmed'; stat.classList.remove("hide"); b.querySelector(".idiv").classList.remove("hide"); }

    // Six-week strip anchored to the newest entry, since the feed is sparse.
    var endT = Date.parse(events[0].date+"T00:00:00Z"), WIN = 42, byDay = {};
    events.forEach(function(e){ var idx=Math.round((endT-Date.parse(e.date+"T00:00:00Z"))/DAY_MS); if(idx>=0&&idx<WIN){var k=WIN-1-idx;(byDay[k]=byDay[k]||[]).push(e);} });
    var strip = "";
    for(var i=0;i<WIN;i++){ var day=byDay[i]; var sev=!day?"":day.some(function(e){return e.confirmed;})?"c":"s"; var h=day?Math.min(100,30+day.length*16):16; strip+='<span class="bar '+(sev||"")+'" style="height:'+h+'%"></span>'; }
    var stripEl=b.querySelector(".strip"); stripEl.innerHTML=strip; stripEl.classList.remove("hide");

    var recent = events.slice(0,3).map(function(e){
      var dd=new Date(Date.parse(e.date+"T00:00:00Z"));
      var tag=e.confirmed?'<span class="tg c">Confirmed</span>':'<span class="tg s">Claimed</span>';
      return '<a class="it'+(e.confirmed?'':' s')+'" href="'+esc(e.href)+'"><span class="dt">'+dd.getUTCDate()+' '+MON[dd.getUTCMonth()]+'</span><span class="tx">'+esc(e.title)+'</span>'+tag+'</a>';
    }).join("");
    var feedEl=b.querySelector(".feed"); feedEl.innerHTML=recent; feedEl.classList.remove("hide");
  }

  fetch(BASE + "/api/calendar", { mode: "cors" })
    .then(function(r){ if(!r.ok) throw new Error("calendar "+r.status); return r.json(); })
    .then(function(d){ populate((d&&d.cases)||[], (d&&d.signal)||[]); })
    .catch(function(e){ if(window.console) console.warn("[bf-threat-banner] feed unavailable, pill kept:", e.message); degrade(); });
})();
