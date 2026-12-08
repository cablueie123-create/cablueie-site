/* 受け取り・返却の手続き：会わずに受け渡すとき、お客様がスマホで車の写真とサインを送るページ。保存とメールは Google（裏方）が行う */
(function(){
  'use strict';
  var CFG = window.CABLUEIE_CONFIG || {};
  var $ = function(id){ return document.getElementById(id); };
  var q = new URLSearchParams(location.search);
  var ids = { r: q.get('r') || '', k: q.get('k') || '', o: q.get('o') || '' }; /* o：中江さん用の「貸す前の記録」のリンク */
  var FAIL = '通信できませんでした。電波のよい場所で、もう一度お試しください。';
  var SHOTS = [
    { label: '前', title: '車の前から撮ってください', img: '../assets/ho-front.png', hint: '車の正面が全部入るように、2〜3歩はなれて撮ります。' },
    { label: '右', title: '車の右側（運転席の側）から撮ってください', img: '../assets/ho-right.png', hint: '前から後ろまで、車の横が全部入るように、はなれて撮ります。' },
    { label: '後ろ', title: '車の後ろから撮ってください', img: '../assets/ho-back.png', hint: 'ナンバープレートが入るように撮ります。' },
    { label: '左', title: '車の左側（助手席の側）から撮ってください', img: '../assets/ho-left.png', hint: '前から後ろまで、車の横が全部入るように、はなれて撮ります。' },
    { label: 'メーター', title: 'メーターと燃料の目もりを撮ってください', img: '', hint: 'エンジンをかけてから、走った距離（km）と燃料の目もりが読めるように撮ります。' }
  ];
  var FUELS = ['空', '1/4', '1/2', '3/4', '満'];
  /* 困ったとき（2026-12-08 社長「どういったトラブルでもすぐに対応できる仕組みを」）：手順を見て、ボタン一つで当方に知らせる */
  var TROUBLES = [
    { k: 'acc', label: '事故', ph: '例：駐車場で、後ろを柱にこすった。けが人はいない', todo: [
      'けが人がいるときは、すぐに救急（119）に電話してください。',
      '後ろから来る車に気をつけて、安全な場所に車を止め、ハザードランプをつけてください。',
      '小さな事故でも、必ず警察（110）に届けてください。届けがないと、保険や免責補償が使えないことがあります。',
      '相手がいるときは、名前・電話番号・車のナンバー・保険会社を聞いてください。その場でお金の約束（示談）はしないでください。',
      '車とまわりの写真を撮ってください。',
      '下のボタンで、当方に知らせてください。'] },
    { k: 'car', label: '故障・警告灯・エンジンがかからない', ph: '例：赤いランプがついて、変な音がする', todo: [
      '安全な場所に車を止めて、ハザードランプをつけてください。',
      '赤い警告灯がついたときや、煙・こげたにおい・大きな音がするときは、走らずにエンジンを止めてください。',
      'エンジンがかからないときは、シフトが「P」になっているか、ブレーキを踏んでいるかを確かめてください。',
      'ご自身で修理や業者の手配をする前に、下のボタンで当方に知らせてください。'] },
    { k: 'tire', label: 'パンク', ph: '例：左の前のタイヤがつぶれている', todo: [
      '安全な場所に車を止めて、ハザードランプをつけてください。',
      'パンクしたまま走ると、タイヤやホイールが傷みます。できるだけ走らないでください。',
      '車にはパンク修理キットがあります。使い方がわからないときや、タイヤが大きく破れているときは、無理をしないでください。',
      '下のボタンで、当方に知らせてください。'] },
    { k: 'key', label: '鍵（なくした・閉じ込めた・置き場所にない）', ph: '例：車の中に鍵を置いたまま、ドアが閉まった', todo: [
      '鍵をなくしたときは、最後に使った場所と車のまわりを、もう一度探してください。',
      '車の中に鍵を閉じ込めたときや、受け取りのときに鍵が置き場所にないときも、知らせてください。',
      'ご自身で鍵の業者を呼ぶ前に、下のボタンで当方に知らせてください。'] },
    { k: 'find', label: '車が見つからない', pickup: true, ph: '例：駐車場の出口のあたりにいます', todo: [
      'もとの画面の「車の場所」の地図・写真・ナンバーで、もう一度確かめてください。',
      '見つからないときは、「今いる場所を付ける」を押して、当方に知らせてください。'] },
    { k: 'other', label: 'そのほか', ph: '何があったかを書いてください', todo: [
      '危ないときは、まず安全な場所に移ってください。',
      '何があったかを下に書いて、当方に知らせてください。'] }
  ];
  var info = null, steps = [], at = 0, busy = false, sent = false;
  var back = null, hideSos = false; /* 困ったときから戻る先の画面／「困ったとき」の案内を出さない画面 */
  var keepNav = false; /* 写真を撮って同じ画面を描き直すときは、一番上に戻さず「次へ」のボタンが見える位置にする */
  var st = { shots: [], extra: [], damage: null, marks: [], km: '', fuel: '', acc: null, accText: '', parkLL: null, parkPhoto: null, licNo: '', licKind: '', lic2No: '', lic2Kind: '', lic2Addr: '', agree: false, keyBack: false, sig: null };

  /* ---------- 小さな道具 ---------- */
  function jp(s){ var p = String(s || '').split('-'); return p.length === 3 ? p[0] + '年' + Number(p[1]) + '月' + Number(p[2]) + '日' : ''; }
  function el(tag, attrs, kids){
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function(k){
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'class') n.className = attrs[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function(c){ if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function btn(label, cls, fn){ return el('button', { type: 'button', class: 'btn ' + (cls || 'big'), text: label, onclick: fn }); }
  function fatal(msg){ $('ho-loading').hidden = true; $('ho-step').hidden = true; var e = $('ho-error'); e.textContent = msg; e.hidden = false; }
  function clean(e){ return String(e && e.message || '').replace(/^Error:\s*/, '') || FAIL; }

  /* 写真は長い辺を1600pxまでに小さくして、JPEGで送る */
  function compress(file, maxSide){
    return new Promise(function(resolve, reject){
      if (!file) return reject(new Error('none'));
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function(){
        try {
          var max = maxSide || 1600, w = img.naturalWidth, h = img.naturalHeight, sc = Math.min(1, max / Math.max(w, h));
          w = Math.round(w * sc); h = Math.round(h * sc);
          var c = document.createElement('canvas'); c.width = w; c.height = h;
          var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
          URL.revokeObjectURL(url);
          var d = c.toDataURL('image/jpeg', 0.8);
          resolve({ mime: 'image/jpeg', data: d.split(',')[1], preview: d });
        } catch (e) { URL.revokeObjectURL(url); reject(e); }
      };
      img.onerror = function(){ URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  }
  /* 「カメラで撮る」「写真を選ぶ」：見えないファイル入力を、その都度つくって開く */
  function pick(camera, onPicked){
    var input = el('input', { type: 'file', accept: 'image/*', class: 'ho-hide', 'aria-hidden': 'true', tabindex: '-1' });
    if (camera) input.setAttribute('capture', 'environment');
    input.addEventListener('change', function(){
      var f = input.files && input.files[0];
      input.remove();
      if (f) onPicked(f);
    });
    document.body.appendChild(input);
    input.click();
  }

  /* ---------- サインの欄（指やマウスで書く） ---------- */
  function sigPad(){
    var wrap = el('div', { class: 'ho-pad' }), canvas = el('canvas', { 'aria-label': 'サインを書く欄' }), ph = el('span', { text: 'ここに指でお名前を書いてください' });
    wrap.append(canvas, ph);
    var ctx = null, down = false, last = null, len = 0, width = 0;
    function setup(){
      var dpr = Math.max(1, window.devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || w === width) return;
      width = w; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111'; ctx.fillStyle = '#111';
      len = 0; ph.hidden = false; st.sig = null;
    }
    function pos(ev){ var r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; }
    canvas.addEventListener('pointerdown', function(ev){
      setup(); ev.preventDefault();
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
      down = true; last = pos(ev); ph.hidden = true;
      ctx.beginPath(); ctx.arc(last.x, last.y, 1.6, 0, Math.PI * 2); ctx.fill();
    });
    canvas.addEventListener('pointermove', function(ev){
      if (!down) return;
      ev.preventDefault();
      var p = pos(ev);
      ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      len += Math.abs(p.x - last.x) + Math.abs(p.y - last.y); last = p;
    });
    ['pointerup', 'pointercancel'].forEach(function(t){ canvas.addEventListener(t, function(){ if (down){ down = false; changed(); } }); });
    var listeners = [];
    function changed(){ listeners.forEach(function(fn){ fn(); }); }
    return {
      node: wrap,
      init: function(){ width = 0; setup(); },
      clear: function(){ width = 0; setup(); changed(); },
      ok: function(){ return len > 40; },
      onChange: function(fn){ listeners.push(fn); },
      png: function(){
        var out = document.createElement('canvas'), w = Math.min(600, canvas.width), h = Math.round(canvas.height * w / canvas.width);
        out.width = w; out.height = h;
        var g = out.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(canvas, 0, 0, w, h);
        return { mime: 'image/png', data: out.toDataURL('image/png').split(',')[1] };
      }
    };
  }

  /* ---------- 画面（1画面に1つのこと） ---------- */
  function help(){
    var parts = ['うまくいかないときは、'];
    if (info.line) parts.push(el('a', { href: info.line, target: '_blank', rel: 'noopener', text: 'LINE' }), 'で車の写真を送ってください。');
    else parts.push('ご連絡ください。');
    if (info.phone) parts.push('電話：' + info.phone);
    var p = el('p', { class: 'ho-help' }, parts);
    if (hideSos || (info.mode !== 'pickup' && info.mode !== 'return')) return p;
    return el('div', { class: 'ho-btns' }, [el('button', { type: 'button', class: 'ho-back', text: '事故・故障・鍵など、困ったときはこちら', onclick: troubleStart }), p]);
  }
  function frame(title, body, nav){
    var total = steps.length, n = at + 1;
    var box = $('ho-step');
    box.textContent = '';
    if (total > 1) box.appendChild(el('div', { class: 'ho-prog' }, [el('span', { text: n + ' / ' + total }), el('span', { class: 'ho-bar' }, [el('i', { style: 'width:' + Math.round(n / total * 100) + '%' })])]));
    box.appendChild(el('h2', { text: title, tabindex: '-1' }));
    (body || []).forEach(function(c){ if (c) box.appendChild(c); });
    if (nav) box.appendChild(nav);
    if (at > 0 && !sent) box.appendChild(el('button', { type: 'button', class: 'ho-back', text: '← 前の画面にもどる', onclick: function(){ go(at - 1); } }));
    if (!info.owner) box.appendChild(help());
    box.hidden = false;
    var h = box.querySelector('h2'); if (h) h.focus({ preventScroll: true });
    if (keepNav && nav){ keepNav = false; setTimeout(function(){ nav.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, 60); }
    else { keepNav = false; window.scrollTo({ top: 0, behavior: 'smooth' }); }
  }
  function go(i){ at = Math.max(0, Math.min(steps.length - 1, i)); steps[at](); }
  function next(){ go(at + 1); }
  function lead(t){ return el('p', { class: 'ho-lead', text: t }); }

  function stepWhere(){
    var pickup = info.mode === 'pickup';
    var body = [lead(pickup ? info.name + ' 様、ご利用ありがとうございます。車の受け取りの手続きをします。5分ほどで終わります。' : info.name + ' 様、ご利用ありがとうございました。車の返却の手続きをします。')];
    if (pickup){
      body = body.concat(carBlock());
    } else {
      body.push(el('div', { class: 'ho-box' }, [el('div', { text: '返す場所' }), el('strong', { text: info.outPlace || '予約のときに決めた場所' })]));
      body.push(lead('車をその場所に止めてから、次へ進んでください。'));
    }
    frame(pickup ? '車の場所' : '返す場所に止めましたか？', body, el('div', { class: 'ho-btns' }, [btn(pickup ? '車に着きました' : '止めました', 'big', next)]));
  }
  /* お渡しする車と置いてある場所：車名・ナンバー・前からの写真・置いた場所の写真・歩きの道案内（2026-11-28 社長：駐車場で車を探せるように） */
  function carBlock(){
    var out = [];
    var place = el('div', { class: 'ho-box' }, [el('div', { text: '車の場所' }), el('strong', { text: info.spot || info.inPlace || '予約の確定のときにお知らせした場所' })]);
    if (info.parkAt) place.appendChild(el('div', { class: 'small muted', text: info.parkAt + ' に置きました' }));
    out.push(place);
    /* 道案内は近くで終わるので、ピンだけの地図も並べる（2026-11-30 社長：近くで勝手に終了しない？） */
    var links = [];
    if (info.route) links.push(el('a', { class: 'btn ghost', href: info.route, target: '_blank', rel: 'noopener', text: '車までの道案内（Googleマップ）' }));
    if (info.map) links.push(el('a', { class: 'btn ghost', href: info.map, target: '_blank', rel: 'noopener', text: info.route ? '地図で車の位置を見る（ピン）' : '地図で車の場所を見る' }));
    if (links.length) out.push(el('div', { class: 'ho-btns' }, links));
    if (info.route && info.map) out.push(el('p', { class: 'small muted', text: '道案内は、車の近くで終わります。そこからは「地図で車の位置を見る」を開いて、自分の青い点を赤いピンに近づけてください。' }));
    if (!info.route && !info.map) out.push(el('p', { class: 'small muted', text: info.mode === 'early' ? '車を置いたあと、ここに置いた場所の写真と地図が出ます。' : '車が見つからないときは、下の連絡先にご連絡ください。' }));
    if (info.parkPhoto) out.push(photoFig(info.parkPhoto, '車を置いた場所のまわり', '車を置いた場所の写真'));
    if (info.car || info.plate) out.push(el('div', { class: 'ho-box' }, [
      el('div', { text: 'お渡しする車' }),
      info.car ? el('strong', { text: info.car }) : null,
      info.plate ? el('div', { class: 'small muted', text: 'ナンバー' }) : null,
      info.plate ? el('div', { class: 'ho-plate', text: info.plate }) : null
    ]));
    if (info.carPhoto) out.push(photoFig(info.carPhoto, 'この車です（前から撮った写真）', 'お渡しする車の写真'));
    if (info.route && info.parkAt) out.push(el('p', { class: 'small muted', text: '地図の位置は10mほどずれることがあります。最後は写真とナンバーで確かめてください。' }));
    return out;
  }
  function photoFig(src, cap, alt){ return el('figure', { class: 'ho-fig' }, [el('img', { src: src, alt: alt }), el('figcaption', { class: 'small muted', text: cap })]); }
  function stepKey(){
    var body = [];
    if (info.key) body.push(el('div', { class: 'ho-box' }, [el('div', { text: '鍵の置き場所' }), el('strong', { text: info.key })]));
    else body.push(lead('鍵の置き場所は、予約の確定のときにお知らせした場所です。わからないときは、下の連絡先にご連絡ください。'));
    body.push(lead('鍵を見つけたら、エンジンはまだかけずに、車のまわりを1周見てください。'));
    frame('鍵を取り出してください', body, el('div', { class: 'ho-btns' }, [btn('鍵を見つけました', 'big', next)]));
  }
  function stepShot(i){
    return function(){
      var s = SHOTS[i], have = st.shots[i], body = [];
      /* 撮ったあとは、図の代わりに撮った写真を出す（「次へ」が画面からはみ出さないように） */
      if (s.img && !have) body.push(el('div', { class: 'ho-illus' }, [el('img', { src: s.img, alt: s.label + 'から見た車の図' })]));
      body.push(lead(have ? 'この写真でよければ「次へ」を押してください。' : s.hint));
      var area = el('div', { class: 'ho-shot' });
      if (have) area.appendChild(el('img', { src: have.preview, alt: s.label + 'の写真' }));
      body.push(area);
      var msg = el('p', { class: 'form-error', role: 'alert', hidden: '' });
      body.push(msg);
      function got(f){
        msg.hidden = true; area.textContent = ''; area.appendChild(lead('写真を読み込んでいます…'));
        compress(f).then(function(r){ st.shots[i] = r; keepNav = true; steps[at](); }, function(){
          area.textContent = ''; msg.textContent = 'この写真は読み込めませんでした。もう一度撮ってください。'; msg.hidden = false;
        });
      }
      var nav = el('div', { class: 'ho-btns' }, have
        ? [btn('次へ', 'big', next), btn('撮り直す', 'ghost', function(){ pick(true, got); })]
        : [btn('カメラで撮る', 'big', function(){ pick(true, got); }), btn('写真を選ぶ', 'ghost', function(){ pick(false, got); })]);
      frame(s.title, body, nav);
    };
  }
  /* 車を上から見た図。タップした場所に印（受け取りは赤い○、返却は青い×）を付ける。位置は図の幅・高さに対する割合で送る */
  function diagram(){
    var outMode = info.mode !== 'return';
    var oldMarks = info.mode === 'return' ? (info.pkMarks || []) : (info.mode === 'pickup' ? (info.preMarks || []) : []);
    var wrap = el('div', { class: 'ho-dia' }), box = el('div', { class: 'ho-dia-in' });
    var img = el('img', { src: '../assets/ho-top.png', alt: '車を上から見た図（上が車の前）', draggable: 'false' });
    box.appendChild(img);
    var count = el('span', { class: 'small muted', 'aria-live': 'polite' });
    var undo = btn('最後の印を消す', 'ghost small', function(){ st.marks.pop(); draw(); });
    function dot(m, cls, ch){ return el('span', { class: 'ho-mk ' + cls, style: 'left:' + (m[0] * 100) + '%;top:' + (m[1] * 100) + '%', text: ch, 'aria-hidden': 'true' }); }
    function draw(){
      Array.prototype.forEach.call(box.querySelectorAll('.ho-mk'), function(n){ n.remove(); });
      oldMarks.forEach(function(m){ box.appendChild(dot(m, 'old', '○')); });
      st.marks.forEach(function(m){ box.appendChild(dot(m, outMode ? 'pk' : 'rt', outMode ? '○' : '×')); });
      count.textContent = st.marks.length ? '印：' + st.marks.length + 'か所' : 'まだ印はありません';
      undo.disabled = !st.marks.length;
    }
    box.addEventListener('click', function(ev){
      var r = img.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
      if (x < 0 || x > 1 || y < 0 || y > 1 || st.marks.length >= 10) return;
      st.marks.push([Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]);
      draw();
    });
    wrap.append(box, el('div', { class: 'ho-row ho-dia-tools' }, [undo, count]));
    if (oldMarks.length) wrap.appendChild(el('p', { class: 'small muted', text: info.mode === 'return' ? '灰色の○は、受け取りのときからあったキズです。新しいものにだけ印を付けてください。' : '灰色の○は、貸す前に確認したキズです。新しく見つけたものにだけ印を付けてください。' }));
    draw();
    return wrap;
  }
  function stepDamage(){
    var pickup = info.mode === 'pickup', body = [];
    var preN = (info.preMarks || []).length;
    body.push(lead(info.mode === 'pre' ? '車のまわりを1周見て、前からあるキズやヘコミはありますか？'
      : (pickup ? (preN ? '貸す前に確認したキズが' + preN + 'か所あります（「ある」を押すと、図で見られます）。それ以外に、気になるキズやヘコミはありましたか？' : '車のまわりを1周見て、気になるキズやヘコミはありましたか？')
      : '借りているあいだに、新しいキズやヘコミはできましたか？')));
    if (pickup && st.damage !== true) body.push(el('p', { class: 'small muted', text: '小さなものでも、気になったら写真を撮っておくと、返すときに安心です。' }));
    if (st.damage === true){
      body.push(lead('① 下の図の上で、キズやヘコミのある場所を指でタップしてください（何か所でも）。'));
      body.push(diagram());
      body.push(lead('② キズやヘコミに近づいて、1か所ずつ撮ってください（4枚まで）。'));
      var th = el('div', { class: 'ho-thumbs' });
      st.extra.forEach(function(x, j){ th.appendChild(el('img', { src: x.preview, alt: 'キズの写真' + (j + 1) })); });
      if (st.extra.length) body.push(th);
      var msg = el('p', { class: 'form-error', role: 'alert', hidden: '' });
      body.push(msg);
      var add = function(cam){ return function(){ pick(cam, function(f){ compress(f).then(function(r){ st.extra.push(r); keepNav = true; steps[at](); }, function(){ msg.textContent = 'この写真は読み込めませんでした。もう一度撮ってください。'; msg.hidden = false; }); }); }; };
      var row = [];
      if (st.extra.length < 4) row.push(btn(st.extra.length ? 'もう1枚撮る' : 'キズを撮る', st.extra.length ? 'ghost' : 'big', add(true)));
      if (st.extra.length) row.unshift(btn('次へ', 'big', function(){
        if (!st.marks.length){ msg.textContent = '図の上で、キズのある場所をタップしてください。'; msg.hidden = false; return; }
        next();
      }));
      row.push(btn(pickup ? 'やっぱり気になるキズはない' : 'やっぱりキズはない', 'ghost', function(){ st.damage = false; st.extra = []; st.marks = []; next(); }));
      frame('キズ・ヘコミ', body, el('div', { class: 'ho-btns' }, row));
      return;
    }
    frame('キズ・ヘコミ', body, el('div', { class: 'ho-btns' }, [
      btn('ない', 'big', function(){ st.damage = false; st.extra = []; st.marks = []; next(); }),
      btn('ある（場所と写真）', 'ghost', function(){ st.damage = true; steps[at](); })
    ]));
  }
  /* メーターの数字（km）と燃料の目もり。撮ったメーターの写真を見ながら入れる（貸渡証に書く） */
  function stepMeter(){
    var pickup = info.mode === 'pickup', body = [], have = st.shots[4], warned = '';
    if (have) body.push(el('div', { class: 'ho-shot' }, [el('img', { src: have.preview, alt: 'メーターの写真' })]));
    body.push(lead('いま撮ったメーターの写真を見て、走った距離の合計（km）と、燃料の目もりを入れてください。貸渡証に書きます。'));
    var km = el('input', { id: 'ho-km', type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: '9', placeholder: '例：45120', value: st.km || '' });
    km.addEventListener('input', function(){ st.km = km.value; });
    body.push(el('div', { class: 'ho-field' }, [el('label', { for: 'ho-km', text: '走った距離の合計（km）' }), km]));
    var fu = el('div', { class: 'ho-fuel', role: 'group', 'aria-label': '燃料の目もり' });
    FUELS.forEach(function(f){
      var b = el('button', { type: 'button', class: 'ho-fu' + (st.fuel === f ? ' on' : ''), 'aria-pressed': String(st.fuel === f), text: f });
      b.addEventListener('click', function(){
        st.fuel = f;
        Array.prototype.forEach.call(fu.children, function(c){ var on = c === b; c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); });
      });
      fu.appendChild(b);
    });
    body.push(el('div', { class: 'ho-field' }, [el('span', { text: '燃料の目もり（いちばん近いもの）', style: 'font-weight:700' }), fu]));
    var msg = el('p', { class: 'form-error', role: 'alert', hidden: '' });
    body.push(msg);
    frame('メーターの数字と燃料', body, el('div', { class: 'ho-btns' }, [btn('次へ', 'big', function(){
      var n = digits(st.km), e = [];
      if (!n || n.length > 7) e.push('走った距離の合計（km）を、数字で入れてください。');
      if (!st.fuel) e.push('燃料の目もりを選んでください。');
      if (e.length){ msg.textContent = e.join(' '); msg.hidden = false; return; }
      /* 返すときに、受け取りのときより小さい数字なら、一度だけ確かめてもらう */
      var ref = info.mode === 'return' ? info.pkKm : (pickup ? info.preKm : 0), refName = info.mode === 'return' ? '受け取りのとき' : '貸す前の記録';
      if (ref && Number(n) < ref && warned !== n){
        warned = n;
        msg.textContent = refName + '（' + Number(ref).toLocaleString('ja-JP') + ' km）より小さい数字です。メーターをもう一度確かめてください。合っていれば、もう一度「次へ」を押してください。';
        msg.hidden = false; return;
      }
      next();
    })]));
  }
  /* 返すとき：借りているあいだの事故や故障（貸渡証の「事故・故障」に書く） */
  function stepAccident(){
    var body = [lead('借りているあいだに、事故や故障はありましたか？')];
    if (st.acc === true){
      var ta = el('textarea', { id: 'ho-acc', rows: '3', maxlength: '200', placeholder: '例：12月20日、駐車場で後ろを軽くこすった' });
      ta.value = st.accText || '';
      ta.addEventListener('input', function(){ st.accText = ta.value; });
      body.push(el('div', { class: 'ho-field' }, [el('label', { for: 'ho-acc', text: 'いつ・どんなことがあったか' }), ta]));
      var msg = el('p', { class: 'form-error', role: 'alert', hidden: '' });
      body.push(msg);
      frame('事故・故障', body, el('div', { class: 'ho-btns' }, [
        btn('次へ', 'big', function(){ if (!String(st.accText || '').trim()){ msg.textContent = 'いつ・どんなことがあったかを書いてください。'; msg.hidden = false; return; } next(); }),
        btn('やっぱりなかった', 'ghost', function(){ st.acc = false; st.accText = ''; next(); })
      ]));
      return;
    }
    frame('事故・故障', body, el('div', { class: 'ho-btns' }, [
      btn('なかった', 'big', function(){ st.acc = false; st.accText = ''; next(); }),
      btn('あった', 'ghost', function(){ st.acc = true; steps[at](); })
    ]));
  }
  function licField(id, label, value, onInput){
    var input = el('input', { id: id, type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: '20', placeholder: '例：012345678901', value: value || '' });
    input.addEventListener('input', function(){ onInput(input.value); });
    return el('div', { class: 'ho-field' }, [el('label', { for: id, text: label }), input]);
  }
  function textField(id, label, value, onInput){
    var input = el('input', { id: id, type: 'text', autocomplete: 'off', maxlength: '120', value: value || '' });
    input.addEventListener('input', function(){ onInput(input.value); });
    return el('div', { class: 'ho-field' }, [el('label', { for: id, text: label }), input]);
  }
  function kindField(id, label, value, onChange){
    var sel = el('select', { id: id });
    (info.kinds || []).forEach(function(k){ var o = el('option', { value: k, text: k }); if (k === value) o.selected = true; sel.appendChild(o); });
    sel.addEventListener('change', function(){ onChange(sel.value); });
    if (!value) onChange(sel.value);
    return el('div', { class: 'ho-field' }, [el('label', { for: id, text: label }), sel]);
  }
  function digits(v){ return String(v || '').replace(/[０-９]/g, function(c){ return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/[^0-9]/g, ''); }
  /* 免許証を撮ると番号（と運転者2は住所）を欄に入れる。写真は読むだけで、送らず残さない */
  var ocrMsg = { 1: '', 2: '' };
  function scanBtn(who){
    var nodes = [btn('免許証を撮って読み取る', 'ghost', function(){
      if (busy || !window.CablueieLic) return;
      pick(true, function(f){
        busy = true; ocrMsg[who] = '読み取っています…（はじめは30秒ほどかかります）'; keepNav = false; steps[at]();
        compress(f, 1800).then(function(p){ return window.CablueieLic.read(p.preview); }).then(function(r){
          var got = [];
          if (r.no){ if (who === 1) st.licNo = r.no; else st.lic2No = r.no; got.push('番号'); }
          if (who === 2 && r.addr){ st.lic2Addr = r.addr; got.push('住所'); }
          ocrMsg[who] = got.length ? got.join('と') + 'を入れました。まちがいがないか確かめてください。' : 'うまく読めませんでした。明るい所でもう一度撮るか、手で入れてください。';
        }).catch(function(){ ocrMsg[who] = '読み取れませんでした。手で入れてください。'; })
          .then(function(){ busy = false; steps[at](); });
      });
    })];
    if (ocrMsg[who]) nodes.push(el('p', { class: 'ho-lead', role: 'status', text: ocrMsg[who] }));
    return el('div', { class: 'ho-field' }, nodes);
  }
  function stepLicense(){
    var body = [lead('運転免許証の番号（表に書いてある12けたの数字）を入れてください。貸渡証に書くために使います。免許証を撮ると、番号が自動で入ります（写真は送らず、残しません）。')];
    var msg = el('p', { class: 'form-error', role: 'alert', hidden: '' });
    body.push(scanBtn(1));
    body.push(licField('ho-lic', '免許証の番号（12けた）', st.licNo, function(v){ st.licNo = v; }));
    body.push(kindField('ho-kind', '免許の種類', st.licKind, function(v){ st.licKind = v; }));
    if (info.driver2){
      body.push(lead('追加の運転者（' + info.driver2 + ' 様）の免許証の番号と住所も、わかれば入れてください。免許証を撮ると、番号と住所が自動で入ります。'));
      body.push(scanBtn(2));
      body.push(licField('ho-lic2', info.driver2 + ' 様の免許証の番号', st.lic2No, function(v){ st.lic2No = v; }));
      body.push(kindField('ho-kind2', info.driver2 + ' 様の免許の種類', st.lic2Kind, function(v){ st.lic2Kind = v; }));
      body.push(textField('ho-addr2', info.driver2 + ' 様の住所（免許証に書いてある住所）', st.lic2Addr, function(v){ st.lic2Addr = v; }));
    }
    body.push(msg);
    frame('運転免許証の番号', body, el('div', { class: 'ho-btns' }, [btn('次へ', 'big', function(){
      var e = [];
      if (digits(st.licNo).length !== 12) e.push('免許証の番号は、12けたの数字で入れてください。');
      if (info.driver2 && String(st.lic2No || '').trim() && digits(st.lic2No).length !== 12) e.push(info.driver2 + ' 様の免許証の番号も、12けたの数字で入れてください（わからなければ空のままで大丈夫です）。');
      if (e.length){ msg.textContent = e.join(' '); msg.hidden = false; return; }
      next();
    })]));
  }
  function stepSign(){
    var pickup = info.mode === 'pickup', body = [];
    if (pickup){
      body.push(el('div', { class: 'ho-box' }, [
        el('div', { text: '返す日：' + jp(info.end) }), el('div', { text: '返す場所：' + (info.outPlace || '予約のときに決めた場所') })
      ]));
      body.push(el('ul', { class: 'ho-list' }, [
        el('li', { text: '届け出た運転者のほかは、運転できません。' }),
        el('li', { text: '事故・故障のときは、警察（110）と当方に必ず連絡してください。' }),
        el('li', { text: '借りているあいだの日常点検（タイヤ・ライトなど）は、借りる方がします。' }),
        el('li', { text: '貸渡証はメールでお送りします。運転中はスマホに保存して、持っていてください。' })
      ]));
      body.push(el('p', { class: 'small muted' }, ['そのほかの条件は、', el('a', { href: '../terms/', target: '_blank', rel: 'noopener', text: '貸渡約款' }), 'のとおりです。']));
    } else {
      var kc = el('input', { type: 'checkbox' }); kc.checked = st.keyBack;
      kc.addEventListener('change', function(){ st.keyBack = kc.checked; update(); });
      body.push(el('label', { class: 'ho-check' }, [kc, el('span', { text: '鍵を元の場所に戻しました' + (info.key ? '（' + info.key + '）' : '') + '。車内に忘れ物がないか確かめました。' })]));
    }
    var ac = el('input', { type: 'checkbox' }); ac.checked = st.agree;
    ac.addEventListener('change', function(){ st.agree = ac.checked; update(); });
    body.push(el('label', { class: 'ho-check' }, [ac, el('span', { text: pickup ? '上の内容と、車の状態を確かめて、車を受け取りました。' : '撮った写真の状態で、車を返しました。' })]));
    var pad = sigPad();
    body.push(el('div', { class: 'ho-field' }, [el('span', { text: '最後に、お名前を指で書いてください', style: 'font-weight:700' }), pad.node]));
    body.push(el('div', { class: 'ho-row' }, [btn('サインを書き直す', 'ghost', function(){ pad.clear(); })]));
    var msg = el('p', { class: 'form-error', role: 'alert', hidden: '' });
    body.push(msg);
    var send = btn(pickup ? '受け取りました（送信する）' : '返しました（送信する）', 'big', function(){ submit(pad, msg, send); });
    function update(){ send.disabled = busy || !st.agree || !pad.ok() || (!pickup && !st.keyBack); }
    pad.onChange(update);
    frame(pickup ? '内容の確認とサイン' : '鍵とサイン', body, el('div', { class: 'ho-btns' }, [send]));
    pad.init(); update();
  }
  function submit(pad, msg, send){
    if (busy) return;
    if (!pad.ok()){ msg.textContent = '画面にお名前を書いてください。'; msg.hidden = false; return; }
    busy = true; msg.hidden = true;
    var label = send.textContent;
    send.disabled = true; send.textContent = '送信しています…（1分ほどかかることがあります）';
    var data = { r: ids.r, k: ids.k, mode: info.mode, agree: st.agree, keyBack: st.keyBack,
      /* 写真には名前（前・右…メーター）を付けて送る。受け取りはメーターだけ */
      photos: SHOTS.map(function(s, i){ var x = st.shots[i]; return x ? { label: s.label, mime: x.mime, data: x.data } : null; }).filter(Boolean),
      extra: st.damage ? st.extra.map(function(x){ return { mime: x.mime, data: x.data }; }) : [],
      marks: st.damage ? st.marks : [], km: digits(st.km), fuel: st.fuel,
      sig: pad.png() };
    if (info.mode === 'return'){ data.acc = st.acc ? 'yes' : 'no'; data.accText = st.acc ? String(st.accText || '').trim() : ''; }
    if (info.mode === 'pickup'){ data.licNo = digits(st.licNo); data.licKind = st.licKind; data.lic2No = digits(st.lic2No); data.lic2Kind = st.lic2Kind; data.lic2Addr = String(st.lic2Addr || '').trim(); }
    fetch(CFG.api, { method: 'POST', body: JSON.stringify({ action: 'ho', data: data }) })
      .then(function(resp){ return resp.json(); })
      .then(function(res){
        if (!res || !res.ok) throw new Error((res && res.error) || FAIL);
        sent = true; busy = false;
        done(res.data && res.data.at);
      })
      .catch(function(e){
        busy = false; send.textContent = label; send.disabled = false;
        msg.textContent = clean(e) + ' 撮った写真は残っているので、もう一度「送信する」を押してください。'; msg.hidden = false;
      });
  }
  function done(when){
    steps = [done]; at = 0;
    var pickup = info.mode === 'pickup', body = [];
    if (pickup){
      body.push(lead('受け取りの手続きが終わりました。ありがとうございます。'));
      body.push(el('div', { class: 'ho-box' }, [el('div', { text: '貸渡証をメールでお送りしました。' }), el('strong', { text: '運転するときは、そのメールをスマホに保存して持っていてください。' })]));
      body.push(lead('返す日（' + jp(info.end) + '）に、このページをもう一度開いて、返却の手続きをしてください。前の日にもメールでご案内します。'));
    } else {
      body.push(lead('返却の手続きが終わりました。ご利用ありがとうございました。'));
      body.push(lead('車の状態を確かめて、燃料の不足など精算が必要なときだけ、内容と金額をメールでお知らせします。'));
    }
    if (when) body.push(el('p', { class: 'small muted', text: '受付：' + when }));
    frame(pickup ? '受け取りました' : '返却を受け付けました', body, null);
  }
  /* ---------- 貸す前の記録（中江さん用） ---------- */
  function stepPreStart(){
    var body = [lead(info.name + ' 様にお渡しする前の、車の状態の記録です（借りる日：' + jp(info.start) + '）。')];
    body.push(el('ul', { class: 'ho-list' }, [el('li', { text: '車のまわり4方向とメーターの写真' }), el('li', { text: '走った距離の合計（km）と燃料' }), el('li', { text: '前からあるキズの場所（図にタップ）と写真' })]));
    if (info.pre) body.push(el('div', { class: 'ho-box' }, [
      el('div', { text: '前に記録した内容（' + info.pre.at + '）' }),
      el('strong', { text: Number(info.pre.km).toLocaleString('ja-JP') + ' km・燃料 ' + info.pre.fu + ((info.pre.mk || []).length ? '・キズ ' + info.pre.mk.length + 'か所' : '') }),
      el('div', { class: 'small muted', text: 'もう一度記録すると、新しい内容に置きかわります。' })
    ]));
    body.push(lead('お客様の受け取りの画面に、キズの印が灰色で出ます。貸渡証の「発メーター」「発燃料」と車の図にも入ります。'));
    body.push(lead('空港など事務所以外で渡すときは、車を置いたあとに「車を置いた場所を知らせる」も押してください。'));
    frame('貸す前の記録', body, el('div', { class: 'ho-btns' }, [btn('始める', 'big', next), btn('車を置いた場所を知らせる', 'ghost', function(){ steps = [stepPark]; go(0); })]));
  }
  function preFlow(){
    steps = [stepPreStart];
    SHOTS.forEach(function(s, i){ steps.push(stepShot(i)); });
    steps.push(stepMeter, stepDamage, stepPreSend);
    go(0);
  }
  /* ---------- 車を置いた場所（中江さん用）：スマホの位置・まわりの写真・ひとこと。お客様の受け取りの画面の「車の場所」がこれに変わる ---------- */
  function stepPark(){
    var body = [lead(info.name + ' 様にお渡しする車を置いたら、その場所で知らせてください。お客様の受け取りの画面に、この場所の地図と道案内、写真が出ます。')];
    if (info.park) body.push(el('div', { class: 'ho-box' }, [
      el('div', { text: '前に知らせた内容（' + info.park.at + '）' }),
      el('strong', { text: info.park.note || (info.park.ll ? '場所（地図）だけ' : '写真だけ') }),
      el('div', { class: 'small muted', text: 'もう一度送ると、新しい内容に置きかわります。' })
    ]));
    /* ① スマホの位置 */
    var locMsg = el('p', { class: 'small', 'aria-live': 'polite' });
    var locBtn = btn('今いる場所を記録する', 'big', getLoc);
    function showLoc(){
      if (!st.parkLL) return;
      locBtn.textContent = '場所を記録し直す'; locBtn.className = 'btn ghost';
      locMsg.textContent = '記録しました（ずれは約' + st.parkLL.acc + 'm）。' + (st.parkLL.acc > 50 ? 'ずれが大きいので、空が見える場所でもう一度押すと良くなります。' : '');
    }
    function getLoc(){
      if (!navigator.geolocation){ locMsg.textContent = 'このスマホでは場所を使えません。写真と説明だけで送れます。'; return; }
      locBtn.disabled = true; locMsg.textContent = '場所を調べています…（10秒ほど）';
      navigator.geolocation.getCurrentPosition(function(p){
        locBtn.disabled = false;
        st.parkLL = { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy || 0) };
        showLoc();
      }, function(e){
        locBtn.disabled = false;
        locMsg.textContent = e && e.code === 1 ? '場所を使うことが許可されていません。スマホの設定で、ブラウザの位置情報をオンにしてください。写真と説明だけでも送れます。' : '場所を調べられませんでした。もう一度押すか、写真と説明だけで送ってください。';
      }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    }
    /* ② まわりの写真 */
    var area = el('div', { class: 'ho-shot' }), photoMsg = el('p', { class: 'form-error', role: 'alert', hidden: '' });
    var camBtn = btn('カメラで撮る', 'ghost', function(){ pick(true, got); });
    function showPhoto(){
      area.textContent = '';
      if (st.parkPhoto){ area.appendChild(el('img', { src: st.parkPhoto.preview, alt: '置いた場所の写真' })); camBtn.textContent = '撮り直す'; }
    }
    function got(f){
      photoMsg.hidden = true; area.textContent = ''; area.appendChild(lead('写真を読み込んでいます…'));
      compress(f, 1280).then(function(r){ st.parkPhoto = r; showPhoto(); }, function(){
        area.textContent = ''; photoMsg.textContent = 'この写真は読み込めませんでした。もう一度撮ってください。'; photoMsg.hidden = false;
      });
    }
    /* ③ ひとこと */
    var ta = el('textarea', { id: 'ho-park-note', rows: '2', maxlength: '120', placeholder: '例：空港の駐車場。ターミナルを出て右、出口側から3列目' });
    ta.value = info.park && info.park.note || '';
    var msg = el('p', { class: 'form-error', role: 'alert', hidden: '' });
    var send = btn('この内容で知らせる', 'big', function(){ submitPark(ta.value, msg, send); });
    body.push(
      el('div', { class: 'ho-field' }, [el('strong', { text: '① 車のそばで、今いる場所を記録します' }), el('div', { class: 'ho-btns' }, [locBtn]), locMsg]),
      el('div', { class: 'ho-field' }, [el('strong', { text: '② 車とまわりの写真を1枚' }), el('p', { class: 'small muted', text: 'ナンバーと、柱の番号や建物などの目印が入ると、お客様が見つけやすくなります。' }), area, el('div', { class: 'ho-row' }, [camBtn, btn('写真を選ぶ', 'ghost', function(){ pick(false, got); })]), photoMsg]),
      el('div', { class: 'ho-field' }, [el('label', { for: 'ho-park-note', text: '③ 置いた場所の説明（ひとこと）' }), ta]),
      msg);
    frame('車を置いた場所', body, el('div', { class: 'ho-btns' }, [send, el('button', { type: 'button', class: 'ho-back', text: '← 最初の画面にもどる', onclick: preFlow })]));
    showLoc(); showPhoto();
  }
  function submitPark(note, msg, send){
    if (busy) return;
    note = String(note || '').trim();
    if (!st.parkLL && !note){ msg.textContent = '「今いる場所を記録する」を押すか、置いた場所の説明を書いてください。'; msg.hidden = false; return; }
    busy = true; msg.hidden = true;
    var label = send.textContent;
    send.disabled = true; send.textContent = '送信しています…';
    var data = { r: ids.r, o: ids.o, note: note,
      lat: st.parkLL ? st.parkLL.lat : '', lng: st.parkLL ? st.parkLL.lng : '', acc: st.parkLL ? st.parkLL.acc : '',
      photo: st.parkPhoto ? { mime: st.parkPhoto.mime, data: st.parkPhoto.data } : null };
    fetch(CFG.api, { method: 'POST', body: JSON.stringify({ action: 'hopark', data: data }) })
      .then(function(resp){ return resp.json(); })
      .then(function(res){
        if (!res || !res.ok) throw new Error((res && res.error) || FAIL);
        busy = false;
        var shown = [];
        if (st.parkLL) shown.push('地図と道案内');
        if (st.parkPhoto) shown.push('写真');
        if (note) shown.push('説明');
        var when = res.data && res.data.at;
        steps = [function(){}]; at = 0;
        frame('知らせました', [
          lead(info.name + ' 様の受け取りの画面の「車の場所」に、' + shown.join('・') + 'が出ます。'),
          when ? el('p', { class: 'small muted', text: '記録：' + when }) : null
        ], null);
      })
      .catch(function(e){
        busy = false; send.textContent = label; send.disabled = false;
        msg.textContent = clean(e) + ' 写真は残っているので、もう一度押してください。'; msg.hidden = false;
      });
  }
  function stepPreSend(){
    var body = [el('div', { class: 'ho-box' }, [
      el('div', { text: '走った距離：' + Number(digits(st.km)).toLocaleString('ja-JP') + ' km' }),
      el('div', { text: '燃料：' + st.fuel }),
      el('div', { text: 'キズ：' + (st.damage ? st.marks.length + 'か所（写真 ' + st.extra.length + '枚）' : 'なし') })
    ])];
    var msg = el('p', { class: 'form-error', role: 'alert', hidden: '' });
    body.push(msg);
    var send = btn('この内容で記録する', 'big', function(){ submitPre(msg, send); });
    frame('内容の確認', body, el('div', { class: 'ho-btns' }, [send]));
  }
  function submitPre(msg, send){
    if (busy) return;
    busy = true; msg.hidden = true;
    var label = send.textContent;
    send.disabled = true; send.textContent = '送信しています…（1分ほどかかることがあります）';
    var data = { r: ids.r, o: ids.o, km: digits(st.km), fuel: st.fuel, marks: st.damage ? st.marks : [],
      photos: SHOTS.map(function(s, i){ var x = st.shots[i]; return x ? { label: s.label, mime: x.mime, data: x.data } : null; }).filter(Boolean),
      extra: st.damage ? st.extra.map(function(x){ return { mime: x.mime, data: x.data }; }) : [] };
    fetch(CFG.api, { method: 'POST', body: JSON.stringify({ action: 'hopre', data: data }) })
      .then(function(resp){ return resp.json(); })
      .then(function(res){
        if (!res || !res.ok) throw new Error((res && res.error) || FAIL);
        sent = true; busy = false;
        var when = res.data && res.data.at;
        steps = [function(){}]; at = 0;
        frame('記録しました', [
          lead('貸す前の記録をしました。お客様の受け取りの画面に、キズの印が灰色で出ます。'),
          lead('貸渡証を作り直して、メールでお送りしました（会って渡すときは、印刷して使えます）。'),
          when ? el('p', { class: 'small muted', text: '記録：' + when }) : null
        ], null);
      })
      .catch(function(e){
        busy = false; send.textContent = label; send.disabled = false;
        msg.textContent = clean(e) + ' 撮った写真は残っているので、もう一度押してください。'; msg.hidden = false;
      });
  }
  /* ---------- 借りているあいだ（返す日より前）：困ったときと、返却の手続きを選ぶ ---------- */
  function todayYmd(){ var t = new Date(); return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2); }
  function stepRenting(){
    steps = [stepRenting]; at = 0; hideSos = true;
    var body = [lead(info.name + ' 様、ご利用ありがとうございます。今は、車をお貸ししている期間です。')];
    body.push(el('div', { class: 'ho-box' }, [el('div', { text: '返す日' }), el('strong', { text: jp(info.end) }), el('div', { class: 'small muted', text: '返す場所：' + (info.outPlace || '予約のときに決めた場所') })]));
    body.push(lead('事故・故障・パンク・鍵のことなど、困ったときは「困ったとき」を押してください。することの手順が出て、そのまま当方に知らせられます。'));
    frame('借りているあいだ', body, el('div', { class: 'ho-btns' }, [
      btn('困ったとき（事故・故障・鍵など）', 'big', troubleStart),
      btn('車を返す（返却の手続き）', 'ghost', returnFlow)
    ]));
  }
  function returnFlow(){
    hideSos = false; back = null;
    steps = [stepWhere];
    SHOTS.forEach(function(s, i){ steps.push(stepShot(i)); });
    steps.push(stepMeter, stepDamage, stepAccident, stepSign);
    go(0);
  }
  /* ---------- 困ったとき ---------- */
  function callLink(){ return info.phone ? el('a', { class: 'btn ghost', href: 'tel:' + String(info.phone).replace(/[^0-9+]/g, ''), text: '電話する（' + info.phone + '）' }) : null; }
  /* sent：知らせたあとの画面では「下のボタンで知らせて」の行を出さない */
  function todoList(t, sent){ return el('ol', { class: 'ho-list' }, t.todo.filter(function(s){ return !sent || !/^(下のボタンで|何があったかを下に|見つからないときは)/.test(s); }).map(function(s){ return el('li', { text: s }); })); }
  function troubleStart(){
    if (!back) back = { steps: steps, at: at };
    hideSos = true; stepTroubleKind();
  }
  function troubleBack(){
    var b = back; back = null; hideSos = false;
    if (b){ steps = b.steps; at = b.at; steps[at](); }
  }
  function stepTroubleKind(){
    steps = [stepTroubleKind]; at = 0;
    var list = TROUBLES.filter(function(t){ return !t.pickup || info.mode === 'pickup'; });
    var body = [lead('どうしましたか？ あてはまるものを押してください。することの手順が出て、そのまま当方に知らせられます。')];
    body.push(el('div', { class: 'ho-btns' }, list.map(function(t){ return btn(t.label, 'ghost', function(){ st.tk = t; stepTroubleDo(); }); })));
    frame('困ったとき', body, el('div', { class: 'ho-btns' }, [callLink(), el('button', { type: 'button', class: 'ho-back', text: '← もとの画面にもどる', onclick: troubleBack })]));
  }
  function stepTroubleDo(){
    steps = [stepTroubleDo]; at = 0;
    var t = st.tk, body = [todoList(t)];
    var locMsg = el('p', { class: 'small', 'aria-live': 'polite' });
    var locBtn = btn('今いる場所を付ける', 'ghost', function(){
      if (!navigator.geolocation){ locMsg.textContent = 'このスマホでは場所を使えません。場所は書いて知らせてください。'; return; }
      locBtn.disabled = true; locMsg.textContent = '場所を調べています…（10秒ほど）';
      navigator.geolocation.getCurrentPosition(function(p){
        locBtn.disabled = false;
        st.tLL = { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy || 0) };
        locBtn.textContent = '場所を付け直す';
        locMsg.textContent = '今いる場所を付けました（ずれは約' + st.tLL.acc + 'm）。';
      }, function(e){
        locBtn.disabled = false;
        locMsg.textContent = e && e.code === 1 ? '場所を使うことが許可されていません。場所は書いて知らせてください。' : '場所を調べられませんでした。場所は書いて知らせてください。';
      }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    });
    if (st.tLL){ locBtn.textContent = '場所を付け直す'; locMsg.textContent = '今いる場所を付けています（ずれは約' + st.tLL.acc + 'm）。'; }
    var ta = el('textarea', { id: 'ho-tr-note', rows: '3', maxlength: '500', placeholder: t.ph });
    ta.value = st.tNote || ''; ta.addEventListener('input', function(){ st.tNote = ta.value; });
    var tel = el('input', { id: 'ho-tr-tel', type: 'tel', inputmode: 'tel', autocomplete: 'tel', maxlength: '20', placeholder: '例：090-1234-5678' });
    tel.value = st.tTel || ''; tel.addEventListener('input', function(){ st.tTel = tel.value; });
    var msg = el('p', { class: 'form-error', role: 'alert', hidden: '' });
    var send = btn('当方に知らせる', 'big', function(){ submitTrouble(msg, send); });
    body.push(el('h3', { text: '当方に知らせる' }),
      el('div', { class: 'ho-field' }, [el('label', { for: 'ho-tr-note', text: '何があったか（ひとこと）' }), ta]),
      el('div', { class: 'ho-field' }, [el('label', { for: 'ho-tr-tel', text: '折り返しの電話番号' }), tel]),
      el('div', { class: 'ho-field' }, [el('div', { class: 'ho-btns' }, [locBtn]), locMsg]),
      msg);
    frame(t.label, body, el('div', { class: 'ho-btns' }, [send, callLink(), el('button', { type: 'button', class: 'ho-back', text: '← ほかのことを選ぶ', onclick: stepTroubleKind })]));
  }
  function submitTrouble(msg, send){
    if (busy) return;
    busy = true; msg.hidden = true;
    var label = send.textContent;
    send.disabled = true; send.textContent = '送信しています…';
    var data = { r: ids.r, k: ids.k, kind: st.tk.k, note: String(st.tNote || '').trim(), tel: String(st.tTel || '').trim(),
      lat: st.tLL ? st.tLL.lat : '', lng: st.tLL ? st.tLL.lng : '', acc: st.tLL ? st.tLL.acc : '' };
    fetch(CFG.api, { method: 'POST', body: JSON.stringify({ action: 'trouble', data: data }) })
      .then(function(resp){ return resp.json(); })
      .then(function(res){
        if (!res || !res.ok) throw new Error((res && res.error) || FAIL);
        busy = false; st.tNote = '';
        var when = res.data && res.data.at, t = st.tk;
        steps = [function(){}]; at = 0;
        frame('当方に知らせました', [
          lead('「' + t.label + '」のご連絡を受け付けました。内容を確かめて、折り返しご連絡します。'),
          el('div', { class: 'ho-box' }, [el('strong', { text: '急ぎのときや、身の危険があるときは、お電話もしてください。' })]),
          todoList(t, true),
          when ? el('p', { class: 'small muted', text: '受付：' + when }) : null
        ], el('div', { class: 'ho-btns' }, [callLink(), el('button', { type: 'button', class: 'ho-back', text: '← もとの画面にもどる', onclick: troubleBack })]));
      })
      .catch(function(e){
        busy = false; send.textContent = label; send.disabled = false;
        msg.textContent = clean(e) + ' 急ぎのときは、お電話でご連絡ください。'; msg.hidden = false;
      });
  }
  function stepInfo(title, text){
    steps = [function(){ stepInfo(title, text); }]; at = 0;
    var body = [lead(text)];
    if (info.mode === 'early') body = body.concat(carBlock());
    frame(title, body, null);
  }

  function start(d){
    info = d;
    $('ho-loading').hidden = true;
    if (d.mode === 'pre-closed') return stepInfo('受け取りが済んでいます', 'お客様の受け取りの手続きが、もう済んでいます（' + (d.pickedAt || '') + '）。貸す前の記録は、受け取りの前だけできます。');
    if (d.mode === 'pre') return preFlow();
    if (d.mode === 'early') return stepInfo('受け取りの手続きは、借りる日からです', '受け取りの手続きは、借りる日（' + jp(d.start) + '）からできます。当日、車に着いたら、このページをもう一度開いてください。鍵の置き場所も、その日に表示されます。');
    if (d.mode === 'done') return stepInfo('手続きは終わっています', '返却の手続きまで終わっています（受付：' + (d.returnedAt || '') + '）。ご利用ありがとうございました。');
    if (d.mode !== 'pickup' && d.mode !== 'return') return stepInfo('今は手続きできません', 'このご予約では、今は受け取り・返却の手続きができません。ご不明な点は、お問い合わせください。');
    /* 受け取り：まわりは見るだけ（車を置いたときの写真は当方で撮る）→ 気になるキズだけ撮る → メーター。返却：まわり4枚とメーター */
    if (d.mode === 'return') return d.end && todayYmd() < d.end ? stepRenting() : returnFlow();
    steps = [stepWhere, stepKey, stepDamage, stepShot(4), stepMeter, stepLicense, stepSign];
    go(0);
  }
  window.addEventListener('beforeunload', function(ev){ if (!sent && st.shots.length){ ev.preventDefault(); ev.returnValue = ''; } });

  if (!CFG.api) return fatal('設定を読み込めませんでした。お手数ですが、お問い合わせください。');
  if (!ids.r || (!ids.k && !ids.o)) return fatal('ページのリンクが正しくありません。メールに書かれたリンクから開いてください。');
  fetch(CFG.api + '?' + new URLSearchParams(ids.o ? { api: 'hopre', r: ids.r, o: ids.o } : { api: 'ho', r: ids.r, k: ids.k }).toString())
    .then(function(resp){ return resp.json(); })
    .then(function(res){ if (!res || !res.ok) throw new Error((res && res.error) || FAIL); start(res.data); })
    .catch(function(e){ fatal(clean(e)); });
})();
