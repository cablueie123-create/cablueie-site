/* 免許証の写真から、番号（12けた）と住所を読み取る。読み取りはスマホの中だけで行い、写真はどこにも送らず保存もしない（読み取りの道具だけをネットから取ってくる） */
(function(root){
  'use strict';
  var LIB = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  var loading = null;

  function half(s){ return String(s || '').replace(/[０-９]/g, function(c){ return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }); }

  /* 読み取った文字から { no, addr } を取り出す。見つからないものは '' */
  function parse(text){
    var t = half(text).replace(/\r/g, '');
    var flat = t.replace(/(\d)[ \t]+(?=\d)/g, '$1');
    var m = flat.match(/第\s*(\d{12})\s*号/) || flat.match(/(?:^|\D)(\d{12})(?!\d)/);
    var lines = t.split('\n').map(function(l){ return l.replace(/[\s　]+/g, ''); });
    var addr = '';
    for (var i = 0; i < lines.length; i++){
      var k = lines[i].indexOf('住所');
      if (k < 0) continue;
      addr = lines[i].slice(k + 2) || lines[i + 1] || '';
      break;
    }
    return { no: m ? m[1] : '', addr: addr.slice(0, 120) };
  }

  function lib(){
    if (root.Tesseract) return Promise.resolve(root.Tesseract);
    if (!loading) loading = new Promise(function(resolve, reject){
      var s = document.createElement('script');
      s.src = LIB; s.async = true;
      s.onload = function(){ root.Tesseract ? resolve(root.Tesseract) : reject(new Error('lib')); };
      s.onerror = function(){ loading = null; reject(new Error('lib')); };
      document.head.appendChild(s);
    });
    return loading;
  }

  /* image：画像の dataURL か canvas */
  function read(image){
    return lib().then(function(T){ return T.recognize(image, 'jpn'); }).then(function(r){ return parse(r && r.data && r.data.text); });
  }

  root.CablueieLic = { parse: parse, read: read };
})(typeof window !== 'undefined' ? window : globalThis);
