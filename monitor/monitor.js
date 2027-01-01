(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var SITE = "https://mcloviinn777.github.io/printready/", BASE = "/printready/", REPO = "mcloviinn777/printready";
  var PAGES = [["🇫🇷", "Accueil", "/printready"], ["🇬🇧", "English", "/printready/en"], ["🇲🇦", "العربية", "/printready/ar"], ["💳", "Checkout", "/printready/checkout"], ["📘", "Guides", "/printready/guides/index.html"], ["🎲", "SaaS Dice", "/elhassan-ftouhi/saasdice"]];
  var CLICKS = [["⬇", "Télécharger", "click-download"], ["💬", "WhatsApp", "click-whatsapp"], ["⏱", "Test 48 h", "click-test"], ["🎨", "Plan Designer", "click-plan-designer"], ["🖨", "Plan Imprimerie", "click-plan-shop"], ["🏭", "Grande imprimerie", "click-plan-big"], ["📸", "Instagram", "click-instagram"], ["🎲", "SaaS Dice · rolls", "saasdice-roll"], ["➡", "SaaS Dice → Print Ready", "saasdice-out-print-ready"], ["📝", "SaaS Dice · submissions", "saasdice-submit"], ["⭐", "SaaS Dice · featured requests", "saasdice-featured"]];
  var LABEL = { today: "Visitors today", yesterday: "Visitors yesterday", "7": "Visitors · last 7 days", "30": "Visitors · last 30 days" };
  var code = "", range = "today", busy = false, connected = null;
  try {
    if (localStorage.getItem("prm_v") !== "4") { localStorage.setItem("prm_code", "printreadyma"); localStorage.setItem("prm_v", "4"); localStorage.removeItem("prm_cache"); }
    code = localStorage.getItem("prm_code") || "printreadyma";
  } catch (e) { code = "printreadyma"; }
  var q = new URLSearchParams(location.search).get("code");
  if (q) { code = q; try { localStorage.setItem("prm_code", q); } catch (e) {} }

  function toast(t) { var el = $("toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove("on"); }, 1800); }
  function day(n) { var d = new Date(); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); }
  var SP = { today: [0, 0], yesterday: [1, 1], "7": [6, 0], "30": [29, 0] }, PV = { today: [1, 1], yesterday: [2, 2], "7": [13, 7], "30": [59, 30] };
  function sp(r, prev) { var a = (prev ? PV : SP)[r]; return [day(a[0]), day(a[1] - 1)]; }
  function next(d) { var x = new Date(d + "T00:00:00Z"); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); }
  function num(s) { return parseInt(String(s || "0").replace(/[^0-9]/g, ""), 10) || 0; }
  function fmt(n) { return n === null || n === undefined ? "—" : Number(n).toLocaleString("fr-FR"); }

  // ---- data: GoatCounter public counter, with a small cache so the app opens instantly ----
  var cache = {}; try { cache = JSON.parse(localStorage.getItem("prm_cache") || "{}"); } catch (e) {}
  function saveCache() { try { localStorage.setItem("prm_cache", JSON.stringify(cache)); } catch (e) {} }
  function count(path, s) {
    var u = "https://" + code + ".goatcounter.com/counter/" + encodeURIComponent(path) + ".json?start=" + s[0] + "&end=" + s[1];
    return fetch(u + "&f=" + Math.floor(Date.now() / 12e4)).then(function (r) {
      if (r.status === 404) return 0;
      if (!r.ok) throw new Error(r.status);
      return r.json().then(function (j) { return num(j.count); });
    }).then(function (v) { cache[u] = v; return v; });
  }
  function cached(path, s) { return cache["https://" + code + ".goatcounter.com/counter/" + encodeURIComponent(path) + ".json?start=" + s[0] + "&end=" + s[1]]; }

  // ---- animated numbers ----
  function setNum(el, v) {
    if (v === null || v === undefined) { el.textContent = "—"; return; }
    var from = parseInt(el.getAttribute("data-v") || "0", 10), t0 = performance.now(), d = 700;
    el.setAttribute("data-v", v);
    (function step(t) { var k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(Math.round(from + (v - from) * e)); if (k < 1) requestAnimationFrame(step); })(t0);
  }

  function spark(vals) {
    var max = Math.max.apply(null, vals.concat([1])), n = vals.length, W = 300, H = 96;
    var pts = vals.map(function (v, i) { return [i * W / (n - 1), H - 12 - (v / max) * (H - 30)]; });
    var d = pts.map(function (p, i) {
      if (!i) return "M" + p[0] + "," + p[1];
      var a = pts[i - 1], cx = (a[0] + p[0]) / 2; return "C" + cx + "," + a[1] + " " + cx + "," + p[1] + " " + p[0] + "," + p[1];
    }).join(" ");
    var last = pts[n - 1];
    $("spark").innerHTML = '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6a00" stop-opacity=".55"/><stop offset="1" stop-color="#ff6a00" stop-opacity="0"/></linearGradient></defs>' +
      '<path d="' + d + " L" + W + "," + H + " L0," + H + ' Z" fill="url(#g)"/>' +
      '<path d="' + d + '" fill="none" stroke="#ffa04d" stroke-width="3" stroke-linecap="round" vector-effect="non-scaling-stroke"/>' +
      '<circle cx="' + last[0] + '" cy="' + last[1] + '" r="5" fill="#fff" stroke="#ff6a00" stroke-width="3" vector-effect="non-scaling-stroke"/>';
    var days = []; for (var i = 6; i >= 0; i--) days.push(i ? new Date(Date.now() - i * 864e5).toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "") : "auj.");
    $("days").innerHTML = days.map(function (x) { return "<span>" + x + "</span>"; }).join("");
  }

  function list(el, items, vals) {
    var max = Math.max.apply(null, vals.map(function (v) { return v || 0; }).concat([1]));
    el.innerHTML = items.map(function (x, i) {
      return '<div class="row"><span class="tag">' + x[0] + '</span><div class="n"><div>' + x[1] + '</div><div class="bar"><i data-w="' + Math.round((vals[i] || 0) / max * 100) + '"></i></div></div><b>' + fmt(vals[i]) + "</b></div>";
    }).join("");
    requestAnimationFrame(function () { [].forEach.call(el.querySelectorAll(".bar i"), function (b) { b.style.width = b.getAttribute("data-w") + "%"; }); });
  }

  function pct(a, b) { return b ? (Math.round(a / b * 1000) / 10) + " %" : ""; }

  function render(d) {
    $("hLbl").textContent = LABEL[range];
    setNum($("vTot"), d.total);
    var ch = $("vDelta");
    if (d.total != null && d.prev != null) {
      var df = d.total - d.prev; ch.className = "chip " + (df > 0 ? "" : df < 0 ? "down" : "flat");
      ch.textContent = (df > 0 ? "▲ +" : df < 0 ? "▼ " : "= ") + df + (range === "today" ? " vs yesterday" : " vs previous period");
    } else { ch.className = "chip flat"; ch.textContent = "no data yet"; }
    spark(d.week.map(function (v) { return v || 0; }));
    setNum($("cDl"), d.clicks[0]); setNum($("cWa"), d.clicks[1]);
    setNum($("cPlan"), d.clicks[0] === null ? null : (d.clicks[3] || 0) + (d.clicks[4] || 0) + (d.clicks[5] || 0));
    list($("pages"), PAGES, d.pages); list($("clicks"), CLICKS, d.clicks);
    $("f1").textContent = fmt(d.total); $("f2").textContent = fmt(d.clicks[0]); $("f3").textContent = fmt(d.clicks[1]);
    $("f2p").textContent = d.total ? pct(d.clicks[0] || 0, d.total) : ""; $("f3p").textContent = d.total ? pct(d.clicks[1] || 0, d.total) : "";
  }

  function snapshot() {
    var s = sp(range), p = sp(range, true), week = [];
    for (var i = 6; i >= 0; i--) week.push(cached("TOTAL", [day(i), day(i - 1)]));
    return { total: cached("TOTAL", s), prev: cached("TOTAL", p), week: week,
      pages: PAGES.map(function (x) { return cached(x[2], s); }), clicks: CLICKS.map(function (x) { return cached(x[2], s); }) };
  }

  function showWarn(kind) {
    var w = $("warn");
    if (!kind) { w.hidden = true; return; }
    w.hidden = false;
    if (kind === "nocode") {
      $("wT").textContent = "Connect your visitor stats";
      $("wP").innerHTML = "Create a free account on <b>goatcounter.com</b>, choose a code (e.g. <b>printready</b>), turn on <b>“Allow adding visitor counts”</b> in Settings, then enter the code here. GitHub downloads already work.";
    } else {
      $("wT").textContent = "Can't read stats for “" + code + "”";
      $("wP").innerHTML = "Either this GoatCounter code doesn't exist yet, or <b>“Allow adding visitor counts on your website”</b> is off in GoatCounter Settings. Check it, or change the code.";
    }
  }

  function load() {
    if (busy) return; busy = true; $("refresh").classList.add("spin");
    var s = sp(range), p = sp(range, true), days = []; for (var i = 6; i >= 0; i--) days.push(day(i));
    var gh = fetch("https://api.github.com/repos/" + REPO + "/releases?per_page=30").then(function (r) { return r.json(); }).then(function (l) {
      var t = 0; (l || []).forEach(function (x) { (x.assets || []).forEach(function (a) { t += a.download_count; }); }); setNum($("gDl"), t); try { localStorage.setItem("prm_gh", t); } catch (e) {}
    }).catch(function () {});
    var stat = Promise.all([["Site", ""], ["EN", "en/"], ["AR", "ar/"], ["Zip", "download/PrintReady_Illustrator.zip"]].map(function (c) {
      var t0 = performance.now();
      return fetch(SITE + c[1] + "?m=" + Date.now(), { method: "HEAD", cache: "no-store", mode: "no-cors" }).then(function () { return [c[0], Math.round(performance.now() - t0)]; }).catch(function () { return [c[0], null]; });
    })).then(function (v) {
      $("status").innerHTML = v.map(function (x) { return '<span><i class="' + (x[1] === null ? "bad" : "") + '"></i>' + x[0] + " <em>" + (x[1] === null ? "down" : x[1] + " ms") + "</em></span>"; }).join("");
    });
    var gc = !code ? Promise.resolve(showWarn("nocode")) :
      count("TOTAL", s).then(function (total) {
        connected = true; showWarn(null);
        return Promise.all([
          count("TOTAL", p).catch(function () { return null; }),
          Promise.all(days.map(function (d) { return count("TOTAL", [d, next(d)]).catch(function () { return 0; }); })),
          Promise.all(PAGES.map(function (x) { return count(x[2], s).catch(function () { return null; }); })),
          Promise.all(CLICKS.map(function (x) { return count(x[2], s).catch(function () { return null; }); }))
        ]).then(function (r) { saveCache(); render({ total: total, prev: r[0], week: r[1], pages: r[2], clicks: r[3] }); });
      }).catch(function () { connected = false; showWarn("bad"); render({ total: null, prev: null, week: [0, 0, 0, 0, 0, 0, 0], pages: PAGES.map(function () { return null; }), clicks: CLICKS.map(function () { return null; }) }); });
    Promise.all([gh, stat, gc]).then(function () {
      busy = false; $("refresh").classList.remove("spin");
      $("dot").className = "live" + (connected === false || !code ? " off" : "");
      $("when").textContent = "Updated " + new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    });
  }

  // ---- UI ----
  function movePill() { var b = $("seg").querySelector(".on"), pl = $("pill"); pl.style.left = b.offsetLeft + "px"; pl.style.width = b.offsetWidth + "px"; }
  $("seg").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    [].forEach.call(this.querySelectorAll("button"), function (x) { x.classList.toggle("on", x === b); });
    range = b.getAttribute("data-r"); movePill();
    if (code) render(snapshot()); load();
  });
  function openSheet() { $("code").value = code; $("sheet").classList.add("on"); setTimeout(function () { $("code").focus(); }, 300); }
  $("gear").onclick = openSheet; $("wFix").onclick = openSheet;
  $("sheet").onclick = function (e) { if (e.target === this) this.classList.remove("on"); };
  $("save").onclick = function () {
    var v = $("code").value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\.goatcounter\.com.*$/, "");
    if (v && !/^[a-z0-9-]{2,}$/.test(v)) { toast("Code not valid"); return; }
    code = v; try { localStorage.setItem("prm_code", v); } catch (e) {}
    $("sheet").classList.remove("on"); toast(v ? "Saved" : "Code removed"); load();
  };
  $("refresh").onclick = function () { load(); };
  $("links").innerHTML = [["🌐", "Website", SITE], ["📊", "GoatCounter", "https://" + (code || "www") + ".goatcounter.com"], ["📦", "Releases", "https://github.com/" + REPO + "/releases"], ["🔑", "Admin", "../"]]
    .map(function (l) { return '<a href="' + l[2] + '" target="_blank" rel="noopener"><span>' + l[0] + "</span>" + l[1] + "</a>"; }).join("");
  document.addEventListener("visibilitychange", function () { if (!document.hidden) load(); });
  setInterval(function () { if (!document.hidden) load(); }, 3 * 60 * 1000);
  window.addEventListener("resize", movePill);
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(function () {});


  // ================= KEYS (same signing as Print Ready Admin) =================
  var VAULT = PRVault("prm_box", "prm_master"), LPUB = "9b0aecae8908b09568a1bd750f708530c95856578dbda3a407cc181843549792";
  var B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ", EPOCH = Date.UTC(2026, 0, 1), SECRET = "", KP = null, ktype = "life", last = null;
  function hexOf(b) { return Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
  function b32enc(b) { var o = "", bits = 0, v = 0; for (var i = 0; i < b.length; i++) { v = (v << 8) | b[i]; bits += 8; while (bits >= 5) { bits -= 5; o += B32.charAt((v >>> bits) & 31); } v &= (1 << bits) - 1; } if (bits > 0) o += B32.charAt((v << (5 - bits)) & 31); return o; }
  function kp() { if (!KP) { var seed = nacl.hash(new TextEncoder().encode("PR-ED25519-v1|" + SECRET)).subarray(0, 32); KP = nacl.sign.keyPair.fromSeed(seed); } return KP; }
  function keyFor(mid, exp, h) {
    var k = kp(); if (hexOf(k.publicKey) !== LPUB) return "";
    var msg = h != null ? mid + "|h" + h : mid + "|" + exp, sig = nacl.sign.detached(new TextEncoder().encode(msg), k.secretKey), b;
    if (h != null) { b = new Uint8Array(67); b.set(sig); b[64] = (h >> 16) & 255; b[65] = (h >> 8) & 255; b[66] = h & 255; }
    else { b = new Uint8Array(66); b.set(sig); b[64] = (exp >> 8) & 255; b[65] = exp & 255; }
    return b32enc(b).match(/.{1,8}/g).join("-");
  }
  function dayNum(d) { return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH) / 864e5); }
  function nowH() { return Math.floor((Date.now() - EPOCH) / 36e5); }
  function dayFR(n) { var s = new Date(EPOCH + n * 864e5).toISOString().slice(0, 10); return s.slice(8, 10) + "/" + s.slice(5, 7) + "/" + s.slice(0, 4); }
  function hourFR(h) { var d = new Date(EPOCH + h * 36e5); return ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2) + " " + ("0" + d.getHours()).slice(-2) + ":00"; }
  function cleanMid(t) { var m = String(t || "").toUpperCase().replace(/\s/g, "").match(/PR-[0-9A-F]{8}/); return m ? m[0] : ""; }
  function esc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function phoneOf(p) { p = String(p || "").replace(/[^0-9]/g, ""); if (p.indexOf("00") === 0) p = p.slice(2); if (p.indexOf("0") === 0) p = "212" + p.slice(1); return p; }
  function message(r) {
    var head = r.t === "trial" ? "Bonjour 👋\nVoici votre clé de test Print Ready by HFT (48 h) :\n" : "Bonjour 👋\nPaiement reçu, merci pour votre abonnement Print Ready by HFT !\n\nVotre clé :\n";
    var until = r.exp >= 36500 ? "Licence à vie, sans date de fin.\n" : r.h != null ? "Valable 48 h, jusqu'au " + hourFR(r.h) + ".\n" : "Valable jusqu'au " + dayFR(r.exp) + ".\n";
    return head + r.key + "\n" + until + "\nOuvrez le panneau Print Ready dans Illustrator, collez la clé et cliquez sur Activer.\nLa clé fonctionne sur cet ordinateur uniquement.\n\nElhassan · HFT";
  }
  function waLink(r) { var p = phoneOf(r.phone); return "https://wa.me/" + p + "?text=" + encodeURIComponent(message(r)); }
  function hist() { try { return JSON.parse(localStorage.getItem("prm_keys") || "[]"); } catch (e) { return []; } }
  function showHist() {
    var h = hist();
    $("kHist").innerHTML = h.length ? h.slice(0, 20).map(function (r, i) {
      return '<div class="hist"><div class="n"><div>' + esc(r.name || r.mid) + '</div><small>' + esc(r.mid) + " · " + (r.h != null ? "Test → " + hourFR(r.h) : "→ " + dayFR(r.exp)) + '</small></div><button data-i="' + i + '">Send</button></div>';
    }).join("") : '<p class="sub">No keys yet.</p>';
  }
  $("kHist").onclick = function (e) { var b = e.target.closest("button"); if (!b) return; var r = hist()[+b.getAttribute("data-i")]; if (r) location.href = waLink(r); };
  function showKeys() { $("kLock").hidden = !!SECRET; $("kForm").hidden = !SECRET; if (!SECRET) { STEPS.start(); showFaceUnlock(); } else offerFace(); showHist(); }
  // phones: accept . , - * • or spaces in place of the · separators, and a capital added after a dot
  function variants(raw) {
    raw = raw.trim(); var alt = raw.replace(/\s*[.,\-*•·]\s*|\s+/g, "\u00b7"), tries = [raw, alt], parts = alt.split("\u00b7");
    if (parts.length <= 8) for (var m = 1; m < (1 << parts.length); m++) tries.push(parts.map(function (x, j) { if (!(m >> j & 1) || !x) return x; var c = x.charAt(0); return (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()) + x.slice(1); }).join("\u00b7"));
    return tries;
  }
  var STEPS = VAULT.steps({
    say: function (t) { $("kSay").textContent = t; }, hint: function (t) { $("kLockMsg").textContent = t; },
    field: function (code) { $("kMaster").type = code ? "text" : "password"; $("kMaster").placeholder = code ? "Master code (use . for the dots)" : "PIN"; },
    value: function () { return $("kMaster").value; }, clear: function () { $("kMaster").value = ""; },
    again: function (show, t) { $("kForgot").hidden = !show; $("kForgot").textContent = t; },
    tries: variants,
    done: function (s) { SECRET = s; KP = null; showKeys(); toast("Keys unlocked"); }
  });
  function offerFace() { var c = $("kFaceCard"); if (c) c.hidden = !(SECRET && VAULT.faceSupported() && !VAULT.faceHas()); }
  function showFaceUnlock() { var b = $("kFace"); if (b) b.hidden = !(VAULT.faceHas() && VAULT.faceSupported()); }
  function lockKeys() { SECRET = ""; KP = null; last = null; $("kOut").hidden = true; var c = $("kFaceCard"); if (c) c.hidden = true; showKeys(); showFaceUnlock(); toast("Locked"); }
  $("kUnlock").onclick = function () { STEPS.submit(); };
  if ($("kFace")) $("kFace").onclick = function () {
    if (!VAULT.faceHas()) return;
    $("kLockMsg").textContent = "…";
    VAULT.faceOpen().then(function (s) { $("kLockMsg").textContent = ""; SECRET = s; KP = null; showKeys(); offerFace(); toast("Keys unlocked"); },
      function () { $("kLockMsg").textContent = "Face ID didn't work — use your PIN"; });
  };
  if ($("kFaceEnable")) $("kFaceEnable").onclick = function () {
    var b = this; b.disabled = true; b.textContent = "Setting up Face ID…";
    VAULT.faceEnable(SECRET).then(function () { $("kFaceCard").hidden = true; b.disabled = false; b.textContent = "Enable Face ID"; toast("Face ID enabled"); },
      function () { b.disabled = false; b.textContent = "Enable Face ID"; toast("Face ID not available on this device"); });
  };
  $("kForgot").onclick = function () { STEPS.forgot(); };
  $("kMaster").onkeydown = function (e) { if (e.key === "Enter") $("kUnlock").click(); };
  $("kLockNow").onclick = function (e) { e.preventDefault(); lockKeys(); };
  VAULT.watch(function () { if (SECRET) lockKeys(); });
  $("kType").onclick = function (e) {
    var b = e.target.closest("button"); if (!b) return;
    [].forEach.call(this.children, function (x) { x.classList.toggle("on", x === b); });
    ktype = b.getAttribute("data-t"); $("kDate").hidden = ktype !== "date"; make();
  };
  $("kPaste").onclick = function () { if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (t) { $("kMid").value = cleanMid(t) || t; make(); }).catch(function () { toast("Long-press the box and Paste"); }); else toast("Long-press the box and Paste"); };
  ["kMid", "kDate", "kPhone", "kName"].forEach(function (id) { $(id).addEventListener("input", make); });
  function make() {
    var m = cleanMid($("kMid").value);
    $("kMidMsg").textContent = $("kMid").value && !m ? "A Machine ID looks like PR- followed by 8 characters." : "";
    if (!m || !SECRET) { $("kOut").hidden = true; last = null; return; }
    var r = { mid: m, t: ktype, phone: $("kPhone").value, name: $("kName").value.trim(), exp: null, h: null };
    var today = dayNum(new Date());
    if (ktype === "trial") { r.h = nowH() + 48; r.exp = dayNum(new Date(EPOCH + r.h * 36e5)); }
    else if (ktype === "month") r.exp = today + 30;
    else if (ktype === "year") r.exp = today + 365;
    else if (ktype === "life") r.exp = 36500;
    else { var d = $("kDate").value; if (!d) { $("kOut").hidden = true; return; } r.exp = Math.round((Date.parse(d + "T00:00:00Z") - EPOCH) / 864e5); }
    r.key = keyFor(m, r.h != null ? null : r.exp, r.h);
    if (!r.key) { toast("Wrong master code — lock and unlock again"); return; }
    last = r; $("kOut").hidden = false;
    $("kOutLbl").textContent = r.t === "trial" ? "48 h test key" : "Subscription key";
    $("kKey").textContent = r.key; $("kUntil").textContent = r.exp >= 36500 ? "Lifetime · no end date" : r.h != null ? "Valid until " + hourFR(r.h) : "Valid until " + dayFR(r.exp);
  }
  function remember(r) { var h = hist().filter(function (x) { return x.key !== r.key; }); h.unshift({ mid: r.mid, t: r.t, exp: r.exp, h: r.h, key: r.key, phone: r.phone, name: r.name, d: Date.now() }); try { localStorage.setItem("prm_keys", JSON.stringify(h.slice(0, 50))); } catch (e) {} showHist(); }
  $("kSend").onclick = function () { if (!last) return; remember(last); location.href = waLink(last); };
  $("kCopy").onclick = function () { if (!last) return; remember(last); (navigator.clipboard ? navigator.clipboard.writeText(message(last)) : Promise.reject()).then(function () { toast("Key + message copied"); }).catch(function () { toast("Copy failed"); }); };
  $("tabs").onclick = function (e) {
    var b = e.target.closest("button"); if (!b) return;
    [].forEach.call(this.children, function (x) { x.classList.toggle("on", x === b); });
    var v = b.getAttribute("data-v"); $("vStats").hidden = v !== "vStats"; $("vKeys").hidden = v !== "vKeys";
    $("refresh").style.visibility = v === "vStats" ? "" : "hidden"; $("gear").style.visibility = v === "vStats" ? "" : "hidden";
    window.scrollTo(0, 0); if (v === "vKeys") showKeys(); else movePill();
  };
  movePill();
  try { var g = localStorage.getItem("prm_gh"); if (g !== null) setNum($("gDl"), +g); } catch (e) {}
  if (code) render(snapshot()); else { spark([0, 0, 0, 0, 0, 0, 0]); }
  load();
})();
