// The master code is stored only in encrypted form, locked by a PIN you choose (PBKDF2-SHA256, 600 000 rounds, then AES-256-GCM).
// Print Ready Admin and PR Monitor each keep their own locked copy on their own device.
window.PRVault = function (boxKey, oldKey) {
  var LPUB = "9b0aecae8908b09568a1bd750f708530c95856578dbda3a407cc181843549792", ROUNDS = 600000, te = new TextEncoder();
  function get(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function hex(b) { return Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
  function b64(b) { return btoa(String.fromCharCode.apply(null, new Uint8Array(b))); }
  function un64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  function aes(pin, salt) {
    return crypto.subtle.importKey("raw", te.encode(pin), "PBKDF2", false, ["deriveKey"]).then(function (k) {
      return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: salt, iterations: ROUNDS }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    });
  }
  var V = {
    MIN: 8, IDLE: 15 * 60000,
    // a copy locked for an older master code no longer counts
    has: function () { try { return JSON.parse(get(boxKey)).p === LPUB.slice(0, 16); } catch (e) { return false; } },
    // master code left unprotected by the previous version
    old: function () { var v = get(oldKey); return v && V.matches(v) ? v : ""; },
    // right master code = it gives the public key that the extension knows
    matches: function (v) { return hex(nacl.sign.keyPair.fromSeed(nacl.hash(te.encode("PR-ED25519-v1|" + v)).subarray(0, 32)).publicKey) === LPUB; },
    seal: function (secret, pin) {
      var s = crypto.getRandomValues(new Uint8Array(16)), i = crypto.getRandomValues(new Uint8Array(12));
      return aes(pin, s).then(function (k) { return crypto.subtle.encrypt({ name: "AES-GCM", iv: i }, k, te.encode(secret)); }).then(function (c) {
        localStorage.setItem(boxKey, JSON.stringify({ v: 1, p: LPUB.slice(0, 16), s: b64(s), i: b64(i), c: b64(c) })); localStorage.removeItem(oldKey);
      });
    },
    open: function (pin) {
      var o = JSON.parse(get(boxKey));
      return aes(pin, un64(o.s)).then(function (k) { return crypto.subtle.decrypt({ name: "AES-GCM", iv: un64(o.i) }, k, un64(o.c)); }).then(function (b) { return new TextDecoder().decode(b); });
    },
    forget: function () { try { localStorage.removeItem(boxKey); localStorage.removeItem(oldKey); } catch (e) {} },
    // calls lock() after 15 minutes without a touch or a key
    watch: function (lock) {
      var last = Date.now(); ["pointerdown", "keydown"].forEach(function (e) { document.addEventListener(e, function () { if (Date.now() - last > V.IDLE) lock(); last = Date.now(); }, true); });
      function check() { if (Date.now() - last > V.IDLE) { last = Date.now(); lock(); } }
      setInterval(check, 30000); document.addEventListener("visibilitychange", check);
    },
    // One box, three steps: PIN / master code / choose a PIN. ui = { say(title), hint(text), field(isCode), value(), clear(), again(show, text), done(secret), tries(text) }
    steps: function (ui) {
      var mode, secret = "", first = "", bad = 0, busy = false;
      function go(m) { mode = m; ui.clear(); ui.hint("");
        ui.say(m === "pin" ? "Type your PIN to unlock." : m === "master" ? "Type your master code. You then choose a PIN, and the code is locked with it on this device." : m === "new" ? "Choose a PIN: at least " + V.MIN + " letters or digits. You type it instead of the master code." : "Type the same PIN again.");
        ui.field(m === "master"); ui.again(m === "pin", "Forgot the PIN? Use the master code"); }
      function start() { secret = V.old(); go(V.has() ? "pin" : secret ? "new" : "master"); }
      return {
        start: start,
        forgot: function () { go("master"); },
        submit: function () {
          var v = ui.value(); if (!v || busy) return;
          if (mode === "pin") { busy = true; ui.hint("…");
            // every wrong PIN makes the next try slower
            setTimeout(function () { V.open(v).then(function (s) { bad = 0; busy = false; ui.clear(); ui.hint(""); ui.done(s); }, function () { bad++; busy = false; ui.hint("Wrong PIN"); ui.clear(); }); }, bad > 2 ? Math.min(30000, 1000 * Math.pow(2, bad - 2)) : 0); }
          else if (mode === "master") { var ok = ui.tries(v).filter(V.matches)[0]; if (!ok) { ui.hint("Wrong code"); return; } secret = ok; go("new"); }
          else if (mode === "new") { if (v.length < V.MIN) { ui.hint("Too short: at least " + V.MIN + " characters."); return; } if (/^(.)\1+$|^0?123456789?0?$/.test(v)) { ui.hint("Too easy to guess."); return; } first = v; go("again"); }
          else { if (v !== first) { go("new"); ui.hint("The two PINs were different. Start again."); return; } busy = true; ui.hint("…");
            V.seal(secret, v).then(function () { busy = false; first = ""; var s = secret; secret = ""; ui.clear(); ui.hint(""); ui.done(s); }, function () { busy = false; ui.hint("Could not save on this device."); }); }
        }
      };
    }
  };
  // ---- Face ID / passkey unlock (WebAuthn + PRF). Optional, sits on top of the PIN. ----
  var faceKey = boxKey + "_face";
  function deriveFace(credId) {
    var chal = crypto.getRandomValues(new Uint8Array(32));
    return navigator.credentials.get({ publicKey: {
      challenge: chal, rpId: location.hostname,
      allowCredentials: [{ type: "public-key", id: credId, transports: ["internal"] }],
      userVerification: "required", timeout: 60000,
      extensions: { prf: { eval: { first: te.encode("PR-ADMIN-FACE") } } }
    } }).then(function (assn) {
      var r = assn.getClientExtensionResults();
      if (!r || !r.prf || !r.prf.results || !r.prf.results.first) throw new Error("no-prf");
      return crypto.subtle.importKey("raw", new Uint8Array(r.prf.results.first).slice(0, 32), { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
    });
  }
  V.faceSupported = function () { return !!(window.isSecureContext && window.PublicKeyCredential && navigator.credentials && navigator.credentials.create); };
  V.faceHas = function () { try { return JSON.parse(get(faceKey)).p === LPUB.slice(0, 16); } catch (e) { return false; } };
  V.faceForget = function () { try { localStorage.removeItem(faceKey); } catch (e) {} };
  // Seal the secret behind a platform passkey (Face ID). Needs the secret, so call it just after an unlock.
  V.faceEnable = function (secret) {
    var chal = crypto.getRandomValues(new Uint8Array(32)), uid = crypto.getRandomValues(new Uint8Array(16));
    return navigator.credentials.create({ publicKey: {
      rp: { id: location.hostname, name: "Print Ready Admin" },
      user: { id: uid, name: "print-ready-admin", displayName: "Print Ready Admin" },
      challenge: chal,
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" },
      timeout: 60000, attestation: "none", extensions: { prf: {} }
    } }).then(function (cred) {
      var credId = new Uint8Array(cred.rawId);
      return deriveFace(credId).then(function (key) {
        var iv = crypto.getRandomValues(new Uint8Array(12));
        return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, te.encode(secret)).then(function (c) {
          localStorage.setItem(faceKey, JSON.stringify({ p: LPUB.slice(0, 16), id: b64(credId), i: b64(iv), c: b64(c) }));
          return true;
        });
      });
    });
  };
  V.faceOpen = function () {
    var o = JSON.parse(get(faceKey));
    return deriveFace(un64(o.id)).then(function (key) {
      return crypto.subtle.decrypt({ name: "AES-GCM", iv: un64(o.i) }, key, un64(o.c));
    }).then(function (b) { return new TextDecoder().decode(b); });
  };
  return V;
};
