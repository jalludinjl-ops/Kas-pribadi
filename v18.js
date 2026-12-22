/* KAS PRIBADI Versi 18: tambahan di atas Versi 17.
   Dimuat setelah skrip utama. Fungsi yang diganti dipanggil lewat namanya,
   jadi semua halaman otomatis memakai versi baru. */
(function(){
'use strict';

var verEl = document.getElementById('app-ver');
if (verEl) verEl.textContent = 'Versi 18.2';

/* =========================================================
   1. KALKULATOR BERURUTAN: dihitung dari kiri ke kanan.
   1.300.000-80.000x35%  ->  (1.300.000-80.000) lalu x 35%  =  427.000
   Persen dihitung dari hasil sebelumnya: x35% = x0,35 | -10% = kurangi 10% | +10% = tambah 10%
   ========================================================= */
function evalSeq(raw){
  var s = String(raw == null ? '' : raw).trim().toLowerCase();
  s = s.replace(/=+\s*$/, '');
  if (s === '') return null;
  s = s.replace(/\s+/g,'').replace(/rp/g,'').replace(/\./g,'').replace(/,/g,'.')
       .replace(/[x×]/g,'*').replace(/[÷:]/g,'/')
       .replace(/juta|jt/g,'J').replace(/ribu|rb|k/g,'K');
  if (!/^[0-9+\-*/().JK%]+$/.test(s)) return NaN;
  var i = 0;
  function num(){
    var v, pct = false, r;
    if (s[i] === '('){ i++; v = expr(); if (s[i] !== ')') throw 0; i++; }
    else if (s[i] === '-'){ i++; r = num(); return [-r[0], r[1]]; }
    else if (s[i] === '+'){ i++; return num(); }
    else {
      var m = /^\d+(\.\d+)?/.exec(s.slice(i)); if (!m) throw 0;
      i += m[0].length; v = parseFloat(m[0]);
    }
    while (s[i] === 'K' || s[i] === 'J' || s[i] === '%'){
      if (s[i] === 'K') v *= 1000; else if (s[i] === 'J') v *= 1000000; else { v /= 100; pct = true; }
      i++;
    }
    return [v, pct];
  }
  function expr(){
    var v = num()[0];
    while (s[i] === '+' || s[i] === '-' || s[i] === '*' || s[i] === '/'){
      var o = s[i++], p = num(), r = p[0];
      if (o === '+') v = p[1] ? v + v * r : v + r;
      else if (o === '-') v = p[1] ? v - v * r : v - r;
      else if (o === '*') v = v * r;
      else { if (r === 0) throw 0; v = v / r; }
    }
    return v;
  }
  try {
    var out = expr();
    if (i !== s.length || !isFinite(out)) return NaN;
    return Math.round(out);
  } catch (e){ return NaN; }
}
evalExpr = evalSeq;

/* =========================================================
   2. NABUNG dan MODAL di Transaksi otomatis masuk ke Simpanan.
   Kredit di Transaksi = Debit di Simpanan. Baris Simpanan otomatis berid "auto-<id transaksi>",
   ikut berubah kalau baris Transaksi diubah atau dihapus.
   Hanya baris yang dibuat sejak Versi 18 pertama dibuka di perangkat ini; data lama tidak disentuh.
   ========================================================= */
var AUTO_KEY = 'kasPribadi.autoFrom', autoFrom = 0;
try {
  autoFrom = +localStorage.getItem(AUTO_KEY) || 0;
  if (!autoFrom){ autoFrom = Date.now() * 1000; localStorage.setItem(AUTO_KEY, String(autoFrom)); }
} catch (e){ autoFrom = Date.now() * 1000; }

function kindOf(r){
  var n = String(r.nama || '').trim().toLowerCase();
  return n === 'nabung' ? 'nab' : n === 'modal' ? 'mod' : '';
}
function listOf(k){ return k === 'nab' ? S.nabung : S.modal; }
function delAction(k){ return k === 'nab' ? 'deleteNabung' : 'deleteModal'; }
function saveAction(k){ return k === 'nab' ? 'saveNabung' : 'saveModal'; }
function dropAuto(k, id){
  var L = listOf(k), i = L.findIndex(function(x){ return x.id === id; });
  if (i < 0) return false;
  L.splice(i, 1);
  Sync.push(delAction(k), { id: id }, k + ':' + id);
  return true;
}
function autoSync(r){
  var id = 'auto-' + r.id, k = kindOf(r), counted = !noCount(r.status), changed = false;
  ['nab', 'mod'].forEach(function(kk){
    if (kk === k && counted) return;
    if (dropAuto(kk, id)) changed = true;
  });
  if (!k || !counted){ if (changed) persist(); return; }
  var debit = r.kredit != null ? r.kredit : null;
  var kredit = r.debit != null ? r.debit : null;
  if (debit == null && kredit == null){ if (dropAuto(k, id)) persist(); return; }
  var L = listOf(k), row = L.find(function(x){ return x.id === id; });
  if (!row){
    if ((r.urut || 0) < autoFrom) return;
    row = { id: id, tanggal: r.tanggal, debit: null, kredit: null, saldoManual: null, keterangan: '', urut: r.urut };
    L.push(row);
  }
  row.tanggal = r.tanggal; row.debit = debit; row.kredit = kredit;
  row.keterangan = r.keterangan || ''; row.urut = r.urut;
  persist();
  Sync.push(saveAction(k), { row: k === 'nab' ? nabOut(row) : modOut(row) }, k + ':' + id);
}
var origSaveTrx = saveTrxRow;
saveTrxRow = function(r){
  origSaveTrx(r);
  try { autoSync(r); } catch (e){ if (window.console) console.warn(e); }
};
var origDelTrx = deleteTrxRow;
deleteTrxRow = function(id){
  origDelTrx(id);
  try {
    var rid = 'auto-' + id, ch = false;
    ['nab', 'mod'].forEach(function(k){ if (dropAuto(k, rid)) ch = true; });
    if (ch) persist();
  } catch (e){ if (window.console) console.warn(e); }
};

/* =========================================================
   3. Chip rutin berwarna. Nabung dan Modal kini diisi langsung di Transaksi.
   ========================================================= */
var origRutin = renderRutin;
renderRutin = function(){
  origRutin();
  try {
    document.querySelectorAll('#rutin .rc').forEach(function(b){
      var n = (b.getAttribute('data-rutin') || '').toLowerCase();
      b.classList.add(n.indexOf('pengeluaran') >= 0 ? 'gc-r' : /^(omset|smartfren|piutang)/.test(n) ? 'gc-g' : n === 'nabung' ? 'gc-y' : 'gc-b');
      var go = b.querySelector('.go'); if (go) go.remove();
    });
  } catch (e){}
};
document.getElementById('rutin').addEventListener('click', function(e){
  var b = e.target.closest('[data-rutin]'); if (!b) return;
  var n = b.getAttribute('data-rutin'), k = n.toLowerCase();
  if (k !== 'nabung' && k !== 'modal') return;
  e.stopPropagation();
  haptic(); blurActive();
  trxDraft.nama = n; trxDraft.tanggal = selDate;
  renderTrx(); scrollToSel();
  setTimeout(function(){ focusTrx('new', 'kredit'); }, 60);
}, true);

/* =========================================================
   4. Ikon bulat di depan nama transaksi
   ========================================================= */
var ICO = {
  'omset': ['g', '<path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/>'],
  'pengeluaran toko': ['r', '<path d="M4 9h16l-1-5H5z"/><path d="M5 9v11h14V9"/><path d="M10 20v-6h4v6"/>'],
  'pengeluaran pribadi': ['r', '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>'],
  'pengeluaran keluarga': ['r', '<path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/>'],
  'smartfren': ['b', '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>'],
  'modal': ['b', '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>'],
  'nabung': ['y', '<path d="M4 12a8 6 0 0 1 16 0 5 5 0 0 1-2 4v3h-3v-2h-6v2H6v-3a5 5 0 0 1-2-4z"/><path d="M16 11h.01"/>']
};
var ICO_CLS = ['b', 'g', 'y', 'r'];
function icoHTML(nama){
  var n = String(nama || '').trim(), k = n.toLowerCase();
  if (!n) return '<span class="ti-ic ic-n" aria-hidden="true"></span>';
  var d = ICO[k];
  if (d) return '<span class="ti-ic ic-' + d[0] + '" aria-hidden="true"><svg viewBox="0 0 24 24">' + d[1] + '</svg></span>';
  var h = 0; for (var i = 0; i < k.length; i++) h += k.charCodeAt(i);
  var ch = n.charAt(0).toLocaleUpperCase('id-ID').replace(/[&<>"']/g, '');
  return '<span class="ti-ic ic-' + ICO_CLS[h % 4] + '" aria-hidden="true">' + ch + '</span>';
}
function withIcon(html, nama){ return html.replace('<div class="c-n">', '<div class="c-n">' + icoHTML(nama)); }
var origRow = trxRowHTML;
trxRowHTML = function(r, first, color){ return withIcon(origRow(r, first, color), r.nama); };
var origDraft = draftHTML;
draftHTML = function(last){ return withIcon(origDraft(last), trxDraft.nama); };

/* =========================================================
   5. Warna Google: bulan Belanja Keluarga dan gelembung menu
   ========================================================= */
KPAL_L.length = 0;
[['#E8F0FE','#1A73E8'],['#E6F4EA','#188038'],['#FEF7E0','#B06000'],['#FCE8E6','#D93025']].forEach(function(x){ KPAL_L.push(x); });
KPAL_D.length = 0;
[['#1E2A3E','#8AB4F8'],['#1E3328','#81C995'],['#3A3216','#FDD663'],['#3C2220','#F28B82']].forEach(function(x){ KPAL_D.push(x); });

var origBub = bubTo;
bubTo = function(el, animate){
  origBub(el, animate);
  try { if (el) bub.style.background = 'var(--tint' + (dockLinks.indexOf(el) % 4) + ')'; } catch (e){}
};

/* =========================================================
   6. IKON AWAN SINKRON di header (kanan atas). Ketuk = sinkron sekarang.
   Hijau centang = tersinkron | biru berputar = sedang menyimpan
   kuning panah naik = ada yang belum terkirim | abu dicoret = offline / gagal terhubung
   ========================================================= */
var CLOUD = '<path d="M7.5 18h10a3.5 3.5 0 0 0 .5-6.96A5.5 5.5 0 0 0 7.4 9.3 4.4 4.4 0 0 0 7.5 18z"/>';
var CL = {
  ok:   { cls: 's-ok',   txt: 'Tersinkron',        svg: CLOUD + '<path d="M9.5 13.3l2 2 3.6-4"/>' },
  sync: { cls: 's-sync', txt: 'Sedang menyimpan',  svg: CLOUD + '<g class="spin"><circle cx="12" cy="14" r="2.8" stroke-dasharray="13 4.6"/></g>' },
  wait: { cls: 's-wait', txt: 'Belum terkirim',    svg: CLOUD + '<path d="M12 16.2v-4.6"/><path d="M9.9 13.4l2.1-2.1 2.1 2.1"/>' },
  off:  { cls: 's-off',  txt: 'Offline',           svg: CLOUD + '<path d="M4 4l16 16"/>' }
};
var cloudBtn = null, pulling = 0, manual = false, lastOk = null, toastTm = 0;

function cloudState(){
  var n = Sync.outbox.length;
  var offline = navigator.onLine === false;
  var active = Sync.busy || pulling > 0 || manual;
  if (!offline && active) return { k: 'sync', n: n };
  if (offline || lastOk === false) return { k: 'off', n: n };
  if (n > 0) return { k: 'wait', n: n };
  return { k: 'ok', n: 0 };
}
window.kasCloudState = cloudState;

function paintCloud(){
  if (!cloudBtn) return;
  var s = cloudState(), c = CL[s.k];
  cloudBtn.className = 'thm ' + c.cls;
  cloudBtn.querySelector('svg').innerHTML = c.svg;
  var bd = cloudBtn.querySelector('.sbd');
  bd.textContent = s.n > 99 ? '99+' : String(s.n);
  bd.style.display = s.n > 0 ? 'flex' : 'none';
  var lab = 'Status sinkron: ' + c.txt.toLowerCase() + (s.n > 0 ? ', ' + s.n + ' perubahan menunggu' : '') + '. Ketuk untuk sinkron sekarang.';
  cloudBtn.setAttribute('aria-label', lab);
  cloudBtn.setAttribute('title', c.txt);
}
function cloudToast(t){
  var el = document.getElementById('sync-toast');
  if (!el){ el = document.createElement('div'); el.id = 'sync-toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = t; el.classList.add('on');
  clearTimeout(toastTm); toastTm = setTimeout(function(){ el.classList.remove('on'); }, 2200);
}
async function manualSync(){
  if (manual) return;
  haptic();
  if (navigator.onLine === false){ lastOk = null; paintCloud(); cloudToast('Offline. Data tetap tersimpan di perangkat ini dan terkirim sendiri nanti.'); return; }
  manual = true; lastOk = null; paintCloud();
  try { clearTimeout(Sync.timer); await Sync.flush(); await Sync.pull(); } catch (e){ lastOk = false; }
  manual = false; paintCloud();
  var s = cloudState();
  cloudToast(s.k === 'ok' ? 'Tersinkron ✓' : s.k === 'wait' ? s.n + ' perubahan belum terkirim' : 'Belum bisa terhubung ke Google Sheets');
}
if (API_URL){
  var th = document.getElementById('btn-theme');
  th.insertAdjacentHTML('afterend', '<button type="button" class="thm" id="btn-sync"><svg viewBox="0 0 24 24" aria-hidden="true"></svg><span class="sbd" aria-hidden="true"></span></button>');
  cloudBtn = document.getElementById('btn-sync');
  cloudBtn.addEventListener('click', manualSync);

  var origCall = Sync.call.bind(Sync);
  Sync.call = async function(a, p){
    try { var j = await origCall(a, p); lastOk = true; return j; }
    catch (e){ lastOk = false; paintCloud(); throw e; }
  };
  var origFlush = Sync.flush.bind(Sync);
  Sync.flush = async function(){
    var p = origFlush(); paintCloud();
    try { return await p; } finally { paintCloud(); }
  };
  var origPull = Sync.pull.bind(Sync);
  Sync.pull = async function(){
    pulling++; paintCloud();
    try { return await origPull(); } finally { pulling--; paintCloud(); }
  };
  var origBadge = updateSyncBadge;
  updateSyncBadge = function(){ origBadge(); paintCloud(); };
  window.addEventListener('online', function(){ lastOk = null; paintCloud(); });
  window.addEventListener('offline', paintCloud);
  paintCloud();
}

/* =========================================================
   7. PIUTANG: yang sudah Done dipisah ke "Riwayat Done".
   Daftar utama hanya berisi yang masih Pending. Total di atas tetap menghitung semuanya.
   ========================================================= */
var inPiu = false, doneIds = {}, piuBtn = null;
var origPiuRows = piuRows;
piuRows = function(){
  var a = origPiuRows();
  return inPiu ? a : a.filter(function(r){ return r.status !== 'Done'; });
};
var origPiuRowHTML = piuRowHTML;
piuRowHTML = function(r){ return r.status === 'Done' ? '' : origPiuRowHTML(r); };

var piuTop = document.querySelector('#piu-card .piu-top');
var piuStat = piuTop && piuTop.querySelector('.stat');
if (piuTop && piuStat){
  var piuWrap = document.createElement('div');
  piuWrap.className = 'piu-right';
  piuTop.appendChild(piuWrap);
  piuWrap.appendChild(piuStat);
  piuWrap.insertAdjacentHTML('afterbegin', '<button type="button" class="btn light" id="btn-piu-done">Riwayat Done</button>');
  piuBtn = document.getElementById('btn-piu-done');
  piuBtn.addEventListener('click', function(){ blurActive(); openPiuDone(); });
}
function piuDoneList(){
  return (S.piutang || []).filter(function(r){ return r.status === 'Done'; })
    .sort(function(a, b){ return b.tanggal.localeCompare(a.tanggal) || (b.urut || 0) - (a.urut || 0); });
}
function syncPiuBtn(){
  var L = piuDoneList(); doneIds = {};
  L.forEach(function(r){ doneIds[r.id] = 1; });
  if (piuBtn) piuBtn.textContent = 'Riwayat Done' + (L.length ? ' · ' + L.length : '');
}
function openPiuDone(){
  var L = piuDoneList(), tot = 0, html = '', pm = null;
  L.forEach(function(r){ tot += r.nominal || 0; });
  if (!L.length) html = '<div class="empty">Belum ada piutang yang Done.</div>';
  else {
    html = '<p class="rnote">Total ' + fmtRp(tot) + ' dari ' + L.length + ' piutang yang sudah kembali.</p><ul class="pdl">';
    L.forEach(function(r){
      var m = r.tanggal.slice(0, 7);
      if (m !== pm){ pm = m; html += '<li class="mh">' + esc(monthName(m)) + '</li>'; }
      html += '<li class="it"><div class="d">' + esc(dayName(r.tanggal)) + '<br>' + esc(fmtShort(r.tanggal)) + '</div>' +
        '<div class="n">' + esc(r.nama || '—') + '</div><div class="a">' + fmtRp(r.nominal || 0) + '</div>' +
        '<button type="button" class="u" data-undo="' + r.id + '">Kembalikan</button></li>';
    });
    html += '</ul>';
  }
  openModal('piu-done', 'Riwayat Done' + (L.length ? ' · ' + L.length : ''), html);
}
document.getElementById('modal-body').addEventListener('click', function(e){
  if (modalKind !== 'piu-done') return;
  var b = e.target.closest('[data-undo]'); if (!b) return;
  var id = b.getAttribute('data-undo');
  var r = (S.piutang || []).find(function(x){ return x.id === id; }); if (!r) return;
  haptic(); r.status = 'Pending'; savePiuRow(r); renderPiu();
});
var origRenderPiu = renderPiu;
renderPiu = function(){
  inPiu = true;
  try { origRenderPiu(); } finally { inPiu = false; }
  syncPiuBtn();
  if (modalKind === 'piu-done') openPiuDone();
};
var origSavePiu = savePiuRow;
savePiuRow = function(r){
  var was = !!doneIds[r.id];
  origSavePiu(r);
  if (r.status === 'Done' && !was && modalKind !== 'piu-done') cloudToast('Dipindah ke Riwayat Done');
};
syncPiuBtn();

/* gambar ulang dengan fungsi baru */
try { syncDock(false); renderCurrent(); } catch (e){ if (window.console) console.warn(e); }
})();
