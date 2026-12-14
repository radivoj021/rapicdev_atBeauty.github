/* =====================================================================
   Chat za zakazivanje – AT Beauty Studio Ana Topalović
   Vodi klijentkinju korak po korak: tretman → dan → slobodan termin →
   podaci → potvrda. Koristi ISTI API kao forma na sajtu
   (api/sadrzaj.php, api/rezervacije.php), pa važe ista pravila:
   radno vreme, bez preklapanja, status „Na čekanju”, mejl i push salonu.
   Bez servera (pregled) radi u probnom režimu sa izmišljenim terminima.
   ===================================================================== */
(() => {
  if (window.__atChat) return; window.__atChat = true;

  const API = 'api/';
  const KEY = 'at_rez_list';                       // isto kao index.html i moje-rezervacije.html
  const DANI = ['nedelja', 'ponedeljak', 'utorak', 'sreda', 'četvrtak', 'petak', 'subota'];
  const DN = ['Ned', 'Pon', 'Uto', 'Sre', 'Čet', 'Pet', 'Sub'];
  const MES = ['januar', 'februar', 'mart', 'april', 'maj', 'jun', 'jul', 'avgust', 'septembar', 'oktobar', 'novembar', 'decembar'];
  const DANA_UNAPRED = 60;

  // podrazumevani podaci (dok se ne učitaju iz CMS-a, i u probnom režimu)
  let SVCS = [
    { n: 'Dubinsko čišćenje lica', d: 75, p: 3500 }, { n: 'Hidratantni tretman', d: 60, p: 3000 },
    { n: 'Anti-age tretman', d: 75, p: 4500 }, { n: 'Hemijski piling', d: 45, p: 4000 },
    { n: 'LED terapija', d: 30, p: 1500 }, { n: 'Tretman za aknoznu kožu', d: 75, p: 3800 },
    { n: 'Masaža lica', d: 30, p: 2000 }, { n: 'Konsultacije i analiza kože', d: 20, p: 0 }
  ];
  let HOURS = { 1: [540, 1200], 2: [540, 1200], 3: [540, 1200], 4: [540, 1200], 5: [540, 1200], 6: [540, 900] };
  let CLOSED = new Set();
  let TEL = '';
  let demo = false;                                 // probni režim – SAMO u pregledu (nikad na pravom sajtu)
  let nedostupno = false;                           // pravi sajt, a server trenutno ne odgovara
  // pregled = artefakt / lokalni fajl (u index.html je BOOKING_ENDPOINT prazan); na pravom sajtu se NIKAD ne glumi zakazivanje
  const PREGLED = false;   // nema više probnog režima: chat nikad ne glumi zakazivanje

  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const rsd = n => n ? n.toLocaleString('de-DE') + ' RSD' : 'besplatno';
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const m2t = m => `${String(m / 60 | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const t2m = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const danTxt = d => `${DANI[d.getDay()]}, ${d.getDate()}. ${MES[d.getMonth()]}`;
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // ---------- podaci sa servera ----------
  const ucitaj = () => fetch(API + 'sadrzaj.php', { cache: 'no-store' }).then(r => { if (!r.ok) throw 0; return r.json(); }).then(c => {
    nedostupno = false;
    if (Array.isArray(c.usluge) && c.usluge.length) SVCS = c.usluge.map(u => ({ n: u.naziv, d: +u.trajanje, p: +u.cena }));
    if (c.radno_vreme) { HOURS = {}; for (const [d, v] of Object.entries(c.radno_vreme)) if (v) HOURS[+d] = [t2m(v[0]), t2m(v[1])]; }
    CLOSED = new Set(c.neradni || []);
    TEL = (c.kontakt && c.kontakt.telefon) || '';
  }).catch(() => { if (PREGLED) demo = true; else nedostupno = true; });
  let sadrzaj = ucitaj();

  const BUSY = {};
  async function zauzeto(d) {
    const k = ymd(d);
    if (BUSY[k]) return BUSY[k];
    if (demo) {                                        // probni režim: nekoliko izmišljenih zauzetih termina
      let s = d.getDate() * 7 + d.getMonth() * 13; const out = [];
      for (let i = 0; i < 4; i++) { s = (s * 37 + 11) % 97; const a = 540 + (s % 18) * 30; out.push([a, a + 60]); }
      return BUSY[k] = out;
    }
    try { const r = await fetch(API + 'rezervacije.php?zauzeto=' + k, { cache: 'no-store' }); const j = await r.json(); return BUSY[k] = j.busy || []; }
    catch (_) { return []; }
  }
  async function slobodni(d, dur) {
    const h = HOURS[d.getDay()]; if (!h || CLOSED.has(ymd(d))) return [];
    const B = await zauzeto(d), out = [], granica = Date.now() + 3600e3, trajanje = Math.max(30, dur);
    for (let m = h[0]; m + trajanje <= h[1]; m += 30) {
      const t = new Date(d); t.setHours(0, m, 0, 0);
      if (t.getTime() < granica) continue;
      if (B.some(([a, b]) => m < b && a < m + trajanje)) continue;
      out.push(m2t(m));
    }
    return out;
  }

  // ---------- izgled ----------
  const css = `
  .atc-fab{position:fixed;right:18px;bottom:22px;z-index:70;display:flex;align-items:center;gap:10px;border:0;cursor:pointer;
    background:linear-gradient(135deg,#c48d93,#a0636b);color:#fff;border-radius:30px;padding:14px 20px 14px 16px;font:600 15px/1 Lato,system-ui,sans-serif;
    box-shadow:0 10px 26px rgba(120,60,70,.35);transition:transform .2s,box-shadow .2s}
  .atc-fab:hover{transform:translateY(-2px);box-shadow:0 14px 30px rgba(120,60,70,.4)}
  .atc-fab svg{width:24px;height:24px;flex:none}
  .atc-fab .atc-dot{position:absolute;top:6px;left:34px;width:10px;height:10px;border-radius:50%;background:#7bd389;box-shadow:0 0 0 2px #b5757d}
  .atc-fab[hidden]{display:none}
  @media (max-width:1000px){.atc-fab{bottom:calc(92px + env(safe-area-inset-bottom));right:14px;padding:14px}.atc-fab .atc-lbl{display:none}.atc-fab .atc-dot{left:auto;right:8px}}
  /* telefon: dugme za poziv iznad chata; oba malo upadljivija (beli okvir + jača senka) */
  .atc-call{display:none}
  @media (max-width:1000px){
    .atc-fab,.atc-call{border:2px solid #fff;box-shadow:0 10px 24px rgba(120,60,70,.42),0 0 0 5px rgba(181,117,125,.16)}
    .atc-fab{padding:13px}
    .atc-call{position:fixed;right:14px;bottom:calc(92px + 54px + 14px + env(safe-area-inset-bottom));z-index:70;display:flex;align-items:center;justify-content:center;
      width:54px;height:54px;border-radius:50%;color:#fff;text-decoration:none;background:linear-gradient(135deg,#c48d93,#a0636b);transition:transform .2s}
    .atc-call svg{width:24px;height:24px}
    .atc-call:active,.atc-fab:active{transform:scale(.94)}
    html.atc-open .atc-call{display:none}
  }
  .atc-win{position:fixed;right:18px;bottom:22px;z-index:80;width:380px;height:min(640px,calc(100vh - 44px));display:flex;flex-direction:column;
    background:#fdf7f6;border-radius:22px;overflow:hidden;box-shadow:0 24px 60px rgba(80,40,46,.32);font-family:Lato,system-ui,sans-serif;color:#2f2622;
    transform-origin:bottom right;animation:atcIn .22s ease-out}
  .atc-win[hidden]{display:none}
  @keyframes atcIn{from{opacity:0;transform:translateY(14px) scale(.96)}to{opacity:1;transform:none}}
  @media (max-width:600px){.atc-win{inset:0;width:auto;height:100%;height:100dvh;border-radius:0}}
  .atc-head{display:flex;align-items:center;gap:12px;padding:14px 14px 14px 16px;background:linear-gradient(90deg,#b5757d,#c48d93);color:#fff}
  .atc-ava{width:42px;height:42px;border-radius:50%;background:#fbe3e3;color:#a0636b;display:grid;place-items:center;font:600 18px Georgia,serif;flex:none}
  .atc-head b{display:block;font-size:16px}.atc-head small{font-size:12.5px;opacity:.9}
  .atc-x{margin-left:auto;width:40px;height:40px;border:0;border-radius:12px;background:rgba(255,255,255,.18);color:#fff;font-size:22px;cursor:pointer}
  .atc-body{flex:1;overflow-y:auto;padding:16px 14px 8px;display:flex;flex-direction:column;gap:10px;scroll-behavior:smooth}
  .atc-m{max-width:86%;padding:10px 14px;border-radius:18px;font-size:15px;line-height:1.45;white-space:pre-line;animation:atcIn .18s ease-out}
  .atc-m.bot{align-self:flex-start;background:#fff;border:1px solid #f0dcdc;border-bottom-left-radius:6px}
  .atc-m.ja{align-self:flex-end;background:#b5757d;color:#fff;border-bottom-right-radius:6px}
  .atc-m.err{background:#fdf0f0;border-color:#efc3c3;color:#8a2323}
  .atc-m a{color:#a0636b;font-weight:700}
  .atc-typing{align-self:flex-start;background:#fff;border:1px solid #f0dcdc;border-radius:18px;padding:12px 16px;display:flex;gap:5px}
  .atc-typing i{width:7px;height:7px;border-radius:50%;background:#c9a6aa;animation:atcB 1s infinite}.atc-typing i:nth-child(2){animation-delay:.15s}.atc-typing i:nth-child(3){animation-delay:.3s}
  @keyframes atcB{0%,60%,100%{transform:none;opacity:.5}30%{transform:translateY(-4px);opacity:1}}
  .atc-opts{display:flex;flex-wrap:wrap;gap:8px;align-self:stretch}
  .atc-win button,.atc-win small{text-decoration:none!important;text-transform:none!important;letter-spacing:normal!important}
  .atc-o{border:1.5px solid #e6c4c7;background:#fff;color:#7c4750;border-radius:14px;padding:10px 13px;font:600 14px Lato,system-ui,sans-serif;cursor:pointer;text-align:left;min-height:44px}
  .atc-o:hover{background:#fbeeee}
  .atc-o small{display:block;font-weight:400;color:#8d777a;font-size:12.5px;margin-top:2px}
  .atc-o.sel{background:#b5757d;border-color:#b5757d;color:#fff}.atc-o.sel small{color:#fbe3e3}
  .atc-o.full{flex:1 1 100%}
  .atc-o.main{background:#b5757d;border-color:#b5757d;color:#fff;text-align:center;flex:1 1 100%}
  .atc-o.main:disabled{opacity:.45;cursor:not-allowed}
  .atc-o.slot{min-width:72px;text-align:center}
  .atc-o.day{min-width:88px;text-align:center}
  .atc-o:disabled{cursor:default}
  .atc-sum{align-self:stretch;background:#fff;border:1px solid #f0dcdc;border-radius:16px;padding:14px 16px;font-size:14.5px}
  .atc-sum div{display:flex;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px dashed #f1e1e1}
  .atc-sum div:last-child{border:0}.atc-sum span{color:#8d777a}.atc-sum b{text-align:right}
  .atc-foot{display:flex;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom));border-top:1px solid #f0dcdc;background:#fff}
  .atc-foot input{flex:1;min-width:0;border:1.5px solid #ecd5d7;border-radius:14px;padding:12px 14px;font:16px Lato,system-ui,sans-serif;background:#fdf7f6;color:#2f2622}
  .atc-foot input:focus{outline:none;border-color:#b5757d}
  .atc-foot input:disabled{background:#f6eeee}
  .atc-send{width:48px;border:0;border-radius:14px;background:#b5757d;color:#fff;cursor:pointer;display:grid;place-items:center}
  .atc-send:disabled{opacity:.4;cursor:default}.atc-send svg{width:20px;height:20px}
  .atc-demo{font-size:11.5px;text-align:center;color:#8d777a;padding:4px 10px 0}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const ICO_CHAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z"/><path d="M8.5 11h7M8.5 14h4.5"/></svg>';
  const ICO_SEND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/></svg>';

  const fab = document.createElement('button');
  fab.className = 'atc-fab'; fab.type = 'button'; fab.setAttribute('aria-label', 'Zakažite termin preko chata');
  fab.innerHTML = ICO_CHAT + '<span class="atc-lbl">Zakažite preko chata</span><span class="atc-dot"></span>';
  const win = document.createElement('section');
  win.className = 'atc-win'; win.hidden = true; win.setAttribute('role', 'dialog'); win.setAttribute('aria-label', 'Zakazivanje termina');
  win.innerHTML = `<div class="atc-head"><div class="atc-ava">AT</div><div><b>Zakazivanje termina</b><small>AT Beauty Studio · odgovara odmah</small></div>
    <button class="atc-x" type="button" aria-label="Zatvori chat">×</button></div>
    <div class="atc-body" aria-live="polite"></div>
    <form class="atc-foot" novalidate><input type="text" autocomplete="off" placeholder="Izaberite opciju iznad…" disabled aria-label="Vaš odgovor"><button class="atc-send" type="submit" disabled aria-label="Pošalji">${ICO_SEND}</button></form>`;
  // dugme za poziv (samo na telefonu) – broj se uzima iz dugmeta „Pozovite nas” na sajtu, pa prati izmene iz admina
  const call = document.createElement('a');
  call.className = 'atc-call'; call.setAttribute('aria-label', 'Pozovite salon');
  call.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>';
  const telHref = () => { const t = document.getElementById('sbCall') || document.querySelector('a[href^="tel:"]'); return t ? t.getAttribute('href') : ''; };
  call.href = telHref() || 'tel:';
  call.addEventListener('pointerdown', () => { const h = telHref(); if (h) call.href = h; });
  if (!telHref()) call.style.display = 'none';
  document.body.append(call, fab, win);
  const body = win.querySelector('.atc-body'), form = win.querySelector('form'), inp = form.querySelector('input'), sendBtn = form.querySelector('button');

  // ---------- poruke ----------
  const dole = () => { body.scrollTop = body.scrollHeight; };
  function poruka(tekst, ko = 'bot', klasa = '') {
    const m = document.createElement('div'); m.className = `atc-m ${ko} ${klasa}`;
    if (ko === 'bot') m.innerHTML = tekst; else m.textContent = tekst;
    body.appendChild(m); dole(); return m;
  }
  async function bot(tekst, klasa) {
    const t = document.createElement('div'); t.className = 'atc-typing'; t.innerHTML = '<i></i><i></i><i></i>';
    body.appendChild(t); dole(); await sleep(450); t.remove(); return poruka(tekst, 'bot', klasa);
  }
  function opcije(lista, { vise = false, dalje = 'Dalje' } = {}) {
    return new Promise(res => {
      const box = document.createElement('div'); box.className = 'atc-opts'; const izabrano = new Set();
      let btnDalje = null;
      const zavrsi = val => { box.remove(); res(val); };   // izbor ostaje kao poruka korisnice, dugmad nestaju
      lista.forEach((o, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'atc-o ' + (o.cls || '');
        b.innerHTML = esc(o.t) + (o.s ? `<small>${esc(o.s)}</small>` : '');
        b.onclick = () => {
          if (vise && !o.akcija) { izabrano.has(i) ? izabrano.delete(i) : izabrano.add(i); b.classList.toggle('sel'); btnDalje.disabled = !izabrano.size; btnDalje.textContent = izabrano.size ? `${dalje} (${izabrano.size})` : dalje; return; }
          b.classList.add('sel'); zavrsi(o.v !== undefined ? o.v : o);
        };
        box.appendChild(b);
      });
      if (vise) {
        btnDalje = document.createElement('button'); btnDalje.type = 'button'; btnDalje.className = 'atc-o main'; btnDalje.textContent = dalje; btnDalje.disabled = true;
        btnDalje.onclick = () => zavrsi([...izabrano].map(i => lista[i].v));
        box.appendChild(btnDalje);
      }
      body.appendChild(box); dole();
    });
  }
  function unos(placeholder, tip = 'text', autoc = 'off') {
    return new Promise(res => {
      inp.disabled = false; sendBtn.disabled = false; inp.value = ''; inp.type = tip; inp.placeholder = placeholder; inp.autocomplete = autoc;
      inp.inputMode = tip === 'tel' ? 'tel' : tip === 'email' ? 'email' : 'text';
      setTimeout(() => inp.focus(), 50);
      form.onsubmit = e => { e.preventDefault(); const v = inp.value.trim(); if (!v) return; inp.disabled = true; sendBtn.disabled = true; inp.placeholder = 'Izaberite opciju iznad…'; poruka(v, 'ja'); res(v); };
    });
  }
  const capWords = s => s.toLowerCase().replace(/(^|[\s\-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());

  // ---------- razgovor ----------
  let traje = false;
  async function razgovor() {
    if (traje) return; traje = true; body.innerHTML = '';
    await sadrzaj;
    if (nedostupno) { sadrzaj = ucitaj(); await sadrzaj; }   // još jedan pokušaj
    if (nedostupno) {
      const pozovi = TEL ? ` ili nas pozovite na <a href="tel:${esc(TEL.replace(/[^\d+]/g, ''))}">${esc(TEL)}</a>` : ' ili nas pozovite';
      await bot(`Trenutno ne mogu da učitam slobodne termine – nema veze sa serverom. Proverite internet i pokušajte ponovo${pozovi}.`, 'err');
      await opcije([{ t: 'Pokušaj ponovo', cls: 'main', v: true }]);
      traje = false; return razgovor();
    }
    if (demo) { const d = document.createElement('div'); d.className = 'atc-demo'; d.textContent = 'Probni prikaz – termini su izmišljeni, ništa se ne zakazuje.'; body.appendChild(d); }
    await bot('Zdravo! 👋 Za par koraka pronaći ćemo vam slobodan termin.\nKoji tretman želite? Možete izabrati i više.');
    const izbor = await opcije(SVCS.map(s => ({ t: s.n, s: `~${s.d} min · ${rsd(s.p)}`, v: s })), { vise: true });
    poruka(izbor.map(s => s.n).join(', '), 'ja');
    const dur = izbor.reduce((a, s) => a + s.d, 0), cena = izbor.reduce((a, s) => a + s.p, 0);
    if (izbor.length > 1) await bot(`Ukupno trajanje je oko ${dur} min, cena ${rsd(cena)}.`);

    // izbor dana i termina (vraća se ovde kad je termin u međuvremenu zauzet)
    let dan, vreme, pocetak = new Date(); pocetak.setHours(0, 0, 0, 0);
    let ime = null, tel = null, email = null, nap = '';   // pitaju se samo jednom
    biranje: while (true) {
      await bot('Koji dan vam odgovara? Prikazujem dane kada imamo slobodno.');
      const dani = []; let d = new Date(pocetak), probano = 0;
      const kraj = new Date(); kraj.setHours(0, 0, 0, 0); kraj.setDate(kraj.getDate() + DANA_UNAPRED);
      while (dani.length < 6 && d <= kraj && probano < 40) {
        const kopija = new Date(d); probano++;
        if (HOURS[kopija.getDay()] && !CLOSED.has(ymd(kopija))) { const s = await slobodni(kopija, dur); if (s.length) dani.push({ d: kopija, s }); }
        d.setDate(d.getDate() + 1);
      }
      if (!dani.length) { await bot(`Nažalost, u narednom periodu nema slobodnih termina za ovo trajanje.${TEL ? ` Pozovite nas na <a href="tel:${esc(TEL.replace(/[^\d+]/g, ''))}">${esc(TEL)}</a>.` : ''}`); traje = false; return krajOpcije(); }
      const danas = new Date(); danas.setHours(0, 0, 0, 0);
      const sutra = new Date(danas); sutra.setDate(sutra.getDate() + 1);
      const opc = dani.map(x => ({ t: x.d.getTime() === danas.getTime() ? 'Danas' : x.d.getTime() === sutra.getTime() ? 'Sutra' : `${DN[x.d.getDay()]} ${x.d.getDate()}.${x.d.getMonth() + 1}.`, s: `${x.s.length} ${x.s.length === 1 ? 'termin' : 'termina'}`, cls: 'day', v: x }));
      opc.push({ t: 'Kasnije ›', cls: 'day', akcija: 1, v: 'dalje' });
      const izDan = await opcije(opc);
      if (izDan === 'dalje') { poruka('Kasniji dani', 'ja'); pocetak = new Date(dani[dani.length - 1].d); pocetak.setDate(pocetak.getDate() + 1); continue; }
      dan = izDan.d; poruka(danTxt(dan), 'ja');
      while (true) {
        const sl = await slobodni(dan, dur);
        if (!sl.length) { await bot('Za taj dan više nema slobodnih termina. Izaberite drugi dan.'); continue biranje; }
        await bot(`Slobodni termini – ${danTxt(dan)}:`);
        const t = await opcije([...sl.map(x => ({ t: x, cls: 'slot', v: x })), { t: '‹ Drugi dan', cls: 'day', akcija: 1, v: null }]);
        if (t === null) { poruka('Drugi dan', 'ja'); continue biranje; }
        vreme = t; poruka(`U ${vreme}`, 'ja');

        // podaci
        if (ime === null) {
        await bot('Odlično! Kako se zovete? (ime i prezime)');
        while (true) { ime = capWords(await unos('Ime i prezime', 'text', 'name')); if (ime.replace(/\s/g, '').length >= 2) break; await bot('Upišite ime i prezime, molim vas.', 'err'); }
        await bot(`Hvala, ${esc(ime.split(' ')[0])}! Vaš broj telefona?`);
        while (true) { tel = await unos('06x xxx xxxx', 'tel', 'tel'); if (tel.replace(/\D/g, '').length >= 8) break; await bot('Broj telefona treba da ima najmanje 8 cifara.', 'err'); }
        await bot('Želite li da vam potvrdu termina pošaljemo i na email? (neobavezno)');
        const ho = await opcije([{ t: 'Upiši email', v: 'da' }, { t: 'Bez emaila', v: '' }]);
        if (ho === 'da') {
          poruka('Upiši email', 'ja');
          while (true) { email = await unos('ime@primer.com', 'email', 'email'); if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) break; await bot('Email adresa nije ispravna (npr. ime@primer.com).', 'err'); }
        } else { poruka('Bez emaila', 'ja'); email = ''; }
        await bot('Želite li nešto da nam napišete? (tip kože, alergije, pitanje)');
        const n = await opcije([{ t: 'Bez napomene', v: '' }, { t: 'Napiši napomenu', v: 'da' }]);
        if (n === 'da') { poruka('Napiši napomenu', 'ja'); nap = await unos('Vaša napomena'); } else poruka('Bez napomene', 'ja');
        }

        // potvrda
        await bot('Proverite podatke:');
        const sum = document.createElement('div'); sum.className = 'atc-sum';
        sum.innerHTML = [['Tretman', izbor.map(s => esc(s.n)).join('<br>')], ['Termin', `${esc(danTxt(dan))}<br>u ${vreme} (~${dur} min)`], ['Cena', rsd(cena)], ['Ime', esc(ime)], ['Telefon', esc(tel)], ['Email', email ? esc(email) : 'bez emaila']]
          .concat(nap ? [['Napomena', esc(nap)]] : []).map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
        body.appendChild(sum); dole();
        const ok = await opcije([{ t: 'Potvrdi rezervaciju', cls: 'main', v: true }, { t: 'Počni ispočetka', cls: 'full', v: false }]);
        if (!ok) { poruka('Počni ispočetka', 'ja'); traje = false; return razgovor(); }
        poruka('Potvrdi rezervaciju', 'ja');

        // slanje – isti API kao forma na sajtu
        const t0 = document.createElement('div'); t0.className = 'atc-typing'; t0.innerHTML = '<i></i><i></i><i></i>'; body.appendChild(t0); dole();
        let rez = { id: null, kljuc: null };
        try {
          if (!demo) {
            const r = await fetch(API + 'rezervacije.php', { method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ tretmani: izbor.map(s => ({ naziv: s.n })), datum: ymd(dan), vreme, ime, telefon: tel, email, napomena: nap }) });
            const j = await r.json().catch(() => ({}));
            t0.remove();
            if (r.status === 409 && j.error === 'zauzeto') {
              BUSY[ymd(dan)] = j.busy || []; await bot('Ups – taj termin je upravo zauzet. Evo šta je još slobodno:', 'err'); continue;
            }
            if (!r.ok) { const e = new Error(j.error || r.status); e.kod = r.status; e.j = j; throw e; }
            if (!j.id || !j.kljuc) { const e = new Error('nepotvrdjeno'); e.kod = 0; e.j = { error: 'nepotvrdjeno' }; throw e; }   // bez potvrde servera nema „poslato”
            rez = j;
          } else { const e = new Error('nema_servera'); e.kod = 0; e.j = { error: 'nema_servera' }; throw e; }
        } catch (e) {
          t0.remove();
          const j = (e && e.j) || {};
          if (window.atJavi) window.atJavi('chat-zakazivanje', ((e && e.kod) || 'mreza') + ' ' + JSON.stringify(j).slice(0, 200));
          const razlog = e && e.kod === 429 ? (j.error === 'too_many_phone' ? 'Za ovaj broj je već poslato više zahteva u poslednjih sat vremena.' : 'Previše zahteva sa ove mreže u kratkom roku – pokušajte za sat vremena.')
            : j.error === 'van_radnog_vremena' ? 'Taj termin je van radnog vremena salona.'
            : j.error === 'proslo' ? 'Termin mora biti najmanje sat vremena od sada.'
            : j.error === 'validation' ? 'Neki podatak nije ispravan (' + (j.fields || []).join(', ') + ').'
            : j.error === 'nepotvrdjeno' ? 'Salon nije potvrdio prijem – rezervacija NIJE sačuvana.'
            : j.error === 'nema_servera' ? 'Zakazivanje trenutno nije dostupno.'
            : '';
          if (razlog) await bot(razlog, 'err');
          const pozovi = TEL ? `<a href="tel:${esc(TEL.replace(/[^\d+]/g, ''))}">${esc(TEL)}</a>` : '';
          await bot(razlog ? (pozovi ? `Možete nas i pozvati: ${pozovi}.` : 'Možete nas i pozvati.') : `Slanje nije uspelo. Proverite internet vezu i pokušajte ponovo${pozovi ? ` ili nas pozovite na ${pozovi}` : ''}.`, 'err');
          const p = await opcije([{ t: 'Pokušaj ponovo', cls: 'main', v: true }]); if (p) { BUSY[ymd(dan)] = null; delete BUSY[ymd(dan)]; continue; }
        }
        // isto čuvanje kao kod forme: vidi se u traci na vrhu i u „Moje rezervacije”
        try {
          const L = JSON.parse(localStorage.getItem(KEY) || '[]');
          L.push({ lid: Date.now(), d: dan.getTime(), t: vreme, status: 'pending', id: rez.id || null, kljuc: rez.kljuc || null,
            tr: izbor.map(s => s.n), dur, pr: cena, cr: Date.now(), ime, tel, email, nap });
          if (!demo) localStorage.setItem(KEY, JSON.stringify(L));
          if (typeof window.refreshRez === 'function') window.refreshRez();
        } catch (_) {}
        await bot(`Hvala, ${esc(ime.split(' ')[0])}! ✓ Zahtev za termin je poslat:\n<b>${esc(danTxt(dan))} u ${vreme}</b>\n\nTermin još nije potvrđen – javićemo vam ${email ? 'mejlom' : 'telefonom'} čim ga potvrdimo. Status pratite u <a href="moje-rezervacije.html">Moje rezervacije</a>.`);
        traje = false; return krajOpcije();
      }
    }
  }
  async function krajOpcije() {
    const v = await opcije([{ t: 'Zakaži još jedan termin', v: 'nov' }, { t: 'Zatvori', v: 'x' }]);
    if (v === 'nov') razgovor(); else zatvori();
  }

  // ---------- otvaranje / zatvaranje ----------
  function otvori() { win.hidden = false; fab.hidden = true; document.documentElement.classList.add('atc-open'); if (!body.children.length) razgovor(); }
  function zatvori() { win.hidden = true; fab.hidden = false; document.documentElement.classList.remove('atc-open'); }
  fab.onclick = otvori;
  win.querySelector('.atc-x').onclick = zatvori;
  addEventListener('keydown', e => { if (e.key === 'Escape' && !win.hidden) zatvori(); });
  // na telefonu, dok je chat otvoren, stranica ispod se ne pomera
  const s2 = document.createElement('style'); s2.textContent = '@media (max-width:600px){html.atc-open,html.atc-open body{overflow:hidden}}'; document.head.appendChild(s2);
  window.atOpenChat = otvori;
})();
