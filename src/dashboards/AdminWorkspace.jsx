import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function AdminWorkspace() {
  const [apps,setApps]=useState([]),[pendingProducts,setPendingProducts]=useState([]),[payouts,setPayouts]=useState([]),[stats,setStats]=useState(null),[docs,setDocs]=useState({}),[reasons,setReasons]=useState({}),[productReasons,setProductReasons]=useState({}),[loading,setLoading]=useState(true),[busy,setBusy]=useState(''),[error,setError]=useState(''),[message,setMessage]=useState('');
  const load=useCallback(async()=>{
    setLoading(true);setError('');
    const results=await Promise.all([
      supabase.from('vendor_applications').select('id,user_id,status,full_name,email,phone,business_name,store_name,description,business_category,address,city,state,postal_code,country,gst_number,pan_number,logo_path,banner_path,review_reason,created_at').order('created_at',{ascending:false}),
      supabase.from('profiles').select('id,role,is_active',{count:'exact',head:true}).eq('role','customer'),
      supabase.from('vendor_applications').select('id,status',{count:'exact'}),
      supabase.from('products').select('id,status',{count:'exact'}),
      supabase.from('orders').select('grand_total,payment_status',{count:'exact'}),
      supabase.from('products').select('id,name,sku,price,stock_quantity,vendor_id,categories(name),brands(name)').eq('status','pending').order('created_at',{ascending:true}),
      supabase.from('payouts').select('id,vendor_id,amount,status,payment_reference,created_at').order('created_at',{ascending:false}),
    ]);
    const failed=results.find(r=>r.error);
    if(failed)setError(failed.error.message);
    else {
      setApps(results[0].data||[]);setPendingProducts(results[5].data||[]);setPayouts(results[6].data||[]);
      const appsData=results[2].data||[],productsData=results[3].data||[],orderData=results[4].data||[];
      setStats({customers:results[1].count??0,vendors:appsData.length,approved:appsData.filter(a=>a.status==='approved').length,pending:appsData.filter(a=>a.status==='pending').length,rejected:appsData.filter(a=>a.status==='rejected').length,products:results[3].count??0,pendingProducts:productsData.filter(p=>p.status==='pending').length,orders:results[4].count??0,revenue:orderData.filter(o=>o.payment_status==='paid').reduce((sum,o)=>sum+Number(o.grand_total),0)});
      const documentPairs=await Promise.all((results[0].data||[]).map(async app=>{
        const {data:rows,error:docError}=await supabase.from('vendor_documents').select('id,document_type,storage_path').eq('application_id',app.id);
        if(docError)return [app.id,[]];
        const links=await Promise.all((rows||[]).map(async d=>{const {data}=await supabase.storage.from('vendor-documents').createSignedUrl(d.storage_path,300);return {...d,url:data?.signedUrl};}));
        const [logo,banner]=await Promise.all([app.logo_path?supabase.storage.from('vendor-application-media').createSignedUrl(app.logo_path,300):Promise.resolve({data:null}),app.banner_path?supabase.storage.from('vendor-application-media').createSignedUrl(app.banner_path,300):Promise.resolve({data:null})]);
        return [app.id,{documents:links,logoUrl:logo.data?.signedUrl,bannerUrl:banner.data?.signedUrl}];
      }));
      setDocs(Object.fromEntries(documentPairs));
    }
    setLoading(false);
  },[]);
  useEffect(()=>{load();},[load]);

  const review=async(app,decision)=>{
    const reason=(reasons[app.id]||'').trim();
    if(decision==='rejected'&&!reason){setError('Add a rejection reason before rejecting an application.');return;}
    setBusy(app.id);setError('');setMessage('');
    const {error:reviewError}=await supabase.rpc('review_vendor_application',{application_id:app.id,decision,reason:reason||null});
    if(reviewError)setError(reviewError.message);else setMessage(`${app.store_name}: ${decision==='needs_info'?'additional information requested':decision}.`);
    setBusy('');await load();
  };
  const reviewProduct=async(product,decision)=>{
    const reason=(productReasons[product.id]||'').trim();
    if(decision==='rejected'&&!reason){setError('Add a rejection reason before rejecting a product.');return;}
    setBusy(product.id);setError('');setMessage('');
    const {error:reviewError}=await supabase.rpc('review_marketplace_product',{product_id:product.id,decision,reason:reason||null});
    if(reviewError)setError(reviewError.message);else setMessage(`${product.name}: ${decision}.`);
    setBusy('');await load();
  };
  const reviewPayout=async(payout,decision)=>{
    setBusy(payout.id);setError('');const {error:reviewError}=await supabase.rpc('review_vendor_payout',{payout_id:payout.id,decision,review_note:null});
    if(reviewError)setError(reviewError.message);else setMessage(`Payout request ${decision}.`);setBusy('');await load();
  };
  const markPayoutPaid=async(payout)=>{
    const reference=window.prompt('Enter the authorized payment transaction reference');if(!reference?.trim())return;
    setBusy(payout.id);setError('');const {error:paymentError}=await supabase.rpc('record_vendor_payout_payment',{payout_id:payout.id,payment_reference:reference.trim()});
    if(paymentError)setError(paymentError.message);else setMessage('Payout recorded as paid with its transaction reference.');setBusy('');await load();
  };
  const setVendorActive=async(app,active)=>{
    const confirmText=active?`Reactivate ${app.store_name}?`:`Suspend ${app.store_name}?`;
    if(!window.confirm(confirmText))return;
    setBusy(app.id);setError('');const {error:statusError}=await supabase.rpc('set_vendor_account_status',{target_vendor:app.user_id,active});
    if(statusError)setError(statusError.message);else setMessage(`${app.store_name} ${active?'reactivated':'suspended'}.`);setBusy('');await load();
  };

  const pending=apps.filter(app=>app.status==='pending'||app.status==='needs_info');
  return <section className="workspace wrap">
    <div className="workspace-head"><div><span className="eyebrow">CHROMA BEAUTY CONTROL ROOM</span><h2>Marketplace administration</h2><p>Counts and applications are loaded from the connected database.</p></div><button className="button button-outline" onClick={load}><RefreshCw size={14}/> Refresh</button></div>
    {error&&<div className="data-error" role="alert">{error}</div>}{message&&<div className="workspace-message" role="status">{message}</div>}
    <div className="workspace-stats">{[['Customers',stats?.customers],['Vendor applications',stats?.vendors],['Approved vendors',stats?.approved],['Pending review',stats?.pending],['Rejected applications',stats?.rejected],['Products',stats?.products],['Products pending review',stats?.pendingProducts],['Orders',stats?.orders],['Paid order revenue',stats?`₹${stats.revenue.toLocaleString('en-IN')}`:undefined]].map(([label,value])=><article key={label}><span>{label}</span><b>{loading?'…':value??0}</b></article>)}</div>
    <section className="workspace-card"><div className="workspace-card-head"><h3>Vendor applications</h3><span>{pending.length} need attention</span></div>{loading?<p className="workspace-empty">Loading applications…</p>:apps.length===0?<p className="workspace-empty">No vendor applications have been submitted.</p>:<div className="admin-application-list">{apps.map(app=><article className="admin-application" key={app.id}><div className="admin-application-top"><div><span className="eyebrow">{app.business_category} · {app.status.toUpperCase()}</span><h4>{app.store_name}</h4><p>{app.business_name} · {app.full_name}</p></div><time>{new Date(app.created_at).toLocaleDateString()}</time></div><div className="admin-application-details"><span><b>Email</b>{app.email}</span><span><b>Phone</b>{app.phone}</span><span><b>Address</b>{[app.address,app.city,app.state,app.postal_code,app.country].filter(Boolean).join(', ')}</span><span><b>GST / PAN</b>{app.gst_number||'—'} / {app.pan_number||'—'}</span><span className="wide"><b>Description</b>{app.description||'—'}</span></div><div className="admin-doc-links">{(docs[app.id]?.documents||[]).map(doc=>doc.url&&<a href={doc.url} target="_blank" rel="noreferrer" key={doc.id}>{doc.document_type.replaceAll('_',' ')} <ArrowRight size={12}/></a>)}{docs[app.id]?.logoUrl&&<a href={docs[app.id].logoUrl} target="_blank" rel="noreferrer">View store logo <ArrowRight size={12}/></a>}{docs[app.id]?.bannerUrl&&<a href={docs[app.id].bannerUrl} target="_blank" rel="noreferrer">View store banner <ArrowRight size={12}/></a>}</div>{app.review_reason&&<p className="review-reason">Previous review: {app.review_reason}</p>}{app.status!=='approved'&&app.status!=='rejected'&&<div className="review-actions"><input aria-label="Rejection or follow-up reason" placeholder="Reason for rejection / follow-up" value={reasons[app.id]||''} onChange={e=>setReasons(v=>({...v,[app.id]:e.target.value}))}/><button className="button button-outline" disabled={busy===app.id} onClick={()=>review(app,'needs_info')}>Request info</button><button className="button button-outline danger-button" disabled={busy===app.id} onClick={()=>review(app,'rejected')}>Reject</button><button className="button button-dark" disabled={busy===app.id} onClick={()=>review(app,'approved')}>{busy===app.id?'Saving…':'Approve'} <ArrowRight size={14}/></button></div>}</article>)}</div>}</section>
    <section className="workspace-card admin-product-review"><div className="workspace-card-head"><h3>Product moderation</h3><span>{pendingProducts.length} pending</span></div>{loading?<p className="workspace-empty">Loading products…</p>:pendingProducts.length===0?<p className="workspace-empty">No products are awaiting review.</p>:<div className="table-scroll"><table><thead><tr><th>Product</th><th>Vendor</th><th>Category</th><th>Price</th><th>Stock</th><th>Review</th></tr></thead><tbody>{pendingProducts.map(product=><tr key={product.id}><td>{product.name}<small>{product.sku}</small></td><td>{product.vendor_id.slice(0,8)}</td><td>{product.categories?.name||'—'}</td><td>₹{Number(product.price).toLocaleString('en-IN')}</td><td>{product.stock_quantity}</td><td><div className="product-review-actions"><input placeholder="Rejection reason" aria-label={`Rejection reason for ${product.name}`} value={productReasons[product.id]||''} onChange={e=>setProductReasons(v=>({...v,[product.id]:e.target.value}))}/><button className="table-action danger" disabled={busy===product.id} onClick={()=>reviewProduct(product,'rejected')}>Reject</button><button className="table-action" disabled={busy===product.id} onClick={()=>reviewProduct(product,'published')}>Publish</button></div></td></tr>)}</tbody></table></div>}</section>
    <section className="workspace-card admin-product-review"><div className="workspace-card-head"><h3>Payout management</h3><span>{payouts.filter(p=>p.status==='requested').length} requests to review</span></div>{loading?<p className="workspace-empty">Loading payouts…</p>:payouts.length===0?<p className="workspace-empty">No payout requests.</p>:<div className="table-scroll"><table><thead><tr><th>Date</th><th>Vendor</th><th>Amount</th><th>Status</th><th>Payment reference</th><th>Action</th></tr></thead><tbody>{payouts.map(payout=><tr key={payout.id}><td>{new Date(payout.created_at).toLocaleDateString()}</td><td>{payout.vendor_id.slice(0,8)}</td><td>₹{Number(payout.amount).toLocaleString('en-IN')}</td><td>{payout.status}</td><td>{payout.payment_reference||'—'}</td><td>{payout.status==='requested'&&<><button className="table-action danger" disabled={busy===payout.id} onClick={()=>reviewPayout(payout,'rejected')}>Reject</button><button className="table-action" disabled={busy===payout.id} onClick={()=>reviewPayout(payout,'approved')}>Approve</button></>}{payout.status==='approved'&&<button className="table-action" disabled={busy===payout.id} onClick={()=>markPayoutPaid(payout)}>Record payment</button>}</td></tr>)}</tbody></table></div>}</section>
  </section>;
}
