import React, { useState } from 'react';
import { Fields } from './PreviewCommerce';
import { usePreview } from './PreviewProvider';

const tools = {
  Categories: { collection:'categories', fields:[['name','Category name'],['parent','Parent category','text',false]] },
  Banners: { collection:'banners', fields:[['name','Banner title'],['description','Banner message','textarea']] },
  Promotions: { collection:'promotions', fields:[['name','Coupon code'],['discount','Discount percentage','number']] },
  Commissions: { collection:'commissions', fields:[['name','Vendor or category'],['rate','Commission percentage','number']] },
};

export default function AdminTools({ tab }) {
  const preview=usePreview();
  const [editing,setEditing]=useState(null);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const { collection, fields }=tools[tab];
  const records=preview[collection];
  function save(event) {
    event.preventDefault();
    const values=Object.fromEntries(new FormData(event.currentTarget));
    values.name=values.name.trim();
    if(!values.name){setError('Enter a name.');return;}
    if(records.some(item=>item.id!==editing.id&&item.name.toLowerCase()===values.name.toLowerCase())){
      setError('A record with this name already exists.');return;
    }
    if((values.discount!==undefined&&(Number(values.discount)<1||Number(values.discount)>100))||(values.rate!==undefined&&(Number(values.rate)<0||Number(values.rate)>100))){
      setError('Enter a valid percentage.');return;
    }
    if(values.parent?.trim().toLowerCase()===values.name.toLowerCase()){setError('A category cannot be its own parent.');return;}
    preview.save(collection,{...editing,...values});
    setEditing(null);setError('');setNotice('Preview changes saved.');
  }
  return <section>
    <div className="workspace-card-head"><h3>{tab}</h3>{!editing&&<button className="button button-dark" onClick={()=>{setNotice('');setEditing({});}}>Add record</button>}</div>
    {notice&&<p className="workspace-message" role="status">{notice}</p>}
    {editing?<form className="preview-form" onSubmit={save}><div className="workspace-form-grid"><Fields fields={fields} values={editing}/></div>
      {error&&<p className="data-error" role="alert">{error}</p>}
      <div className="workspace-actions"><button type="button" className="button button-outline" onClick={()=>{setEditing(null);setError('');}}>Cancel</button><button className="button button-dark">Save record</button></div>
    </form>:records.length?records.map(item=><article className="simple-record" key={item.id}><b>{item.name}</b><small>{item.description||item.parent||(item.discount!==undefined?item.discount+'% discount':item.rate!==undefined?item.rate+'% commission':'')}</small><button className="table-action" onClick={()=>setEditing(item)}>Edit</button><button className="table-action danger" onClick={()=>{if(window.confirm('Delete this preview record?'))preview.remove(collection,item.id);}}>Delete</button></article>):<p className="workspace-empty">No records yet.</p>}
  </section>;
}
