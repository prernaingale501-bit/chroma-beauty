import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { addressFields, Fields, formatMoney, OrderSummary, storeFields } from './PreviewCommerce';
import AdminTools from './AdminTools';
import { AdminInbox } from './PreviewInbox';
import { usePreview } from './PreviewProvider';

const tabs = {
  customer:['Overview','Orders','Wishlist','Addresses','Profile'],
  vendor:['Overview','Products','Orders','Earnings','Store profile','Notifications'],
  admin:['Overview','Vendors','Products','Customers','Orders','Reports','Categories','Banners','Promotions','Commissions','Reviews','Support','Notifications','Profile','Settings'],
};
const orderStatuses = ['Pending','Processing','Shipped','Delivered','Cancelled'];
const productFields = [
  ['name','Product name'],['sku','SKU'],['category','Category'],['subcategory','Subcategory','text',false],
  ['price','Price','number'],['discount','Sale price','number',false],['stock','Stock quantity','number'],
  ['sizes','Sizes','text',false],['colors','Colors','text',false],['description','Description','textarea'],
];

export default function PreviewWorkspace({ role, onWishlist }) {
  const preview = usePreview();
  const navigate = useNavigate();
  const location = useLocation();
  const [tab,setTab] = useState(new URLSearchParams(location.search).get('tab') || 'Overview');
  const [message,setMessage] = useState('');
  const ownOrders = preview.orders.filter(item=>item.userId===preview.user.id);
  const vendorOrders = preview.orders.filter(item=>item.items.some(line=>line.vendorId===preview.user.id));
  const orders = role==='admin' ? preview.orders : role==='vendor' ? vendorOrders : ownOrders;
  const products = role==='admin' ? preview.products : preview.products.filter(item=>item.vendorId===preview.user.id);
  const revenue = orders.filter(order=>order.status==='Delivered').reduce((sum,item)=>sum+(role==='vendor'
    ?item.items.filter(line=>line.vendorId===preview.user.id).reduce((total,line)=>total+line.price*line.qty,0)
    :item.total),0);
  const counts = role==='admin' ? [['Revenue',formatMoney(revenue)],['Orders',orders.length],['Customers',preview.customers.length],['Vendors',preview.applications.length],['Products',products.length],['Pending applications',preview.applications.filter(item=>item.status==='pending').length],['Pending products',products.filter(item=>item.status==='pending').length]]
    : role==='vendor' ? [['Products',products.length],['Orders',orders.length],['Pending orders',orders.filter(item=>item.status==='Pending').length],['Delivered sales',formatMoney(revenue)]]
    : [['Orders',orders.length],['Saved addresses',preview.addresses.filter(item=>item.userId===preview.user.id).length]];
  return <section className="workspace wrap preview-workspace">
    <div className="workspace-head"><div><span className="eyebrow">FRONTEND PREVIEW</span><h2>{role==='customer'?'My account':role==='vendor'?'Vendor workspace':'Marketplace administration'}</h2><p>{preview.user.full_name}</p></div><button className="button button-outline" onClick={()=>{preview.signOut();navigate('/');}}>Sign out</button></div>
    <div className="preview-layout"><nav className="customer-tabs" aria-label={role+' dashboard'}>{tabs[role].map(item=><button key={item} className={tab===item?'active':''} aria-current={tab===item?'page':undefined} onClick={()=>{setTab(item);setMessage('');}}>{item}</button>)}</nav>
    <div className="preview-content" key={tab}>
      {message&&<p className="workspace-message" role="status">{message}</p>}
      {tab==='Overview'&&<><div className="workspace-stats">{counts.map(([label,value])=><article key={label}><span>{label}</span><b>{value}</b></article>)}</div><h3>Recent orders</h3><Orders records={orders.slice(-3).reverse()} role={role}/></>}
      {tab==='Orders'&&<Orders records={orders} role={role}/>}
      {tab==='Wishlist'&&<button className="button button-dark" onClick={onWishlist}>Open saved products</button>}
      {tab==='Addresses'&&<Addresses onSave={setMessage}/>}
      {tab==='Profile'&&(role==='admin'?<AdminProfile onSave={setMessage}/>:<Profile onSave={setMessage}/>)}
      {tab==='Vendors'&&<Vendors/>}
      {tab==='Customers'&&<Customers/>}
      {tab==='Products'&&<Products records={products} role={role}/>}
      {tab==='Store profile'&&<StoreProfile onSave={setMessage}/>}
      {role==='vendor'&&tab==='Notifications'&&<><h3>Store notifications</h3>{preview.application&&<p>Application {preview.application.status}. {preview.application.reason}</p>}{products.some(item=>item.status!=='pending')&&products.filter(item=>item.status!=='pending').map(item=><p key={item.id}>{item.name} · {item.status}</p>)}</>}
      {['Reports','Earnings'].includes(tab)&&<><h3>{tab==='Reports'?'Sales by order status':'Store earnings'}</h3><p>Delivered sales {formatMoney(revenue)}</p>{orderStatuses.map(status=><div className="preview-report-row" key={status}><span>{status}</span><progress value={orders.filter(item=>item.status===status).length} max={Math.max(1,orders.length)}/><b>{orders.filter(item=>item.status===status).length}</b></div>)}{tab==='Earnings'&&<p className="workspace-empty">No payout transactions recorded.</p>}</>}
      {['Categories','Banners','Promotions','Commissions'].includes(tab)&&<AdminTools tab={tab}/>}
      {role==='admin'&&['Reviews','Support','Notifications'].includes(tab)&&<AdminInbox tab={tab}/>}
      {tab==='Settings'&&<Settings onSave={setMessage}/>}
    </div></div>
  </section>;
}

