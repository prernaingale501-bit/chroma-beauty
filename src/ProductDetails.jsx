import React, { useId, useState } from 'react';
import { ShoppingBag, Star } from 'lucide-react';
import { PreviewReviews } from './preview/PreviewInbox';
import { imageUrl } from './data';

export function productImage(product,width) {
  if (!product.image) return imageUrl('photo-1616683693504-3ea7e9ad6fec',width);
  return /^(https?:|blob:)/.test(product.image) ? product.image : imageUrl(product.image,width);
}

export default function ProductDetails({ product, add, saved, toggleSaved, preview }) {
  const sizeId=useId(),colorId=useId();
  const [image,setImage]=useState('');
  const [size,setSize]=useState('');
  const [color,setColor]=useState('');
  const [quantity,setQuantity]=useState(1);
  const [message,setMessage]=useState('');
  const sizes=preview ? (product.sizes||'').split(',').map(value=>value.trim()).filter(Boolean) : [];
  const colors=preview ? (product.colors||'').split(',').map(value=>value.trim()).filter(Boolean) : [];
  return <div className="product-modal">
    <div><img src={image||productImage(product,600)} alt={product.name}/>{product.images?.length>1&&<div className="shade-options">{product.images.map((url,index)=><button key={url} aria-pressed={(image||product.image)===url} onClick={()=>setImage(url)}>Photo {index+1}</button>)}</div>}</div>
    <div className="preview-form"><p className="eyebrow">{product.category} / {product.brand}</p><h2>{product.name}</h2>
      <div className="modal-rating"><Star size={14} fill="currentColor"/> {product.rating} · {product.reviews} reviews</div>
      {product.description&&<p>{product.description}</p>}
      <p>{product.shade}</p><div className="modal-price">${product.price}{product.old&&<del>${product.old}</del>}</div>
      {sizes.length>0&&<label htmlFor={sizeId}>Size<select id={sizeId} aria-label="Size" value={size} onChange={event=>setSize(event.target.value)}><option value="">Choose size</option>{sizes.map(value=><option key={value}>{value}</option>)}</select></label>}
      {colors.length>0&&<label htmlFor={colorId}>Color<select id={colorId} aria-label="Color" value={color} onChange={event=>setColor(event.target.value)}><option value="">Choose color</option>{colors.map(value=><option key={value}>{value}</option>)}</select></label>}
      <label>Quantity<input type="number" min="1" max={product.stock||99} value={quantity} onChange={event=>setQuantity(event.target.value)}/></label>
      <button className="button button-outline" aria-pressed={saved} onClick={toggleSaved}>{saved?'Remove from wishlist':'Save to wishlist'}</button>
      <button className="button button-dark modal-primary" disabled={product.stock===0} onClick={()=>{
        if ((sizes.length&&!size)||(colors.length&&!color)) {setMessage('Choose a size and color where available.');return;}
        if (!Number.isInteger(Number(quantity))||Number(quantity)<1||Number(quantity)>(product.stock||99)){setMessage('Enter an available quantity.');return;}
        add({...product,shade:[size,color].filter(Boolean).join(' · ')||product.shade,cartKey:size||color?JSON.stringify([product.id,size,color]):undefined,quantity:Number(quantity)});
      }}>{product.stock===0?'Out of stock':'Add to bag'} <ShoppingBag size={15}/></button>
      {message&&<p className="data-error" role="alert">{message}</p>}
      {preview&&<PreviewReviews product={product}/>}
    </div>
  </div>;
}
