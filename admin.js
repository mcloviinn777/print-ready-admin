(function () {
  var $ = function (id) { return document.getElementById(id); };
  // ---- licence keys: same algorithm as the extension ----
  // the master code is never in this file: it is typed once and kept on this laptop only
  var LSECRET = "", VAULT = PRVault("pr_admin_box", "pr_admin_master");
  function fnv(str, seed) { var h = (0x811c9dc5 ^ seed) >>> 0; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function hex(n, len) { return ("00000000" + n.toString(16).toUpperCase()).slice(-len); }
  var LPUB = "9b0aecae8908b09568a1bd750f708530c95856578dbda3a407cc181843549792", B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ", _kp = null, _kpFor = null;
  function b32enc(b) { var out = "", bits = 0, val = 0; for (var i = 0; i < b.length; i++) { val = (val << 8) | b[i]; bits += 8; while (bits >= 5) { bits -= 5; out += B32.charAt((val >>> bits) & 31); } val &= (1 << bits) - 1; } if (bits > 0) out += B32.charAt((val << (5 - bits)) & 31); return out; }
  function hexOf(b) { return Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
  function keyPair() { if (_kpFor !== LSECRET) { var seed = nacl.hash(new TextEncoder().encode("PR-ED25519-v1|" + LSECRET)).subarray(0, 32); _kp = nacl.sign.keyPair.fromSeed(seed); _kpFor = LSECRET; } return _kp; }
  // exp = last valid day (days since 1 Jan 2026). No exp = old lifetime key (one-time clients).
  // h = 48 h test: valid until that exact hour (hours since 1 Jan 2026 UTC)
  function keyFor(mid, exp, h) {
    if (!LSECRET) return "";
    var kp = keyPair(); if (hexOf(kp.publicKey) !== LPUB) return "";
    var life = exp == null && h == null, msg = life ? mid : h != null ? mid + "|h" + h : mid + "|" + exp;
    var sig = nacl.sign.detached(new TextEncoder().encode(msg), kp.secretKey), b = sig;
    if (h != null) { b = new Uint8Array(67); b.set(sig); b[64] = (h >> 16) & 255; b[65] = (h >> 8) & 255; b[66] = h & 255; }
    else if (!life) { b = new Uint8Array(66); b.set(sig); b[64] = (exp >> 8) & 255; b[65] = exp & 255; }
    return b32enc(b).match(/.{1,8}/g).join("-");
  }
  var EPOCH = Date.UTC(2026, 0, 1);
  function dayNum(d) { return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH) / 864e5); }
  function today() { return dayNum(new Date()); }
  function nowH() { return Math.floor((Date.now() - EPOCH) / 36e5); }
  function hourFR(h) { var d = new Date(EPOCH + h * 36e5); return ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2) + " " + ("0" + d.getHours()).slice(-2) + ":00"; }
  function dayISO(n) { return new Date(EPOCH + n * 864e5).toISOString().slice(0, 10); }
  function dayFR(n) { var s = dayISO(n); return s.slice(8, 10) + "/" + s.slice(5, 7) + "/" + s.slice(0, 4); }
  function isoDay(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); return m ? Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - EPOCH) / 864e5) : null; }
  function isLife(c) { return c.exp == null; }
  function left(c) { return isLife(c) ? Infinity : c.h != null ? (nowH() >= c.h ? -1 : 0) : c.exp - today(); }
  function status(c) {
    if (isLife(c)) return '<span class="pill">Lifetime</span>';
    var l = left(c);
    if (c.h != null) return nowH() >= c.h ? '<span class="pill bad">Test ended</span>' : '<span class="pill wait">Test · ' + (c.h - nowH()) + " h left</span>";
    if (l < 0) return '<span class="pill bad">Ended ' + esc(dayFR(c.exp)) + "</span>";
    if (l <= 7) return '<span class="pill wait">' + (l === 0 ? "Ends today" : l + " day" + (l === 1 ? "" : "s") + " left") + "</span>";
    return '<span class="pill ok">Until ' + esc(dayFR(c.exp)) + "</span>";
  }
  // every payment of a printer (old records have one)
  function pays(c) { return c.pays && c.pays.length ? c.pays : [{ d: c.date, amt: +c.price || 0, paid: !!c.paid }]; }
  function allPays() { var a = []; clients.forEach(function (c) { pays(c).forEach(function (p) { a.push(p); }); }); return a; }
  function perMonth(c) { if (isLife(c) || left(c) < 0 || c.per === "trial") return 0; return c.per === "year" ? (+c.price || 0) / 12 : (+c.price || 0); }
  function cleanMid(s) { s = String(s || "").toUpperCase().replace(/\s/g, ""); var m = s.match(/PR-[0-9A-F]{8}/); return m ? m[0] : ""; }

  var clients = [], settings = { goal: 5000 }, db = null, LS = "pr_admin_v1";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function mad(n) { return Math.round(n || 0).toLocaleString("fr-MA").replace(/ /g, " ") + " MAD"; }
  function toast(t) { var e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(e._t); e._t = setTimeout(function () { e.classList.remove("on"); }, 2200); }
  function copy(t) { try { navigator.clipboard.writeText(t); return true; } catch (e) { return false; } }

  // ---- storage: private database, local copy as backup ----
  function saveLocal() { try { localStorage.setItem(LS, JSON.stringify({ clients: clients, settings: settings })); } catch (e) {} }
  function loadLocal() { try { var o = JSON.parse(localStorage.getItem(LS) || "null"); if (o) { clients = o.clients || []; settings = o.settings || settings; } } catch (e) {} }
  function put(c) {
    var i = clients.findIndex(function (x) { return x.id === c.id; });
    if (i >= 0) clients[i] = c; else clients.push(c);
    saveLocal(); render();
    if (db) db.collection("clients").doc(c.id).set(c).catch(function () { toast("Saved on this device only"); });
  }
  function del(id) {
    clients = clients.filter(function (x) { return x.id !== id; }); saveLocal(); render();
    if (db) db.collection("clients").doc(id).delete().catch(function () {});
  }
  function putSettings() { saveLocal(); render(); if (db) db.doc("settings/main").set(settings).catch(function () {}); }

  // ---- views ----
  function go(v) {
    Array.prototype.forEach.call(document.querySelectorAll(".view"), function (e) { e.classList.toggle("on", e.id === "v-" + v); });
    Array.prototype.forEach.call(document.querySelectorAll("[data-go]"), function (b) { if (!b.classList.contains("plus")) b.classList.toggle("on", b.getAttribute("data-go") === v); });
    if (v === "keys") setTimeout(function () { $("kMid").focus(); }, 50);
    window.scrollTo(0, 0);
  }
  Array.prototype.forEach.call(document.querySelectorAll("[data-go]"), function (b) { b.onclick = function () { go(b.getAttribute("data-go")); }; });

  function monthKey(d) { return d.slice(0, 7); }
  function render() {
    var now = new Date().toISOString(), mk = monthKey(now), q = $("q").value.trim().toLowerCase(), f = $("fPay").value;
    var P = allPays(), paid = P.filter(function (p) { return p.paid; });
    var rev = paid.reduce(function (s, p) { return s + (+p.amt || 0); }, 0);
    var revM = paid.filter(function (p) { return monthKey(p.d) === mk; }).reduce(function (s, p) { return s + (+p.amt || 0); }, 0);
    var wait = P.filter(function (p) { return !p.paid; }).reduce(function (s, p) { return s + (+p.amt || 0); }, 0);
    var active = clients.filter(function (c) { return !isLife(c) && left(c) >= 0 && c.per !== "trial"; });
    $("sMrr").textContent = mad(clients.reduce(function (s, c) { return s + perMonth(c); }, 0));
    $("sAct").textContent = active.length;
    $("sTri").textContent = clients.filter(function (c) { return c.per === "trial" && left(c) >= 0; }).length;
    // renewals: ended or ending within 7 days
    var due = clients.filter(function (c) { return !isLife(c) && left(c) <= 7; }).sort(function (a, b) { return a.exp - b.exp; });
    $("renN").textContent = due.length ? due.length + " to follow up" : "nothing to renew this week";
    $("ren").innerHTML = due.length ? due.map(function (c) {
      return '<div>' + status(c) + '<span style="flex:1"><b>' + esc(c.name || "Printer") + "</b> · " + esc(c.city || "") + '<br><span class="sub">' + esc(c.plan) + " · " + esc(perLabel(c.per)) + " · " + esc(mad(c.price)) + "</span></span>" +
        '<a class="btn gr" style="text-decoration:none;min-height:34px;padding:6px 12px;font-size:12px" target="_blank" rel="noopener" href="' + esc(remindUrl(c)) + '">Remind</a> <button class="btn or" style="min-height:34px;padding:6px 12px;font-size:12px" data-ren="' + esc(c.id) + '">Renew</button></div>';
    }).join("") : '<div class="empty">All subscriptions are fine.</div>';
    $("sRev").innerHTML = esc(Math.round(rev).toLocaleString("fr-MA")) + ' <small style="color:rgba(255,255,255,.8)">MAD</small>';
    $("sRevM").textContent = mad(revM); $("sWait").textContent = mad(wait);
    $("sCli").textContent = clients.length;
    $("sPcs").textContent = clients.reduce(function (s, c) { return s + (+c.pcs || 1); }, 0);
    $("sNew").textContent = clients.filter(function (c) { return monthKey(c.date) === mk; }).length;
    // gauge
    var g = +settings.goal || 0, pct = g ? Math.min(100, Math.round(revM / g * 100)) : 0, L = 252;
    $("garc").setAttribute("stroke-dasharray", (L * pct / 100) + " 999");
    $("gPct").textContent = pct + "%"; $("gTxt").textContent = mad(revM) + " / " + mad(g);
    $("bakInfo").textContent = settings.lastBackup ? "last backup " + settings.lastBackup.slice(0, 10) : "no backup yet";
    $("goalSub").textContent = new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    // bars: last 6 months
    var months = [], d = new Date(); d.setDate(1);
    for (var i = 5; i >= 0; i--) { var x = new Date(d.getFullYear(), d.getMonth() - i, 1); months.push({ k: x.getFullYear() + "-" + ("0" + (x.getMonth() + 1)).slice(-2), l: x.toLocaleDateString("en-GB", { month: "short" }) }); }
    months.forEach(function (m) { m.v = paid.filter(function (p) { return monthKey(p.d) === m.k; }).reduce(function (s, p) { return s + (+p.amt || 0); }, 0); });
    var mx = Math.max.apply(null, months.map(function (m) { return m.v; })) || 1;
    $("bars").innerHTML = months.map(function (m) { return '<div style="height:' + Math.max(3, m.v / mx * 100) + '%" title="' + esc(mad(m.v)) + '"><span>' + esc(m.l) + "</span></div>"; }).join("");
    // feed
    var recent = clients.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 6);
    $("feed").innerHTML = recent.length ? recent.map(function (c) {
      return '<div><span class="dot" style="background:' + (c.paid ? "var(--gr)" : "var(--or)") + '"></span><span style="flex:1"><b>' + esc(c.name || "Printer") + "</b> · " + esc(c.city || "") + '<br><span class="sub">' + esc(c.plan) + " · " + esc(mad(c.price)) + (c.pay ? " · " + esc(c.pay) : "") + '</span></span><span class="sub">' + esc(c.date.slice(0, 10)) + "</span></div>";
    }).join("") : '<div class="empty">No activations yet.</div>';
    // table
    var list = clients.filter(function (c) {
      if (f === "paid" && !c.paid) return false; if (f === "wait" && c.paid) return false;
      if (!q) return true;
      return [c.name, c.phone, c.city, c.mid, c.key, c.plan, c.note].join(" ").toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    $("cCount").textContent = clients.length + " printer" + (clients.length === 1 ? "" : "s") + (q || f !== "all" ? " · " + list.length + " shown" : "");
    $("tEmpty").style.display = list.length ? "none" : "block";
    $("tb").innerHTML = list.map(function (c) {
      return "<tr><td><b>" + esc(c.name || "—") + "</b>" + (c.note ? '<br><span class="sub">' + esc(c.note) + "</span>" : "") + "</td><td>" + esc(c.phone) + "</td><td>" + esc(c.city) + "</td><td>" + esc(c.plan) + "</td><td>" + esc(c.pcs) + "</td><td>" + esc(mad(c.price)) + (c.per && c.per !== "life" ? '<br><span class="sub">' + esc(perLabel(c.per)) + "</span>" : "") + "</td><td>" + esc(c.pay || "—") + "</td><td>" + status(c) + '</td><td class="mono">' + esc(c.mid) + '</td><td class="mono">' + esc(c.key) + "</td><td>" + esc(c.date.slice(0, 10)) +
        '</td><td><button class="tog' + (c.paid ? " on" : "") + '" data-pay="' + esc(c.id) + '" aria-label="Paid"></button></td><td style="white-space:nowrap"><button class="ib" data-ren="' + esc(c.id) + '" aria-label="Renew" title="Renew / new key"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/></svg></button> <button class="ib" data-copy="' + esc(c.id) + '" aria-label="Copy key" title="Copy key"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg></button> <a class="ib" href="' + esc(waUrl(c.phone, c.key, c)) + '" target="_blank" rel="noopener" aria-label="WhatsApp" title="Send key on WhatsApp"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12a9 9 0 0 1-13.5 7.8L3 21l1.3-4.4A9 9 0 1 1 21 12z"/></svg></a> <button class="ib" data-del="' + esc(c.id) + '" aria-label="Delete" title="Delete"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button></td></tr>';
    }).join("");
  }
  $("tb").onclick = function (e) {
    var b = e.target.closest("button"); if (!b) return;
    var id = b.getAttribute("data-pay") || b.getAttribute("data-copy") || b.getAttribute("data-del") || b.getAttribute("data-ren");
    var c = clients.find(function (x) { return x.id === id; }); if (!c) return;
    if (b.hasAttribute("data-ren")) { renew(c); return; }
    if (b.hasAttribute("data-pay")) {
      var ps = pays(c).map(function (p) { return Object.assign({}, p); }); ps[ps.length - 1].paid = !c.paid;
      c = Object.assign({}, c, { paid: !c.paid, pays: ps }); put(c); toast(c.paid ? "Marked as paid" : "Marked as waiting");
    }
    else if (b.hasAttribute("data-copy")) { copy(c.key); toast("Key copied: " + c.key); }
    else if (b.hasAttribute("data-del")) { if (b._sure) { del(id); toast("Deleted"); } else { b._sure = true; b.style.background = "#dc2626"; b.title = "Click again to delete"; toast("Click the red button again to delete"); setTimeout(function () { b._sure = false; b.style.background = ""; }, 3000); } }
  };
  $("ren").onclick = function (e) { var b = e.target.closest("button[data-ren]"); if (!b) return; var c = clients.find(function (x) { return x.id === b.getAttribute("data-ren"); }); if (c) renew(c); };
  $("q").oninput = function () { render(); if ($("q").value && !$("v-clients").classList.contains("on")) go("clients"); };
  $("fPay").onchange = render;
  $("goalEdit").onclick = function () {
    var e = $("goalEdit");
    if (e._in) return; e._in = true;
    var box = document.createElement("input"); box.type = "number"; box.className = "in"; box.value = settings.goal; box.style.cssText = "width:110px;padding:6px 10px";
    e.replaceWith(box); box.focus();
    function done() { var v = +box.value; if (v > 0) { settings.goal = v; putSettings(); } box.replaceWith(e); e._in = false; }
    box.onblur = done; box.onkeydown = function (ev) { if (ev.key === "Enter") box.blur(); };
  };

  // ---- key generator ----
  function updKey() {
    var m = cleanMid($("kMid").value);
    $("kOut").textContent = m ? curKey(m) : "—";
    var dup = m && clients.find(function (c) { return c.mid === m; });
    $("kWarn").textContent = $("kMid").value && !m ? "This does not look like a Machine ID (PR- followed by 8 characters)." : dup ? "Already in your list: " + (dup.name || "a printer") + " (" + dup.date.slice(0, 10) + "). Saving will update it." : "";
  }
  function perLabel(p) { return { month: "monthly", year: "yearly", trial: "48 h test", life: "lifetime" }[p] || "lifetime"; }
  var TEST_H = null; // end hour of the 48 h test shown in the form
  function curH() { return $("kPer").value === "trial" ? TEST_H : null; }
  function curExp() { var p = $("kPer").value; return p === "life" ? null : p === "trial" ? (TEST_H == null ? null : dayNum(new Date(EPOCH + TEST_H * 36e5))) : isoDay($("kUntil").value); }
  function curKey(m) { var e = curExp(); return $("kPer").value !== "life" && e == null ? "—" : keyFor(m, e, curH()); }
  function monthly() {
    var pl = $("kPlan").value, n = +$("kPcs").value || 1;
    return pl === "Designer" ? price(0) : pl === "Print shop" ? price(1) : pl === "Big print shop" ? price(1) + (Math.max(4, n) - 3) * extra() : extra() * Math.max(1, n);
  }
  // end date: renewing on time adds the period after the current end, otherwise from today
  function autoUntil() {
    var per = $("kPer").value, m = cleanMid($("kMid").value), old = m && clients.find(function (c) { return c.mid === m; });
    if (per === "life") { $("kUntil").value = ""; $("kUntil").disabled = true; return; }
    if (per === "trial") { TEST_H = nowH() + 48; $("kUntil").value = dayISO(dayNum(new Date(EPOCH + TEST_H * 36e5))); $("kUntil").disabled = true; return; }
    $("kUntil").disabled = false;
    var base = old && !isLife(old) && old.per !== "trial" && old.exp >= today() ? old.exp : today();
    $("kUntil").value = dayISO(base + (per === "year" ? 365 : 30));
  }
  function autoPrice() { var per = $("kPer").value; if (per === "trial") $("kPrice").value = 0; else if (per !== "life") $("kPrice").value = monthly() * (per === "year" ? 12 : 1); }
  function formChanged() { autoUntil(); autoPrice(); updKey(); updWa(); }
  $("kMid").oninput = formChanged;
  $("kPer").onchange = function () { if ($("kPer").value === "trial") $("kPaid").value = "1"; formChanged(); };
  $("kUntil").oninput = function () { updKey(); updWa(); };
  $("kPcs").oninput = function () { autoPrice(); };
  $("kPlan").onchange = function () { $("kPcs").value = { "Designer": 1, "Print shop": 3, "Big print shop": bigN(), "Extra PC": 1 }[$("kPlan").value] || 1; autoPrice(); };
  // load a printer into the form to renew it
  function renew(c) {
    go("keys");
    $("kMid").value = c.mid; $("kName").value = c.name || ""; $("kPhone").value = c.phone || ""; $("kCity").value = c.city || "";
    $("kPlan").value = ["Designer", "Print shop", "Big print shop", "Extra PC"].indexOf(c.plan) >= 0 ? c.plan : "Designer";
    $("kPcs").value = c.pcs || 1; $("kPer").value = c.per === "year" ? "year" : "month"; $("kPay").value = c.pay || "CIH Bank"; $("kNote").value = c.note || ""; $("kPaid").value = "1";
    formChanged(); toast("Check the period and the date, then Save");
  }
  function remindText(c) {
    var mo = c.per === "month" && c.price > 0 ? +c.price : c.per === "year" && c.price > 0 ? Math.round(c.price / 12) : price(0);
    var end = isLife(c) ? "" : dayFR(c.exp), ended = !isLife(c) && left(c) < 0, trial = c.per === "trial";
    return "Bonjour 👋\n" + (trial ? "Votre test de 48 h de Print Ready " + (ended ? "est terminé." : "se termine le " + (c.h != null ? hourFR(c.h) : end) + ".") : "Votre abonnement Print Ready " + (ended ? "a pris fin le " : "se termine le ") + end + ".") +
      "\n\nPour continuer : " + mad(mo) + " / mois\n\nVirement CIH Bank ou Attijariwafa bank, puis envoyez-moi le reçu ici : je vous envoie la nouvelle clé tout de suite.\n\nElhassan · HFT";
  }
  function remindUrl(c) { var p = String(c.phone || "").replace(/[^0-9]/g, ""); if (p.indexOf("0") === 0) p = "212" + p.slice(1); return "https://wa.me/" + p + "?text=" + encodeURIComponent(remindText(c)); }
  function waText(key, c) {
    if (!c) { var o = clients.find(function (x) { return x.mid === cleanMid($("kMid").value); }); c = { per: $("kPer").value, exp: curExp(), h: curH(), renew: !!o && o.per !== "trial" && $("kPer").value !== "trial" && (o.key !== key || pays(o).length > 1) }; }
    var until = c.h != null ? "Valable 48 h, jusqu'au " + hourFR(c.h) + ".\n" : c.exp == null ? "" : "Valable jusqu'au " + dayFR(c.exp) + ".\n", life = c.exp == null && c.h == null;
    var head = c.per === "trial" ? "Bonjour 👋\nVoici votre clé de test Print Ready by HFT (48 h) :\n" : c.renew && !life ? "Bonjour 👋\nPaiement reçu, merci ! Votre abonnement Print Ready est renouvelé.\n\nVotre nouvelle clé :\n" : "Bonjour 👋\nPaiement reçu, merci pour votre abonnement Print Ready by HFT !\n\nVotre clé :\n";
    var how = c.renew && !life ? "Dans Illustrator, ouvrez Print Ready, collez la nouvelle clé et cliquez sur Activer.\n" : null;
    return waTextOld(key, head, until, how);
  }
  function waTextOld(key, head, until, how) { var dl = settings.dlLink ? "1. Téléchargez la version complète :\n" + settings.dlLink + "\n2. Fermez Illustrator, dézippez et lancez install_windows.bat (ou install_mac.command).\n3. Ouvrez Fenêtre › Extensions › Print Ready, collez la clé et cliquez sur Activer.\n\n" : "Ouvrez le panneau Print Ready dans Illustrator, collez la clé et cliquez sur Activer.\n"; return head + key + "\n" + until + "\n" + (how || dl) + "La clé fonctionne sur cet ordinateur uniquement.\n\nElhassan · HFT"; }
  function waUrl(phone, key, c) {
    var p = String(phone || "").replace(/[^0-9]/g, ""); if (p.indexOf("0") === 0) p = "212" + p.slice(1);
    return "https://wa.me/" + p + "?text=" + encodeURIComponent(waText(key, c));
  }
  $("kSave").onclick = function () {
    var m = cleanMid($("kMid").value); if (!m) { toast("Paste a Machine ID first"); $("kMid").focus(); return; }
    var per = $("kPer").value, exp = curExp(); if (per !== "life" && exp == null) { toast("Pick the end date"); $("kUntil").focus(); return; }
    var old = clients.find(function (c) { return c.mid === m; }), hh = curH(), key = keyFor(m, exp, hh), now = new Date().toISOString();
    var pay = { d: now, amt: +$("kPrice").value || 0, paid: $("kPaid").value === "1", per: per, exp: exp };
    var hist = old ? pays(old).map(function (p) { return Object.assign({}, p); }) : [];
    if (old && old.key === key && hist.length) hist[hist.length - 1] = Object.assign(hist[hist.length - 1], { amt: pay.amt, paid: pay.paid }); // same key: just an edit
    else hist.push(pay);
    var c = {
      id: old ? old.id : "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      mid: m, key: key, name: $("kName").value.trim(), phone: $("kPhone").value.trim(), city: $("kCity").value.trim(),
      plan: $("kPlan").value, price: pay.amt, pcs: +$("kPcs").value || 1, paid: pay.paid, per: per, exp: exp, h: hh, pays: hist,
      pay: $("kPay").value, note: $("kNote").value.trim(), date: old ? old.date : now
    };
    put(c); copy(c.key); toast((old ? "Renewed" : "Saved") + (hh != null ? " · test until " + hourFR(hh) : exp == null ? "" : " until " + dayFR(exp)) + " · key copied");
  };
  function updWa() { var m = cleanMid($("kMid").value); $("kWa").href = m ? waUrl($("kPhone").value, curKey(m)) : "#"; }
  $("kWa").onclick = function (e) {
    var m = cleanMid($("kMid").value);
    if (!m) { e.preventDefault(); toast("Paste a Machine ID first"); return; }
    if (!$("kPhone").value.trim()) { e.preventDefault(); toast("Add the WhatsApp number"); $("kPhone").focus(); return; }
    updWa();
  };
  $("kPhone").oninput = updWa;
  $("csv").onclick = function () {
    var h = ["Printer", "Phone", "City", "Plan", "Period", "PCs", "Price MAD", "Paid", "Paid by", "Ends", "Machine ID", "Key", "Joined", "Note"];
    var rows = clients.map(function (c) { return [c.name, c.phone, c.city, c.plan, perLabel(c.per), c.pcs, c.price, c.paid ? "yes" : "no", c.pay || "", isLife(c) ? "lifetime" : dayISO(c.exp), c.mid, c.key, c.date.slice(0, 10), c.note]; });
    var tsv = [h].concat(rows).map(function (r) { return r.map(function (v) { return String(v == null ? "" : v).replace(/[\t\n]/g, " "); }).join("\t"); }).join("\n");
    toast(copy(tsv) ? "List copied: paste it in Excel" : "Copy refused by the browser");
  };

  $("bak").onclick = function () {
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ clients: clients, settings: settings }, null, 1)], { type: "application/json" }));
    a.download = "PrintReady_Admin_backup_" + new Date().toISOString().slice(0, 10) + ".json"; a.click();
    settings.lastBackup = new Date().toISOString(); putSettings(); toast("Backup saved in Downloads");
  };
  $("res").onchange = function () {
    var f = $("res").files[0]; if (!f) return;
    f.text().then(function (txt) {
      var o = JSON.parse(txt), n = 0;
      (o.clients || []).forEach(function (c) { if (c && c.id && c.mid) { put(c); n++; } });
      toast(n + " printer(s) restored");
    }).catch(function () { toast("This is not a Print Ready backup"); });
    $("res").value = "";
  };
  document.addEventListener("pointermove", function (e) {
    var c = e.target.closest && e.target.closest(".card"); if (!c) return;
    var b = c.getBoundingClientRect(); c.style.setProperty("--mx", (e.clientX - b.left) + "px"); c.style.setProperty("--my", (e.clientY - b.top) + "px");
  });
  $("lockLogo").src = document.querySelector('link[rel="icon"]').href;
  var STEPS = VAULT.steps({
    say: function (t) { $("lockSay").textContent = t; }, hint: function (t) { $("lockMsg").textContent = t; },
    field: function (code) { $("lockIn").placeholder = code ? "Master code" : "PIN"; $("lockIn").setAttribute("aria-label", code ? "Master code" : "PIN"); $("lockIn").focus(); },
    value: function () { return $("lockIn").value; }, clear: function () { $("lockIn").value = ""; },
    again: function (show, t) { $("lockForgot").hidden = !show; $("lockForgot").textContent = t; },
    tries: function (v) {
      // Forgive how it's typed on a phone: any separators (spaces, - . _ * •) become the · the code uses.
      var out = [], seen = {}, t = String(v || "").trim();
      function add(x) { if (x && !seen[x]) { seen[x] = 1; out.push(x); } }
      add(v); add(t);
      var norm = t.replace(/[\s.\-_,;:*•·]+/g, "·");
      add(norm); add(norm.replace(/·+/g, "·").replace(/^·|·$/g, ""));
      add(t.replace(/[\s.\-_,;:*•·]+/g, ""));
      return out;
    },
    done: function (s) { unlocked(s); }
  });
  function unlocked(s) { LSECRET = s; $("lock").hidden = true; formChanged(); toast("Unlocked"); offerFace(); }
  function offerFace() {
    var btn = $("faceEnable"); if (!btn) return;
    btn.hidden = !(LSECRET && VAULT.faceSupported() && !VAULT.faceHas());
  }
  // Face ID button on the lock screen
  function showFaceUnlock() {
    var fb = $("lockFace"); if (!fb) return;
    fb.hidden = !(VAULT.faceHas() && VAULT.faceSupported());
  }
  function tryFace() {
    if (!VAULT.faceHas()) return;
    $("lockMsg").textContent = "…";
    VAULT.faceOpen().then(function (s) { $("lockMsg").textContent = ""; unlocked(s); },
      function () { $("lockMsg").textContent = "Face ID didn't work — use your PIN"; });
  }
  function lockNow() { LSECRET = ""; _kp = null; _kpFor = null; var c = $("mCodeBox"); if (c) { c.textContent = ""; c.hidden = true; } var e = $("faceEnable"); if (e) e.hidden = true; formChanged(); $("lock").hidden = false; STEPS.start(); showFaceUnlock(); }
  $("lockForm").onsubmit = function (e) { e.preventDefault(); STEPS.submit(); };
  $("lockForgot").onclick = function () { STEPS.forgot(); };
  if ($("lockFace")) $("lockFace").onclick = tryFace;
  if ($("faceEnable")) $("faceEnable").onclick = function () {
    var b = this; b.disabled = true; b.textContent = "Setting up Face ID…";
    VAULT.faceEnable(LSECRET).then(function () { b.hidden = true; b.disabled = false; b.textContent = "Enable Face ID"; toast("Face ID enabled"); },
      function () { b.disabled = false; b.textContent = "Enable Face ID"; toast("Face ID not available on this device"); });
  };
  $("lock").hidden = false; setTimeout(function () { STEPS.start(); showFaceUnlock(); }, 50);
  VAULT.watch(function () { if (LSECRET) lockNow(); });

  // ---------- price images ----------
  // subscription plans (MAD per month). No discounts, only a 48 h test.
  var PLANS = [
    { id: "designer", pcs: 1, def: 150, n: { fr: "Designer", ar: "مصمم", en: "Designer" }, s: { fr: "1 PC · sans engagement", ar: "جهاز واحد · بدون التزام", en: "1 PC · no commitment" } },
    { id: "shop", pcs: 3, def: 249, n: { fr: "Imprimerie", ar: "مطبعة", en: "Print shop" }, s: { fr: "3 PC · sans engagement", ar: "3 أجهزة · بدون التزام", en: "3 PCs · no commitment" } },
    { id: "bigshop", big: true, n: { fr: "Grande imprimerie", ar: "مطبعة كبيرة", en: "Big print shop" }, s: { fr: "{n} PC · sans engagement", ar: "{n} أجهزة · بدون التزام", en: "{n} PCs · no commitment" } }
  ];
  function extra() { var p = settings.sub && settings.sub[2]; return p > 0 ? p : 69; }
  function bigN() { return Math.max(4, Math.round(+$("pBigN").value) || 4); }
  var FEAT = {
    fr: ["Vérifie et corrige avant impression, avec votre accord", "Fond perdu, format exact, CMJN, images", "Imposition cartes de visite SRA3 / A3", "Recouvrement bâche, billboard, mur", "Stickers, DTF et laser", "PDF prêt à imprimer, fichier plus léger", "Français · العربية · English"],
    ar: ["يفحص ويصحح قبل الطباعة بموافقتك", "هامش القص، المقاس الصحيح، CMYK، الصور", "ترتيب بطاقات الأعمال SRA3 / A3", "تقسيم البانرات واللوحات الكبيرة والجدران", "ملصقات، DTF وليزر", "PDF جاهز للطباعة وملف أخف", "Français · العربية · English"],
    en: ["Checks and fixes before print, with your approval", "Bleed, exact size, CMYK, images", "Business card imposition SRA3 / A3", "Tiling for banners, billboards, walls", "Stickers, DTF and laser", "Print-ready PDF, lighter file", "Français · العربية · English"]
  };
  var PT = { fr: ["Extension Adobe Illustrator", "MAD / mois", "Abonnement mensuel · test 48 h avant de payer", "Commander sur WhatsApp", "Virement : CIH Bank · Attijariwafa bank"], ar: ["إضافة لبرنامج Adobe Illustrator", "درهم / شهر", "اشتراك شهري · تجربة 48 ساعة قبل الدفع", "اطلب عبر واتساب", "تحويل بنكي: CIH Bank · Attijariwafa bank"], en: ["Adobe Illustrator extension", "MAD / month", "Monthly subscription · 48 h test before paying", "Order on WhatsApp", "Bank transfer: CIH Bank · Attijariwafa bank"] };
  var logoImg = new Image(); logoImg.src = document.querySelector('link[rel="icon"]').href;
  function price(i) { if (PLANS[i].big) return price(1) + (bigN() - 3) * extra(); var p = settings.sub && settings.sub[i]; return p > 0 ? p : PLANS[i].def; }
  function sub(P, L) { return P.s[L].replace("{n}", bigN()); }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function drawPrice(i, L) {
    var W = 1080, H = 1350, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    var c = cv.getContext("2d"), P = PLANS[i], rtl = L === "ar", F = rtl ? "Tahoma, Arial, sans-serif" : "Inter, Arial, sans-serif";
    c.fillStyle = "#0e0b09"; c.fillRect(0, 0, W, H);
    [[180, 160, 520, "rgba(254,105,7,.55)"], [960, 420, 460, "rgba(47,107,255,.28)"], [520, 1320, 520, "rgba(25,180,90,.22)"]].forEach(function (b) {
      var g = c.createRadialGradient(b[0], b[1], 0, b[0], b[1], b[2]); g.addColorStop(0, b[3]); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(0, 0, W, H);
    });
    // glass card
    rr(c, 70, 250, W - 140, 960, 48); c.fillStyle = "rgba(255,255,255,.07)"; c.fill(); c.strokeStyle = "rgba(255,255,255,.18)"; c.lineWidth = 2; c.stroke();
    // header
    if (logoImg.complete) c.drawImage(logoImg, 80, 70, 120, 120);
    c.textAlign = "left"; c.fillStyle = "#fff"; c.font = "800 54px " + "Inter, Arial, sans-serif"; c.fillText("PRINT", 222, 135);
    var pw = c.measureText("PRINT ").width; c.fillStyle = "#fe6907"; c.fillText("READY", 222 + pw, 135);
    c.fillStyle = "rgba(255,255,255,.7)"; c.font = "500 26px Inter, Arial, sans-serif"; c.fillText("by HFT · " + (L === "ar" ? "Adobe Illustrator" : PT[L][0]), 224, 178);
    c.direction = rtl ? "rtl" : "ltr"; c.textAlign = rtl ? "right" : "left";
    var X = rtl ? W - 130 : 130;
    // plan
    c.fillStyle = "#fe6907"; c.font = "700 34px " + F; c.fillText(P.n[L].toUpperCase(), X, 340);
    c.fillStyle = "rgba(255,255,255,.72)"; c.font = "500 28px " + F; c.fillText(sub(P, L), X, 386);
    // price
    c.direction = "ltr"; c.textAlign = rtl ? "right" : "left";
    c.fillStyle = "#fff"; c.font = "800 " + (price(i) >= 1000 ? 130 : 150) + "px Inter, Arial, sans-serif";
    var num = price(i).toLocaleString("fr-MA").replace(/ /g, " ");
    c.fillText(num, X, 540); var nw = c.measureText(num).width;
    c.font = "700 44px " + F; c.fillStyle = "rgba(255,255,255,.8)";
    if (rtl) { c.textAlign = "right"; c.fillText(PT[L][1], X - nw - 20, 540); } else c.fillText(PT[L][1], X + nw + 18, 540);
    c.direction = rtl ? "rtl" : "ltr"; c.textAlign = rtl ? "right" : "left";
    c.font = "500 27px " + F; c.fillStyle = "#86efac"; c.fillText(PT[L][2].replace("{y}", L === "ar" ? "\u2066" + Math.round(price(i) * 10).toLocaleString("fr-MA").replace(/\s/g, ".") + "\u2069 درهم" : mad(price(i) * 10)), X, 590);
    // line
    c.fillStyle = "rgba(255,255,255,.14)"; c.fillRect(130, 630, W - 260, 2);
    // features
    c.font = "500 31px " + F;
    FEAT[L].forEach(function (f, k) {
      var y = 690 + k * ((settings.ribCih && settings.ribAtt) ? 58 : (settings.ribCih || settings.ribAtt) ? 62 : 66), cx = rtl ? W - 144 : 144;
      c.beginPath(); c.arc(cx, y - 10, 16, 0, Math.PI * 2); c.fillStyle = "rgba(254,105,7,.22)"; c.fill();
      c.strokeStyle = "#fe6907"; c.lineWidth = 4; c.beginPath(); c.moveTo(cx - 7, y - 10); c.lineTo(cx - 2, y - 4); c.lineTo(cx + 8, y - 16); c.stroke();
      c.fillStyle = "#f5f3f0"; c.fillText(f, rtl ? W - 180 : 180, y);
    });
    // payment line (+ RIB when set)
    c.textAlign = "center"; c.direction = "ltr";
    var ribs = [["CIH Bank", settings.ribCih], ["Attijariwafa bank", settings.ribAtt]].filter(function (x) { return x[1]; });
    if (ribs.length) {
      c.font = "600 26px " + F; c.fillStyle = "rgba(255,255,255,.85)";
      c.fillText((L === "ar" ? "RIB" : "RIB"), W / 2, 1180 - (ribs.length - 1) * 38 - 40);
      c.font = "500 26px Inter, Arial, sans-serif"; c.fillStyle = "rgba(255,255,255,.75)";
      ribs.forEach(function (x, k) { c.fillText(x[0] + " : " + fmtRib(x[1]), W / 2, 1180 - (ribs.length - 1 - k) * 38); });
    } else { c.font = "500 27px " + F; c.fillStyle = "rgba(255,255,255,.75)"; c.direction = rtl ? "rtl" : "ltr"; c.fillText(PT[L][4], W / 2, 1180); }
    // footer button
    c.direction = "ltr"; c.textAlign = "center";
    rr(c, 160, 1240, W - 320, 74, 37); c.fillStyle = "#22c55e"; c.fill();
    c.fillStyle = "#04220f"; c.font = "700 30px " + F; c.fillText(PT[L][3] + "  ·  \u2066+212 634 364 422\u2069", W / 2, 1288);
    return cv;
  }
  function renderPrices() {
    var L = $("pLang").value;
    $("pGrid").innerHTML = PLANS.map(function (P, i) {
      return '<div class="card c3 pcard"><img alt="" id="pImg' + i + '"><h3>' + esc(P.n.en) + " · " + esc(mad(price(i))) + ' / month</h3><div class="sub">' + esc(sub(P, "en")) + '</div><button class="btn or" data-dl="' + i + '" style="width:100%;margin-top:12px">Download image</button></div>';
    }).join("");
    PLANS.forEach(function (P, i) { $("pImg" + i).src = drawPrice(i, L).toDataURL("image/png"); });
    $("pBigTxt").textContent = bigN() + " PCs = " + mad(price(1)) + " + " + (bigN() - 3) + " × " + mad(extra()) + " = " + mad(price(2)) + " / month";
  }
  $("pGrid").onclick = function (e) {
    var b = e.target.closest("button[data-dl]"); if (!b) return;
    var i = +b.getAttribute("data-dl"), L = $("pLang").value, a = document.createElement("a");
    a.href = drawPrice(i, L).toDataURL("image/png"); a.download = "PrintReady_" + PLANS[i].id + (PLANS[i].big ? "_" + bigN() + "PC" : "") + "_" + L + ".png"; a.click();
    toast("Image saved in Downloads");
  };
  $("pLang").onchange = renderPrices;
  $("pBigN").oninput = renderPrices;
  [1, 2, 3].forEach(function (i) {
    $("pr" + i).oninput = function () { settings.sub = settings.sub || []; settings.sub[i - 1] = +$("pr" + i).value || 0; putSettings(); renderPrices(); };
  });
  function fmtRib(s) { s = String(s).replace(/\D/g, ""); return s.length === 24 ? s.slice(0, 3) + " " + s.slice(3, 6) + " " + s.slice(6, 22) + " " + s.slice(22) : s; }
  ["ribCih", "ribAtt"].forEach(function (k) { $(k).oninput = function () { settings[k] = $(k).value.replace(/\D/g, ""); putSettings(); renderPrices(); }; });
  function initPrices() { $("ribCih").value = settings.ribCih || ""; $("ribAtt").value = settings.ribAtt || ""; $("dlLink").value = settings.dlLink || ""; $("dlLink").oninput = function () { settings.dlLink = $("dlLink").value.trim(); putSettings(); updWa(); }; [0, 1].forEach(function (i) { $("pr" + (i + 1)).value = price(i); }); $("pr3").value = extra(); renderPrices(); }
  logoImg.onload = function () { if ($("pGrid").children.length) renderPrices(); };
  loadLocal(); render(); initPrices(); formChanged();
  // private database (owner only)
  if (window.claude && claude.use) {
    claude.use("db").then(function (d) {
      if (!d) return; db = d;
      var timer = setTimeout(function () {}, 10000);
      db.collection("clients").onSnapshot(function (snap) {
        clearTimeout(timer);
        var list = []; (snap.docs || snap).forEach(function (s) { var v = s.data ? s.data() : s; if (v && v.id) list.push(v); });
        // first sync: push anything only saved on this device
        if (!db._synced) { db._synced = true; clients.forEach(function (c) { if (!list.find(function (x) { return x.id === c.id; })) { list.push(c); db.collection("clients").doc(c.id).set(c).catch(function () {}); } }); }
        clients = list; saveLocal(); render();
      }, function () {});
      db.doc("settings/main").get().then(function (s) { var v = s && (s.data ? s.data() : s); if (v && v.goal) { settings = v; saveLocal(); render(); } }).catch(function () {});
    }).catch(function () {});
  }

  // ---- monitor: website + GitHub downloads (public data, nothing private sent) ----
  var MON_SITE = "https://mcloviinn777.github.io/printready/", MON_REPO = "mcloviinn777/printready", monBusy = false, monTimer = null;
  var MON_PAGES = [["Home (FR)", ""], ["English", "en/"], ["Arabic", "ar/"], ["Checkout", "checkout/"], ["Download zip", "download/PrintReady_Illustrator.zip"], ["Sitemap", "sitemap.xml"]];
  function monAgo(iso) {
    var m = Math.round((Date.now() - new Date(iso)) / 6e4);
    return m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " days ago";
  }
  function monPage(p) {
    var t0 = performance.now(), url = MON_SITE + p[1];
    return fetch(url + (url.indexOf("?") < 0 ? "?m=" : "&m=") + Date.now(), { method: "HEAD", cache: "no-store" })
      .then(function (r) { return { name: p[0], url: url, ok: r.ok, code: r.status, ms: Math.round(performance.now() - t0) }; })
      .catch(function () { return { name: p[0], url: url, ok: false, code: 0, ms: null }; });
  }
  function monCheck() {
    if (monBusy) return; monBusy = true; $("mRefresh").textContent = "Checking…";
    var gh = "https://api.github.com/repos/" + MON_REPO;
    var site = Promise.all(MON_PAGES.map(monPage)).then(function (res) {
      var up = res.filter(function (r) { return r.ok; }).length, ms = res.filter(function (r) { return r.ms; }).map(function (r) { return r.ms; });
      var avg = ms.length ? Math.round(ms.reduce(function (a, b) { return a + b; }, 0) / ms.length) : null;
      $("mWeb").textContent = up === res.length ? "Online" : up ? "Partly down" : "Down";
      $("mWebSub").textContent = avg ? "average " + avg + " ms" : "no answer";
      $("mUp").textContent = up + " / " + res.length;
      $("mPages").innerHTML = res.map(function (r) {
        return '<div class="mon-row"><span class="pill ' + (r.ok ? "ok" : "bad") + '">' + (r.ok ? "OK" : (r.code || "Error")) + '</span><a href="' + r.url + '" target="_blank" rel="noopener">' + esc(r.name) + '</a><span class="mon-ms">' + (r.ms ? r.ms + " ms" : "–") + "</span></div>";
      }).join("");
    });
    var rel = fetch(gh + "/releases?per_page=30").then(function (r) { if (!r.ok) throw r.status; return r.json(); }).then(function (list) {
      var total = 0, rows = [];
      list.forEach(function (x) { (x.assets || []).forEach(function (a) { total += a.download_count; rows.push([x.tag_name, a.name, a.download_count]); }); });
      var last = null; try { last = localStorage.getItem("pr_mon_dl"); } catch (e) {}
      $("mDl").textContent = total;
      $("mDlNew").textContent = last === null ? "first check" : "+" + Math.max(0, total - (+last));
      try { localStorage.setItem("pr_mon_dl", String(total)); } catch (e) {}
      $("mRel").textContent = list.length ? list[0].tag_name + (list[0].prerelease ? " (test)" : "") : "none";
      $("mFiles").innerHTML = rows.length ? rows.map(function (r) {
        return '<div class="mon-row"><span class="pill">' + esc(r[0]) + '</span><span style="flex:1;word-break:break-all">' + esc(r[1]) + "</span><b>" + r[2] + "</b></div>";
      }).join("") : '<div class="sub">No release files yet</div>';
    }).catch(function () { $("mDl").textContent = "?"; $("mFiles").innerHTML = '<div class="sub">GitHub did not answer (limit of 60 checks per hour). Try again later.</div>'; });
    var repo = fetch(gh).then(function (r) { if (!r.ok) throw r.status; return r.json(); }).then(function (d) {
      $("mStar").textContent = d.stargazers_count; $("mWatch").textContent = d.subscribers_count; $("mFork").textContent = d.forks_count;
      $("mPush").textContent = monAgo(d.pushed_at);
    }).catch(function () {});
    Promise.all([site, rel, repo]).then(function () {
      monBusy = false; $("mRefresh").textContent = "Check now";
      $("mWhen").textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    });
  }
  $("mRefresh").onclick = monCheck;
  Array.prototype.forEach.call(document.querySelectorAll('[data-go="monitor"]'), function (b) {
    b.addEventListener("click", function () { monCheck(); clearInterval(monTimer); monTimer = setInterval(function () { if ($("v-monitor").classList.contains("on") && !document.hidden) monCheck(); }, 5 * 6e4); });
  });

  // master code for the PR Monitor phone app (Keys tab) — shown only here, on this laptop
  $("mShowCode").onclick = function () {
    var b = $("mCodeBox");
    if (!b.hidden) { b.hidden = true; b.textContent = ""; this.textContent = "🔑 Show master code (for the phone app)"; return; }
    if (!LSECRET) { toast("Unlock the admin first"); return; }
    b.textContent = LSECRET; b.hidden = false; this.textContent = "Hide master code";
    try { navigator.clipboard.writeText(LSECRET); toast("Shown and copied"); } catch (e) {}
  };
})();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(function () {});
