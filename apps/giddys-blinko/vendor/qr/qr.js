/* Copied byte for byte from Trip Sheet's app-source/qr.js (OFiDCrypt/trip-sheet, branch source, Dec 30 2026) for Blinko's offline card swaps.
   Step 3 of card swaps moves this into the shared cabin-link module, so both apps load one copy. Do not edit here: change Trip Sheet's, then copy. */
/* ===== QR CODES (shared module, 650): text in, a QR code out as SVG markup. No library: byte mode, error correction L or M,
   versions 1 to 40, the mask with the lowest penalty, as the QR standard (ISO/IEC 18004) lays out. Used by Cabin Link for the hotspot
   join code and the link code; the rider page carries the same file.
   Public: window.kcQR(text, {ecl:'L'|'M', dark, light, quiet}) -> {svg, size} ; window.kcQR.matrix(text, ecl) -> rows of true/false
   Remove qr.js and the callers fall back to text codes (they check window.kcQR). ===== */
(function(){
'use strict';
if(window.kcQR)return;
// error correction codewords per block, and number of blocks, by version (index 1..40)
var ECW={L:[0,7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28,28,28,30,30,26,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30],
         M:[0,10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26,26,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28]},
    NB={L:[0,1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8,8,9,9,10,12,12,12,13,14,15,16,17,18,19,19,20,21,22,24,25],
        M:[0,1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16,17,17,18,20,21,23,25,26,28,29,31,33,35,37,38,40,43,45,47,49]},
    FMT={L:1,M:0};
function rawModules(v){var r=(16*v+128)*v+64;if(v>=2){var n=Math.floor(v/7)+2;r-=(25*n-10)*n-55;if(v>=7)r-=36}return r}
function dataCodewords(v,e){return Math.floor(rawModules(v)/8)-ECW[e][v]*NB[e][v]}
/* Reed-Solomon over GF(256), polynomial 0x11D */
function mul(x,y){var z=0;for(var i=7;i>=0;i--){z=(z<<1)^((z>>>7)*0x11D);z^=((y>>>i)&1)*x}return z&255}
function divisor(deg){var r=[];for(var i=0;i<deg-1;i++)r.push(0);r.push(1);var root=1;
 for(i=0;i<deg;i++){for(var j=0;j<r.length;j++){r[j]=mul(r[j],root);if(j+1<r.length)r[j]^=r[j+1]}root=mul(root,2)}return r}
function remainder(data,div){var r=div.map(function(){return 0});
 data.forEach(function(b){var f=b^r.shift();r.push(0);div.forEach(function(c,i){r[i]^=mul(c,f)})});return r}
function utf8(s){var o=[],t=unescape(encodeURIComponent(s));for(var i=0;i<t.length;i++)o.push(t.charCodeAt(i));return o}
function build(text,ecl){
 var bytes=utf8(text),v,e=ecl==='M'?'M':'L';
 for(v=1;v<=40;v++){var cap=dataCodewords(v,e)*8,need=4+(v<10?8:16)+bytes.length*8;if(need<=cap)break}
 if(v>40)throw new Error('Too much for one QR code');
 var bits=[],put=function(val,n){for(var i=n-1;i>=0;i--)bits.push((val>>>i)&1)};
 put(4,4);put(bytes.length,v<10?8:16);bytes.forEach(function(b){put(b,8)});
 var cap=dataCodewords(v,e)*8;put(0,Math.min(4,cap-bits.length));put(0,(8-bits.length%8)%8);
 for(var pad=0xEC;bits.length<cap;pad^=0xEC^0x11)put(pad,8);
 var data=[];for(var i=0;i<bits.length;i+=8){var b=0;for(var k=0;k<8;k++)b=(b<<1)|bits[i+k];data.push(b)}
 // split into blocks, add error correction, interleave
 var nb=NB[e][v],ecw=ECW[e][v],raw=Math.floor(rawModules(v)/8),nShort=nb-raw%nb,shortLen=Math.floor(raw/nb),div=divisor(ecw),blocks=[],p=0;
 for(i=0;i<nb;i++){var dl=shortLen-ecw+(i<nShort?0:1),d=data.slice(p,p+dl);p+=dl;var ec=remainder(d,div);if(i<nShort)d.push(0);blocks.push(d.concat(ec))}
 var out=[];for(i=0;i<blocks[0].length;i++)blocks.forEach(function(bl,j){if(i!==shortLen-ecw||j>=nShort)out.push(bl[i])});
 // matrix
 var S=v*4+17,m=[],fn=[];for(i=0;i<S;i++){m.push(new Array(S).fill(false));fn.push(new Array(S).fill(false))}
 function set(x,y,d){m[y][x]=d;fn[y][x]=true}
 for(i=0;i<S;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
 function finder(cx,cy){for(var dy=-4;dy<=4;dy++)for(var dx=-4;dx<=4;dx++){var dist=Math.max(Math.abs(dx),Math.abs(dy)),x=cx+dx,y=cy+dy;if(x>=0&&x<S&&y>=0&&y<S)set(x,y,dist!==2&&dist!==4)}}
 finder(3,3);finder(S-4,3);finder(3,S-4);
 var al=[];if(v>1){var n=Math.floor(v/7)+2,step=v===32?26:Math.ceil((v*4+4)/(n*2-2))*2;al=[6];for(var pos=S-7;al.length<n;pos-=step)al.splice(1,0,pos)}
 al.forEach(function(ay,a){al.forEach(function(ax,b){if((a===0&&b===0)||(a===0&&b===al.length-1)||(a===al.length-1&&b===0))return;
  for(var dy=-2;dy<=2;dy++)for(var dx=-2;dx<=2;dx++)set(ax+dx,ay+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1)})});
 function format(mask){var d=FMT[e]<<3|mask,r=d;for(var i=0;i<10;i++)r=(r<<1)^((r>>>9)*0x537);var bt=(d<<10|r)^0x5412;
  for(i=0;i<=5;i++)set(8,i,(bt>>>i)&1);set(8,7,(bt>>>6)&1);set(8,8,(bt>>>7)&1);set(7,8,(bt>>>8)&1);for(i=9;i<15;i++)set(14-i,8,(bt>>>i)&1);
  for(i=0;i<8;i++)set(S-1-i,8,(bt>>>i)&1);for(i=8;i<15;i++)set(8,S-15+i,(bt>>>i)&1);set(8,S-8,true)}
 format(0);
 if(v>=7){var r=v;for(i=0;i<12;i++)r=(r<<1)^((r>>>11)*0x1F25);var vb=v<<12|r;for(i=0;i<18;i++){var bit=(vb>>>i)&1,a1=S-11+i%3,b1=Math.floor(i/3);set(a1,b1,bit);set(b1,a1,bit)}}
 // codewords in the zigzag
 var bi=0;for(var right=S-1;right>=1;right-=2){if(right===6)right=5;
  for(var vert=0;vert<S;vert++)for(var j=0;j<2;j++){var x=right-j,up=((right+1)&2)===0,y=up?S-1-vert:vert;
   if(!fn[y][x]&&bi<out.length*8){m[y][x]=((out[bi>>>3]>>>(7-(bi&7)))&1)===1;bi++}}}
 function applyMask(k){for(var y=0;y<S;y++)for(var x=0;x<S;x++){if(fn[y][x])continue;var inv;
  switch(k){case 0:inv=(x+y)%2===0;break;case 1:inv=y%2===0;break;case 2:inv=x%3===0;break;case 3:inv=(x+y)%3===0;break;
   case 4:inv=(Math.floor(x/3)+Math.floor(y/2))%2===0;break;case 5:inv=x*y%2+x*y%3===0;break;case 6:inv=(x*y%2+x*y%3)%2===0;break;default:inv=((x+y)%2+x*y%3)%2===0}
  if(inv)m[y][x]=!m[y][x]}}
 function penalty(){var s=0,y,x,run,c;
  for(y=0;y<S;y++){run=1;for(x=1;x<=S;x++){if(x<S&&m[y][x]===m[y][x-1])run++;else{if(run>=5)s+=run-2;run=1}}}
  for(x=0;x<S;x++){run=1;for(y=1;y<=S;y++){if(y<S&&m[y][x]===m[y-1][x])run++;else{if(run>=5)s+=run-2;run=1}}}
  for(y=0;y<S-1;y++)for(x=0;x<S-1;x++){c=m[y][x];if(c===m[y][x+1]&&c===m[y+1][x]&&c===m[y+1][x+1])s+=3}
  var pat=function(g){for(var i=0;i+10<S;i++){var a=[];for(var k=0;k<11;k++)a.push(g(i+k));var t=a.join('');if(t==='10111010000'||t==='00001011101')s+=40}};
  for(y=0;y<S;y++)pat(function(i){return m[y][i]?1:0});for(x=0;x<S;x++)pat(function(i){return m[i][x]?1:0});
  var dark=0;for(y=0;y<S;y++)for(x=0;x<S;x++)if(m[y][x])dark++;var tot=S*S;s+=(Math.ceil(Math.abs(dark*20-tot*10)/tot)-1)*10;return s}
 var best=0,bp=Infinity;for(var k=0;k<8;k++){applyMask(k);format(k);var pn=penalty();if(pn<bp){bp=pn;best=k}applyMask(k)}
 applyMask(best);format(best);return m}
function kcQR(text,o){o=o||{};var m=build(text,o.ecl),S=m.length,q=o.quiet==null?4:o.quiet,W=S+2*q,d='';
 for(var y=0;y<S;y++)for(var x=0;x<S;x++)if(m[y][x])d+='M'+(x+q)+' '+(y+q)+'h1v1h-1z';
 return {size:S,svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+W+' '+W+'" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="'+W+'" height="'+W+'" fill="'+(o.light||'#fff')+'"/><path d="'+d+'" fill="'+(o.dark||'#000')+'"/></svg>'}}
kcQR.matrix=build;
window.kcQR=kcQR;
})();
