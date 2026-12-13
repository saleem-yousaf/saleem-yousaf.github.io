/* threat-banner.js
 *
 * The BreachForge Threat Calendar teaser. One hosted file, dropped onto another
 * site with a single <div id="bf-threat-banner"> and this <script>. It renders a
 * thin strip of the last few weeks, split by confirmed versus claimed, and opens
 * an inline drawer on click with a link through to the full calendar on BreachForge.
 *
 * WHY A SHADOW ROOT. The banner runs inside Cyber Spartans and Saleem Yousaf,
 * which have different design systems. The shadow root keeps the banner's CSS
 * from touching the host page and the host's CSS from touching the banner, so
 * one site's styles can never break the other's or this.
 *
 * WHY IT HIDES ON FAILURE. This sits on a marketing homepage. A broken strip or
 * an error box on someone's hero is worse than nothing, so a failed fetch removes
 * the banner quietly and logs to the console, rather than failing loud the way a
 * first-party tool would.
 *
 * Per-site settings read from the host div:
 *   data-accent  the site's accent colour, used for chrome only. Confirmed stays
 *                orange and claimed stays outlined on every site, so the editorial
 *                signal reads the same everywhere the brand colour does not.
 *   data-home    the BreachForge origin, defaults to https://breachforge.co.uk.
 */
