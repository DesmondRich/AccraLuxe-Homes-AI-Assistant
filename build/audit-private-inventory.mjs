// Local-only read-only audit of CSV exports from the private Listings Library.
// Never copy the CSVs or resulting private reports to a public repo.
// This does NOT validate live availability, open video URLs, or enable inventory in the demo.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export function parseCsv(source) {
 const rows=[];let row=[],cell='',quoted=false;
 const text=source.replace(/^\uFEFF/,'');
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else quoted=false;}else cell+=c;}
  else if(c==='"'&&cell==='')quoted=true;
  else if(c===','){row.push(cell);cell='';}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';}
  else cell+=c;
 }
 if(quoted)throw Error('Unclosed CSV quote');
 if(row.length||cell){row.push(cell);rows.push(row);}
 return rows;
}
const clean=x=>String(x??'').trim();
const num=x=>/^\d{1,3}(,\d{3})+(\.\d+)?$|^\d+(\.\d+)?$/.test(clean(x))?Number(clean(x).replaceAll(',','')):NaN;
const table=(rows,headers)=>{
 if(!Array.isArray(rows)||!rows.length)throw Error('Empty input');
 const head=rows[0].map(clean);
 if(new Set(head).size!==head.length||headers.some(h=>!head.includes(h)))throw Error('CSV header mismatch');
 return rows.slice(1).filter(r=>r.some(x=>clean(x))).map(r=>Object.fromEntries(head.map((h,i)=>[h,clean(r[i])])));
};
const listingHeaders=['listing_id','listing_type','property_type','bedrooms','area','sub_area','price','currency','price_basis','lease_months','upfront_total','bonus_months','status','country','is_sample'];
const videoHeaders=['video_id','listing_id','title','video_url','status'];
export function auditInventory(ghanaRows,canadaRows,videoRows){
 const gh=table(ghanaRows,listingHeaders),ca=table(canadaRows,listingHeaders),videos=table(videoRows,videoHeaders);
 const flags=[];const idValid=id=>/^[LCV]\d{3,}$/.test(id);
 const flag=(row,code)=>flags.push({id:idValid(row)?row:'INVALID_ID',code});
 const duplicateIds=new Set(),seen=new Set();
 for(const l of [...gh,...ca]){
  if(seen.has(l.listing_id))duplicateIds.add(l.listing_id);
  seen.add(l.listing_id);
 }
 const seenVideo=new Set();
 const eligible=[];
 for(const [market,ls] of [['GH',gh],['CA_SAMPLE',ca]])for(const l of ls){
  const id=l.listing_id;let blocked=false;
  const reject=code=>{flag(id,code);blocked=true;};
  if(!idValid(id)||!id.startsWith(market==='GH'?'L':'C'))reject('invalid_listing_id');
  if(duplicateIds.has(id))reject('duplicate_listing_id');
  if(l.status!=='available')reject(!l.status?'status_missing':'not_available');
  if(l.country!==(market==='GH'?'Ghana':'Canada')||l.is_sample.toUpperCase()!==(market==='GH'?'FALSE':'TRUE'))reject('market_sample_mismatch');
  if(!['rent','sale'].includes(l.listing_type)||!['apartment','house','chamber_and_hall','condo'].includes(l.property_type))reject('unsupported_listing_type');
  if(market==='GH'&&l.property_type==='condo')reject('unsupported_listing_type');
  if(!l.area||!l.sub_area)reject('location_missing');
  if(l.bedrooms!==''&&(!Number.isInteger(num(l.bedrooms))||num(l.bedrooms)<0||num(l.bedrooms)>30))reject('bedrooms_invalid');
  if(!(num(l.price)>0)||!Number.isFinite(num(l.price))||!(market==='GH'?['GHS','USD'].includes(l.currency):l.currency==='CAD'))reject('price_currency_invalid');
  if(l.price_basis!==(l.listing_type==='rent'?'per_month':'total'))reject('price_basis_invalid');
  if(l.listing_type==='rent'&&market==='GH'){
   const months=num(l.lease_months),price=num(l.price),upfront=num(l.upfront_total),bonus=num(l.bonus_months);
   if(!Number.isInteger(months)||months<1||months>120||!Number.isFinite(upfront)||Math.abs(upfront-price*months)>0.011||!Number.isInteger(bonus)||bonus<0)reject('lease_arithmetic_invalid');
   if(/\b(?:min|max)[_ -]lease(?:[_ -]|\b)/i.test(l.features??'')||/\b(?:minimum|maximum)\b/i.test(l.lease_notes??''))reject('lease_range_requires_human_review');
  }
  if(l.listing_type==='rent'&&market==='CA_SAMPLE')flag(id,'canadian_payment_terms_require_review');
  if(l.listing_type==='sale'&&(l.lease_months||l.upfront_total||l.bonus_months))reject('sale_has_rent_terms');
  if(!blocked)eligible.push(id);
 }
 const links=new Map();
 for(const v of videos){
  if(!idValid(v.video_id)||!v.video_id.startsWith('V'))flag(v.video_id,'invalid_video_id');
  if(seenVideo.has(v.video_id))flag(v.video_id,'duplicate_video_id');
  seenVideo.add(v.video_id);
  if(!seen.has(v.listing_id))flag(v.video_id,'orphan_video');
  if(v.status!=='available')flag(v.video_id,'video_not_available');
  let urlValid=false;try{const u=new URL(v.video_url);urlValid=u.protocol==='https:'&&['tiktok.com','www.tiktok.com','vm.tiktok.com','vt.tiktok.com','m.tiktok.com'].includes(u.hostname)&&!u.username&&!u.password;}catch{}
  if(!urlValid)flag(v.video_id,'video_url_invalid');
  const l=[...gh,...ca].find(x=>x.listing_id===v.listing_id);
  const titleBeds=v.title.match(/\b(\d+)\s*[- ]?\s*(?:bedrooms?|beds?)\b/i);
  if(l&&titleBeds&&l.bedrooms!==''&&Number(titleBeds[1])!==num(l.bedrooms))flag(v.video_id,'title_bedroom_mismatch');
  if(l&&eligible.includes(l.listing_id)&&v.status==='available'&&urlValid&&!(titleBeds&&l.bedrooms!==''&&Number(titleBeds[1])!==num(l.bedrooms)))links.set(l.listing_id,(links.get(l.listing_id)||0)+1);
 }
 for(const id of eligible)if(id.startsWith('L')&&!links.has(id))flag(id,'no_structurally_valid_video');
 return {notice:'Private structural screening only. Availability, lease terms, video content and rights require human verification. Never publish this report.',counts:{ghana:gh.length,canada_samples:ca.length,videos:videos.length,structurally_eligible_listings:eligible.length},flags};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const paths=process.argv.slice(2);if(paths.length!==3)throw Error('Usage: node build/audit-private-inventory.mjs GHANA.csv CANADA.csv VIDEOS.csv');
  const result=auditInventory(...paths.map(p=>parseCsv(readFileSync(p,'utf8'))));
  console.log(JSON.stringify(result,null,2));
 }catch(e){console.error(e.message);process.exitCode=1;}
}
