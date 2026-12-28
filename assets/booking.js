const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwYScu1BQtQ5oAfINYfxuS9s9pfn8A_gT87u0jmAOtc0k2bejHwv3DikAiMLlpPFjpR/exec';
(() => {
  const $ = id => document.getElementById(id);
  const form=$('booking-form'), date=$('booking-date'), slots=$('slots'), options=$('slot-options'), result=$('booking-result'), status=$('slot-status'), check=$('check-slots'), submit=$('book-submit');
  if(!form)return;
  const zone='Asia/Kolkata';
  const dateKey=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('-')};
  const minutesNow=()=>{const p=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hourCycle:'h23',hour:'2-digit',minute:'2-digit'}).formatToParts(new Date());return Number(p.find(x=>x.type==='hour').value)*60+Number(p.find(x=>x.type==='minute').value)};
  const asTime=t=>{const [h,m]=t.split(':');return (Number(h)%12||12)+':'+m+' '+(Number(h)>=12?'PM':'AM')};
  const times=()=>[...Array.from({length:16},(_,i)=>600+i*15),...Array.from({length:16},(_,i)=>960+i*15)];
  let checkedDate='',selected='',generation=0,busy=false,confirmed=false;
  date.min=dateKey();
  function update(){submit.disabled=busy||confirmed||!selected||checkedDate!==date.value;check.disabled=busy||confirmed;}
  function resetSlots(){generation++;checkedDate='';selected='';slots.hidden=true;options.replaceChildren();update()}
  function showResult(text,error=false){result.textContent=text;result.dataset.error=String(error);}
  function validDate(value){return /^\d{4}-\d{2}-\d{2}$/.test(value)&&value>=dateKey()&&new Date(value+'T12:00:00+05:30').getUTCDay()!==0}
  async function readAvailable(){
    if(busy||confirmed)return;
    resetSlots();showResult('');
    const value=date.value;
    if(!validDate(value)){status.textContent='Choose a future date from Monday to Saturday.';return}
    const current=generation;
    status.textContent='Checking Google Calendar availability…';
    check.disabled=true;
    try{
      const r=await fetch(APPS_SCRIPT_URL+'?'+new URLSearchParams({action:'getSlots',date:value}),{cache:'no-store',signal:AbortSignal.timeout(15000)});
      if(!r.ok)throw new Error('availability');
      const data=await r.json();
      if(current!==generation)return;
      if(!Array.isArray(data.booked)||!data.booked.every(t=>typeof t==='string'))throw new Error('invalid availability');
      const booked=new Set(data.booked);
      checkedDate=value;
      const available=times().filter(n=>value!==dateKey()||n>minutesNow()).map(n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')).filter(t=>!booked.has(t));
      for(const t of available){const label=document.createElement('label');label.className='slot-label';const input=document.createElement('input');input.type='radio';input.name='slot';input.value=t;input.addEventListener('change',()=>{selected=t;update()});label.append(input,document.createTextNode(asTime(t)));options.append(label)}
      slots.hidden=!available.length;
      status.textContent=available.length?'Choose an available time.':'No available times on this date. Please choose another date or call the clinic.';
    }catch(e){if(current===generation){status.textContent='Calendar availability could not be verified. Please try again or call the clinic.';checkedDate='';selected=''}}
    finally{if(current===generation){check.disabled=false;update()}}
  }
  date.addEventListener('change',()=>{resetSlots();status.textContent='Check availability for the selected date.';showResult('')});
  check.addEventListener('click',readAvailable);
  form.addEventListener('submit',async(e)=>{
    e.preventDefault();if(busy||confirmed||!selected||checkedDate!==date.value||!validDate(date.value))return;
    if(!form.reportValidity())return;
    const phone=$('patient-phone').value.trim(), normalized=phone.replace(/[\s()-]/g,'');
    if(!/^\+?[0-9]{8,15}$/.test(normalized)){$('patient-phone').focus();showResult('Please enter a valid mobile number, including the country code.',true);return}
    const name=$('patient-name').value.trim();if(!name){$('patient-name').focus();return}
    const dateValue=date.value, time=selected;busy=true;date.disabled=true;update();showResult('Confirming your appointment…');submit.textContent='Confirming…';
    try{
      // The existing clinic Apps Script accepts GET query parameters. Do not send free-text medical notes.
      const params=new URLSearchParams({action:'book',name,phone,email:$('patient-email').value.trim(),service:$('patient-service').value,date:dateValue,slot:time,notes:''});
      const r=await fetch(APPS_SCRIPT_URL+'?'+params,{cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(25000)});
      if(!r.ok)throw new Error('booking');
      const data=await r.json();
      if(data.status==='success'){
        confirmed=true;showResult('Your appointment is confirmed for '+dateValue+' at '+asTime(time)+' (IST).');form.querySelectorAll('input,select,button').forEach(el=>el.disabled=true);submit.textContent='Appointment confirmed';
      }else if(data.status==='slot_taken'){
        resetSlots();showResult('This time was just booked. Check availability again and choose another time.',true);status.textContent='Please check available times again.';
      }else{
        resetSlots();showResult('The booking was not confirmed. Please contact the clinic to check before trying again.',true);
      }
    }catch(e){resetSlots();showResult('We could not confirm the result. Please call the clinic before retrying to avoid a duplicate appointment.',true)}
    finally{busy=false;if(!confirmed){date.disabled=false;submit.textContent='Confirm appointment'}update()}
  });
  update();
})();