(function () {
  "use strict";
  var host = document.getElementById("bf-threat-banner");
  if (!host || host.shadowRoot) return;
  var ACCENT = host.getAttribute("data-accent") || "#2dd4bf";
  var BASE = (host.getAttribute("data-home") || "https://breachforge.co.uk").replace(/\/$/, "");

  var CONFIRMED = "#ff6a38"; // constant semantic colour, not the brand accent
  var MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  var DOW_MS = 86400000;

  function iso(s){ s = String(s||""); var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[0] : null; }
  function esc(s){ return String(s==null?"":s).replace(/[&<>"]/g,function(m){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m];}); }

  var CSS =
  ":host{all:initial}"+
  "*{box-sizing:border-box;margin:0;padding:0;font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}"+
  ".b{background:linear-gradient(180deg,#10151e,#161d28);border:1px solid rgba(255,255,255,.16);border-radius:12px;overflow:hidden;color:#cfd8e4;box-shadow:0 2px 16px rgba(0,0,0,.35)}"+
  ".top{display:grid;grid-template-columns:auto 1fr auto;gap:14px;align-items:center;width:100%;padding:12px 15px;background:none;border:0;text-align:left;color:inherit;cursor:pointer}"+
  ".top:hover{background:rgba(255,255,255,.04)}"+
  ".top:focus-visible{outline:2px solid "+ACCENT+";outline-offset:-2px}"+
  ".mk{display:flex;flex-direction:column;gap:2px;min-width:0}"+
  ".mk .k{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:"+ACCENT+"}"+
  ".mk .m{font-weight:700;font-size:14px;color:#f3f6fb;white-space:nowrap}"+
  ".strip{display:flex;gap:2px;align-items:flex-end;height:30px;min-width:0;overflow:hidden}"+
  ".bar{flex:1 1 0;min-width:3px;border-radius:2px 2px 0 0;height:14%}"+
  ".bar.n{background:#2b3645}"+
  ".bar.s{background:rgba(255,176,103,.12);border:1px solid rgba(255,176,103,.5)}"+
  ".bar.c{background:"+CONFIRMED+"}"+
  ".rt{display:flex;align-items:center;gap:12px;white-space:nowrap}"+
  ".st{text-align:right;line-height:1.15}"+
  ".st .big{font-weight:800;font-size:17px;color:"+CONFIRMED+"}"+
  ".st .sm{font-size:11px;color:#8c99ab;margin-left:5px}"+
  ".tog{display:inline-flex;align-items:center;gap:6px;font-family:ui-monospace,monospace;font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:"+ACCENT+";border:1px solid "+ACCENT+";border-radius:999px;padding:6px 11px;flex:none;white-space:nowrap}"+
  ".tog svg{width:10px;height:10px;transition:transform .25s}"+
  ".b.open .tog svg{transform:rotate(180deg)}"+
  ".dw{max-height:0;overflow:hidden;transition:max-height .3s ease}"+
  ".b.open .dw{max-height:440px}"+
  ".di{padding:2px 15px 15px;border-top:1px solid rgba(255,255,255,.06)}"+
  ".dh{display:flex;flex-wrap:wrap;gap:6px 12px;justify-content:space-between;align-items:baseline;margin:11px 0 9px}"+
  ".dh .t{font-weight:700;font-size:13px;color:#f3f6fb}"+
  ".dh .lg{display:flex;gap:11px;font-size:10.5px;color:#8c99ab}"+
  ".dh .lg i{width:9px;height:9px;border-radius:3px;display:inline-block;vertical-align:-1px;margin-right:4px}"+
  ".ic{background:"+CONFIRMED+"}.is{background:rgba(255,176,103,.12);border:1px solid rgba(255,176,103,.5)}"+
  ".feed{display:grid;gap:6px}"+
  ".it{display:grid;grid-template-columns:62px 1fr auto;gap:10px;align-items:center;background:#0b0f1a;border:1px solid rgba(255,255,255,.06);border-left:3px solid "+CONFIRMED+";border-radius:8px;padding:8px 11px;text-decoration:none}"+
  ".it.s{border-left-color:rgba(255,176,103,.5)}"+
  ".it .dt{font-family:ui-monospace,monospace;font-size:10.5px;color:#5a6676}"+
  ".it .tx{font-size:12.5px;color:#dbe2ec;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}"+
  ".it .tg{font-family:ui-monospace,monospace;font-size:8.5px;letter-spacing:.05em;text-transform:uppercase;padding:3px 7px;border-radius:999px;white-space:nowrap}"+
  ".it .tg.c{background:"+CONFIRMED+";color:#140a05}"+
  ".it .tg.s{background:rgba(255,176,103,.12);color:#ffb067;border:1px solid rgba(255,176,103,.5)}"+
  ".df{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-top:11px}"+
  ".df .mo{font-size:12px;color:#8c99ab}"+
  ".cta{font-weight:700;font-size:13px;color:#140a05;background:"+CONFIRMED+";padding:9px 16px;border-radius:9px;text-decoration:none;white-space:nowrap}"+
  "@media(max-width:560px){.st .sm{display:none}.it{grid-template-columns:1fr auto}.it .dt{grid-column:1/-1}}";

  function build(events){
    // Anchor the strip window to the newest entry, not to today, because the
    // article-backed feed is sparse and "today" can sit past the last item,
    // which would show an empty strip even when there is recent activity.
    var dated = events.filter(function(e){return e.date;});
    if(!dated.length){ host.remove(); return; }
    dated.sort(function(a,b){return a.date<b.date?1:-1;}); // newest first
    var end = dated[0].date;
    var endT = Date.parse(end+"T00:00:00Z");
    var WIN = 42; // six weeks of daily bars
    var byDay = {};
    dated.forEach(function(e){
      var t = Date.parse(e.date+"T00:00:00Z");
      var idx = Math.round((endT - t)/DOW_MS);
      if(idx>=0 && idx<WIN){ var k = WIN-1-idx; (byDay[k]=byDay[k]||[]).push(e); }
    });
    var confWin = 0, totalWin = 0;
    for(var k in byDay){ byDay[k].forEach(function(e){ totalWin++; if(e.confirmed) confWin++; }); }

    var root = host.attachShadow({mode:"open"});
    var st = document.createElement("style"); st.textContent = CSS; root.appendChild(st);

    var endD = new Date(endT);
    var period = "6 weeks to "+endD.getUTCDate()+" "+MON[endD.getUTCMonth()]+" "+endD.getUTCFullYear();

    var wrap = document.createElement("div"); wrap.className="b";
    var strip = "";
    for(var i=0;i<WIN;i++){
      var day = byDay[i];
      var sev = !day ? "" : day.some(function(e){return e.confirmed;}) ? "c" : day.some(function(e){return !e.confirmed;}) ? "s" : "n";
      var h = day ? Math.min(100, 26 + day.length*14) : 14;
      strip += '<span class="bar '+(sev||"n")+'" style="height:'+h+'%'+(day?'':';background:#1b2330')+'"></span>';
    }
    var recent = dated.slice(0,6).map(function(e){
      var dd = new Date(Date.parse(e.date+"T00:00:00Z"));
      var tag = e.confirmed ? '<span class="tg c">Confirmed</span>' : '<span class="tg s">Claimed</span>';
      return '<a class="it'+(e.confirmed?'':' s')+'" href="'+esc(e.href)+'"><span class="dt">'+dd.getUTCDate()+' '+MON[dd.getUTCMonth()]+'</span><span class="tx">'+esc(e.title)+'</span>'+tag+'</a>';
    }).join("");

    wrap.innerHTML =
      '<button class="top" aria-expanded="false">'+
        '<span class="mk"><span class="k">UK &amp; Europe Threat Calendar</span><span class="m">'+period+'</span></span>'+
        '<span class="strip" aria-hidden="true">'+strip+'</span>'+
        '<span class="rt"><span class="st"><span class="big">'+confWin+'</span><span class="sm">confirmed in six weeks</span></span><span class="tog"><span class="tlbl">View</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M6 9l6 6 6-6"/></svg></span></span>'+
      '</button>'+
      '<div class="dw"><div class="di">'+
        '<div class="dh"><span class="t">Most recent</span><span class="lg"><span><i class="ic"></i>Confirmed</span><span><i class="is"></i>Claimed</span></span></div>'+
        '<div class="feed">'+recent+'</div>'+
        '<div class="df"><span class="mo">The full month on the calendar.</span><a class="cta" href="'+BASE+'/threat-calendar/">Open the Threat Calendar</a></div>'+
      '</div></div>';
    root.appendChild(wrap);

    var top = wrap.querySelector(".top");
    var tlbl = wrap.querySelector(".tlbl");
    top.addEventListener("click", function(){
      var open = wrap.classList.toggle("open");
      top.setAttribute("aria-expanded", open ? "true" : "false");
      if(tlbl) tlbl.textContent = open ? "Close" : "View";
    });
  }

  fetch(BASE + "/api/calendar", { mode: "cors" })
    .then(function(r){ if(!r.ok) throw new Error("calendar "+r.status); return r.json(); })
    .then(function(d){
      var cases = (d && d.cases) || [];
      var signal = (d && d.signal) || [];
      var events = [];
      cases.forEach(function(c){
        var dt = iso(c.published); if(!dt) return;
        events.push({ date:dt, confirmed:true, title:(c.name||c.org||c.slug), href:BASE+"/breaches/#case/"+encodeURIComponent(c.slug) });
      });
      signal.forEach(function(s){
        var dt = iso(s.sortDate)||iso(s.date); if(!dt) return;
        events.push({ date:dt, confirmed:(s.verdict==="confirmed"), title:(s.headline||s.id), href:BASE+"/intel/signal/" });
      });
      build(events);
    })
    .catch(function(e){
      if(window.console) console.warn("[bf-threat-banner] hidden, feed unavailable:", e.message);
      host.remove();
    });
})();
