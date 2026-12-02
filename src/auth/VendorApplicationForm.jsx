import React, { useState } from 'react';
import { ArrowRight, Upload } from 'lucide-react';
import { useAuth } from './AuthProvider';
import { supabase } from '../lib/supabase';

const initial = { phone:'',business_name:'',store_name:'',description:'',business_category:'Clothing',address:'',city:'',state:'',postal_code:'',country:'India',gst_number:'',pan_number:'',bank_name:'',account_holder:'',account_number:'',ifsc:'' };

export default function VendorApplicationForm({ onComplete }) {
  const { user, profile } = useAuth();
  const [form,setForm]=useState({...initial,full_name:profile?.full_name||'',email:user?.email||''});
  const [files,setFiles]=useState({businessDocument:null,logo:null,banner:null});
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const change=(event)=>setForm(v=>({...v,[event.target.name]:event.target.value}));

  const submit=async(event)=>{
    event.preventDefault();
    if(!supabase||!user)return;
    setBusy(true);setMessage('');
    const applicationId=crypto.randomUUID();
    const {error:applicationError}=await supabase.from('vendor_applications').insert({
      id:applicationId,user_id:user.id,status:'pending',full_name:form.full_name,email:user.email,phone:form.phone,
      business_name:form.business_name,store_name:form.store_name,description:form.description,business_category:form.business_category,
      address:form.address,city:form.city,state:form.state,postal_code:form.postal_code,country:form.country,
      gst_number:form.gst_number||null,pan_number:form.pan_number||null,
      bank_details:{bank_name:form.bank_name,account_holder:form.account_holder,account_number:form.account_number,ifsc:form.ifsc},
    });
    if(applicationError){setMessage(applicationError.message);setBusy(false);return;}

    const mediaPaths={};
    for(const [field,file] of Object.entries(files)){
      if(!file)continue;
      const kind=field==='businessDocument'?'vendor-documents':'vendor-application-media';
      const path=`${user.id}/${applicationId}/${field}-${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;
      const {error:uploadError}=await supabase.storage.from(kind).upload(path,file,{upsert:false});
      if(uploadError){setMessage(`Application saved, but ${field} could not be uploaded: ${uploadError.message}`);setBusy(false);return;}
      if(field==='logo')mediaPaths.logo_path=path;
      if(field==='banner')mediaPaths.banner_path=path;
      if(kind==='vendor-documents'){
        const {error:recordError}=await supabase.from('vendor_documents').insert({application_id:applicationId,owner_id:user.id,document_type:'business_verification',storage_path:path});
        if(recordError){setMessage(`Application saved, but the document record could not be saved: ${recordError.message}`);setBusy(false);return;}
      }
    }
    const {error:mediaRecordError}=await supabase.from('vendor_applications').update(mediaPaths).eq('id',applicationId);
    if(mediaRecordError){setMessage(`Application submitted, but store images were not linked: ${mediaRecordError.message}`);setBusy(false);return;}
    setMessage('Your vendor application was submitted and is pending admin review.');
    setBusy(false);
    onComplete?.();
  };

  if(!user)return <div className="vendor-application"><p className="modal-lede">Sign in or create a customer account before submitting your vendor application.</p><button className="button button-outline" onClick={()=>onComplete?.('account')}>Sign in or create account <ArrowRight size={15}/></button></div>;

  return <form className="vendor-application" onSubmit={submit}>
    <span className="eyebrow">VENDOR APPLICATION · PENDING ADMIN REVIEW</span>
    <p className="modal-lede">You’re applying as {user.email}. Approval is required before you can publish products.</p>
    <div className="vendor-form-grid">
      <label>Full name<input name="full_name" value={form.full_name} onChange={change} required/></label>
      <label>Mobile number<input name="phone" type="tel" value={form.phone} onChange={change} required/></label>
      <label>Business name<input name="business_name" value={form.business_name} onChange={change} required/></label>
      <label>Store name<input name="store_name" value={form.store_name} onChange={change} required/></label>
      <label>Business category<select name="business_category" value={form.business_category} onChange={change}><option>Clothing</option><option>Footwear</option><option>Beauty</option><option>Jewellery</option><option>Accessories</option><option>Ethnic Wear</option><option>Western Wear</option></select></label>
      <label>Country<input name="country" value={form.country} onChange={change} required/></label>
      <label className="wide">Store description<textarea name="description" value={form.description} onChange={change} rows="3" required/></label>
      <label className="wide">Business address<input name="address" value={form.address} onChange={change} required/></label>
      <label>City<input name="city" value={form.city} onChange={change} required/></label>
      <label>State<input name="state" value={form.state} onChange={change} required/></label>
      <label>PIN code<input name="postal_code" value={form.postal_code} onChange={change} required/></label>
      <label>GST number (if applicable)<input name="gst_number" value={form.gst_number} onChange={change}/></label>
      <label>PAN number (if applicable)<input name="pan_number" value={form.pan_number} onChange={change}/></label>
      <label>Bank name<input name="bank_name" value={form.bank_name} onChange={change} required/></label>
      <label>Account holder<input name="account_holder" value={form.account_holder} onChange={change} required/></label>
      <label>Account number<input name="account_number" value={form.account_number} onChange={change} required/></label>
      <label>IFSC / routing code<input name="ifsc" value={form.ifsc} onChange={change} required/></label>
      <label className="wide upload-label"><Upload size={14}/> Business verification document<input type="file" accept=".pdf,image/png,image/jpeg" required onChange={e=>setFiles(v=>({...v,businessDocument:e.target.files?.[0]||null}))}/></label>
      <label className="upload-label"><Upload size={14}/> Store logo<input type="file" accept="image/png,image/jpeg,image/webp" required onChange={e=>setFiles(v=>({...v,logo:e.target.files?.[0]||null}))}/></label>
      <label className="upload-label"><Upload size={14}/> Store banner<input type="file" accept="image/png,image/jpeg,image/webp" required onChange={e=>setFiles(v=>({...v,banner:e.target.files?.[0]||null}))}/></label>
    </div>
    {message&&<p className="auth-message" role="status">{message}</p>}
    <button className="button button-dark modal-primary" disabled={busy}>{busy?'Submitting…':'Submit application'} <ArrowRight size={15}/></button>
  </form>;
}
