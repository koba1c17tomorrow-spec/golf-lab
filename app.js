import { glossary as terms } from './data/glossary.js';
import { diagnose, names, options as opts } from './engine/diagnosis.js';
import { recommend } from './engine/recommendation.js';
import { mark, renderResult } from './engine/result-view.js';

let state = { shot: 8, height: '通常', dist: '不明', repeat: '単発・不明', wind: '弱風・不明' };
const $ = id => document.getElementById(id);

function render() {
  const diagnosis = diagnose(state);
  $('result').innerHTML = renderResult(state, diagnosis, recommend(state, diagnosis));
  document.querySelectorAll('[data-shot]').forEach(button => {
    button.setAttribute('aria-pressed', Number(button.dataset.shot) === state.shot);
  });
  $('unknown').setAttribute('aria-pressed', state.shot === null);
  document.querySelectorAll('[data-key]').forEach(button => {
    button.setAttribute('aria-pressed', button.dataset.val === state[button.dataset.key]);
  });
}

$('result').addEventListener('click', event => {
  const link = event.target.closest('[data-source-link]');
  if (link) $('diagnosis-sources').open = true;
});

const directions = ['左', '中央', '右'];
const bends = ['左', '小', '右'];

$('shots').innerHTML = names.map((name, index) => {
  const start = index % 3 - 1;
  const bend = Math.floor(index / 3) - 1;
  const label = `出球${directions[start + 1]}・曲がり${bends[bend + 1]}`;
  const first = 50 + 9 * start;
  const second = 50 + 18 * start;
  const end = 50 + 27 * start + 18 * bend;
  return `<button data-shot="${index}">
    <svg viewBox="0 0 100 80" aria-hidden="true">
      <path d="M50 74 V8" class="target-line"/>
      <path d="M50 74 C${first} 52 ${second} 30 ${end} 8" class="flight-line"/>
      <circle cx="50" cy="74" r="4" class="flight-start"/>
    </svg>
    <span class="shot-name">${name}</span>
    <span class="shot-label">${label}</span>
  </button>`;
}).join('');
$('show-result').onclick = () => {
  $('result').focus({ preventScroll: true });
  $('result').scrollIntoView({ block: 'start' });
};
for(let k in opts)$(k).innerHTML=opts[k].map(v=>`<button data-key="${k}" data-val="${v}">${v}</button>`).join('');document.addEventListener('click',e=>{let b=e.target.closest('button');if(!b)return;if(b.dataset.shot!==undefined){state.shot=+b.dataset.shot;render()}if(b.dataset.key){state[b.dataset.key]=b.dataset.val;render()}if(b.dataset.term){$('mt').textContent=b.dataset.term;$('md').textContent=terms[b.dataset.term];$('modal').showModal()}});$('unknown').onclick=()=>{state.shot=null;render()};function dict(){let q=$('search').value; $('dictionary').innerHTML=Object.entries(terms).filter(([k,v])=>(k+v).includes(q)).map(([k,v])=>`<details><summary>${k}</summary><p>${v}</p></details>`).join('')};$('search').oninput=dict;let records=[];try{const saved=JSON.parse(localStorage.getItem('driverlab03'));if(Array.isArray(saved))records=saved}catch(e){}function persist(){try{localStorage.setItem('driverlab03',JSON.stringify(records));$('storage').textContent='このブラウザ内に保存（閲覧環境により消える場合あり）'}catch(e){$('storage').textContent='保存不可：この画面を閉じると記録は消える可能性があります。'} }function trend(){const recent=records.slice(-10);let known=recent.filter(r=>Number.isInteger(r.shot)&&r.shot>=0&&r.shot<9&&!['テンプラ','トップ・チョロ'].includes(r.height)&&r.wind!=='強風あり');let n=known.length;let left=known.filter(r=>r.shot<3).length,right=known.filter(r=>r.shot>5).length,sl=known.filter(r=>r.shot%3===0).length,sr=known.filter(r=>r.shot%3===2).length;let short=recent.filter(r=>r.dist==='短い').length,high=recent.filter(r=>r.height==='テンプラ').length,low=recent.filter(r=>r.height==='トップ・チョロ').length;let tips=[];if(n>=3){if(right>=2&&left>=2)tips.push('左右両方に曲がる：フェース・軌道・打点の再現性を確認。');else if(right/n>=.6)tips.push('右曲がりが多い：相対的なフェース開き、またはヒール打点を検証。');else if(left/n>=.6)tips.push('左曲がりが多い：相対的なフェース閉じ、またはトゥ打点を検証。');if(sr/n>=.6)tips.push('右出球が多い：アライメントとフェース角を確認。');if(sl/n>=.6)tips.push('左出球が多い：アライメントとフェース角を確認。');}if(high&&low)tips.push('テンプラとチョロが混在：上下打点やスイング半径の再現性を確認。');if(short>=3)tips.push('距離不足が複数回：芯外し、初速、スピン、風を切り分ける。');$('trend').innerHTML=`<b>直近${recent.length}球の傾向</b><p>方向分析対象 ${n}球（強風・極端な接触ミス・方向不明を除外）</p><p>左曲がり ${left} / 右曲がり ${right} / 曲がり小 ${n-left-right}球</p><p>距離不足 ${short} / テンプラ ${high} / チョロ ${low}球</p>${n<3?'<p>方向分析には最低3球を記録してください。</p>':''}${tips.map(t=>'<p>'+mark(t)+'</p>').join('')}<small>60%は暫定の傾向表示閾値。原因確率ではない。</small>`;}function log(){trend(); $('log').innerHTML=records.slice().reverse().map(r=>`<li>${r.shot===null?'方向不明':names[r.shot]} / ${r.height} / 距離：${r.dist}</li>`).join('')||'<li>記録なし</li>';persist()}$('save').onclick=()=>{records.push({...state,at:new Date().toISOString()});log()};$('clear').onclick=()=>{if(confirm('記録をすべて消去しますか？')){records=[];log()}} ;$('undo').onclick=()=>{records.pop();log()};$('export').onclick=()=>{let csv='日時,球筋,高さ,距離,再現性,風\r\n'+records.map(r=>[r.at||'',r.shot==null?'方向不明':names[r.shot],r.height,r.dist,r.repeat,r.wind].join(',')).join('\r\n');let u=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));let a=document.createElement('a');a.href=u;a.download='golf-lab-shots.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};dict();render();log();