function Orders({ records,role }) {
  const preview=usePreview();
  const [filter,setFilter]=useState('All');
  const [selected,setSelected]=useState(null);
  const [action,setAction]=useState('');
  const order=records.find(item=>item.id===selected);
  if(order) {
    const items=role==='vendor'?order.items.filter(item=>item.vendorId===preview.user.id):order.items;
    const submitRequest=event=>{
      event.preventDefault();
      preview.save('orders',{id:order.id,request:action,reason:new FormData(event.currentTarget).get('reason')});
      setAction('');
    };
    return <article className="workspace-card preview-form"><button className="text-link" onClick={()=>{setSelected(null);setAction('');}}>Back to orders</button><h3>{order.number}</h3><p>{order.status} · {order.payment}</p>
      <p>{order.address.recipient} · {order.address.line1}, {order.address.city}</p>
      <OrderSummary items={items} order={role==='vendor'?undefined:order}/>
      <h4>Tracking</h4><ol className="preview-tracking">{orderStatuses.filter(status=>status!=='Cancelled').map(status=><li key={status} aria-current={status===order.status?'step':undefined}>{status}</li>)}</ol>
      {order.request&&<p role="status">{order.request} · {order.reason}</p>}
      {role==='customer'&&!order.request&&['Pending','Delivered'].includes(order.status)&&<button className="button button-outline" onClick={()=>setAction(order.status==='Pending'?'Cancellation requested':'Return requested')}>{order.status==='Pending'?'Request cancellation':'Request return'}</button>}
      {action&&<form className="preview-form" onSubmit={submitRequest}><label>Reason<textarea name="reason" required/></label><button className="button button-dark">Submit request</button></form>}
      {role==='admin'&&<label>Order status<select value={order.status} onChange={event=>preview.save('orders',{id:order.id,status:event.target.value})}>{orderStatuses.map(status=><option key={status}>{status}</option>)}</select></label>}
      {role==='vendor'&&orderStatuses.indexOf(order.status)<3&&<button className="button button-outline" onClick={()=>preview.save('orders',{id:order.id,status:orderStatuses[orderStatuses.indexOf(order.status)+1]})}>Mark {orderStatuses[orderStatuses.indexOf(order.status)+1].toLowerCase()}</button>}
      {role==='admin'&&order.request?.endsWith('requested')&&<div className="workspace-actions"><button className="button button-dark" onClick={()=>preview.save('orders',{id:order.id,status:order.request.startsWith('Cancellation')?'Cancelled':order.status,request:order.request.replace('requested','approved')})}>Approve request</button><button className="button button-outline" onClick={()=>preview.save('orders',{id:order.id,request:order.request.replace('requested','rejected')})}>Reject request</button></div>}
    </article>;
  }
  const visible=records.filter(item=>filter==='All'||item.status===filter);
  return <div className="preview-form"><label>Order status filter<select value={filter} onChange={event=>setFilter(event.target.value)}>{['All',...orderStatuses].map(status=><option key={status}>{status}</option>)}</select></label>
    {visible.length?visible.map(item=><article className="simple-record" key={item.id}><b>{item.number}</b><span>{item.status}</span><button className="table-action" onClick={()=>setSelected(item.id)}>View order</button></article>):<p className="workspace-empty">No orders match this view.</p>}</div>;
}

