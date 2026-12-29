(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const form=$("ora-booking-form"); if(!form)return;
  const api="https://medcopilot-iota.vercel.app/api/public-booking/orakare",zone="Asia/Kolkata";
  const date=$("booking-date"),check=$("check-slots"),slots=$("slots"),options=$("slot-options"),status=$("slot-status"),details=$("booking-details"),submit=$("book-submit"),result=$("booking-result"),fallback=$("booking-fallback");
  const name=$("patient-name"),phone=$("patient-phone"),consent=$("consent");
  const formatTime=v=>new Intl.DateTimeFormat("en-IN",{timeZone:zone,hour:"numeric",minute:"2-digit"}).format(new Date(v));
  const formatDate=v=>new Intl.DateTimeFormat("en-IN",{timeZone:zone,weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date(v));
  let meta=null,selected="",checkedDate="",generation=0,saving=false,done=false,requestKey="",attemptPayload="";
  const show=(message,isError=false)=>{result.textContent=message;result.dataset.error=String(isError)};
  function update(){submit.disabled=saving||done||!selected||checkedDate!==date.value||!consent.checked;date.disabled=!meta||saving||done;check.disabled=!meta||saving||done;}
  async function json(url,init={},ms=20000){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),ms);
    try{const response=await fetch(url,{...init,mode:"cors",credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:controller.signal});
      const data=await response.json();
      if(!response.ok){const e=new Error(data.error||"Unable to complete your request.");e.status=response.status;throw e}
      return data;
    }finally{clearTimeout(timer)}
  }
  function resetSlots(){
    generation++;selected="";checkedDate="";options.replaceChildren();slots.hidden=true;details.hidden=true;update();
  }
  async function readAvailable(){
    if(!meta||saving||done)return;
    resetSlots();show("");fallback.hidden=true;
    const value=date.value;
    if(!value||value<meta.today||value>meta.lastDate){status.textContent="Choose a date within the available booking period.";return}
    const current=generation;check.disabled=true;status.textContent="Checking available appointments…";
    try{
      const data=await json(api+"?date="+encodeURIComponent(value));
      if(current!==generation)return;
      if(!Array.isArray(data.slots)||!data.slots.every(x=>typeof x==="string"&&Number.isFinite(Date.parse(x))))throw new Error("Availability could not be verified.");
      checkedDate=value;
      for(const t of data.slots){
        const label=document.createElement("label"),input=document.createElement("input");
        label.className="slot-label";input.type="radio";input.name="appointment-time";input.value=t;
        input.addEventListener("change",()=>{selected=t;details.hidden=false;show("");update()});
        label.append(input,document.createTextNode(formatTime(t)));options.append(label);
      }
      slots.hidden=!data.slots.length;
      status.textContent=data.slots.length?"Choose an available "+meta.durationMinutes+"-minute slot.":"No available times on this date. Please choose another date or contact the clinic.";
    }catch(e){if(current===generation){status.textContent=e.message==="Failed to fetch"?"Unable to check availability right now. Please try again or call the clinic.":e.message;fallback.hidden=false}}
    finally{if(current===generation)update()}
  }
  date.addEventListener("change",readAvailable);check.addEventListener("click",readAvailable);consent.addEventListener("change",update);
  form.addEventListener("submit",async e=>{
    e.preventDefault();
    if(saving||done||!selected||checkedDate!==date.value||!consent.checked||!form.reportValidity())return;
    const normalized=phone.value.replace(/\D/g,"").replace(/^91(?=\d{10}$)/,"");
    if(!/^[6-9]\d{9}$/.test(normalized)){show("Enter a valid 10-digit Indian mobile number. For international numbers, please contact the clinic.",true);phone.focus();return}
    const patientName=name.value.trim();if(patientName.length<2){show("Please enter your full name.",true);name.focus();return}
    const payload=JSON.stringify([patientName,normalized,selected]);
    if(payload!==attemptPayload||!requestKey){requestKey=crypto.randomUUID();attemptPayload=payload}
    saving=true;update();name.disabled=phone.disabled=consent.disabled=true;options.querySelectorAll("input").forEach(el=>el.disabled=true);
    submit.textContent="Booking appointment…";show("");
    try{
      const data=await json(api,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:patientName,phone:normalized,scheduledFor:selected,requestKey,consent:true,website:$("website-hp").value})},30000);
      if(data.accepted!==true)throw new Error("Unexpected booking response.");
      done=true;
      const confirmed=data.confirmed===true;
      $("booking-success-title").textContent=confirmed?"Your appointment is confirmed!":"Thank you. Your request is received.";
      $("confirmation-status").textContent=confirmed?"Confirmed":"Awaiting clinic confirmation";
      $("confirmation-status").className=confirmed?"booking-confirmed":"booking-pending";
      $("confirmation-note").textContent=confirmed?"Your slot is reserved. Please arrive at the scheduled time. No payment is required now.":"The clinic will contact you to confirm your visit. No payment is required now.";
      if(confirmed){
        const stamp=v=>new Date(v).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z");
        const calendar=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Orakare//Appointment//EN","CALSCALE:GREGORIAN","BEGIN:VEVENT","UID:"+requestKey+"@orakaredentalclinic.com","DTSTAMP:"+stamp(Date.now()),"DTSTART:"+stamp(selected),"DTEND:"+stamp(Date.parse(selected)+meta.durationMinutes*60000),"SUMMARY:Dental appointment at Orakare","LOCATION:Orakare Dental Clinic - Raipur Road - Ladpur - Dehradun","DESCRIPTION:Contact +91 82182 75875 to reschedule or cancel.","STATUS:CONFIRMED","END:VEVENT","END:VCALENDAR",""].join("\r\n");
        const add=$("add-to-calendar");add.href=URL.createObjectURL(new Blob([calendar],{type:"text/calendar;charset=utf-8"}));add.hidden=false;
      }
      $("confirmed-date").textContent=formatDate(selected);$("confirmed-time").textContent=formatTime(selected)+" IST · "+meta.durationMinutes+" minutes";
      $("booking-stage").hidden=true;const success=$("booking-success");success.hidden=false;success.focus({preventScroll:true});success.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"start"});
    }catch(err){
      if(err.status===409){show(err.message+" Check availability again or call the clinic.",true)}
      else if(err.status&&err.status<500){show(err.message,true)}
      else{show("We could not verify the booking result. Retry using exactly the same details, or call the clinic before choosing a different time.",true)}
    }finally{saving=false;if(!done){name.disabled=phone.disabled=consent.disabled=false;options.querySelectorAll("input").forEach(el=>el.disabled=false);submit.textContent="Book appointment";update()}}
  });
  (async()=>{
    try{meta=await json(api);
      if(!/^\d{4}-\d{2}-\d{2}$/.test(meta.today)||!/^\d{4}-\d{2}-\d{2}$/.test(meta.lastDate)||!Number.isInteger(meta.durationMinutes))throw new Error("Invalid schedule.");
      date.min=meta.today;date.max=meta.lastDate;date.value=meta.today;update();await readAvailable();
    }catch{meta=null;status.textContent="Online booking is temporarily unavailable. Please call or WhatsApp the clinic.";fallback.hidden=false;update()}
  })();
})();