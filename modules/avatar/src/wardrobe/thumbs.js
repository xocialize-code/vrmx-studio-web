// The closet's own pictures of its clothes, as addresses for the page.
import { onScopeDispose, ref, watch } from 'vue';

/** clothes: () => the store's state.clothes; picture: a path in the character's file → its bytes. → a ref of { item's id: address } */
export function closetThumbs(clothes, picture) {
  const urls = ref(/** @type {Record<string, string>} */ ({}));
  const drop = () => { for (const u of Object.values(urls.value)) URL.revokeObjectURL(u); };
  // keyed on the model too: an item updated in place keeps its picture's path, with a new picture there
  watch(() => clothes().map((c) => `${c.id}:${c.thumbnail}:${c.model}`).join(), () => {
    drop();
    urls.value = Object.fromEntries(clothes().flatMap((c) => { const bytes = picture(c.thumbnail); return bytes ? [[c.id, URL.createObjectURL(new Blob([bytes], { type: 'image/png' }))]] : []; }));
  }, { immediate: true });
  onScopeDispose(drop);
  return urls;
}