function Addresses({onSave}) {
  const preview=usePreview();
  const [editing,setEditing]=useState(null);
  const own=preview.addresses.filter(row=>row.userId===preview.user.id);
  return <><div className="workspace-card-head"><h3>Saved addresses</h3><button className="button button-outline" onClick={()=>setEditing({})}>Add address</button></div>
    {!own.length&&<p className="workspace-empty">No saved addresses.</p>}
    {own.map(row=><article className="address-card" key={row.id}><b>{row.label} · {row.recipient}</b><p>{row.line1}, {row.city}</p><button className="table-action" onClick={()=>setEditing(row)}>Edit address</button><button className="table-action danger" onClick={()=>{if(window.confirm('Delete this address?')){preview.remove('addresses',row.id);if(editing?.id===row.id)setEditing(null);}}}>Delete address</button></article>)}
    {editing&&<form key={editing.id||'new'} className="preview-form" onSubmit={event=>{event.preventDefault();preview.save('addresses',{...editing,...Object.fromEntries(new FormData(event.currentTarget)),userId:preview.user.id});setEditing(null);onSave('Address saved.');}}><div className="workspace-form-grid"><Fields fields={addressFields} values={editing}/></div><div className="workspace-actions"><button type="button" className="button button-outline" onClick={()=>setEditing(null)}>Cancel</button><button className="button button-dark">Save address</button></div></form>}
  </>;
}

function Profile({onSave}) {
  const preview=usePreview();
  const [error,setError]=useState('');
  return <><h3>Profile information</h3><form className="preview-form" onSubmit={event=>{event.preventDefault();const data=Object.fromEntries(new FormData(event.currentTarget));if(data.email==='admin@example.test'||preview.customers.some(item=>item.id!==preview.user.id&&(item.email===data.email||item.phone===data.phone))){setError('That email or phone is already in use.');return;}setError('');preview.save('customers',{id:preview.user.id,...data});onSave('Profile updated.');}}>
    <div className="workspace-form-grid"><Fields fields={[[ 'full_name','Full name'],['email','Email','email'],['phone','Mobile number','tel']]} values={preview.user}/></div><button className="button button-dark">Save profile</button></form>
    <h3>Change password</h3><form className="preview-form" onSubmit={event=>{event.preventDefault();const form=event.currentTarget;const data=new FormData(form);if(data.get('current')!==preview.user.password||data.get('password')!==data.get('confirm')){setError('Check your current password and confirmation.');return;}setError('');preview.save('customers',{id:preview.user.id,password:data.get('password')});form.reset();onSave('Password changed.');}}>
      <div className="workspace-form-grid">{[['current','Current password'],['password','New password'],['confirm','Confirm password']].map(([name,label])=><label key={name}>{label}<input name={name} type="password" minLength={8} required/></label>)}</div><button className="button button-outline">Change password</button></form>{error&&<p className="data-error" role="alert">{error}</p>}</>;
}

