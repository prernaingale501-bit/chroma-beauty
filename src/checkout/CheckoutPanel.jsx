import React, { useEffect, useState } from 'react';
import { ArrowRight, MapPin } from 'lucide-react';
import { clearCart } from '../store';
import { useDispatch } from 'react-redux';
import { useAuth } from '../auth/AuthProvider';
import AuthPanel from '../auth/AuthPanel';
import { supabase } from '../lib/supabase';

const emptyAddress={label:'Home',recipient:'',phone:'',line1:'',line2:'',city:'',state:'',postal_code:'',country:'India'};

export default function CheckoutPanel({ cart, onComplete }) {
  const {user}=useAuth();const dispatch=useDispatch();
  const [addresses,setAddresses]=useState([]),[addressId,setAddressId]=useState(''),[address,setAddress]=useState(emptyAddress),[coupon,setCoupon]=useState(''),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState(null),[reviewing,setReviewing]=useState(false);
  useEffect(()=>{if(!user)return;supabase.from('addresses').select('id,label,recipient,phone,line1,line2,city,state,postal_code,country,is_default').order('is_default',{ascending:false}).then(({data,error:loadError})=>{if(loadError)setError(loadError.message);else{setAddresses(data||[]);setAddressId(data?.[0]?.id||'');}});},[user?.id]);
  const submit=async(event)=>{
    event.preventDefault();if(!user||!supabase||!cart.length)return;
    if(!reviewing){setReviewing(true);setError('');return;}
    setBusy(true);setError('');
    let deliveryId=addressId;
    if(!deliveryId){
      const {data:saved,error:addressError}=await supabase.from('addresses').insert({...address,user_id:user.id,is_default:addresses.length===0}).select('id').single();
      if(addressError){setError(addressError.message);setBusy(false);return;}
      deliveryId=saved.id;
      setAddressId(saved.id);
      setAddresses(current=>[...current,{...address,id:saved.id}]);
    }
    const {data:order,error:orderError}=await supabase.rpc('place_cod_order',{delivery_address_id:deliveryId,coupon_code:coupon.trim()||null,customer_message:note.trim()||null});
    if(orderError){setError(orderError.message);setBusy(false);return;}
    setResult(order);dispatch(clearCart());setBusy(false);
  };
  if(!user)return <div className="checkout-panel"><h2>Sign in to check out</h2><p className="modal-lede">Your order and saved delivery details will be attached to your account.</p><AuthPanel onDone={()=>{}}/></div>;
  if(result)return <div className="checkout-success"><span className="eyebrow">ORDER CONFIRMED · CASH ON DELIVERY</span><h2>Thank you for your order.</h2><p>Your order number is <b>{result.order_number}</b>.</p><p className="modal-lede">Order total verified by the marketplace: ₹{Number(result.grand_total).toLocaleString('en-IN')}.</p><button className="button button-dark modal-primary" onClick={onComplete}>Continue shopping <ArrowRight size={15}/></button></div>;
  if(reviewing){
    const delivery=addresses.find(item=>item.id===addressId)||address;
    return <form className="checkout-panel" onSubmit={submit}>
      <h2>Review your order</h2>
      {error&&<div className="data-error" role="alert">{error}</div>}
      <p>{delivery.recipient} · {delivery.line1}, {delivery.city} {delivery.postal_code}</p>
      <p>Standard delivery · Cash on delivery</p>
      <ul>{cart.map(item=><li key={item.cartKey||item.id}>{item.name} × {item.qty}</li>)}</ul>
      {coupon&&<p>Coupon {coupon} · pending validation</p>}
      <p className="modal-lede">The checkout service confirms inventory, the coupon, and the final total when the order is placed.</p>
      <button type="button" className="button button-outline modal-primary" disabled={busy} onClick={()=>setReviewing(false)}>Edit delivery</button>
      <button className="button button-dark modal-primary" disabled={busy||!cart.length}>{busy?'Placing order…':'Place COD order'} <ArrowRight size={15}/></button>
    </form>;
  }
  return <form className="checkout-panel" onSubmit={submit}>
    <span className="eyebrow">SECURE CHECKOUT</span><h2>Delivery & payment</h2>
    {error&&<div className="data-error" role="alert">{error}</div>}
    {addresses.length>0&&<fieldset className="address-options"><legend>Choose a delivery address</legend>{addresses.map(item=><label key={item.id}><input type="radio" name="address" checked={addressId===item.id} onChange={()=>setAddressId(item.id)}/><span><b>{item.label} · {item.recipient}</b><small>{item.line1}{item.line2&&`, ${item.line2}`} · {item.city}, {item.state} {item.postal_code}</small></span></label>)}<label><input type="radio" name="address" checked={!addressId} onChange={()=>setAddressId('')}/><span><b>Use a new address</b></span></label></fieldset>}
    {!addressId&&<><div className="checkout-section-title"><MapPin size={14}/> Delivery address</div><div className="checkout-address-grid">{[['label','Address label'],['recipient','Full name'],['phone','Mobile number'],['line1','Address line 1'],['line2','Address line 2'],['city','City'],['state','State'],['postal_code','PIN code'],['country','Country']].map(([key,label])=><label key={key}>{label}<input value={address[key]} onChange={e=>setAddress(v=>({...v,[key]:e.target.value}))} required={key!=='line2'}/></label>)}</div></>}
    <label className="checkout-field">Coupon code (optional)<input value={coupon} onChange={e=>setCoupon(e.target.value.toUpperCase())} placeholder="Enter coupon code"/></label>
    <label className="checkout-field">Order note (optional)<textarea rows="2" value={note} onChange={e=>setNote(e.target.value)}/></label>
    <fieldset className="payment-options"><legend>Payment method</legend><label><input type="radio" checked readOnly/><span><b>Cash on Delivery</b><small>Pay the courier when your order arrives.</small></span></label><p>Online payment will be available after Razorpay server verification is configured.</p></fieldset>
    <div className="checkout-summary"><span>{cart.length} cart item(s)</span><small>Final price, available stock, coupon, and vendor splits are validated by the server.</small></div>
    <button className="button button-dark modal-primary" disabled={busy||cart.length===0}>Review order <ArrowRight size={15}/></button>
  </form>;
}
