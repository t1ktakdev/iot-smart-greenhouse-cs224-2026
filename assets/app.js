/* ТЕПЛИЦА / КОНТРОЛЬ: local demo. Sensor values are simulated, not physical telemetry. */
(() => {
'use strict';
const KEY='greenhouse_lab_v3';
const types={temperature:['Температура','°C'],humidity:['Влажность воздуха','%'],soil:['Влажность почвы','%'],light:['Освещённость','lux'],co2:['CO₂','ppm'],waterLevel:['Уровень воды','%']};
const acts={pump:'Полив',fan:'Вентилятор',growLight:'Фитолампа',humidifier:'Увлажнитель',heater:'Обогрев',vent:'Форточка'};
const menus=[['index','Обзор','01'],['zones','Зоны','02'],['sensors','Датчики','03'],['control','Управление','04'],['alerts','Предупреждения','05'],['analytics','Аналитика','06'],['events','Журнал событий','07'],['settings','Настройки','08']];
const initial=()=>({zones:[
{id:'ZONE-01',name:'Томаты · сектор A',crop:'Томаты',temperature:24.8,humidity:67,soil:42,light:18400,co2:820,waterLevel:72,mode:'auto',actuators:{}},
{id:'ZONE-02',name:'Огурцы · сектор B',crop:'Огурцы',temperature:26.1,humidity:73,soil:39,light:16100,co2:920,waterLevel:54,mode:'auto',actuators:{}},
{id:'ZONE-03',name:'Зелень · сектор C',crop:'Зелень',temperature:22.5,humidity:59,soil:61,light:13700,co2:690,waterLevel:81,mode:'auto',actuators:{}}],settings:{tempMin:20,tempMax:28,humidityMin:50,soilMin:35,soilMax:75,lightMin:12000,waterCritical:15,co2Max:1500,interval:6,theme:'light'},events:[],alerts:[],history:[],run:false});

function storageNotice(message) {
  let note = document.getElementById('storageStatus');
  if (!note) {
    note = document.createElement('p');
    note.id = 'storageStatus';
    note.setAttribute('role', 'status');
    document.body.prepend(note);
  }
  note.textContent = message;
  note.hidden = !message;
}

function readState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) return initial();
    const parsed = JSON.parse(raw);
    if (GreenhouseModel.isSnapshot(parsed)) return parsed;
    storageNotice('Данные неполны. Открыт учебный набор. Запись изменится только после редактирования.');
  } catch {
    storageNotice('Данные браузера недоступны. Открыт учебный набор.');
  }
  return initial();
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    storageNotice('');
    return true;
  } catch {
    storageNotice('Сохранить в браузере не удалось. Изменения доступны до ухода со страницы.');
    return false;
  }
}

