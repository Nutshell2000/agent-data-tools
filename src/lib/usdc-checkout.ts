// Pay with USDC: a checkout page for people (21 Nov 2026, the owner: "also we need to take crypto payments", then "do it
// all"). The USDC packs (/credits/usdc/<dollars>, lib/usdc-credits.ts) already sell a prepaid key over x402, but only to
// clients that speak x402. This page lets a person pay one from their own browser wallet: it reads the live 402 terms,
// asks the WALLET to sign a one-time USDC transfer authorization (EIP-3009 TransferWithAuthorization on Base), sends the
// signed payment to the same pack URL and shows the key. Rules: no account, the buyer always gets the key (the pack
// route issues it only after settlement), nothing is ever signed or held by us, no wallet library or tracker from a CDN,
// and the page says exactly what is signed. Packs only; plans stay card-only.

import { USDC_PACKS, usdcPackPath } from "./credits";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** The networks this page pays on: Base mainnet only (the cheapest USDC transfer and the one every major wallet holds). */
export const USDC_CHECKOUT_NETWORK = "eip155:8453";

export function usdcCheckoutPage(origin: string): string {
  const packs = USDC_PACKS.map((p) => ({ usd: p.usdCents / 100, credits: p.credits, path: usdcPackPath(p) }));
  const buttons = packs.map((p) => `<button class="pack" type="button" data-path="${esc(p.path)}" data-usd="${p.usd}">$${p.usd}: ${p.credits.toLocaleString("en-US")} credits</button>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pay with USDC | Glyphcall</title><meta name="description" content="Buy a prepaid Glyphcall key with USDC from your own wallet on Base. No account.">
<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer">
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:40rem;margin:2rem auto;padding:0 16px;color:#1b1b1b;background:#fff}
button{font:inherit;padding:.6rem 1rem;border:1px solid #1b1b1b;border-radius:8px;background:#fff;color:inherit;cursor:pointer;margin:.25rem .5rem .25rem 0}
button.pack[aria-pressed="true"]{background:#1b1b1b;color:#fff}button:disabled{opacity:.5;cursor:default}
#go{background:#0b5;color:#fff;border-color:#0b5}a.studio{display:inline-block;padding:.6rem 1rem;border-radius:8px;background:#0b5;color:#fff;text-decoration:none;font-weight:600}.box{border:1px solid #ccc;border-radius:10px;padding:12px 14px;margin:14px 0}
pre{background:#f2f2f2;padding:.75rem;border-radius:6px;white-space:pre-wrap;overflow-wrap:anywhere}.err{color:#b00020}.muted{color:#555;font-size:14px}
label{display:block;margin-top:10px;font-size:14px}input{font:inherit;width:100%;padding:8px;border:1px solid #ccc;border-radius:6px;box-sizing:border-box}
@media (prefers-color-scheme:dark){body{background:#151515;color:#eee}button{background:#151515;border-color:#eee}button.pack[aria-pressed="true"]{background:#eee;color:#151515}.box{border-color:#444}pre{background:#262626}.muted{color:#aaa}input{background:#151515;color:#eee;border-color:#444}}</style></head>
<body><main>
<h1>Pay with USDC</h1>
<p class="muted">Paying by card is quickest: <a href="${esc(origin)}/credits">buy by card</a>. This page is for paying from your own USDC wallet instead.</p>
<p>Buy a prepaid key with USDC on Base from your own wallet (MetaMask, Coinbase Wallet, Rabby or any browser wallet). No account. The key works for every Glyphcall tool and for transcription; it is shown on this page right after payment.</p>
<div id="packs">${buttons}</div>
<label for="topup">Already have a key? Paste it to add the credits to it (optional)</label>
<input id="topup" autocomplete="off" spellcheck="false" placeholder="adt_...">
<div class="box" id="terms" hidden></div>
<p class="muted" id="consent">Your key and credits are delivered at once. By paying you ask for immediate delivery and give up the 14-day right of withdrawal.</p>
<button id="go" type="button" disabled>Pay with USDC</button>
<p id="status" class="muted" role="status" aria-live="polite"></p>
<div id="done" hidden><h2>Your key</h2><pre id="key"></pre><button id="copy" type="button">Copy</button>
<p><a id="studio" class="studio" href="https://voice.glyphcall.com/studio" hidden>Open Studio with this key</a></p>
<p><strong>Save it now.</strong> Anyone with the key can spend its credits. In Studio it works as your Pro code: hosted voices, long recordings and every Pro tool. In code, send it as <code>Authorization: Bearer &lt;key&gt;</code> on any tool.</p></div>
<p class="muted">What happens: your wallet signs one USDC transfer authorization (EIP-3009) for the exact amount shown, to the address shown, valid for a few minutes. Nothing is taken unless the key is issued; if anything fails, nothing is charged. This page never sees your private key or seed phrase and never asks for it. Prefer a card? <a href="${esc(origin)}/credits">Buy by card</a>.</p>
</main>
<script>
(function () {
  var NETWORK = ${JSON.stringify(USDC_CHECKOUT_NETWORK)}, CHAIN_HEX = "0x2105";
  var $ = function (id) { return document.getElementById(id); };
  var ev = function (name) { try { window.dispatchEvent(new CustomEvent("gc-ev", { detail: name })); } catch (e) {} };
  var status = function (msg, err) { $("status").textContent = msg; $("status").className = err ? "err" : "muted"; };
  var chosen = null, terms = null, accept = null;
  ev("usdc_page");
  // A wallet announced through EIP-6963 is preferred; window.ethereum is the fallback.
  var wallets = [];
  window.addEventListener("eip6963:announceProvider", function (e) { if (e.detail && e.detail.provider) wallets.push(e.detail.provider); });
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  var provider = function () { return wallets[0] || window.ethereum || null; };
  var b64 = function (s) { var bytes = new TextEncoder().encode(s), bin = ""; for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]); return btoa(bin); };
  var unb64 = function (s) { var bin = atob(s), bytes = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return new TextDecoder().decode(bytes); };
  var headersFor = function () { var h = { accept: "application/json" }; var k = $("topup").value.trim(); if (k) h["x-api-key"] = k; return h; };
  var usd = function (atomic) { return (Number(atomic) / 1e6).toFixed(2); };
  document.querySelectorAll("button.pack").forEach(function (b) {
    b.addEventListener("click", function () {
      document.querySelectorAll("button.pack").forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
      b.setAttribute("aria-pressed", "true");
      chosen = b.getAttribute("data-path"); terms = null; accept = null; $("go").disabled = true; $("terms").hidden = true;
      status("Reading the payment terms...");
      fetch(chosen, { headers: headersFor() }).then(function (r) {
        var pr = r.headers.get("payment-required");
        return r.json().catch(function () { return {}; }).then(function (body) {
          if (r.status !== 402 || !pr) throw new Error((body && body.error) || ("unexpected answer " + r.status));
          terms = JSON.parse(unb64(pr));
          accept = (terms.accepts || []).filter(function (a) { return a.network === NETWORK && a.scheme === "exact"; })[0];
          if (!accept || !accept.extra || !accept.extra.name) throw new Error("this pack is not offered in USDC on Base right now");
          var t = $("terms"); t.textContent = "";
          var line = function (label, value) { var p = document.createElement("div"); var s = document.createElement("strong"); s.textContent = label + ": "; p.appendChild(s); p.appendChild(document.createTextNode(value)); t.appendChild(p); };
          line("Amount", usd(accept.amount) + " USDC"); line("Network", "Base"); line("Paid to", accept.payTo); line("Credits", String(body.credits || ""));
          t.hidden = false; $("go").disabled = false; status("Ready. Your wallet will ask you to sign.");
        });
      }).catch(function (e) { status("Could not read the terms: " + e.message + ". Nothing was charged.", true); });
    });
  });
  $("go").addEventListener("click", function () {
    var eth = provider();
    if (!eth) { status("No browser wallet found. Install MetaMask, Coinbase Wallet or Rabby, or buy by card.", true); return; }
    $("go").disabled = true;
    var from;
    eth.request({ method: "eth_requestAccounts" }).then(function (accounts) {
      from = accounts && accounts[0]; if (!from) throw new Error("no account selected");
      ev("usdc_connect");
      return eth.request({ method: "eth_chainId" });
    }).then(function (chain) {
      if (chain === CHAIN_HEX) return null;
      return eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN_HEX }] });
    }).then(function () {
      var now = Math.floor(Date.now() / 1000);
      var nonce = "0x" + Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(32)), function (x) { return x.toString(16).padStart(2, "0"); }).join("");
      var authorization = { from: from, to: accept.payTo, value: String(accept.amount), validAfter: "0", validBefore: String(now + Number(accept.maxTimeoutSeconds || 300)), nonce: nonce };
      var typed = {
        types: {
          EIP712Domain: [{ name: "name", type: "string" }, { name: "version", type: "string" }, { name: "chainId", type: "uint256" }, { name: "verifyingContract", type: "address" }],
          TransferWithAuthorization: [{ name: "from", type: "address" }, { name: "to", type: "address" }, { name: "value", type: "uint256" }, { name: "validAfter", type: "uint256" }, { name: "validBefore", type: "uint256" }, { name: "nonce", type: "bytes32" }],
        },
        primaryType: "TransferWithAuthorization",
        domain: { name: accept.extra.name, version: accept.extra.version, chainId: 8453, verifyingContract: accept.asset },
        message: authorization,
      };
      status("Sign the USDC authorization in your wallet...");
      return eth.request({ method: "eth_signTypedData_v4", params: [from, JSON.stringify(typed)] }).then(function (signature) {
        ev("usdc_signed");
        status("Paying and issuing your key...");
        var payment = { x402Version: 2, payload: { authorization: authorization, signature: signature }, extensions: terms.extensions, resource: terms.resource, accepted: accept };
        var h = headersFor(); h["payment-signature"] = b64(JSON.stringify(payment));
        return fetch(chosen, { headers: h });
      });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (body) {
        if (!r.ok) throw new Error((body && body.error) || ("the payment was not accepted (" + r.status + ")"));
        ev("usdc_key_shown");
        $("done").hidden = false;
        if (body.apiKey) { $("key").textContent = body.apiKey; status("Paid. Your key is below."); var s = $("studio"); s.href = "https://voice.glyphcall.com/studio#k=" + encodeURIComponent(body.apiKey); s.hidden = false; }
        else { $("key").textContent = "Credits added to your existing key."; $("copy").hidden = true; status("Paid. The credits were added to your key."); }
        if (body.creditsPending) status("Paid. The credits are being written and appear at your next balance check; keep this page's key.");
      });
    }).catch(function (e) {
      $("go").disabled = false;
      var msg = e && e.message ? e.message : String(e);
      if (e && e.code === 4001) msg = "you declined in your wallet";
      status("Not completed: " + msg + ". Nothing was charged.", true);
    });
  });
  $("copy").addEventListener("click", function () { var t = $("key").textContent; if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { status("Key copied."); }); });
})();
</script></body></html>`;
}
