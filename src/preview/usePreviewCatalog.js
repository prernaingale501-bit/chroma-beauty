import { useEffect, useState } from 'react';
import { usePreview } from './PreviewProvider';

export function usePreviewCatalog() {
  const preview = usePreview();
  const items = preview?.products;
  const applications = preview?.applications;
  const [catalog,setCatalog] = useState([]);
  useEffect(()=>{
    if (!items) return;
    const urls=[];
    setCatalog(items.filter(item=>item.status==='approved' &&
      (!applications.some(app=>app.userId===item.vendorId) || applications.some(app=>app.userId===item.vendorId&&app.status==='approved')))
      .map(item=>{
        const images=(item.images||[]).map(file=>{
          const url=URL.createObjectURL(file);
          urls.push(url);
          return url;
        });
        return {...item,category:item.category,brand:applications.find(app=>app.userId===item.vendorId)?.name||'Chroma',price:Number(item.discount||item.price),stock:Number(item.stock),rating:0,reviews:0,image:images[0],images,shade:item.colors||'Standard',color:'#d8c6bc'};
      }));
    return ()=>urls.forEach(url=>URL.revokeObjectURL(url));
  },[items,applications]);
  return catalog;
}
