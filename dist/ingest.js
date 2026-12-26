import {extractNotice,parseCalendar,prepareImport} from './core.js'

function decodeMail(value,encoding,charset='utf-8'){
 if(!/^(base64|quoted-printable|b|q)$/i.test(encoding))return value
 const binary=/^b/i.test(encoding)?atob(value.replace(/\s/g,'')):
  value.replace(/=\r?\n/g,'').replace(/=([\da-f]{2})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)))
 return new TextDecoder(charset).decode(Uint8Array.from(binary,c=>c.charCodeAt(0)))
}
function mailPart(text,depth=0){
 if(depth>6)return ''
 const split=text.search(/\r?\n\r?\n/)
 if(split<0)return text
 const headers=text.slice(0,split).replace(/\r?\n[ \t]+/g,' ')
 const header=name=>headers.match(new RegExp('^'+name+': *(.+)$','im'))?.[1].trim()||''
 const type=header('Content-Type'),boundary=type.match(/boundary="?([^";\s]+)/i)?.[1]
 if(/^attachment/i.test(header('Content-Disposition')))return ''
 const raw=text.slice(split).trim()
 let body=''
 if(boundary){
  for(const part of raw.split('--'+boundary).slice(1,65)){
   if(part.startsWith('--'))break
   body=mailPart(part.trim(),depth+1)
   if(body)break
  }
 }else if(!type||/^text\/(plain|html)/i.test(type)){
  body=decodeMail(raw,header('Content-Transfer-Encoding'),type.match(/charset="?([^;"\s]+)/i)?.[1])
  if(/^text\/html/i.test(type))body=body.replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&')
 }
 const subject=header('Subject').replace(/=\?([^?]+)\?([bq])\?([^?]+)\?=/gi,(_,charset,enc,data)=>decodeMail(enc.toLowerCase()==='q'?data.replaceAll('_',' '):data,enc,charset))
 return [subject,body].filter(Boolean).join('\n')
}
export function parseText(text,source='',now=new Date()){
 const lines=text.trim().split(/\r?\n/)
 const dated=lines.filter(line=>/\b(due|deadline|exam|submission)\b/i.test(line)&&extractNotice(line,now).date)
 const parts=dated.length>1?dated:[text]
 return parts.map(part=>{
  const e=extractNotice(part,now)
  if(source)e.source=source
  if(parts.length>1&&!e.tags.length)e.tags=extractNotice(lines[0],now).tags
  return prepareImport(e)
 })
}
export function parseUpload(name,text){
 if(/\.ics$/i.test(name))return parseCalendar(text)
 if(/\.json$/i.test(name)){
  const records=JSON.parse(text)
  if(!Array.isArray(records))throw Error('Expected a Slack export array')
  return {out:records.slice(0,200).flatMap(x=>typeof x?.text==='string'?parseText(x.text,'Slack export',new Date(+x.ts*1000||Date.now())):[x]),skipped:Math.max(0,records.length-200)}
 }
 if(!/\.(eml|txt|md)$/i.test(name))throw Error('Unsupported file')
 const mail=/\.eml$/i.test(name)
 const sent=Date.parse(text.match(/^Date: *(.+)$/im)?.[1]||'')
 return {out:parseText(mail?mailPart(text):text,mail?'Email':name.slice(0,160),new Date(mail&&Number.isFinite(sent)?sent:Date.now())),skipped:0}
}
