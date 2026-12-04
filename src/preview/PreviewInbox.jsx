import React, { useState } from 'react';
import { usePreview } from './PreviewProvider';

export function PreviewSupport() {
  const preview=usePreview();
  const [sent,setSent]=useState(false);
  return sent?<p className="workspace-message" role="status">Preview support request submitted.</p>
    :<form className="preview-form" onSubmit={event=>{
      event.preventDefault();
      const fields=new FormData(event.currentTarget);
      preview.save('tickets',{subject:fields.get('subject'),message:fields.get('message'),customer:preview.user?.full_name||'Guest',status:'open'});
      setSent(true);
    }}><label>Subject<input name="subject" maxLength={100} required/></label><label>Message<textarea name="message" maxLength={1500} required/></label><button className="button button-dark">Submit support request</button></form>;
}

export function PreviewReviews({ product }) {
  const preview=usePreview();
  const [sent,setSent]=useState(false);
  const reviews=(preview?.reviews||[]).filter(item=>item.productId===product.id);
  const own=reviews.find(item=>item.userId===preview.user?.id);
  if(!preview)return null;
  return <section className="preview-form">
    {!!reviews.some(item=>item.status==='approved')&&<details><summary>Customer reviews</summary>{reviews.filter(item=>item.status==='approved').map(item=><article key={item.id}><b>{item.rating}/5</b><p>{item.message}</p></article>)}</details>}
    {preview.user?.role==='customer'&&(sent||own
      ? <p role="status">Your review is {own?.status||'pending'}.</p>
      : <details><summary>Write a review</summary><form className="preview-form" onSubmit={event=>{
        event.preventDefault();
        const fields=new FormData(event.currentTarget);
        preview.save('reviews',{productId:product.id,productName:product.name,userId:preview.user.id,rating:fields.get('rating'),message:fields.get('message'),status:'pending'});
        setSent(true);
      }}><label>Rating<select name="rating" defaultValue="5">{[5,4,3,2,1].map(value=><option key={value}>{value}</option>)}</select></label><label>Review<textarea name="message" maxLength={1000} required/></label><button className="button button-dark">Submit review</button></form></details>)}
  </section>;
}

export function AdminInbox({ tab }) {
  const preview=usePreview();
  if(tab==='Notifications'){
    const counts=[
      ['Vendor applications',preview.applications.filter(item=>item.status==='pending').length],
      ['Product approvals',preview.products.filter(item=>item.status==='pending').length],
      ['Order requests',preview.orders.filter(item=>item.request?.endsWith('requested')).length],
      ['Reviews awaiting moderation',preview.reviews.filter(item=>item.status==='pending').length],
      ['Open support requests',preview.tickets.filter(item=>item.status==='open').length],
    ];
    return <section><h3>Notifications</h3>{counts.some(([,count])=>count>0)?counts.filter(([,count])=>count>0).map(([label,count])=><article className="simple-record" key={label}><b>{label}</b><span>{count}</span></article>):<p className="workspace-empty">No notifications.</p>}</section>;
  }
  const reviews=tab==='Reviews';
  const records=reviews?preview.reviews:preview.tickets;
  return <section><h3>{tab}</h3>{records.length?records.map(item=><article className="simple-record" key={item.id}><b>{item.productName||item.subject}</b><span>{item.status}</span><p>{item.message}</p>{reviews&&<small>{item.rating}/5</small>}
    {reviews&&item.status==='pending'&&<div className="workspace-actions">{['approved','rejected'].map(status=><button key={status} className="button button-outline" onClick={()=>preview.save('reviews',{id:item.id,status})}>{status==='approved'?'Approve review':'Reject review'}</button>)}</div>}
    {!reviews&&<button className="table-action" onClick={()=>preview.save('tickets',{id:item.id,status:item.status==='open'?'resolved':'open'})}>{item.status==='open'?'Resolve request':'Reopen request'}</button>}
  </article>):<p className="workspace-empty">No {reviews?'reviews':'support requests'} yet.</p>}</section>;
}
