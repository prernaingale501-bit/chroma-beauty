import { configureStore, createSlice } from '@reduxjs/toolkit';
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const cart = createSlice({ name: 'cart', initialState: read('chroma-cart', []), reducers: { addToCart(s, {payload:p}) { const x=s.find(i=>i.id===p.id); x?x.qty++:s.push({...p,qty:1}); }, removeFromCart(s,{payload:id}) { return s.filter(x=>x.id!==id); }, changeQty(s,{payload:{id,delta}}) { const x=s.find(i=>i.id===id); if(x)x.qty=Math.max(1,x.qty+delta); }, replaceCart(_s,{payload}){return payload;}, clearCart(){return [];} } });
const wishlist = createSlice({name:'wishlist',initialState:read('chroma-wishlist',[]),reducers:{toggleWishlist(s,{payload:id}){const i=s.indexOf(id);i<0?s.push(id):s.splice(i,1);},replaceWishlist(_s,{payload}){return payload;}}});
const filters = createSlice({name:'filters',initialState:{category:'All',sort:'Featured',query:''},reducers:{setCategory(s,{payload}){s.category=payload;},setSort(s,{payload}){s.sort=payload;},setQuery(s,{payload}){s.query=payload;}}});
export const {addToCart,removeFromCart,changeQty,replaceCart,clearCart}=cart.actions; export const {toggleWishlist,replaceWishlist}=wishlist.actions; export const {setCategory,setSort,setQuery}=filters.actions;
export const store=configureStore({reducer:{cart:cart.reducer,wishlist:wishlist.reducer,filters:filters.reducer}});
store.subscribe(()=>{const s=store.getState();localStorage.setItem('chroma-cart',JSON.stringify(s.cart));localStorage.setItem('chroma-wishlist',JSON.stringify(s.wishlist));});
