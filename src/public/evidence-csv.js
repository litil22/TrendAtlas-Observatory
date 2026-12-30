// Prevent spreadsheet interpretation of text beginning with ASCII or fullwidth formula markers.
export function safeCSVCell(value){return '"'+String(value??'').replace(/^\s*[=+@\-＝＋＠－\t\r\n]/u,m=>"'"+m).replaceAll('"','""')+'"'}
export function evidenceCSV(d){
 const fields=['label','geography','commodityScope','value','sourceValue','unit','referencePeriod','referenceAgeDays','accessedAt','sourceRevisionDate','status','source','sourceUrl','sourceDocument','license','termsUrl','marketId','productCode','productOrigin','flag','note'];
 const header=['country','selected_commodity','assembled_at','section','section_scope','section_status','section_source_url','section_accessed_at','section_note',...fields];

 const rows=d.sections.flatMap(s=>(s.records.length?s.records:[{status:s.status,note:'No observation row; see section status.'}]).map(r=>[d.country,d.commodity,d.assembledAt,s.id,s.scope,s.status,s.sourceUrl,s.accessedAt,s.note,...fields.map(f=>r[f])]));
 return [header,...rows].map(r=>r.map(safeCSVCell).join(',')).join('\r\n')+'\r\n';
}
