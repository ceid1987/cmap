// Reads a written date such as "6 to 7 June 1982", "From mid 1983" or "October 1975 to March 1976".
// Gives the first and last day it can mean, and whether it names exact days. An open end lasts until `until` (YYYY-MM)
const MONTHS=['january','february','march','april','may','june','july','august','september','october','november','december'];
const PART={early:[1,4],mid:[5,8],late:[9,12]},two=n=>String(n).padStart(2,'0'),lastDay=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate();
export function when(text,until){
  const t=text.toLowerCase().trim(),open=/^from\b|\bonward/.test(t)&&!/\bto\b/.test(t),end=/^to\b/.test(t);
  const read=(s,year,month)=>{ // one side of "to": what it leaves out comes from the other side
    const y=+(s.match(/\b(1[89]|20)\d\d\b/)?.[0]??year),mi=MONTHS.findIndex(m=>s.includes(m)),m=mi>=0?mi+1:month,d=+(s.match(/\b(\d{1,2})\b(?!\d)/)?.[1]??0),part=Object.keys(PART).find(p=>new RegExp(`\\b${p}\\b`).test(s));
    if(!y)return null;const[a,b]=m?[m,m]:part?PART[part]:[1,12];
    return{y,m,d,from:`${y}-${two(a)}-${two(d||1)}`,to:`${y}-${two(b)}-${two(d||lastDay(y,b))}`}};
  const parts=end?[t]:t.split(/\s+to\s+/),b=read(parts.at(-1));if(!b||parts.length>2)return null;
  const a=parts.length>1?read(parts[0],b.y,b.m):b;if(!a)return null;
  const stop=until&&`${until}-${two(lastDay(...until.split('-').map(Number)))}`;
  const to=open&&stop>a.from?stop:b.to,from=a.from;
  return from<=to?{from,to,exact:!!(a.d&&b.d&&!open)}:null;
}
