import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import { clearCart } from '../store';
import AuthPanel from '../auth/AuthPanel';
import { usePreview } from './PreviewProvider';

export const formatMoney = amount => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
export const addressFields = [
  ['label','Address label'], ['recipient','Full name'], ['phone','Mobile number','tel'],
  ['line1','Address line 1'], ['line2','Address line 2','text',false], ['city','City'],
  ['state','State'], ['postal_code','Postal code'], ['country','Country'],
];
export const storeFields = [
  ['owner','Owner name'], ['business','Business name'], ['name','Store name'], ['email','Email','email'],
  ['phone','Mobile number','tel'], ['address','Business address'], ['gst','GST number','text',false],
  ['pan','PAN number','text',false], ['bank','Bank name'], ['holder','Account holder'],
  ['account','Account number'], ['routing','IFSC / routing code'], ['description','Store description','textarea'],
];

export function Fields({ fields, values = {} }) {
  return fields.map(([key,label,type='text',required=true]) => <label key={key}>{label}{
    type==='textarea' ? <textarea name={key} defaultValue={values[key] ?? ''} required={required}/>
    : <input name={key} type={type} defaultValue={values[key] ?? ''} min={type==='number'?0:undefined}
        step={type==='number'?'any':undefined} pattern={type==='tel'?'[0-9]{7,15}':undefined} required={required}/>
  }</label>);
}

export function PreviewVendorApplication({ onSignIn, onWorkspace }) {
  const preview = usePreview();
  const app = preview.application;
  const [error,setError] = useState('');
  const [submitted,setSubmitted] = useState(false);

  function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const document = data.get('document');
    if (!['application/pdf','image/png','image/jpeg'].includes(document.type) || document.size>10*1024*1024) {
      setError('Choose a PDF, PNG or JPEG under 10 MB.');
      return;
    }
    const details = Object.fromEntries(storeFields.map(([key]) => [key,data.get(key)]));
    preview.save('applications',{ ...details, userId: preview.user.id, document, status:'pending' });
    setSubmitted(true);
  }

  if (!preview.user) return <section><h2>Become a vendor</h2><p>Create an account or sign in to submit a store application.</p><button className="button button-dark" onClick={onSignIn}>Continue to account</button></section>;
  if (app) return <section><h2>{submitted?'Application submitted':app.name}</h2><p role="status">Application {app.status}.</p>{app.reason&&<p>Review reason: {app.reason}</p>}{app.status==='approved'&&<button className="button button-dark" onClick={onWorkspace}>Open vendor dashboard</button>}</section>;
  return <form onSubmit={submit} className="preview-form">
    <h2>Vendor registration</h2>
    <p>Use sample details and a sample business document.</p>
    <div className="workspace-form-grid"><Fields fields={storeFields} values={{ owner:preview.user.full_name,email:preview.user.email,phone:preview.user.phone }}/>
      <label>Business document<input name="document" type="file" accept=".pdf,image/png,image/jpeg" required/></label>
    </div>
    <label className="check-label"><input type="checkbox" required/>I accept the vendor terms.</label>
    {error&&<p className="data-error" role="alert">{error}</p>}
    <button className="button button-dark">Submit application</button>
  </form>;
}

