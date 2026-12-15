/* Client-side owner report PDF. No print dialog, popup, external requests or stored-data writes. */
(function(root){
  'use strict';
  const W=612,H=792,M=36,R=W-M,SCALE=2,INK='#0f172a',MUTED='#64748b',LINE='#e2e8f0',LIGHT='#f8fafc';
  const bytes=s=>new TextEncoder().encode(s);
  function jpegBytes(canvas){
    const b64=canvas.toDataURL('image/jpeg',0.95).split(',')[1];
    if(!b64)throw Error('Could not encode the PDF page.');
    const binary=atob(b64),result=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)result[i]=binary.charCodeAt(i);
    return result;
  }
  function pdfBlob(images){
    const parts=[],offsets=[0];let offset=0;
    const push=value=>{const part=typeof value==='string'?bytes(value):value;parts.push(part);offset+=part.length;};
    function object(id,body,stream){offsets[id]=offset;push(id+' 0 obj\n'+body);if(stream){push('\nstream\n');push(stream);push('\nendstream');}push('\nendobj\n');}
    push('%PDF-1.4\n%\xC2\xA5\xC2\xB6\n');
    const pageIDs=images.map((_,i)=>3+i*3);
    object(1,'<< /Type /Catalog /Pages 2 0 R >>');
    object(2,'<< /Type /Pages /Count '+images.length+' /Kids ['+pageIDs.map(id=>id+' 0 R').join(' ')+'] >>');
    images.forEach((image,i)=>{
      const id=pageIDs[i],content=bytes('q\n'+W+' 0 0 '+H+' 0 0 cm\n/Im0 Do\nQ\n');
      object(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /XObject << /Im0 '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>');
      object(id+1,'<< /Type /XObject /Subtype /Image /Width '+W*SCALE+' /Height '+H*SCALE+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+image.length+' >>',image);
      object(id+2,'<< /Length '+content.length+' >>',content);
    });
    const xref=offset;push('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
    offsets.slice(1).forEach(n=>push(String(n).padStart(10,'0')+' 00000 n \n'));
    push('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
    return new Blob(parts,{type:'application/pdf'});
  }
  function nodeText(node){
    if(!node)return '';
    if(node.nodeType===3)return node.nodeValue||'';
    if(node.nodeName==='BR')return '\n';
    return Array.from(node.childNodes||[]).map(nodeText).join('');
  }
  // Read the already-rendered, date-range-aware report: no re-filtering or
  // recomputing totals, bids, notes, status or preventive maintenance dates.
  function readReport(doc){
    const q=s=>doc.body.querySelector(s);
    const report={title:nodeText(q('h1')).trim(),subtitle:nodeText(q('.subtitle')).trim(),
      metrics:Array.from(doc.body.querySelectorAll('.metrics .metric')).map(el=>({label:nodeText(el.querySelector('.metric-label')),value:nodeText(el.querySelector('.metric-val'))})),blocks:[]};
    function table(el){
      const rows=Array.from(el.rows).map(row=>({header:row.parentElement.tagName==='THEAD',cells:Array.from(row.cells).map(cell=>({
        text:nodeText(cell).trim(),span:cell.colSpan||1,color:cell.style.color||'',background:cell.style.backgroundColor||'',bold:Number(cell.style.fontWeight)>=600||cell.style.fontWeight==='bold'
      }))}));
      if(rows.length)report.blocks.push({type:'table',rows});
    }
    for(const el of Array.from(doc.body.children)){
      if(el.matches('h1,.subtitle,.metrics,.pb'))continue;
      if(el.matches('.section-title'))report.blocks.push({type:'heading',text:nodeText(el).trim()});
      else if(el.matches('.summary'))report.blocks.push({type:'summary',text:nodeText(el)});
      else if(el.matches('table'))table(el);
      else if(el.matches('.mai-report-wrap')){const t=el.querySelector('table');if(t)table(t);}
      else if(el.matches('.footer'))report.blocks.push({type:'footer',text:nodeText(el)});
      else if(nodeText(el).trim())report.blocks.push({type:'total',text:nodeText(el).trim(),color:el.style.color||MUTED});
    }
    if(!report.title||!report.blocks.length)throw Error('The report contains no printable content.');
    return report;
  }
  function render(report,createCanvas){
    const canvas=createCanvas(W*SCALE,H*SCALE),ctx=canvas.getContext('2d');
    if(!ctx)throw Error('PDF rendering is not supported in this browser.');
    const images=[];let y=M,page=0;
    const font=(size,bold=false)=>{ctx.font=(bold?'bold ':'')+size+'px Arial, sans-serif';ctx.textBaseline='top';};
    function rect(x,top,w,h,fill,stroke){if(fill){ctx.fillStyle=fill;ctx.fillRect(x,top,w,h);}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.7;ctx.strokeRect(x+.35,top+.35,w-.7,h-.7);}}
    function text(s,x,top,size=10,bold=false,color=INK){font(size,bold);ctx.fillStyle=color;ctx.fillText(String(s),x,top);}
    function wrapped(value,width,size,bold){
      font(size,bold);const lines=[];
      for(const line of String(value??'').replace(/\r\n?/g,'\n').split('\n')){
        if(!line){lines.push('');continue;}
        let current='';
        for(const word of line.split(/\s+/)){
          if(!word)continue;
          if(current&&ctx.measureText(current+' '+word).width<=width){current+=' '+word;continue;}
          if(current){lines.push(current);current='';}
          if(ctx.measureText(word).width<=width){current=word;continue;}
          for(const char of Array.from(word)){
            if(current&&ctx.measureText(current+char).width>width){lines.push(current);current='';}
            current+=char;
          }
        }
        lines.push(current);
      }
      return lines.length?lines:[''];
    }
    const bottom=H-48;
    function begin(){
      page++;ctx.setTransform(SCALE,0,0,SCALE,0,0);rect(0,0,W,H,'#ffffff');y=M;
      if(page>1){text(report.title,M,y,12,true);text('Maintenance report · continued',M,y+17,9,false,MUTED);rect(M,y+31,R-M,1,LINE);y+=42;}
    }
    function finish(){
      rect(M,H-35,R-M,1,LINE);text('MaintenanceAI',M,H-25,8,false,MUTED);
      const p='Page '+page;font(8);text(p,R-ctx.measureText(p).width,H-25,8,false,MUTED);
      images.push(jpegBytes(canvas));
    }
    function next(){finish();begin();}
    function need(h){if(y+h>bottom)next();}
    function heading(value){
      const lines=wrapped(value.toUpperCase(),R-M,10,true);need(lines.length*13+26);
      y+=10;for(const line of lines){text(line,M,y,10,true,MUTED);y+=13;}rect(M,y+2,R-M,1,LINE);y+=12;
    }
    function paragraph(value,{size=10,bold=false,color=INK,bg=null,lineHeight=15,pad=0,align='left'}={}){
      const lines=wrapped(value,R-M-2*pad,size,bold);let i=0;
      while(i<lines.length){
        if(bottom-y<lineHeight+2*pad)next();
        const count=Math.min(lines.length-i,Math.max(1,Math.floor((bottom-y-2*pad)/lineHeight)));
        const height=count*lineHeight+2*pad;
        if(bg)rect(M,y,R-M,height,bg,LINE);
        for(let j=0;j<count;j++){
          const line=lines[i+j];font(size,bold);
          const x=align==='right'?R-pad-ctx.measureText(line).width:M+pad;
          text(line,x,y+pad+j*lineHeight,size,bold,color);
        }
        y+=height;i+=count;
        if(i<lines.length)next();
      }
      y+=5;
    }
    function drawTable(rows){
      const cols=Math.max(...rows.map(row=>row.cells.reduce((sum,c)=>sum+c.span,0)));
      const proportions=cols===7?[.15,.20,.07,.14,.13,.10,.21]:cols===4?[.31,.24,.20,.25]:Array(cols).fill(1/cols);
      const widths=proportions.map(v=>v*(R-M)),headers=rows.filter(r=>r.header);
      function prepare(row){
        let col=0;
        const cells=row.cells.map(cell=>{
          const w=widths.slice(col,col+cell.span).reduce((s,v)=>s+v,0);col+=cell.span;
          const bold=row.header||cell.bold, size=row.header?8.5:9;
          return {...cell,w,bold,size,lines:wrapped(cell.text,Math.max(10,w-10),size,bold)};
        });
        return {cells,header:row.header,lines:Math.max(1,...cells.map(c=>c.lines.length))};
      }
      function sliceRow(row,start,count,alternating){
        const h=count*12+10;let x=M;
        row.cells.forEach(c=>{
          const bg=row.header?INK:(c.background|| (alternating?LIGHT:'#ffffff'));
          rect(x,y,c.w,h,bg,LINE);
          const color=row.header?'#ffffff':c.color||INK;
          c.lines.slice(start,start+count).forEach((line,i)=>text(line,x+5,y+5+i*12,c.size,c.bold,color));
          x+=c.w;
        });y+=h;
      }
      const preparedHeaders=headers.map(prepare);
      function repeatHeaders(){for(const row of preparedHeaders)sliceRow(row,0,row.lines,false);}
      let index=0;
      for(const raw of rows){
        const row=prepare(raw);let start=0;
        if(y+Math.min(row.lines*12+10,60)>bottom){next();if(!raw.header)repeatHeaders();}
        while(start<row.lines){
          let capacity=Math.floor((bottom-y-10)/12);
          if(capacity<1){next();if(!raw.header)repeatHeaders();capacity=Math.floor((bottom-y-10)/12);}
          const count=Math.min(capacity,row.lines-start);sliceRow(row,start,count,index%2===1);
          start+=count;if(start<row.lines){next();if(!raw.header)repeatHeaders();}
        }
        if(!raw.header)index++;
      }
      y+=7;
    }
    try{
      begin();
      for(const line of wrapped(report.title,R-M,23,true)){text(line,M,y,23,true);y+=29;}
      paragraph(report.subtitle,{size:10,color:MUTED,lineHeight:14});y+=12;
      if(report.metrics.length){
        const gap=8,w=(R-M-gap*(report.metrics.length-1))/report.metrics.length;need(64);
        report.metrics.forEach((metric,i)=>{
          const x=M+i*(w+gap);rect(x,y,w,62,LIGHT,LINE);
          wrapped(metric.label.toUpperCase(),w-16,8,true).slice(0,2).forEach((line,j)=>text(line,x+8,y+9+j*10,8,false,MUTED));
          text(metric.value,x+8,y+32,22,true);
        });y+=70;
      }
      for(const block of report.blocks){
        if(block.type==='heading')heading(block.text);
        else if(block.type==='summary')paragraph(block.text,{size:10.5,lineHeight:15,bg:LIGHT,pad:12});
        else if(block.type==='table')drawTable(block.rows);
        else if(block.type==='footer'){y+=10;paragraph(block.text,{size:9,color:MUTED,lineHeight:13});}
        else paragraph(block.text,{size:10,bold:true,color:block.color,lineHeight:14,align:'right'});
      }
      finish();return pdfBlob(images);
    }finally{canvas.width=1;canvas.height=1;}
  }
  function filename(title,period){
    return (title+' Owner Report '+period).replace(/[^\p{L}\p{N} ._-]+/gu,'-').replace(/\s+/g,' ').trim().slice(0,150)+'.pdf';
  }
  const api={readReport,render,filename};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.MAIOwnerPDF=api;
})(typeof window!=='undefined'?window:globalThis);
