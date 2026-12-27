// Excel XML uses explicit string cells so user queries cannot become formulas.
export function exportSearch(columns,rows,name){
 const escape=v=>String(v).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const cell=v=>'<Cell><Data ss:Type="'+(typeof v==='number'?'Number':'String')+'">'+escape(v)+'</Data></Cell>'
 const line=values=>'<Row>'+values.map(cell).join('')+'</Row>'
 const keys=Object.keys(columns)
 const xml='<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Search"><Table>'+
  keys.map(()=>'<Column ss:Width="150"/>').join('')+line(Object.values(columns))+
  rows.map(r=>line(keys.map(k=>k==='latest'?new Date(r[k]).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):r[k]))).join('')+'</Table></Worksheet></Workbook>'
 const a=document.createElement('a')
 a.download='search-'+name+'.xml'
 a.href=URL.createObjectURL(new Blob([xml],{type:'application/vnd.ms-excel'}))
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