let data=readState();let page=document.body.dataset.page||'index', selected=data.zones[0]?.id||'ZONE-01';
let charts=[];
const $=(s,root=document)=>root.querySelector(s); const $$=(s,root=document)=>[...root.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const now=()=>new Date().toLocaleString('ru-RU');
const format=(val,key)=>`${Number(val).toLocaleString('ru-RU',{maximumFractionDigits:1})} ${types[key][1]}`;
const getZone=()=>data.zones.find(z=>z.id===selected)||data.zones[0];
const log=(z,action,source='automation')=>{data.events.unshift({id:Date.now()+Math.random(),zoneId:z.id,source,action,time:now()});data.events=data.events.slice(0,180)};
const alertAdd=(z,sensor,severity,message)=>{let a=data.alerts.find(a=>a.zoneId===z.id&&a.sensor===sensor&&a.status==='open');if(!a){data.alerts.unshift({id:Date.now()+Math.random(),zoneId:z.id,sensor,severity,message,status:'open',time:now()});data.alerts=data.alerts.slice(0,130);log(z,message,'alert')}else if(a.severity!==severity){a.severity=severity;a.message=message}};
const clearAlert=(z,sensor)=>{for(const a of data.alerts)if(a.zoneId===z.id&&a.sensor===sensor&&a.status==='open')a.status='resolved'};
function setAct(z,name,on,source){if(name==='pump'&&on&&z.waterLevel<=data.settings.waterCritical){on=false;alertAdd(z,'waterLevel','critical','Насос заблокирован: критически мало воды');}
 if(Boolean(z.actuators[name])!==Boolean(on)){z.actuators[name]=Boolean(on);log(z,`${acts[name]}: ${on?'ON':'OFF'}`,source)} }
function automation(z){const s=data.settings;if(z.mode!=='auto')return;
 const low=z.waterLevel<=s.waterCritical;
 if(low){setAct(z,'pump',false,'safety');alertAdd(z,'waterLevel','critical','Критически низкий уровень воды. Насос заблокирован.')}else{clearAlert(z,'waterLevel');if(z.soil<s.soilMin)setAct(z,'pump',true,'auto');if(z.soil>=s.soilMax)setAct(z,'pump',false,'auto')}
 setAct(z,'fan',z.temperature>s.tempMax,'auto');setAct(z,'heater',z.temperature<s.tempMin,'auto');setAct(z,'growLight',z.light<s.lightMin,'auto');setAct(z,'humidifier',z.humidity<s.humidityMin,'auto');setAct(z,'vent',z.co2>s.co2Max,'auto');
 if(z.soil<s.soilMin)alertAdd(z,'soil','warning','Почва сухая: требуется полив');else clearAlert(z,'soil');
 if(z.temperature>s.tempMax)alertAdd(z,'temperature',z.temperature>s.tempMax+4?'critical':'warning','Превышена температура воздуха');else if(z.temperature<s.tempMin)alertAdd(z,'temperature','warning','Температура ниже нормы');else clearAlert(z,'temperature');
 if(z.co2>s.co2Max)alertAdd(z,'co2','critical','Повышена концентрация CO₂');else clearAlert(z,'co2');
}
const risk=z=>Math.min(100,(z.temperature>data.settings.tempMax?25:0)+(z.temperature<data.settings.tempMin?20:0)+(z.soil<data.settings.soilMin?25:0)+(z.waterLevel<=data.settings.waterCritical?30:0)+(z.co2>data.settings.co2Max?15:0));
const advice=z=>{let a=[];if(z.soil<data.settings.soilMin)a.push('Почва сухая - проверьте полив и влажность субстрата.');if(z.waterLevel<=data.settings.waterCritical)a.push('Резервуар почти пуст - долейте воду до включения насоса.');if(z.temperature>data.settings.tempMax)a.push('Жарко - проверьте вентилятор и проветривание.');if(z.temperature<data.settings.tempMin)a.push('Холодно - проверьте отопление.');if(z.light<data.settings.lightMin)a.push('Мало света - включите досветку.');if(z.co2>data.settings.co2Max)a.push('Повышенный CO₂ - откройте форточку и проверьте вентиляцию.');return a.length?a:['Показания в учебных диапазонах, критических действий нет.']};
const pill=(n,label)=>`<span class="pill ${n>=60?'bad':n>=25?'warn':''}">${esc(label)}</span>`;
function snapshot(){data.history.push({at:Date.now(),...Object.fromEntries(Object.keys(types).map(k=>[k,+(data.zones.reduce((s,z)=>s+z[k],0)/data.zones.length).toFixed(1)]))});data.history=data.history.slice(-30)}
function simulate(){for(const z of data.zones){for(const [k,step,low,high] of [['temperature',.75,14,37],['humidity',2,25,95],['soil',2,3,95],['light',1100,1000,35000],['co2',65,350,2200],['waterLevel',1.3,0,100]])z[k]=+Math.max(low,Math.min(high,z[k]+(Math.random()-.5)*step*2)).toFixed(1);automation(z)}snapshot();save();draw()}
function chart(canvas,labels,values,label,kind='line'){if(!canvas)return;if(typeof Chart!=='undefined'){charts.push(new Chart(canvas,{type:kind,data:{labels,datasets:[{label,data:values,borderColor:'#3e9172',backgroundColor:'rgba(70,145,105,.22)',tension:.34,fill:kind==='line',borderWidth:2}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{ticks:{maxTicksLimit:6}},y:{beginAtZero:false}}}}))}else{ // Offline fallback: canvas visualization, not Chart.js.
 const c=canvas,ctx=c.getContext('2d'),w=c.width=600,h=c.height=235;ctx.clearRect(0,0,w,h);ctx.fillStyle='#fbfcf8';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#d5e0d7';for(let i=1;i<=4;i++){ctx.beginPath();ctx.moveTo(30,i*45);ctx.lineTo(580,i*45);ctx.stroke()}const min=Math.min(...values,0),max=Math.max(...values,1),ys=v=>205-(v-min)/(max-min||1)*165;ctx.strokeStyle='#3e9172';ctx.fillStyle='#6aa98c';ctx.lineWidth=3;ctx.beginPath();values.forEach((v,i)=>{const x=30+(i/(Math.max(values.length-1,1)))*550;if(kind==='bar'){ctx.fillRect(x-8,ys(v),16,205-ys(v))}else if(i===0)ctx.moveTo(x,ys(v));else ctx.lineTo(x,ys(v))});ctx.stroke();}}
const destroyCharts=()=>{for(const x of charts)try{x.destroy()}catch{}charts=[]};
function head(title,sub){return `<div class="topbar"><div><div class="eyebrow">IoT / учебная система · данные симулируются</div><h1>${title}</h1><div class="muted">${sub}</div></div><div class="top-actions"><span class="pill">● Локальная симуляция</span><button class="btn secondary sm" id="tick">Обновить датчики</button></div></div>`}
function box(title,inner,more=''){return `<div class="card"><div class="row" style="margin-bottom:15px"><h2 style="margin:0">${title}</h2>${more}</div>${inner}</div>`}
const kpi=(name,val,detail)=>`<div class="card kpi"><div class="label">${name}</div><span class="value">${val}</span><span class="desc">${detail}</span></div>`;
function rows(z){return `<div class="metric-list">${Object.entries(types).map(([k,t])=>`<div class="metric"><small>${t[0]}</small><b>${format(z[k],k)}</b></div>`).join('')}</div>`}
const selectZone=(id='zoneSelect')=>`<label class="field">Зона<select id="${id}">${data.zones.map(z=>`<option value="${z.id}" ${z.id===selected?'selected':''}>${esc(z.name)}</option>`).join('')}</select></label>`;
function view(){destroyCharts();let z=getZone(),main='';let open=data.alerts.filter(a=>a.status==='open').length;
if(page==='index'){main=head('Обзор теплицы','Мониторинг выращивания и автоматических сценариев')+`<div class="hero-strip"><div><strong>Состояние системы: ${open?'нужно внимание':'все зоны подключены'}</strong><p>Данные демонстрационные. Управление работает по локальным правилам и порогам.</p></div><button class="btn" id="simulate">Симулировать следующий шаг</button></div><div class="grid kpis">${kpi('Зон выращивания',data.zones.length,'Теплица 01')}${kpi('Температура (средняя)',(data.zones.reduce((s,z)=>s+z.temperature,0)/data.zones.length).toFixed(1)+' °C','По трём зонам')}${kpi('Активные предупреждения',open,'Warning / Critical')}${kpi('Насосы включены',data.zones.filter(z=>z.actuators.pump).length,'Из 3 зон')}</div><div class="row"><h2>Состояние зон</h2><a class="btn secondary sm" href="zones.html">Все зоны →</a></div><div class="grid three">${data.zones.map(z=>`<div class="card"><div class="zone-head"><div class="zone-name">${esc(z.name)}</div>${pill(risk(z),'Риск '+risk(z))}</div>${rows(z)}<div class="mini-bar"><span style="width:${100-risk(z)}%"></span></div><p class="help" style="margin:10px 0 0">Режим: ${z.mode.toUpperCase()} · ${Object.values(z.actuators).filter(Boolean).length} устройств активно</p></div>`).join('')}</div><div class="section-gap grid two">${box('Последние события',eventsList(4))}${box('Рекомендации',data.zones.map(z=>`<div class="summary"><b>${esc(z.name)}</b><p class="muted">${esc(advice(z)[0])}</p></div>`).join(''))}</div>`}
if(page==='zones'){main=head('Зоны выращивания','Три учебные зоны с отдельными показаниями и режимами')+`<div class="filterbar"><input type="search" id="zoneSearch" placeholder="Найти культуру или зону"><select id="zoneFilter"><option value="all">Все режимы</option><option value="auto">AUTO</option><option value="manual">MANUAL</option></select></div><div class="grid three" id="zoneCards">${data.zones.map(z=>`<article class="card" data-zone-name="${esc(z.name.toLowerCase())}" data-zone-mode="${z.mode}"><div class="zone-head"><b class="zone-name">${esc(z.name)}</b>${pill(risk(z),'Риск '+risk(z))}</div>${rows(z)}<p class="muted" style="margin-top:13px">${z.mode.toUpperCase()} • ${advice(z)[0]}</p><a href="control.html" class="btn secondary sm">Управление →</a></article>`).join('')}</div>`}
if(page==='sensors'){main=head('Датчики','Демонстрационная телеметрия и ввод тестовых показаний')+`<div class="note">Измените значения датчиков вручную, чтобы проверить сценарии автоматики (сухая почва, перегрев, пустой бак). После сохранения правила запускаются автоматически.</div>${box('Установить тестовые значения',`<form id="sensorForm"><div class="controls">${selectZone('sensorZone')}${Object.entries(types).map(([k,t])=>`<label class="field">${t[0]} (${t[1]})<input id="field_${k}" required type="number" step="0.1" min="0" max="${k==='co2'?5000:k==='light'?60000:100}" value="${getZone()[k]}"></label>`).join('')}</div><button class="btn" type="submit">Применить показания</button><span class="help" id="sensorMsg"></span></form>`)}<div class="section-gap">${box('Состояние датчиков',`<div class="tablewrap"><table><thead><tr><th>Сенсор ID</th><th>Зона</th><th>Тип</th><th>Значение</th><th>Связь</th></tr></thead><tbody>${data.zones.flatMap(z=>Object.entries(types).map(([k,t])=>`<tr data-sensor="${k}"><td class="code">${z.id}-${k.toUpperCase()}</td><td>${esc(z.name)}</td><td>${t[0]}</td><td><b>${format(z[k],k)}</b></td><td><span class="pill">online (demo)</span></td></tr>`)).join('')}</tbody></table></div>`)}</div>`}
if(page==='control'){main=head('Управление устройствами','Переключение MANUAL / AUTO, безопасность насоса')+`<div class="controls">${selectZone()}<div class="field"><span>Текущий режим</span><div class="switcher"><button class="btn ${z.mode==='auto'?'':'secondary'}" data-mode="auto">AUTO</button><button class="btn ${z.mode==='manual'?'':'secondary'}" data-mode="manual">MANUAL</button></div></div></div><div class="note ${z.waterLevel<=data.settings.waterCritical?'critical':''}">Уровень воды: <b>${z.waterLevel}%</b> · Насос невозможно включить при уровне ≤ ${data.settings.waterCritical}%, даже вручную. В AUTO переключатели заблокированы.</div><div class="grid two">${box('Исполнительные устройства',`<div class="actions">${Object.entries(acts).map(([k,t])=>`<div class="action"><div class="row"><strong>${t}</strong>${pill(0,z.actuators[k]?'ON':'OFF')}</div><button class="btn ${z.actuators[k]?'danger':'secondary'} sm" data-act="${k}" ${z.mode==='auto'?'disabled title="Автоматический режим"':''}>${z.actuators[k]?'Выключить':'Включить'}</button></div>`).join('')}</div>`)}${box('Показания и правила',rows(z)+`<p class="help" style="margin-top:13px">AUTO: soil < ${data.settings.soilMin}% → насос; T > ${data.settings.tempMax}°C → вентилятор; T < ${data.settings.tempMin}°C → обогрев; light < ${data.settings.lightMin} lux → досветка.</p>`)}</div><div class="section-gap">${box('Рекомендации оператора',advice(z).map(x=>`<p>• ${esc(x)}</p>`).join(''))}</div>`}
if(page==='alerts'){main=head('Предупреждения','Активные Warning и Critical, история с возможностью подтверждения')+`<div class="filterbar"><select id="alertFilter"><option value="all">Все статусы</option><option value="open">Открытые</option><option value="resolved">Закрытые</option></select><input type="search" id="alertSearch" placeholder="Поиск по предупреждениям"></div>${box('Журнал предупреждений',`<div class="tablewrap"><table><thead><tr><th>Время</th><th>Зона</th><th>Уровень</th><th>Причина</th><th>Статус</th><th>Действие</th></tr></thead><tbody id="alertRows">${alertRows()}</tbody></table></div>`)}`}
if(page==='analytics'){const h=data.history.length?data.history:[...Array.from({length:12},(_,i)=>({at:i,...Object.fromEntries(Object.keys(types).map(k=>[k,data.zones[0][k]]))}))];main=head('Аналитика','Четыре графика, анализ риска и автоматические рекомендации')+`<div class="grid kpis">${kpi('Средний риск',(data.zones.reduce((s,z)=>s+risk(z),0)/3).toFixed(0)+'/100','Rule-based Risk Score')}${kpi('Критических',data.alerts.filter(a=>a.status==='open'&&a.severity==='critical').length,'Требуют внимания')}${kpi('Исторических точек',h.length,'Локальная симуляция')}${kpi('Обнаружено отклонений',data.zones.filter(z=>risk(z)>0).length,'Из 3 зон')}</div><div class="grid two">${Object.entries({temperature:'Температура, °C',humidity:'Влажность воздуха, %',soil:'Влажность почвы, %',waterLevel:'Резервуар, %'}).map(k=>box(k[1],`<div class="chartbox"><canvas id="chart-${k[0]}"></canvas></div>`)).join('')}</div><div class="section-gap grid three">${data.zones.map(z=>box(esc(z.name),`${pill(risk(z),'Риск '+risk(z)+' / 100')}<div class="mini-bar"><span style="width:${risk(z)}%"></span></div>${advice(z).map(a=>`<div class="summary">${esc(a)}</div>`).join('')}`)).join('')}</div><p class="help">Алгоритм: суммы штрафных баллов за выход за учебные пороги и рекомендации по правилам. Это не нейросетевая модель.</p>`;setTimeout(()=>{for(const k of ['temperature','humidity','soil','waterLevel'])chart($('#chart-'+k),h.map((_,i)=>String(i+1)),h.map(q=>q[k]),types[k][0]);},60)}
if(page==='events'){main=head('Журнал событий','Все переключения устройств, предупреждения и действия оператора')+`<div class="filterbar"><select id="eventFilter" aria-label="Источник события"><option value="all">Все источники</option><option value="auto">Автоматика</option><option value="manual">Вручную</option><option value="alert">Предупреждения</option></select><input type="search" id="eventSearch" aria-label="Зона или действие" placeholder="Зона или действие"></div><p class="help" id="eventCount" role="status"></p>${box('История работы',`<div class="tablewrap"><table><thead><tr><th>Время</th><th>Зона</th><th>Источник</th><th>Действие</th></tr></thead><tbody id="eventsRows"></tbody></table></div>`)}`}
if(page==='settings'){let s=data.settings;main=head('Настройки','Учебные пороги и оформление. Симуляция обновляется вручную кнопкой «Обновить датчики».')+`${box('Пороговые значения',`<form id="settingsForm"><p id="thresholdError" role="alert" hidden></p><div class="settings-grid">${[['tempMin','Температура min, °C'],['tempMax','Температура max, °C'],['humidityMin','Влажность воздуха min, %'],['soilMin','Влажность почвы min, %'],['soilMax','Влажность почвы max, %'],['lightMin','Свет min, lux'],['waterCritical','Вода critical, %'],['co2Max','CO₂ max, ppm']].map(([k,t])=>`<label class="field">${t}<input name="${k}" type="number" step="1" min="0" value="${s[k]}" required></label>`).join('')}</div><div class="controls section-gap"><button class="btn" type="submit">Сохранить пороги</button><button class="btn secondary" type="button" id="theme">Сменить тему</button><button class="btn danger" type="button" id="reset">Сбросить демоданные</button></div><p class="help">Настройки и события сохраняются в localStorage текущего браузера. После изменения порогов автоматика пересчитывается.</p></form>`)}`}
$('#main').innerHTML=main+`<div class="footer">ТЕПЛИЦА / КОНТРОЛЬ / учебный прототип · работа с моделируемыми датчиками · без подключения IoT-оборудования</div>`;
 $('#tick')?.addEventListener('click',simulate);$('#simulate')?.addEventListener('click',simulate);
 if(page==='zones'){const filt=()=>{$$('#zoneCards article').forEach(n=>n.hidden=!(n.dataset.zoneName.includes($('#zoneSearch').value.toLowerCase())&&($('#zoneFilter').value==='all'||n.dataset.zoneMode===$('#zoneFilter').value)))};$('#zoneSearch').addEventListener('input',filt);$('#zoneFilter').addEventListener('change',filt)}
 if(page==='sensors'){$('#sensorZone').addEventListener('change',e=>{selected=e.target.value;view()});$('#sensorForm').addEventListener('submit',e=>{e.preventDefault();const z=getZone();for(const k of Object.keys(types))z[k]=Number($('#field_'+k).value);automation(z);snapshot();save();view()})}
 if(page==='control'){$('#zoneSelect').addEventListener('change',e=>{selected=e.target.value;view()});$$('[data-mode]').forEach(b=>b.addEventListener('click',()=>{z.mode=b.dataset.mode;log(z,'Режим: '+z.mode.toUpperCase(),'manual');automation(z);save();view()}));$$('[data-act]').forEach(b=>b.addEventListener('click',()=>{if(z.mode==='auto')return;setAct(z,b.dataset.act,!z.actuators[b.dataset.act],'manual');save();view()}))}
 if(page==='alerts'){const update=()=>{$('#alertRows').innerHTML=alertRows($('#alertFilter').value,$('#alertSearch').value.toLowerCase());$$('[data-resolve]').forEach(b=>b.addEventListener('click',()=>{let a=data.alerts.find(a=>a.id===Number(b.dataset.resolve));if(a)a.status='resolved';save();update()}))};$('#alertFilter').addEventListener('change',update);$('#alertSearch').addEventListener('input',update);update()}
 if(page==='events'){const up = () => {
   const rows = GreenhouseModel.selectEvents(data.events, $('#eventFilter').value, $('#eventSearch').value);
   $('#eventCount').textContent = 'Показано: ' + rows.length + ' из ' + data.events.length;
   $('#eventsRows').innerHTML = eventRows(rows);
 };
 up();
 $('#eventFilter').addEventListener('change',up);$('#eventSearch').addEventListener('input',up)}
 if(page==='settings'){$('#settingsForm').addEventListener('submit',e=>{e.preventDefault();
   const draft = {...data.settings};
   for (const [key, value] of new FormData(e.target)) draft[key] = Number(value);
   const error = GreenhouseModel.thresholdError(draft);
   if (error) {
     const message = $('#thresholdError');
     message.hidden = false;
     message.textContent = error;
     return;
   }
   data.settings = draft;
   for (const zone of data.zones) automation(zone);
   save();
   view();
  });$('#theme').addEventListener('click',()=>{data.settings.theme=data.settings.theme==='dark'?'light':'dark';document.body.classList.toggle('dark',data.settings.theme==='dark');save()});$('#reset').addEventListener('click',()=>{if(confirm('Сбросить демонстрационные данные?')){data=initial();selected='ZONE-01';snapshot();save();view()}})}
}
const eventsList=n=>data.events.slice(0,n).map(e=>`<div class="summary"><strong>${esc(e.action)}</strong><div class="help">${esc(e.zoneId)} · ${esc(e.time)}</div></div>`).join('')||'<p class="muted">Событий пока нет. Запустите симуляцию.</p>';
const alertRows=(filter='all',q='')=>data.alerts.filter(a=>(filter==='all'||a.status===filter)&&`${a.zoneId} ${a.message}`.toLowerCase().includes(q)).map(a=>`<tr><td>${esc(a.time)}</td><td>${esc(a.zoneId)}</td><td>${pill(a.severity==='critical'?60:25,a.severity.toUpperCase())}</td><td>${esc(a.message)}</td><td>${esc(a.status)}</td><td>${a.status==='open'?`<button class="btn sm secondary" data-resolve="${a.id}">Подтвердить</button>`:'-'}</td></tr>`).join('')||'<tr><td colspan="6">Предупреждений по фильтру нет</td></tr>';
const eventRows=(rows=data.events)=>rows.map(e=>`<tr><td>${esc(e.time)}</td><td>${esc(e.zoneId)}</td><td>${esc(e.source)}</td><td>${esc(e.action)}</td></tr>`).join('')||'<tr><td colspan="4">Событий по фильтру нет</td></tr>';
function draw(){document.body.classList.toggle('dark',data.settings.theme==='dark');if(!$('#root').innerHTML){$('#root').innerHTML=`<div class="layout"><aside class="sidebar"><div class="brand">ТЕПЛИЦА / КОНТРОЛЬ<small>МИКРОКЛИМАТ · УЧЕБНЫЙ СТЕНД</small></div><nav class="nav">${menus.map(([id,t,i])=>`<a href="${id}.html" class="${page===id?'active':''}"><span class="ico">${i}</span>${t}</a>`).join('')}</nav><div class="sidefoot">Стенд ПК МУКР<br>Учебные измерения, 2026</div></aside><main id="main" class="content"></main></div>`}view()}
if(!data.history.length) snapshot();
draw();
window.GreenhouseLab={getState:()=>JSON.parse(JSON.stringify(data)),setSensor:(id,k,val)=>{const z=data.zones.find(z=>z.id===id);if(!z||!types[k])throw Error('unknown zone or sensor');z[k]=val;automation(z);snapshot();save();draw()},setMode:(id,mode)=>{const z=data.zones.find(z=>z.id===id);z.mode=mode;automation(z);save();draw()},reset:()=>{data=initial();snapshot();save();draw()}};
})();