export function PreviewCheckout({ cart, onComplete, onOrders }) {
  const preview = usePreview();
  const dispatch = useDispatch();
  const [addressId,setAddressId] = useState('');
  const [review,setReview] = useState(null);
  const [reviewing,setReviewing] = useState(false);
  const [order,setOrder] = useState(null);
  const [error,setError] = useState('');
  const addresses = preview.addresses.filter(item=>item.userId===preview.user?.id);

  function reviewOrder(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const address = addressId ? addresses.find(item=>item.id===addressId) : Object.fromEntries(addressFields.map(([key])=>[key,form.get(key)]));
    const subtotal = cart.reduce((sum,item)=>sum+item.qty*item.price,0);
    const coupon = form.get('coupon').trim().toUpperCase();
    const promotion=preview.promotions.find(item=>item.name.toUpperCase()===coupon);
    if (coupon && coupon!=='PREVIEW10' && !promotion) { setError('Use PREVIEW10 to test a valid coupon.'); return; }
    const shipping = form.get('shipping')==='Express' ? 12 : subtotal>=50 ? 0 : 5;
    const discount = coupon ? Math.round(subtotal*Number(promotion?.discount||10))/100 : 0;
    setError('');
    setReview({ address, shippingMethod:form.get('shipping'), payment:form.get('payment'), coupon, subtotal, shipping, discount, total:subtotal+shipping-discount });
    setReviewing(true);
  }

  function place() {
    if (order || !review || !cart.length) return;
    const row = { ...review, items:cart, userId:preview.user.id, status:'Pending', number:'PREVIEW-'+crypto.randomUUID().slice(0,8).toUpperCase() };
    preview.save('orders',row);
    if (!review.address.id) preview.save('addresses',{ ...review.address,userId:preview.user.id });
    setOrder(row);
    dispatch(clearCart());
  }

  if (!preview.user) return <><h2>Sign in to check out</h2><AuthPanel/></>;
  if (order) return <section><h2>Preview order confirmed</h2><p role="status">{order.number} · {formatMoney(order.total)}</p><p>This order stays in the frontend preview.</p><div className="workspace-actions"><button className="button button-dark" onClick={onOrders}>View my orders</button><button className="button button-outline" onClick={onComplete}>Continue shopping</button></div></section>;
  if (reviewing) return <section><h2>Review your order</h2><p>{review.address.recipient} · {review.address.line1} · {review.address.city}</p><p>{review.shippingMethod} · {review.payment}</p><OrderSummary items={cart} order={review}/><div className="workspace-actions"><button className="button button-outline" onClick={()=>setReviewing(false)}>Edit delivery</button><button className="button button-dark" onClick={place}>Place preview order</button></div></section>;
  if (!cart.length) return <p>Your bag is empty.</p>;
  return <form onSubmit={reviewOrder} className="preview-form">
    <h2>Delivery and payment</h2>
    {addresses.length>0&&<label>Delivery address<select value={addressId} onChange={event=>setAddressId(event.target.value)}><option value="">New address</option>{addresses.map(item=><option key={item.id} value={item.id}>{item.label} · {item.line1}</option>)}</select></label>}
    {!addressId&&<div className="workspace-form-grid"><Fields fields={addressFields} values={review?.address||{ recipient:preview.user.full_name,phone:preview.user.phone }}/></div>}
    <label>Shipping method<select name="shipping" defaultValue={review?.shippingMethod||'Standard'}><option>Standard</option><option>Express</option></select></label>
    <fieldset><legend>Payment method</legend><label className="check-label"><input type="radio" value="Cash on delivery" name="payment" defaultChecked/>Cash on delivery</label><label className="check-label"><input type="radio" value="Online payment" name="payment" disabled/>Online payment unavailable in preview</label></fieldset>
    <label>Coupon code<input name="coupon" defaultValue={review?.coupon||''} placeholder="PREVIEW10"/></label>
    {error&&<p className="data-error" role="alert">{error}</p>}
    <OrderSummary items={cart}/>
    <button className="button button-dark">Review order</button>
  </form>;
}

export function OrderSummary({ items, order }) {
  const subtotal = order?.subtotal ?? items.reduce((sum,item)=>sum+item.price*item.qty,0);
  return <dl className="preview-order-summary">{items.map((item,index)=><React.Fragment key={item.cartKey||index}><dt>{item.name} × {item.qty}</dt><dd>{formatMoney(item.qty*item.price)}</dd></React.Fragment>)}
    <dt>Subtotal</dt><dd>{formatMoney(subtotal)}</dd>
    {order&&<><dt>Shipping</dt><dd>{formatMoney(order.shipping)}</dd><dt>Discount</dt><dd>{formatMoney(order.discount)}</dd><dt><b>Total</b></dt><dd><b>{formatMoney(order.total)}</b></dd></>}
  </dl>;
}
