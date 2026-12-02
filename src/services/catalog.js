import { supabase } from '../lib/supabase';

export function mapCatalogProduct(row) {
  const firstImage = row.product_images?.slice().sort((a, b) => a.display_order - b.display_order)[0];
  const image = firstImage && supabase
    ? supabase.storage.from('product-media').getPublicUrl(firstImage.storage_path).data.publicUrl
    : '';
  return {
    id: row.id,
    name: row.name,
    brand: row.brands?.name ?? 'Independent brand',
    category: row.categories?.name ?? 'Uncategorized',
    price: Number(row.sale_price ?? row.price),
    old: row.sale_price ? Number(row.price) : null,
    rating: Number(row.rating ?? 0),
    reviews: Number(row.review_count ?? 0),
    tag: row.is_featured ? 'FEATURED' : '',
    shade: row.product_variants?.filter(v => v.is_active).map(v => [v.color, v.size].filter(Boolean).join(' · ')).filter(Boolean).join(', ') || 'Standard',
    color: row.product_variants?.find(v => v.color_hex)?.color_hex ?? '#d8c6bc',
    image,
  };
}

export async function fetchPublishedProducts() {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured') };
  const { data, error } = await supabase
    .from('products')
    .select('id,name,price,sale_price,rating,review_count,is_featured,brands(name),categories(name),product_images(storage_path,display_order),product_variants(size,color,color_hex,is_active)')
    .eq('status', 'published')
    .order('created_at', { ascending: false });
  return { data: data?.map(mapCatalogProduct) ?? null, error };
}

export async function fetchVisibleCategories() {
  if (!supabase) return { data: null, error: new Error('Supabase is not configured') };
  const { data, error } = await supabase.from('categories')
    .select('id,name,slug,description,image_path,display_order')
    .eq('is_visible', true)
    .order('display_order', { ascending: true });
  const colors=['#f3e2db','#e9e3ee','#e7e8dc','#e9dfd5','#dcebe5','#f7e3df','#eee3d4','#e5e7e8','#e9ddda','#e7e2ed'];
  const icons=['♙','♡','✿','♧','↗','✳','✦','◇','❋','◒'];
  return { data: data?.map((category,index)=>({...category,color:colors[index%colors.length],icon:icons[index%icons.length]})) ?? null, error };
}
