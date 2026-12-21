/* KAS PRIBADI Versi 18: tambahan di atas Versi 17.
   Dimuat setelah skrip utama. Fungsi yang diganti dipanggil lewat namanya,
   jadi semua halaman otomatis memakai versi baru. */
(function(){
'use strict';

var verEl = document.getElementById('app-ver');
if (verEl) verEl.textContent = 'Versi 18';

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

/* gambar ulang dengan fungsi baru */
try { syncDock(false); renderCurrent(); } catch (e){ if (window.console) console.warn(e); }
})();
