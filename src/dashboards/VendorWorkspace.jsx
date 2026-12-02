import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, PackagePlus, RefreshCw } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function VendorWorkspace() {
  const [products,setProducts]=useState([]),[suborders,setSuborders]=useState([]),[categories,setCategories]=useState([]),[brands,setBrands]=useState([]),[payouts,setPayouts]=useState([]);
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[showForm,setShowForm]=useState(false);
  const load=useCallback(async()=>{
    setLoading(true);setError('');
    const results=await Promise.all([
      supabase.from('products').select('id,name,sku,price,sale_price,stock_quantity,status,updated_at,categories(name)').order('created_at',{ascending:false}),
      supabase.from('suborders').select('id,order_id,status,subtotal,commission_amount,vendor_earning,created_at,order_items(product_name,quantity)').order('created_at',{ascending:false}).limit(8),
      supabase.from('categories').select('id,name').eq('is_visible',true).order('display_order'),
      supabase.from('brands').select('id,name').order('name'),
      supabase.from('payouts').select('id,amount,status,payment_reference,created_at,paid_at').order('created_at',{ascending:false}).limit(20),
    ]);
    const failed=results.find(result=>result.error);
    if(failed)setError(failed.error.message);
    else {setProducts(results[0].data||[]);setSuborders(results[1].data||[]);setCategories(results[2].data||[]);setBrands(results[3].data||[]);setPayouts(results[4].data||[]);}
    setLoading(false);
  },[]);
  useEffect(()=>{load();},[load]);

  const createProduct=async(event)=>{
    event.preventDefault();setBusy(true);setError('');setMessage('');
    const form=new FormData(event.currentTarget);const name=String(form.get('name')).trim();
    const row={name,slug:`${name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'')}-${crypto.randomUUID().slice(0,8)}`,sku:String(form.get('sku')).trim(),description:String(form.get('description')).trim(),category_id:String(form.get('category_id'))||null,brand_id:String(form.get('brand_id'))||null,price:Number(form.get('price')),sale_price:form.get('sale_price')?Number(form.get('sale_price')):null,stock_quantity:Number(form.get('stock_quantity'))||0,specifications:{sizes:String(form.get('sizes')||'').split(',').map(x=>x.trim()).filter(Boolean),colors:String(form.get('colors')||'').split(',').map(x=>x.trim()).filter(Boolean)},status:'pending'};
    const {data:product,error:createError}=await supabase.from('products').insert(row).select('id').single();
    if(createError){setError(createError.message);setBusy(false);return;}
    const images=Array.from(form.getAll('images')).filter(file=>file instanceof File&&file.size>0);
    for(let index=0;index<images.length;index++){
      const file=images[index],path=`${(await supabase.auth.getUser()).data.user.id}/${product.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;
      const {error:uploadError}=await supabase.storage.from('product-media').upload(path,file);
      if(uploadError){setError(`Product draft saved, but image upload failed: ${uploadError.message}`);setBusy(false);await load();return;}
      const {error:imageError}=await supabase.from('product_images').insert({product_id:product.id,storage_path:path,display_order:index});
      if(imageError){setError(`Product draft saved, but image metadata failed: ${imageError.message}`);setBusy(false);await load();return;}
    }
    setMessage('Product submitted for review. It will appear in the shop after approval.');setShowForm(false);setBusy(false);await load();
  };

  const updateStock=async(id,stock)=>{
    const next=Number(window.prompt('Set available stock quantity',String(stock)));
    if(!Number.isInteger(next)||next<0)return;
    const {error:updateError}=await supabase.from('products').update({stock_quantity:next,updated_at:new Date().toISOString()}).eq('id',id);
    if(updateError)setError(updateError.message);else setMessage('Inventory updated.');
    await load();
  };
  const deleteProduct=async(id)=>{
    if(!window.confirm('Delete this product? This cannot be undone.'))return;
    const {error:deleteError}=await supabase.from('products').delete().eq('id',id);
    if(deleteError)setError(deleteError.message);else setMessage('Product deleted.');
    await load();
  };
  const advanceOrder=async(order)=>{
    const next={pending:'confirmed',confirmed:'processing',processing:'shipped',shipped:'delivered'}[order.status];if(!next)return;
    let carrier=null,tracking=null;
    if(next==='shipped'){carrier=window.prompt('Shipping carrier name');if(!carrier?.trim())return;tracking=window.prompt('Tracking number');if(!tracking?.trim())return;}
    setBusy(order.id);setError('');const {error:fulfillmentError}=await supabase.rpc('update_suborder_fulfillment',{target_suborder:order.id,next_status:next,carrier,tracking});
    if(fulfillmentError)setError(fulfillmentError.message);else setMessage(`Order moved to ${next}.`);setBusy('');await load();
  };
  const requestPayout=async(event)=>{
    event.preventDefault();const amount=Number(new FormData(event.currentTarget).get('amount'));setBusy('payout');setError('');
    const {error:payoutError}=await supabase.rpc('request_vendor_payout',{requested_amount:amount});
    if(payoutError)setError(payoutError.message);else setMessage('Payout request submitted for admin review.');setBusy(false);await load();
  };

  const revenue=suborders.reduce((sum,order)=>sum+Number(order.vendor_earning||0),0);
  return <section className="workspace wrap">
    <div className="workspace-head"><div><span className="eyebrow">YOUR BRAND, YOUR WAY</span><h2>Vendor workspace</h2><p>Product publishing is subject to marketplace review.</p></div><div className="workspace-actions"><button className="button button-outline" onClick={load}><RefreshCw size={14}/> Refresh</button><button className="button button-dark" onClick={()=>setShowForm(v=>!v)}><PackagePlus size={15}/> Add product</button></div></div>
    {error&&<div className="data-error" role="alert">{error}</div>}{message&&<div className="workspace-message" role="status">{message}</div>}
    <div className="workspace-stats"><article><span>Products</span><b>{loading?'…':products.length}</b></article><article><span>Awaiting review</span><b>{loading?'…':products.filter(p=>p.status==='pending').length}</b></article><article><span>Recent suborders</span><b>{loading?'…':suborders.length}</b></article><article><span>Recent vendor earnings</span><b>{loading?'…':`₹${revenue.toLocaleString('en-IN')}`}</b></article></div>
    {showForm&&<form className="workspace-card product-create" onSubmit={createProduct}>
      <div className="workspace-card-head"><h3>Submit a product for review</h3><small>Required fields are marked in the form.</small></div>
      <div className="workspace-form-grid"><label>Product name<input name="name" required maxLength="160"/></label><label>SKU<input name="sku" required maxLength="80"/></label><label>Category<select name="category_id" required defaultValue=""><option value="" disabled>Choose category</option>{categories.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></label><label>Brand<select name="brand_id" defaultValue=""><option value="">Independent / no brand</option>{brands.map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select></label><label>Price<input name="price" type="number" min="0.01" step="0.01" required/></label><label>Sale price<input name="sale_price" type="number" min="0" step="0.01"/></label><label>Starting stock<input name="stock_quantity" type="number" min="0" step="1" defaultValue="0" required/></label><label>Sizes (comma separated)<input name="sizes" placeholder="S, M, L, XL"/></label><label>Colours (comma separated)<input name="colors" placeholder="Ivory, Navy"/></label><label className="workspace-wide">Description<textarea name="description" rows="4" required/></label><label className="workspace-wide">Product images<input name="images" type="file" accept="image/png,image/jpeg,image/webp" multiple required/></label></div>
      <div className="workspace-form-actions"><button type="button" className="button button-outline" onClick={()=>setShowForm(false)}>Cancel</button><button className="button button-dark" disabled={busy}>{busy?'Saving…':'Save product draft'} <ArrowRight size={15}/></button></div>
    </form>}
    <div className="workspace-columns"><section className="workspace-card"><div className="workspace-card-head"><h3>Your products</h3><span>{products.length} total</span></div>{loading?<p className="workspace-empty">Loading products…</p>:products.length===0?<p className="workspace-empty">No products yet. Submit your first product for review.</p>:<div className="table-scroll"><table><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th>Manage</th></tr></thead><tbody>{products.map(p=><tr key={p.id}><td>{p.name}<small>{p.sku}</small></td><td>{p.categories?.name||'—'}</td><td>₹{Number(p.sale_price??p.price).toLocaleString('en-IN')}</td><td>{p.stock_quantity}</td><td><span className={`status-badge status-${p.status}`}>{p.status}</span></td><td><button className="table-action" onClick={()=>updateStock(p.id,p.stock_quantity)}>Stock</button><button className="table-action danger" onClick={()=>deleteProduct(p.id)}>Delete</button></td></tr>)}</tbody></table></div>}</section>
    <section className="workspace-card"><div className="workspace-card-head"><h3>Recent vendor orders</h3><span>Private to your store</span></div>{loading?<p className="workspace-empty">Loading orders…</p>:suborders.length===0?<p className="workspace-empty">No orders yet.</p>:<div className="order-list">{suborders.map(order=><article key={order.id}><div><b>{order.order_id.slice(0,8).toUpperCase()}</b><small>{new Date(order.created_at).toLocaleDateString()}</small><small>{order.order_items?.map(i=>`${i.product_name} × ${i.quantity}`).join(', ')}</small></div><span className={`status-badge status-${order.status}`}>{order.status}</span><div className="vendor-order-actions"><b>₹{Number(order.subtotal).toLocaleString('en-IN')}</b>{({pending:'Accept',confirmed:'Process',processing:'Ship',shipped:'Mark delivered'})[order.status]&&<button className="table-action" disabled={busy===order.id} onClick={()=>advanceOrder(order)}>{({pending:'Accept',confirmed:'Process',processing:'Ship',shipped:'Mark delivered'})[order.status]}</button>}</div></article>)}</div>}</section></div>
    <section className="workspace-card payout-panel"><div className="workspace-card-head"><h3>Earnings & payout requests</h3><span>Payout is calculated from delivered orders</span></div><form className="payout-request-form" onSubmit={requestPayout}><label>Request amount (₹)<input name="amount" type="number" min="0.01" step="0.01" required/></label><button className="button button-dark" disabled={busy==='payout'}>{busy==='payout'?'Submitting…':'Request payout'} <ArrowRight size={14}/></button></form>{payouts.length===0?<p className="workspace-empty">No payout requests yet.</p>:<div className="table-scroll"><table><thead><tr><th>Requested</th><th>Amount</th><th>Status</th><th>Payment reference</th></tr></thead><tbody>{payouts.map(p=><tr key={p.id}><td>{new Date(p.created_at).toLocaleDateString()}</td><td>₹{Number(p.amount).toLocaleString('en-IN')}</td><td>{p.status}</td><td>{p.payment_reference||'—'}</td></tr>)}</tbody></table></div>}</section>
  </section>;
}
