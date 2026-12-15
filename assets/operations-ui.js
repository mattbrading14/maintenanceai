(function(){
  'use strict';
  if(window.__operationsReady)return;window.__operationsReady=true;
  const C=window.MAIOps,$=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const undo=[];let searchResults=[],returnFocus=null;
  function state(){const extra=window.maiExtraSearch?window.maiExtraSearch():{};return {workOrders,pmTasks,maintenanceHistory,TENANTS,VENDORS,bidJobs,roomBookings,...extra,...(window.maiTurnoverSearch?window.maiTurnoverSearch():{})};}
  function snapshot(){return JSON.stringify({workOrders,pmTasks,maintenanceHistory,TENANTS,VENDORS,bidJobs,roomBookings});}
  function restore(value){const d=JSON.parse(value);workOrders=d.workOrders;pmTasks=d.pmTasks;maintenanceHistory=d.maintenanceHistory;TENANTS=d.TENANTS;VENDORS=d.VENDORS;bidJobs=d.bidJobs;roomBookings=d.roomBookings;}
  function notify(message){$('mai-notice').textContent=message;}
  function refresh(){updateQueueCount();renderPM();renderHistory();if(document.querySelector('#tab-directory.active'))renderDirectory();if(document.querySelector('#tab-'+activeWorkOrderView+'.active'))renderQueue(activeWorkOrderView);if($('mai-search').value)search();}
  function invalidateReport(){window._lastReport=null;if($('report-output').innerHTML.trim())$('report-output').innerHTML='<div class="card">Records changed. Generate the report again to include your latest edits.</div>';}
  function remember(before,label){const after=snapshot();if(before===after)return;undo.push({before,after,label});if(undo.length>10)undo.shift();$('mai-undo').disabled=false;invalidateReport();notify(label+'. You can undo this change.');}
  function change(label,fn){const before=snapshot();fn();remember(before,label);saveData();refresh();}
  function undoLast(){const item=undo[undo.length-1];if(!item)return;if(snapshot()!==item.after){notify('Records changed since that edit. Open the record to correct it without overwriting newer changes.');return;}undo.pop();restore(item.before);saveData();refresh();invalidateReport();$('mai-undo').disabled=!undo.length;notify('Undid '+item.label.toLowerCase()+'. Messages already sent cannot be recalled.');}
  const style=document.createElement('style');style.textContent='.mai-tools{position:sticky;top:0;z-index:30;background:#fff;padding:12px;border:1px solid #dbe4ee;border-radius:12px;margin-bottom:12px;box-shadow:0 2px 8px #0f172a09}.mai-toolrow{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.mai-toolrow input{flex:1;min-width:190px}.mai-tools button,.mai-tools a{min-height:40px}.mai-results{max-height:55vh;overflow:auto;margin-top:8px}.mai-result{display:block;width:100%;text-align:left;padding:12px;border:0;border-bottom:1px solid #e2e8f0;background:white;cursor:pointer;color:#0f172a}.mai-result:hover,.mai-result:focus{background:#eff6ff}.mai-result small{display:block;color:#64748b;margin-top:4px}.mai-dialog{border:0;border-radius:16px;padding:24px;width:min(580px,94vw);max-height:88vh;overflow:auto;box-shadow:0 16px 60px #0f172a40}.mai-dialog::backdrop{background:#0f172a88}.mai-dialog label{display:block;font-size:13px;font-weight:600;margin:12px 0 4px}.mai-dialog p{font-size:13px;color:#475569;line-height:1.5}.mai-dialog h2{font-size:20px;margin-bottom:8px}.mai-actions{display:flex;gap:8px;justify-content:flex-end;margin-top:18px}.mai-hit{outline:3px solid #2563eb;outline-offset:3px}.mai-small{font-size:12px;color:#64748b;margin-top:6px}.mai-save-error{color:#b91c1c!important}.mai-pm-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.mai-report-table{width:100%;border-collapse:collapse;font-size:12px}.mai-report-table td,.mai-report-table th{text-align:left;padding:8px;border-bottom:1px solid #e2e8f0}.mai-pm-summary{font-size:12px;color:#166534;margin-top:5px}.pm-row{overflow-wrap:anywhere}@media(max-width:700px){.pm-row{display:block!important;padding:16px!important}.pm-row>span{display:block;margin:6px 0}.mai-tools{position:relative}.mai-dialog{padding:18px}.mai-report-wrap{overflow:auto}}';document.head.append(style);
  const tools=document.createElement('div');tools.className='mai-tools';tools.innerHTML='<div class="mai-toolrow"><button class="btn-sm btn-soft" id="mai-back" disabled aria-label="Back to previous screen">← Back</button><input type="search" id="mai-search" placeholder="Search work orders, tenants, offices, vendors…" aria-label="Search all app records" autocomplete="off"/><button class="btn-sm btn-soft" id="mai-clear">Clear</button><button class="btn-sm btn-soft" id="mai-undo" disabled>Undo last edit</button><a class="btn-sm btn-soft" href="https://mattbrading14.github.io/maintenanceai_public/demo/" target="_blank" rel="noopener" style="text-decoration:none;display:flex;align-items:center">Share demo ↗</a></div><div id="mai-sync" class="mai-small" role="status"></div><div id="mai-notice" class="mai-small" role="status"></div><div id="mai-results" class="mai-results" aria-live="polite" hidden></div>';
  document.querySelector('.top-bar').after(tools);$('mai-search').addEventListener('input',search);$('mai-clear').onclick=()=>{$('mai-search').value='';search();};$('mai-undo').onclick=undoLast;
  const dialog=document.createElement('dialog');dialog.className='mai-dialog';dialog.id='mai-dialog';document.body.append(dialog);
  const syncReview=document.createElement('button');syncReview.className='btn-sm btn-soft';syncReview.textContent='Sync & backup';syncReview.onclick=reviewSync;tools.querySelector('.mai-toolrow').append(syncReview);
  function close(){dialog.close();if(returnFocus?.isConnected)returnFocus.focus();}
  function open(title,body,onSave){returnFocus=document.activeElement;dialog.innerHTML='<h2 id="mai-dialog-title">'+esc(title)+'</h2><form id="mai-form">'+body+'<p id="mai-form-error" role="alert" style="color:#b91c1c"></p><div class="mai-actions"><button type="button" class="btn-sm btn-soft" id="mai-cancel">Cancel</button><button type="submit" class="btn-sm btn-dark">Save changes</button></div></form>';dialog.setAttribute('aria-labelledby','mai-dialog-title');$('mai-cancel').onclick=close;$('mai-form').onsubmit=e=>{e.preventDefault();try{onSave();close();}catch(err){$('mai-form-error').textContent=err.message;}};dialog.showModal();}
  async function reviewSync(){
    notify('Checking all devices and saved work order history.');
    await window.maiSyncNow();
    const conflicts=window.__maiCloudExtras._syncConflicts||[];
    const body='<p>'+workOrders.length+' work orders on the shared list. Every synced work order version is retained separately in cloud history.</p><button type="button" class="btn-sm btn-soft" id="mai-sync-backup">Download backup</button> <button type="button" class="btn-sm btn-soft" id="mai-recover">Recover saved work orders</button>'+
      (conflicts.length?'<p>These records were changed differently. Choose the version to use for each record. Both work order versions remain in history.</p>'+conflicts.map((c,i)=>'<fieldset style="margin:14px 0;padding:12px;border:1px solid #ddd"><legend>'+esc(c.field+' / '+c.id)+'</legend><details><summary>Compare saved versions</summary><h4>This device</h4><pre style="white-space:pre-wrap">'+esc(JSON.stringify(c.local,null,2))+'</pre><h4>Cloud</h4><pre style="white-space:pre-wrap">'+esc(JSON.stringify(c.cloud,null,2))+'</pre></details><label for="mai-conflict-'+i+'">Version to use</label><select required id="mai-conflict-'+i+'"><option value="">Choose after reviewing</option><option value="cloud">Cloud version</option><option value="local">This device version</option></select></fieldset>').join(''):'<p>No conflicting records need review. Reports check the shared cloud list before they are generated.</p>');
    open('Sync & backup',body,()=>{
      const d=maiCurrent();
      conflicts.forEach((c,i)=>{const choice=$('mai-conflict-'+i).value;if(!choice)throw Error('Choose a version for each conflicting record.');const record=MAISync.copy(c[choice]);if(c.field==='roomBookingSettings')d.roomBookingSettings=record;else {const key=MAISync.keys[c.field],index=d[c.field].findIndex(r=>String(key(r))===c.id);if(index>=0)d[c.field][index]=record;else d[c.field].push(record);}d._resolvedConflicts=d._resolvedConflicts||[];d._resolvedConflicts.push(MAISync.stable(c));});
      d._syncConflicts=[];maiApply(d);saveData();refresh();invalidateReport();
    });
    $('mai-sync-backup').onclick=async()=>{try{const versions=await maiVault();const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),shared:maiCurrent(),workOrderVersions:versions,deviceCopies:maiDeviceCopies()},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='maintenanceai-full-backup-'+C.localDay()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){notify('Cloud history could not be downloaded. Use Owner report > Export data backup to save the device copy.');}};
    $('mai-recover').onclick=async()=>{close();const before=workOrders.length;await loadFromSupabase();notify('Recovery checked: '+Math.max(0,workOrders.length-before)+' additional work orders restored. '+workOrders.length+' total on this device.');refresh();};
  }
  function search(){const query=$('mai-search').value.trim(),out=$('mai-results');out.replaceChildren();out.hidden=!query;if(!query)return;searchResults=C.search(state(),query);const count=document.createElement('p');count.className='mai-small';count.textContent=searchResults.length+' results across all statuses, including completed and deleted work.';out.append(count);if(!searchResults.length){const msg=document.createElement('p');msg.textContent='No matching saved records. Try the vendor, office number, or a few words from the issue. If cloud sync is unavailable, only this device’s records can be searched.';out.append(msg);}searchResults.slice(0,100).forEach(result=>{const b=document.createElement('button');b.type='button';b.className='mai-result';b.textContent=result.title;const meta=document.createElement('small');meta.textContent=[result.type,result.status,result.record.date||result.record.next||result.record.email||result.record.trade||''].filter(Boolean).join(' · ');b.append(meta);b.onclick=()=>openResult(result);out.append(b);});}
  function navigate(tab){if(tab==='turnovers')window.showTurnovers();else if(tab==='office-leads')window.showOfficeLeads();else window.switchTab(tab);}
  function highlight(el){document.querySelectorAll('.mai-hit').forEach(x=>x.classList.remove('mai-hit'));if(el){el.classList.add('mai-hit');el.scrollIntoView({behavior:'smooth',block:'center'});}}
  function openResult(r){let tab=r.tab;if(r.type==='Work order')tab=r.status==='completed'?'completed':r.status==='deleted'?'deleted':r.status==='denied'?'denied':['approved','emailed','texted'].includes(r.status)?'approved':'queue';navigate(tab);$('mai-results').hidden=true;
    if(r.type==='Work order')highlight($('woitem-'+r.id));
    else if(r.type==='Maintenance')highlight($('pm-list').children[r.index]);
    else if(r.type==='Tenant'){editTenantRow(r.index);highlight($('tedit-'+r.index));}
    else if(r.type==='Vendor'){editVendorRow(r.index);highlight($('vedit-'+r.index));}
    else if(r.type==='Prospect'){window.olEdit(r.id);highlight($('ol-name'));}
    else if(r.type==='Office'){if($('ol-office')){$('ol-office').value=r.record.number;window.olRenderEmail();}highlight($('ol-summary'));}
    else highlight($('tab-'+tab));
    notify('Opened '+r.type.toLowerCase()+': '+r.title);}
  // Use stable tab names instead of positions (add-on tabs change the order).
  const originalSwitch=window.switchTab;window.switchTab=function(name){originalSwitch(name);document.querySelectorAll('.tabs .tab').forEach(b=>b.classList.toggle('active',(b.getAttribute('onclick')||'').includes("'"+name+"'")));};
  let current=document.querySelector('.panel.active')?.id||'tab-screenshot',position=0,navigating=false;
  history.replaceState({...history.state,maiPanel:current,maiPosition:0},'');
  function track(){const next=document.querySelector('.panel.active')?.id;if(!next||next===current)return;current=next;if(!navigating){position++;history.pushState({maiPanel:next,maiPosition:position},'');}$('mai-back').disabled=position===0;}
  const navObserver=new MutationObserver(track);document.querySelectorAll('.panel').forEach(p=>navObserver.observe(p,{attributes:true,attributeFilter:['class']}));
  window.addEventListener('popstate',e=>{if(!e.state?.maiPanel)return;navigating=true;position=e.state.maiPosition||0;current=e.state.maiPanel;navigate(current.replace('tab-',''));$('mai-back').disabled=position===0;queueMicrotask(()=>{navigating=false;});});$('mai-back').onclick=()=>{if(position>0)history.back();};
  function vendorOptions(selected){return [...new Set([selected,...VENDORS.map(v=>v.name)].filter(Boolean))].map(v=>'<option '+(v===selected?'selected':'')+'>'+esc(v)+'</option>').join('');}
  function completion(index,existing){const task=pmTasks[index];if(!task)return;const candidates=C.matchingOrders(state(),task),options=candidates.map(w=>'<option value="'+esc(w.id)+'" '+(w.id===existing?'selected':'')+'>'+esc(w.id+' · '+w.issue_summary+' · '+w.status)+'</option>').join('');const wo=workOrders.find(w=>w.id===existing);const date=wo?.completedOn||C.recordDay(wo?.completedDate)||C.localDay();
    open(existing?'Correct maintenance completion':'Record completed maintenance','<p>'+esc(task.task)+'. Select an existing work order when this service was already dispatched. Dates and times are for the property (Pacific time).</p><label for="mai-linked">Work order</label><select id="mai-linked"><option value="">Create a completion record</option>'+options+'</select><div class="row2"><div><label for="mai-precision">Service date detail</label><select id="mai-precision"><option value="day">Exact day</option><option value="month">Month only — exact day unknown</option></select><label for="mai-date">Completed on / in</label><input id="mai-date" type="'+(C.month(date)?'month':'date')+'" required value="'+date+'" max="'+C.localDay()+'"/></div><div><label for="mai-time">Time completed (optional)</label><input id="mai-time" type="time" value="'+esc(wo?.completedTime||'')+'"/></div></div><label for="mai-next-precision">Next due detail</label><select id="mai-next-precision"><option value="day">Exact day</option><option value="month">Month only</option></select><label for="mai-next">Next due</label><input id="mai-next" type="'+(C.month(existing?task.next:C.nextPeriod(date,task.freq))?'month':'date')+'" required value="'+(existing?task.next:C.nextPeriod(date,task.freq))+'"/><p>Calculated from the service date. Adjust to the vendor’s required schedule if needed.</p><label for="mai-vendor">Vendor</label><select id="mai-vendor">'+vendorOptions(wo?.vendor?.name||task.vendor)+'</select><label for="mai-notes">Completion notes</label><textarea id="mai-notes" rows="3">'+esc(wo?.statusNotes||'')+'</textarea>',()=>{change('Maintenance completion saved',()=>C.complete(state(),{index,workOrderId:$('mai-linked').value,date:$('mai-date').value,precision:$('mai-precision').value,time:$('mai-time').value,next:$('mai-next').value,nextPrecision:$('mai-next-precision').value,vendor:VENDORS.find(v=>v.name===$('mai-vendor').value)||{name:$('mai-vendor').value},notes:$('mai-notes').value,timezone:'America/Los_Angeles'}));});
    if(!existing){const pending=candidates.filter(w=>w.status!=='completed');if(pending.length===1)$('mai-linked').value=pending[0].id;}
    function syncDateInput(input,precision){const old=input.value;input.type=precision==='month'?'month':'date';input.value=precision==='month'?old.slice(0,7):(C.day(old)?old:'');}
    $('mai-precision').value=C.month(date)?'month':'day';$('mai-next-precision').value=C.month($('mai-next').value)?'month':'day';
    $('mai-precision').onchange=()=>{syncDateInput($('mai-date'),$('mai-precision').value);$('mai-time').disabled=$('mai-precision').value==='month';if($('mai-time').disabled)$('mai-time').value='';};
    $('mai-next-precision').onchange=()=>syncDateInput($('mai-next'),$('mai-next-precision').value);
    $('mai-time').disabled=C.month(date)!=='';
    $('mai-date').onchange=()=>{const d=$('mai-date').value;if(C.day(d)||C.month(d)){const next=C.nextPeriod(d,task.freq);$('mai-next-precision').value=C.month(next)?'month':'day';$('mai-next').type=C.month(next)?'month':'date';$('mai-next').value=next;}};
    $('mai-linked').onchange=()=>{const selected=workOrders.find(w=>w.id===$('mai-linked').value);if(selected?.status==='completed'){$('mai-precision').value=C.month(selected.completedOn)?'month':'day';$('mai-date').type=C.month(selected.completedOn)?'month':'date';$('mai-date').value=selected.completedOn||C.recordDay(selected.completedDate);$('mai-time').value=selected.completedTime||'';$('mai-notes').value=selected.statusNotes||'';$('mai-date').onchange();}};
  }
  window.editPM=function(index){const t=pmTasks[index];open('Edit maintenance schedule','<label for="mai-task">Task</label><input id="mai-task" value="'+esc(t.task)+'" required/><label for="mai-frequency">Frequency</label><select id="mai-frequency">'+['Monthly','Quarterly','Bi-annually','Annually'].map(f=>'<option '+(f===t.freq?'selected':'')+'>'+f+'</option>').join('')+'</select><label for="mai-due-precision">Next due detail</label><select id="mai-due-precision"><option value="day" '+(!C.month(t.next)?'selected':'')+'>Exact day</option><option value="month" '+(C.month(t.next)?'selected':'')+'>Month only</option></select><label for="mai-due">Next due</label><input id="mai-due" type="'+(C.month(t.next)?'month':'date')+'" required value="'+esc(t.next)+'"/><label for="mai-unit">Office or location</label><input id="mai-unit" value="'+esc(t.units)+'"/><label for="mai-vendor">Vendor</label><select id="mai-vendor">'+vendorOptions(t.vendor)+'</select><label for="mai-cost">Estimated cost</label><input id="mai-cost" value="'+esc(t.cost||'')+'"/>',()=>{if(!($('mai-due-precision').value==='month'?C.month($('mai-due').value):C.day($('mai-due').value)))throw Error('Choose a valid due date.');change('Maintenance schedule updated',()=>Object.assign(t,{task:$('mai-task').value.trim(),freq:$('mai-frequency').value,next:$('mai-due').value,nextPrecision:$('mai-due-precision').value,updatedAt:new Date().toISOString(),units:$('mai-unit').value.trim(),vendor:$('mai-vendor').value,cost:$('mai-cost').value.trim()}));});$('mai-due-precision').onchange=()=>{const old=$('mai-due').value,p=$('mai-due-precision').value;$('mai-due').type=p==='month'?'month':'date';$('mai-due').value=p==='month'?old.slice(0,7):(C.day(old)?old:'');};};
  const originalPM=window.renderPM;window.renderPM=function(){originalPM();[...$('pm-list').children].forEach((row,index)=>{const t=pmTasks[index];if(!t)return;const badge=row.querySelectorAll('.badge')[1];if(badge){const due=C.period(t.next);badge.textContent=(due.end<C.localDay()?'Overdue · ':'')+C.displayDate(t.next);badge.className='badge '+(due.end<C.localDay()?'badge-urgent':'badge-normal');}const actions=document.createElement('div');actions.className='mai-pm-actions';const b=document.createElement('button');b.className='btn-sm btn-green';b.textContent='Record completion';b.onclick=()=>completion(index);actions.append(b);if(t.lastCompletedWorkOrderId){const edit=document.createElement('button');edit.className='btn-sm btn-soft';edit.textContent='Correct last completion';edit.onclick=()=>completion(index,t.lastCompletedWorkOrderId);actions.append(edit);}const summary=document.createElement('div');summary.className='mai-pm-summary';summary.textContent=t.lastCompletedDate?'Last completed '+C.displayDate(t.lastCompletedDate)+(C.month(t.lastCompletedDate)?' (day not recorded)':'')+(t.lastCompletedTime?' at '+t.lastCompletedTime:'')+' · Next due '+C.displayDate(t.next):'No completion recorded · Next due '+t.next;row.append(actions,summary);});};
  window.logCompletedPM=function(){const name=$('pm-log-task').value,index=pmTasks.findIndex(t=>t.task===name);if(index<0){notify('Select a maintenance task first.');return;}completion(index);if($('pm-log-date').value){$('mai-date').value=$('pm-log-date').value;$('mai-date').onchange();}$('mai-notes').value=$('pm-log-notes').value||'';};
  window.maiRecordCompletion=completion;
  // Dispatching a request must not imply the work took place or advance its due date.
  const originalDispatch=window.dispatchPM;window.dispatchPM=function(index){const t=pmTasks[index],due=t.next,before=new Set(workOrders.map(w=>w.id));originalDispatch(index);t.next=due;t.id=t.id||'PM-'+Date.now().toString(36)+'-'+index;workOrders.filter(w=>!before.has(w.id)).forEach(w=>{w.pmTaskId=t.id;});saveData();renderPM();};
  window.markComplete=function(id){const wo=workOrders.find(w=>w.id===id);if(!wo)return;const index=pmTasks.findIndex(t=>wo.pmTaskId&&t.id===wo.pmTaskId||C.matchingOrders(state(),t).some(w=>w.id===id));if(index>=0){completion(index,id);return;}
    open(wo.status==='completed'?'Correct completion':'Complete work order','<p>'+esc(wo.issue_summary)+'</p><label for="mai-date">Date completed</label><input type="date" id="mai-date" required max="'+C.localDay()+'" value="'+(C.recordDay(wo.completedOn||wo.completedDate)||C.localDay())+'"/><label for="mai-time">Time completed (Pacific, optional)</label><input id="mai-time" type="time" value="'+esc(wo.completedTime||'')+'"/><label for="mai-notes">Notes</label><textarea id="mai-notes">'+esc(wo.statusNotes||'')+'</textarea>',()=>{const date=$('mai-date').value;if(!C.day(date)||date>C.localDay())throw Error('Choose a valid completion date that is not in the future.');change('Work order completed',()=>{wo.audit=wo.audit||[];wo.audit.push({at:new Date().toISOString(),action:'Completion updated',previousStatus:wo.status,previousDate:wo.completedOn||wo.completedDate||''});Object.assign(wo,{status:'completed',completedOn:date,completedDate:date,completedTime:$('mai-time').value,statusNotes:$('mai-notes').value});});});
  };
  const originalQueue=window.renderQueue;window.renderQueue=function(view){originalQueue(view);workOrders.filter(w=>w.status==='completed').forEach(w=>{const el=$('woitem-'+w.id);if(!el||el.querySelector('.mai-correct'))return;const b=document.createElement('button');b.className='btn-sm btn-soft mai-correct';b.textContent='Correct completion';b.onclick=()=>window.markComplete(w.id);el.append(b);});};
  ['saveWOEdit','saveWOCost','saveWONotes','deleteWO','restoreWO','addPM','deletePM','saveTenantEdit','saveVendorEdit','addTenant','addVendor','deleteTenant','deleteVendor','toggleReportInclude'].forEach(name=>{const original=window[name];if(typeof original!=='function')return;window[name]=function(...args){const before=snapshot(),result=original.apply(this,args);remember(before,'Record updated');return result;};});
  function pmTable(tasks){return '<div class="mai-report-wrap"><table class="mai-report-table"><thead><tr><th>Task</th><th>Last completed</th><th>Next due</th><th>Vendor</th></tr></thead><tbody>'+tasks.map(t=>'<tr><td>'+esc(t.task)+'</td><td>'+esc(C.displayDate(t.lastCompletedDate))+(C.month(t.lastCompletedDate)?' (day not recorded)':'')+(t.lastCompletedTime?' '+esc(t.lastCompletedTime)+' Pacific':'')+'</td><td>'+esc(C.displayDate(t.next))+'</td><td>'+esc(t.vendor)+'</td></tr>').join('')+'</tbody></table></div>';}
  window.generateReport=async function(){window._lastReport=null;notify("Checking shared records before generating the report...");if(!await window.maiSyncNow()){notify("Report not generated: cloud sync or conflicting records need attention in Sync & backup. This prevents an incomplete report.");return;}try{const start=$('rpt-start').value,end=$('rpt-end').value,rows=C.reportRows(workOrders,start,end),property=$('rpt-property').value.trim(),period=start&&end?start+' to '+end:'All dates';const done=rows.filter(w=>w.status==='completed'),openRows=rows.filter(w=>!['completed','denied','deleted'].includes(w.status));const describe=w=>w.id+' — '+w.issue_summary+'; '+(w.vendor?.name||'Vendor unassigned')+'; '+(w.status==='completed'?'completed '+C.displayDate(w.completedOn||w.completedDate)+(w.completedDatePrecision==='month'?' (day not recorded)':'')+(w.completedTime?' at '+w.completedTime+' Pacific':''):w.status)+(w.statusNotes?'; '+w.statusNotes:'');const summary=[rows.length+' work orders in this period. Completed work is included by its actual completion date.','COMPLETED WORK',done.length?done.map(describe).join('\n'):'None recorded this period.','OPEN WORK IN THIS PERIOD',openRows.length?openRows.map(describe).join('\n'):'None.','PREVENTIVE MAINTENANCE',...pmTasks.map(t=>t.task+': last completed '+C.displayDate(t.lastCompletedDate)+(C.month(t.lastCompletedDate)?' (day not recorded)':'')+'; next due '+C.displayDate(t.next))].join('\n\n');
      // Supply completion dates to the existing date-range renderer without changing stored request dates.
      const reportSource=rows.map(w=>({...w,date:w.status==='completed'?C.period(w.completedOn||w.completedDate||w.date).end:w.date}));window.renderReport(property,period,esc(summary),reportSource);window._lastReport.text=esc(summary);window._lastReport.pmTasks=JSON.parse(JSON.stringify(pmTasks));window._lastReport.workOrders=JSON.parse(JSON.stringify(reportSource));$('report-output').insertAdjacentHTML('beforeend','<div class="card"><h3>Preventive maintenance dates</h3>'+pmTable(pmTasks)+'</div>');
    }catch(e){notify(e.message);}};
  // Keep the existing report markup (including notes and corrected PM dates), but
  // generate a real downloadable PDF alongside the same-tab preview.
  function showOwnerReportPrintView(markup){
    const parsed=new DOMParser().parseFromString(markup,'text/html');
    const printButton=parsed.body.querySelector('.pb');
    const reportStyle=parsed.head.querySelector('style');
    if(!printButton||!reportStyle)throw Error('The printable report could not be prepared.');
    const id='mai-owner-report-print',prefix='#'+id,previousTitle=document.title,previousScroll=window.scrollY,previousFocus=document.activeElement;
    const view=document.createElement('section');view.id=id;view.setAttribute('aria-label','Printable owner report');
    // The original report stylesheet contains flat selectors followed by its
    // print rule. Scope them to this view so they cannot change the app.
    const reportCSS=reportStyle.textContent.split('@media print')[0].replace(/([^{}]+)\{/g,(_,selector)=>selector.trim()==='body'?prefix+'{':prefix+' '+selector.trim()+'{');
    const printStyle=document.createElement('style');
    printStyle.textContent=reportCSS+`
      body.mai-owner-report-printing{background:white!important;min-height:0!important;overflow:visible!important}
      body.mai-owner-report-printing > :not(#mai-owner-report-print){display:none!important}
      ${prefix}{box-sizing:border-box;overflow-wrap:anywhere;background:white;min-height:100vh}
      ${prefix} h1{margin-top:12px}
      ${prefix} .summary{white-space:pre-wrap}
      ${prefix} .mai-report-controls{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:12px}
      ${prefix} .pb{margin:0;min-height:44px}
      ${prefix} .mai-report-back{background:#475569}
      ${prefix} .mai-report-hint{font-size:12px;color:#64748b;line-height:1.5;margin-bottom:16px}
      ${prefix} td{vertical-align:top}
      ${prefix} .mai-print-table{overflow-x:auto}
      @media screen and (max-width:600px){
        ${prefix}{padding:16px}
        ${prefix} .metrics{grid-template-columns:repeat(2,minmax(0,1fr))}
        ${prefix} .metric{padding:12px}
        ${prefix} table{min-width:540px}
      }
      @media print{
        body.mai-owner-report-printing{margin:0!important;padding:0!important;display:block!important}
        ${prefix}{display:block!important;min-height:0!important;max-width:none!important;width:auto!important;padding:0!important;margin:0!important;overflow:visible!important;print-color-adjust:exact;-webkit-print-color-adjust:exact}
        ${prefix} .mai-report-controls,${prefix} .mai-report-hint,${prefix} .pb{display:none!important}
        ${prefix} .mai-print-table,${prefix} .mai-report-wrap{overflow:visible!important}
        ${prefix} table{min-width:0!important;table-layout:fixed}
        ${prefix} td,${prefix} th{padding:6px;overflow-wrap:anywhere}
        ${prefix} thead{display:table-header-group}
        ${prefix} tr,${prefix} .metrics{break-inside:avoid;page-break-inside:avoid}
        ${prefix} .section-title{break-after:avoid;page-break-after:avoid}
      }`;
    printButton.remove();
    // Prepare a genuine PDF in memory before presenting the download link.
    // Owner data stays in this device; no external rendering service is used.
    const pdf=window.MAIOwnerPDF;
    if(!pdf)throw Error('PDF exporter did not load. Reopen the app and try again.');
    const report=pdf.readReport(parsed);
    const blob=pdf.render(report,(width,height)=>{const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;return canvas;});
    const filename=pdf.filename(report.title,window._lastReport.month);
    const url=URL.createObjectURL(blob);
    const controls=document.createElement('div');controls.className='mai-report-controls';
    const download=document.createElement('a');download.className='pb';download.href=url;download.download=filename;download.textContent='Download PDF';download.style.cssText='display:inline-flex;align-items:center;text-decoration:none';
    const share=document.createElement('button');share.type='button';share.className='pb';share.textContent='Share PDF / Email';
    let file=null;try{file=new File([blob],filename,{type:'application/pdf'});}catch(error){}
    let shareSupported=false;try{shareSupported=!!(file&&navigator.share&&navigator.canShare&&navigator.canShare({files:[file]}));}catch(error){}
    const back=document.createElement('button');back.type='button';back.className='pb mai-report-back';back.textContent='Back to Owner Reports';
    const hint=document.createElement('p');hint.className='mai-report-hint';hint.textContent=shareSupported?'Download the PDF, or tap Share PDF / Email to send it with Mail or save it to Files.':'Download the PDF file and attach it to an email. If the browser opens the file, use its Share or Download option.';
    controls.append(download);if(shareSupported)controls.append(share);controls.append(back);view.append(printStyle,controls,hint);
    // Import only the report body, not scripts or inline event handlers.
    parsed.body.querySelectorAll('script,iframe,object,embed').forEach(el=>el.remove());
    parsed.body.querySelectorAll('*').forEach(el=>Array.from(el.attributes).forEach(attr=>{if(/^on/i.test(attr.name))el.removeAttribute(attr.name);}));
    while(parsed.body.firstChild){
      const child=parsed.body.firstChild;view.append(document.importNode(child,true));child.remove();
    }
    view.querySelectorAll('table').forEach(table=>{const wrap=document.createElement('div');wrap.className='mai-print-table';table.before(wrap);wrap.append(table);});
    function closePreview(){document.body.classList.remove('mai-owner-report-printing');view.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);document.title=previousTitle;window.scrollTo(0,previousScroll);if(previousFocus&&previousFocus.isConnected)previousFocus.focus({preventScroll:true});}
    back.addEventListener('click',closePreview);
    download.addEventListener('click',()=>{hint.textContent='PDF ready. If your browser opens it instead of saving, use its Share or Download option to save it or email it.';});
    share.addEventListener('click',async()=>{try{await navigator.share({files:[file],title:filename});}catch(error){if(error.name!=='AbortError')hint.textContent='Sharing is unavailable here. Tap Download PDF, then attach the saved PDF in your email app.';}});
    document.body.append(view);document.body.classList.add('mai-owner-report-printing');
    document.title=parsed.title||'Owner report';window.scrollTo(0,0);download.focus({preventScroll:true});
  }
  const originalPDF=window.exportReportPDF;
  window.exportReportPDF=function(){
    if(!window._lastReport){notify('Generate a fresh report first.');return;}
    const origOpen=window.open;let markup='';
    // The legacy exporter and its date-range wrapper write the existing PDF
    // HTML synchronously. Capture that markup without opening a real window.
    window.open=function(){return {document:{
      write(html){markup+=html.replace(/<div class="section-title">Preventive maintenance<\/div><table>[\s\S]*?<\/table>/,'<div class="section-title">Preventive maintenance</div>'+pmTable(window._lastReport.pmTasks));},
      close(){}
    }};};
    try{originalPDF();}catch(error){notify('Could not prepare the owner report: '+error.message);return;}finally{window.open=origOpen;}
    try{showOwnerReportPrintView(markup);}catch(error){notify('Could not open the printable owner report: '+error.message);}
  };
  window.maiSyncStatus=function(message,error){$('mai-sync').textContent=message;$('mai-sync').classList.toggle('mai-save-error',!!error);};
  if(window.__maiSync)window.maiSyncStatus(window.__maiSync.message,window.__maiSync.error);
  document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='k'){e.preventDefault();$('mai-search').focus();}if(e.key==='Escape'&&!dialog.open){$('mai-results').hidden=true;}});
  renderPM();
})();
