import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const columns = [
  'id','display_name','company_1_name','company_1_url','company_2_name','company_2_url','company_3_name','company_3_url',
  'linkedin_url','email','instagram_handle','personal_bio','company_bio','general_bio','image_path','image_alt','published',
  'producer','mentor','author','speaker','producer_subtitle','mentor_subtitle','author_subtitle','speaker_subtitle',
  'producer_note','mentor_note','author_note','speaker_note','source_1_url','source_2_url'
];
const pages = [
  {key:'producer',dir:'producers',label:'Women Producers',aria:'Women producer profiles'},
  {key:'mentor',dir:'mentors',label:'Mentors',aria:'Mentor profiles'},
  {key:'author',dir:'authors',label:'Others',aria:'Other featured women profiles'},
  {key:'speaker',dir:'speakers',label:'Speakers',aria:'Speaker profiles'}
];

function parseCsv(text) {
  const rows=[]; let row=[], field='', quoted=false;
  for(let i=0;i<text.length;i+=1){const c=text[i];
    if(quoted){if(c==='"'&&text[i+1]==='"'){field+='"';i+=1;}else if(c==='"')quoted=false;else field+=c;}
    else if(c==='"')quoted=true;else if(c===','){row.push(field);field='';}else if(c==='\n'){row.push(field.replace(/\r$/,''));rows.push(row);row=[];field='';}else field+=c;
  }
  if(quoted)throw new Error('CSV ends inside a quoted field.');
  if(field||row.length){row.push(field.replace(/\r$/,''));rows.push(row);} return rows;
}
const esc=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const imagePath=v=>!v?'':(/^(?:https?:)?\/\//i.test(v)||v.startsWith('/')?v:`../${v.replace(/^\.\//,'')}`);
function instagram(v,row){if(!v)return'';if(/^https:\/\/(?:www\.)?instagram\.com\//i.test(v))return v;const h=v.replace(/^@/,'');if(!/^[a-z0-9._]+$/i.test(h))throw new Error(`Invalid Instagram on row ${row}.`);return`https://www.instagram.com/${h}/`;}
function order(v,key,row){if(!v)return null;const n=Number(v);if(!Number.isInteger(n)||n<1)throw new Error(`${key} must be blank or a positive integer on row ${row}.`);return n;}

const csvRows=parseCsv(await fs.readFile(path.join(root,'data','featured-women.csv'),'utf8'));
const actual=csvRows.shift()?.map(v=>v.trim())??[];
if(JSON.stringify(actual)!==JSON.stringify(columns))throw new Error(`Unexpected CSV headers. Expected: ${columns.join(', ')}`);
const records=csvRows.filter(r=>r.some(v=>v.trim())).map((row,index)=>{const number=index+2;if(row.length!==columns.length)throw new Error(`Row ${number} has ${row.length} columns; expected ${columns.length}.`);const s=Object.fromEntries(columns.map((c,i)=>[c,row[i].trim()]));
  if(!s.id||!s.display_name)throw new Error(`Row ${number} requires id and display_name.`);if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s.id))throw new Error(`Invalid id on row ${number}.`);if(s.image_path&&!s.image_alt)throw new Error(`image_alt is required on row ${number}.`);const pub=s.published.toLowerCase();if(!['','true','false'].includes(pub))throw new Error(`published must be blank, true, or false on row ${number}.`);
  const companies=[1,2,3].flatMap(n=>{const name=s[`company_${n}_name`],url=s[`company_${n}_url`];if(url&&!name)throw new Error(`Company ${n} needs a name on row ${number}.`);if(url&&!/^https:\/\//i.test(url))throw new Error(`Company URL must use https on row ${number}.`);return name?[{name,url}]:[];});
  return{id:s.id,displayName:s.display_name,companies,linkedInUrl:s.linkedin_url,email:s.email,instagramHandle:s.instagram_handle,instagramUrl:instagram(s.instagram_handle,number),personalBio:s.personal_bio,companyBio:s.company_bio,generalBio:s.general_bio,imagePath:s.image_path,imageAlt:s.image_alt,published:pub!=='false',memberships:Object.fromEntries(pages.map(p=>[p.key,order(s[p.key],p.key,number)])),subtitles:Object.fromEntries(pages.map(p=>[p.key,s[`${p.key}_subtitle`]])),notes:Object.fromEntries(pages.map(p=>[p.key,s[`${p.key}_note`]])),sources:[s.source_1_url,s.source_2_url].filter(Boolean)};
});
const duplicate=records.find((r,i)=>records.findIndex(x=>x.id===r.id)!==i);if(duplicate)throw new Error(`Duplicate id: ${duplicate.id}`);

async function loadTable(filename, expectedColumns) {
  const rows=parseCsv(await fs.readFile(path.join(root,'data',filename),'utf8'));
  const headers=rows.shift()?.map(v=>v.trim())??[];
  if(JSON.stringify(headers)!==JSON.stringify(expectedColumns))throw new Error(`Unexpected headers in ${filename}. Expected: ${expectedColumns.join(', ')}`);
  return rows.filter(row=>row.some(value=>value.trim())).map((row,index)=>{
    if(row.length!==expectedColumns.length)throw new Error(`${filename} row ${index+2} has ${row.length} columns; expected ${expectedColumns.length}.`);
    return Object.fromEntries(expectedColumns.map((column,i)=>[column,row[i].trim()]));
  });
}

const eventRows=await loadTable('events.csv',['event_id','location','event_date','published']);
const events=eventRows.map((event,index)=>{
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(event.event_id))throw new Error(`Invalid event_id on events.csv row ${index+2}.`);
  if(!event.location||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(event.event_date))throw new Error(`events.csv row ${index+2} requires a location and ISO date.`);
  const date=new Date(`${event.event_date}T00:00:00Z`);
  if(Number.isNaN(date.valueOf()))throw new Error(`Invalid event date on events.csv row ${index+2}.`);
  return {...event,date,published:event.published.toLowerCase()!=='false',year:event.event_date.slice(0,4),locationKey:event.location.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')};
});
const eventIds=new Set(events.map(event=>event.event_id));
if(eventIds.size!==events.length)throw new Error('Duplicate event_id in events.csv.');

const appearanceRows=await loadTable('speaker-appearances.csv',['person_id','event_id','event_title','event_company','participation_role','display_order','published']);
const profileById=new Map(records.map(record=>[record.id,record]));
const appearances=appearanceRows.map((appearance,index)=>{
  if(!profileById.has(appearance.person_id))throw new Error(`Unknown person_id on speaker-appearances.csv row ${index+2}: ${appearance.person_id}`);
  if(!eventIds.has(appearance.event_id))throw new Error(`Unknown event_id on speaker-appearances.csv row ${index+2}: ${appearance.event_id}`);
  const displayOrder=appearance.display_order?Number(appearance.display_order):null;
  if(displayOrder!==null&&(!Number.isInteger(displayOrder)||displayOrder<1))throw new Error(`Invalid display_order on speaker-appearances.csv row ${index+2}.`);
  return {...appearance,displayOrder,published:appearance.published.toLowerCase()!=='false'};
});
const appearanceKeys=new Set(appearances.map(appearance=>`${appearance.person_id}:${appearance.event_id}`));
if(appearanceKeys.size!==appearances.length)throw new Error('Duplicate person/event pair in speaker-appearances.csv.');

function card(r,p){const image=r.imagePath?`<img class="producer-card__photo" src="${esc(imagePath(r.imagePath))}" alt="${esc(r.imageAlt)}" width="800" height="1000" loading="lazy">`:`<div class="producer-photo-placeholder" role="img" aria-label="Portrait forthcoming for ${esc(r.displayName)}"><span>Portrait forthcoming</span></div>`;const subtitle=r.subtitles[p.key]||r.companies.map(c=>c.name).join(', ')||'Profile details forthcoming';const note=r.notes[p.key]||'View profile';return`      <article class="producer-card network-card">
        <button class="producer-card__trigger" type="button" aria-haspopup="dialog" aria-controls="featured-${esc(r.id)}-${p.key}">
          ${image}
          <span class="producer-card__copy"><span class="producer-card__name">${esc(r.displayName)}</span><span class="producer-company">${esc(subtitle)}</span><span class="producer-card__action">${esc(note)} <span aria-hidden="true">↗</span></span></span>
        </button>
      </article>`;}

function dialog(r,p){const portrait=r.imagePath?`<div class="producer-modal__portrait"><img src="${esc(imagePath(r.imagePath))}" alt="${esc(r.imageAlt)}" width="800" height="1000" loading="lazy"></div>`:'';const companies=r.companies.length?`<div class="producer-modal__companies" aria-label="Companies">${r.companies.map(c=>c.url?`<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.name)} <span aria-hidden="true">↗</span></a>`:`<span>${esc(c.name)}</span>`).join('')}</div>`:'';const links=[/^https:\/\//i.test(r.linkedInUrl)?`<a href="${esc(r.linkedInUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(r.displayName)} on LinkedIn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.34 3.5A2.34 2.34 0 1 1 .66 3.5a2.34 2.34 0 0 1 4.68 0ZM.95 7h4.78v15H.95V7Zm7.69 0h4.58v2.05h.07c.63-1.21 2.2-2.49 4.52-2.49 4.84 0 5.74 3.19 5.74 7.34V22h-4.77v-7.18c0-1.71-.04-3.92-2.39-3.92-2.39 0-2.76 1.87-2.76 3.79V22H8.64V7Z"/></svg></a>`:'',r.instagramUrl?`<a href="${esc(r.instagramUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(r.displayName)} on Instagram"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.8 2h8.4A5.8 5.8 0 0 1 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8A5.8 5.8 0 0 1 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2Zm-.2 2A3.6 3.6 0 0 0 4 7.6v8.8A3.6 3.6 0 0 0 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6A3.6 3.6 0 0 0 16.4 4H7.6Zm9.65 1.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"/></svg></a>`:''].filter(Boolean).join('');const socials=links?`<nav class="producer-modal__socials" aria-label="${esc(r.displayName)} social profiles">${links}</nav>`:'';const bio=r.generalBio?`<p class="producer-modal__bio">${esc(r.generalBio)}</p>`:'';return`    <dialog class="producer-modal" id="featured-${esc(r.id)}-${p.key}" aria-labelledby="featured-${esc(r.id)}-${p.key}-title"><div class="producer-modal__panel"><button class="producer-modal__close" type="button" data-producer-close aria-label="Close ${esc(r.displayName)} profile">×</button><div class="producer-modal__layout${portrait?'':' producer-modal__layout--text-only'}">${portrait}<div class="producer-modal__content"><h2 id="featured-${esc(r.id)}-${p.key}-title">${esc(r.displayName)}</h2>${companies}${socials}${bio}</div></div></div></dialog>`;}

const formatEventDate=date=>new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(date);
const eventHeading=event=>`${event.location}, ${formatEventDate(event.date)}`;
const attr=esc;
function speakerCard(record,appearance){
  const image=record.imagePath?`<img class="producer-card__photo" src="${esc(imagePath(record.imagePath))}" alt="${esc(record.imageAlt)}" width="800" height="1000" loading="lazy">`:`<div class="producer-photo-placeholder" role="img" aria-label="Portrait forthcoming for ${esc(record.displayName)}"><span>Portrait forthcoming</span></div>`;
  const subtitle=[appearance.event_title,appearance.event_company].filter(Boolean).join(' · ');
  return`      <article class="producer-card network-card speaker-card">
        <button class="producer-card__trigger" type="button" aria-haspopup="dialog" aria-controls="featured-${esc(record.id)}-speaker" data-speaker-title="${attr(appearance.event_title)}" data-speaker-company="${attr(appearance.event_company)}" data-speaker-role="${attr(appearance.participation_role)}">
          ${image}
          <span class="producer-card__copy"><span class="producer-card__name">${esc(record.displayName)}</span><span class="producer-company">${esc(subtitle)}</span><span class="producer-card__action">View profile <span aria-hidden="true">↗</span></span></span>
        </button>
      </article>`;
}
function speakerDialog(record){
  const portrait=record.imagePath?`<div class="producer-modal__portrait"><img src="${esc(imagePath(record.imagePath))}" alt="${esc(record.imageAlt)}" width="800" height="1000" loading="lazy"></div>`:'';
  const links=[/^https:\/\//i.test(record.linkedInUrl)?`<a href="${esc(record.linkedInUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(record.displayName)} on LinkedIn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.34 3.5A2.34 2.34 0 1 1 .66 3.5a2.34 2.34 0 0 1 4.68 0ZM.95 7h4.78v15H.95V7Zm7.69 0h4.58v2.05h.07c.63-1.21 2.2-2.49 4.52-2.49 4.84 0 5.74 3.19 5.74 7.34V22h-4.77v-7.18c0-1.71-.04-3.92-2.39-3.92-2.39 0-2.76 1.87-2.76 3.79V22H8.64V7Z"/></svg></a>`:'',record.instagramUrl?`<a href="${esc(record.instagramUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(record.displayName)} on Instagram"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.8 2h8.4A5.8 5.8 0 0 1 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8A5.8 5.8 0 0 1 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2Zm-.2 2A3.6 3.6 0 0 0 4 7.6v8.8A3.6 3.6 0 0 0 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6A3.6 3.6 0 0 0 16.4 4H7.6Zm9.65 1.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"/></svg></a>`:''].filter(Boolean).join('');
  const socials=links?`<nav class="producer-modal__socials" aria-label="${esc(record.displayName)} social profiles">${links}</nav>`:'';
  return`    <dialog class="producer-modal speaker-modal" id="featured-${esc(record.id)}-speaker" aria-labelledby="featured-${esc(record.id)}-speaker-title"><div class="producer-modal__panel"><button class="producer-modal__close" type="button" data-producer-close aria-label="Close ${esc(record.displayName)} profile">×</button><div class="producer-modal__layout${portrait?'':' producer-modal__layout--text-only'}">${portrait}<div class="producer-modal__content"><p class="producer-modal__eyebrow" data-speaker-role></p><h2 id="featured-${esc(record.id)}-speaker-title">${esc(record.displayName)}</h2><div class="speaker-modal__event"><strong data-speaker-event-title></strong><span data-speaker-event-company></span></div>${socials}${record.generalBio?`<p class="producer-modal__bio">${esc(record.generalBio)}</p>`:''}<p class="speaker-modal__disclaimer">Titles and affiliations reflect each speaker’s role at the time of the event or panel.</p></div></div></div></dialog>`;
}

for(const page of pages){if(page.key==='speaker')continue;const list=records.filter(r=>r.published&&r.memberships[page.key]!==null).sort((a,b)=>a.memberships[page.key]-b.memberships[page.key]);const dup=list.find((r,i)=>list.findIndex(x=>x.memberships[page.key]===r.memberships[page.key])!==i);if(dup)throw new Error(`Duplicate ${page.key} order: ${dup.memberships[page.key]}`);const block=`<!-- FEATURED-WOMEN:START — generated by scripts/generate-featured-women.mjs -->
    <div class="producer-grid network-grid" aria-label="${esc(page.aria)}">\n${list.map(r=>card(r,page)).join('\n')}\n    </div><div class="producer-dialogs">\n${list.map(r=>dialog(r,page)).join('\n')}\n    </div>
    <!-- FEATURED-WOMEN:END -->`;const file=path.join(root,page.dir,'index.html');let html=await fs.readFile(file,'utf8');const marker=/<!-- (?:PRODUCERS|FEATURED-WOMEN):START[\s\S]*?<!-- (?:PRODUCERS|FEATURED-WOMEN):END -->/;if(!marker.test(html))throw new Error(`Missing generated-content markers in ${page.dir}/index.html.`);html=html.replace(marker,block).replace(/data-count="\d+"/,`data-count="${list.length}"`).replace(/(<figcaption><strong>)\d+(<\/strong>)/,`$1${list.length}$2`);await fs.writeFile(file,html,'utf8');console.log(`Generated ${list.length} ${page.label} cards.`);}

const publishedEvents=events.filter(event=>event.published).sort((a,b)=>b.date-a.date);
const publishedAppearances=appearances.filter(appearance=>appearance.published&&profileById.get(appearance.person_id)?.published);
const speakerIds=[...new Set(publishedAppearances.map(appearance=>appearance.person_id))];
const speakerSections=publishedEvents.map(event=>{
  const eventAppearances=publishedAppearances.filter(appearance=>appearance.event_id===event.event_id).sort((a,b)=>{
    if(a.displayOrder!==null||b.displayOrder!==null)return(a.displayOrder??Number.MAX_SAFE_INTEGER)-(b.displayOrder??Number.MAX_SAFE_INTEGER);
    return profileById.get(a.person_id).displayName.localeCompare(profileById.get(b.person_id).displayName,'en',{sensitivity:'base'});
  });
  return`    <section class="speaker-event" data-speaker-event data-location="${esc(event.locationKey)}" data-year="${esc(event.year)}">
      <h3>${esc(eventHeading(event))}</h3>
      <div class="producer-grid network-grid" aria-label="${esc(eventHeading(event))} speakers">
${eventAppearances.map(appearance=>speakerCard(profileById.get(appearance.person_id),appearance)).join('\n')}
      </div>
    </section>`;
}).join('\n');
const speakerBlock=`<!-- FEATURED-WOMEN:START — generated by scripts/generate-featured-women.mjs -->
    <div class="speaker-results" data-speaker-results>
${speakerSections}
      <h3 class="speaker-empty" data-speaker-empty hidden></h3>
    </div>
    <div class="producer-dialogs">
${speakerIds.map(id=>speakerDialog(profileById.get(id))).join('\n')}
    </div>
    <!-- FEATURED-WOMEN:END -->`;
const speakerFile=path.join(root,'speakers','index.html');
let speakerHtml=await fs.readFile(speakerFile,'utf8');
const speakerMarker=/<!-- (?:PRODUCERS|FEATURED-WOMEN):START[\s\S]*?<!-- (?:PRODUCERS|FEATURED-WOMEN):END -->/;
if(!speakerMarker.test(speakerHtml))throw new Error('Missing generated-content markers in speakers/index.html.');
speakerHtml=speakerHtml.replace(speakerMarker,speakerBlock).replace(/data-count="\d+"/,`data-count="${speakerIds.length}"`).replace(/(<figcaption><strong>)\d+(<\/strong>)/,`$1${speakerIds.length}$2`);
await fs.writeFile(speakerFile,speakerHtml,'utf8');
console.log(`Generated ${publishedAppearances.length} speaker appearances across ${publishedEvents.length} events for ${speakerIds.length} speakers.`);
await fs.writeFile(path.join(root,'data','featured-women.json'),`${JSON.stringify(records,null,2)}\n`,'utf8');
console.log(`Validated ${records.length} featured women.`);