function Vendors() {
  const preview=usePreview();
  const [selected,setSelected]=useState('');
  const [status,setStatus]=useState('All');
  const [reason,setReason]=useState('');
  const application=preview.applications.find(item=>item.id===selected);
  if(application)return <article className="preview-form"><button className="text-link" onClick={()=>{setSelected('');setReason('');}}>Back to vendors</button><h3>{application.name}</h3><p role="status">{application.status}</p><p>{application.owner} · {application.business} · {application.email}</p><p>{application.address} · {application.phone}</p><p>{application.description}</p>{application.reason&&<p>Review reason: {application.reason}</p>}
    {application.document&&<details><summary>Business document</summary><p>{application.document.name} · {Math.ceil(application.document.size/1024)} KB</p>{application.document.type.startsWith('image/')&&<PreviewImage file={application.document} alt="Submitted business document"/>}</details>}
    <form className="preview-form" onSubmit={event=>{event.preventDefault();preview.save('applications',{id:application.id,status:'rejected',reason:reason.trim()});setReason('');}}>
    {application.status==='pending'&&<><label>Rejection reason<input value={reason} onChange={event=>setReason(event.target.value)} required/></label><div className="workspace-actions"><button className="button button-outline" disabled={!reason.trim()}>Reject vendor</button><button type="button" className="button button-dark" onClick={()=>preview.save('applications',{id:application.id,status:'approved',reason:''})}>Approve vendor</button></div></>}
    </form>{['approved','suspended'].includes(application.status)&&<button className="button button-outline" onClick={()=>preview.save('applications',{id:application.id,status:application.status==='approved'?'suspended':'approved'})}>{application.status==='approved'?'Suspend vendor':'Reactivate vendor'}</button>}</article>;
  const visible=preview.applications.filter(item=>status==='All'||item.status===status);
  return <div className="preview-form"><label>Vendor status<select value={status} onChange={event=>setStatus(event.target.value)}>{['All','pending','approved','rejected','suspended'].map(item=><option key={item}>{item}</option>)}</select></label>{visible.length?visible.map(item=><article key={item.id} className="simple-record"><b>{item.name}</b><span>{item.status}</span><button className="table-action" onClick={()=>setSelected(item.id)}>View vendor</button></article>):<p className="workspace-empty">No vendor applications match this view.</p>}</div>;
}

function Customers() {
  const preview=usePreview();
  const [selected,setSelected]=useState('');
  const customer=preview.customers.find(item=>item.id===selected);
  if(customer)return <><button className="text-link" onClick={()=>setSelected('')}>Back to customers</button><h3>{customer.full_name}</h3><p>{customer.email} · {customer.phone}</p><p>{customer.is_active?'Active':'Blocked'}</p><button className="button button-outline" onClick={()=>preview.save('customers',{id:customer.id,is_active:!customer.is_active})}>{customer.is_active?'Block customer':'Unblock customer'}</button><h3>Order history</h3><Orders records={preview.orders.filter(item=>item.userId===customer.id)} role="admin"/></>;
  return preview.customers.length?preview.customers.map(item=><article key={item.id} className="simple-record"><b>{item.full_name}</b><span>{item.is_active?'Active':'Blocked'}</span><button className="table-action" onClick={()=>setSelected(item.id)}>View customer</button></article>):<p className="workspace-empty">No customers yet.</p>;
}

function Products({records,role}) {
  const preview=usePreview();
  const [editing,setEditing]=useState(null);
  const [selected,setSelected]=useState('');
  const [filter,setFilter]=useState('All');
  const [error,setError]=useState('');
  const item=records.find(row=>row.id===selected);
  function submit(event) {
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const data=Object.fromEntries(productFields.map(([key])=>[key,form.get(key)]));
    const images=form.getAll('images').filter(file=>file.size);
    if(data.discount&&Number(data.discount)>Number(data.price)){setError('Sale price must be at or below the regular price.');return;}
    if(!Number.isInteger(Number(data.stock))||images.some(file=>!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)){setError('Enter whole stock units and choose JPEG, PNG or WebP images under 5 MB.');return;}
    if(records.some(row=>row.sku===data.sku&&row.id!==editing.id)){setError('Use a unique SKU.');return;}
    preview.save('products',{...editing,...data,images:images.length?images:editing.images,vendorId:editing.vendorId||preview.user.id,status:role==='vendor'?'pending':editing.status||'approved'});
    setEditing(null);setError('');
  }
  if(editing)return <form className="preview-form" onSubmit={submit}><h3>{editing.id?'Edit product':'Add product'}</h3><div className="workspace-form-grid"><Fields fields={productFields} values={editing}/><label>Product images<input name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple/></label></div>{error&&<p className="data-error" role="alert">{error}</p>}<div className="workspace-actions"><button type="button" className="button button-outline" onClick={()=>{setEditing(null);setError('');}}>Cancel</button><button className="button button-dark">Save product</button></div></form>;
  if(item)return <article className="preview-form"><button className="text-link" onClick={()=>setSelected('')}>Back to products</button><h3>{item.name}</h3><p>{item.category} · {item.status} · {formatMoney(item.discount||item.price)}</p><p>{item.description}</p><p>Stock {item.stock} · Sizes {item.sizes||'Standard'} · Colors {item.colors||'Standard'}</p><div className="preview-images">{item.images?.map((file,index)=><PreviewImage key={index} file={file} alt={item.name}/>)}</div><div className="workspace-actions"><button className="button button-outline" onClick={()=>setEditing(item)}>Edit product</button><button className="button button-outline danger-button" onClick={()=>{if(window.confirm('Delete this preview product?')){preview.remove('products',item.id);setSelected('');}}}>Delete product</button>{role==='admin'&&item.status==='pending'&&<><button className="button button-dark" onClick={()=>preview.save('products',{id:item.id,status:'approved'})}>Approve product</button><button className="button button-outline" onClick={()=>preview.save('products',{id:item.id,status:'rejected'})}>Reject product</button></>}</div></article>;
  const visible=records.filter(row=>filter==='All'||row.status===filter);
  return <div className="preview-form"><div className="workspace-card-head"><h3>Products</h3><button className="button button-dark" onClick={()=>setEditing({})}>Add product</button></div><label>Product status<select value={filter} onChange={event=>setFilter(event.target.value)}>{['All','pending','approved','rejected'].map(status=><option key={status}>{status}</option>)}</select></label>{visible.length?visible.map(row=><article key={row.id} className="simple-record"><b>{row.name}</b><span>{row.status} · {row.stock} in stock</span><button className="table-action" onClick={()=>setSelected(row.id)}>View product</button><button className="table-action" onClick={()=>setEditing(row)}>Edit product</button></article>):<p className="workspace-empty">No products match this view.</p>}</div>;
}

function PreviewImage({file,alt}) {
  const [url,setUrl]=useState('');
  React.useEffect(()=>{const objectUrl=URL.createObjectURL(file);setUrl(objectUrl);return ()=>URL.revokeObjectURL(objectUrl);},[file]);
  return url&&<img className="preview-upload" src={url} alt={alt}/>;
}

function StoreProfile({onSave}) {
  const preview=usePreview();
  const store=preview.application;
  return <form className="preview-form" onSubmit={event=>{event.preventDefault();const data=new FormData(event.currentTarget);const values=Object.fromEntries(storeFields.map(([key])=>[key,data.get(key)]));for(const key of ['logo','banner'])if(data.get(key).size)values[key]=data.get(key);preview.save('applications',{id:store.id,...values});onSave('Store profile saved.');}}><h3>Store profile</h3><div className="workspace-form-grid"><Fields fields={storeFields} values={store}/>{['logo','banner'].map(key=><label key={key}>Store {key}<input type="file" name={key} accept="image/png,image/jpeg,image/webp"/>{store[key]&&<PreviewImage file={store[key]} alt={key}/>}</label>)}</div><button className="button button-dark">Save store profile</button></form>;
}

function Settings({onSave}) {
  const preview=usePreview();
  const [values,setValues]=useState(preview.preferences||{title:'Chroma Beauty',email:'',support:'',announcements:true});
  return <form className="preview-form" onSubmit={event=>{event.preventDefault();preview.updatePreferences(values);onSave('Preview settings saved.');}}><h3>Website settings</h3><label>Storefront title<input value={values.title} onChange={event=>setValues({...values,title:event.target.value})} required/></label><label>Support email<input type="email" value={values.email} onChange={event=>setValues({...values,email:event.target.value})}/></label><label>Announcement text<input value={values.support} onChange={event=>setValues({...values,support:event.target.value})}/></label><label className="check-label"><input type="checkbox" checked={values.announcements} onChange={event=>setValues({...values,announcements:event.target.checked})}/>Show announcement bar</label><button className="button button-dark">Save settings</button></form>;
}

function AdminProfile({ onSave }) {
  const preview=usePreview();
  return <form className="preview-form" onSubmit={event=>{
    event.preventDefault();
    const name=new FormData(event.currentTarget).get('name').trim();
    if(!name)return;
    preview.setAdminName(name);
    onSave('Admin profile saved.');
  }}><h3>Admin profile</h3><label>Display name<input name="name" defaultValue={preview.user.full_name} required/></label><p>{preview.user.email}</p><button className="button button-dark">Save admin profile</button></form>;
}
