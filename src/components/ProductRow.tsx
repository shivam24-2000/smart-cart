import React, { memo, useMemo } from 'react';
import { Text, View } from 'react-native';
import { bestStoreFor, priceSpread } from '../lib/optimizer';
import { rupees } from '../lib/format';
import { ProductImage } from './ProductImage';
import { STORE_IDS } from '../mockData';
import { useCartQty } from '../store/cart';
import { addToCart, removeFromCart } from '../store/cartActions';
import { elevation, makeStyles, radius, space, useTheme } from '../theme';
import type { GroceryItem } from '../types';
import { PressableScale, QtyControl, StoreBadge } from './ui';
import { tr } from '../i18n';

export const ROW_HEIGHT = 176;
export const ROW_GAP = 12;

interface Props {
  item: GroceryItem;
  onOpen: (id: string) => void;
}

export const ProductRow = memo(function ProductRow({ item, onOpen }: Props) {
  const s = useStyles();
  const t = useTheme();
  const qty = useCartQty(item.id); // subscribes to this product only
  const { best, spread } = useMemo(() => ({ best: bestStoreFor(item), spread: priceSpread(item) }), [item]);
  const add = () => addToCart(item.id);
  const remove = () => removeFromCart(item.id);
  const live = item.stores[best.storeId].source === 'live';

  return (
    <PressableScale onPress={() => onOpen(item.id)} style={s.row} scaleTo={0.985} testID="product-row">
      <View style={s.top}>
        <ProductImage product={item} size={88} radius={16} />
        <View style={s.info}>
          <Text style={s.name} numberOfLines={2}>{item.name}</Text>
          <Text style={s.meta} numberOfLines={1}>{item.quantity} · {item.brand}</Text>
          <View style={s.priceRow}>
            <Text style={s.price}>{live ? '' : '~'}{rupees(best.price)}</Text>
            {spread.saving >= 3 && (
              <View style={s.savePill}><Text style={s.saveText}>{tr('Save {amount}', { amount: rupees(spread.saving) })}</Text></View>
            )}
          </View>
        </View>
        <View style={s.qty}><QtyControl qty={qty} onAdd={add} onRemove={remove} /></View>
      </View>

      <View style={s.strip}>
        {STORE_IDS.map((id) => {
          const p = item.stores[id];
          const isBest = id === best.storeId && p.inStock;
          return (
            <View key={id} style={[s.cell, isBest && s.cellBest]}>
              <StoreBadge id={id} size={18} dim={!p.inStock} />
              {p.inStock ? (
                <Text style={[s.cellPrice, isBest && s.cellPriceBest]} numberOfLines={1}>
                  {p.source === 'live' ? '' : '~'}{rupees(p.price)}
                </Text>
              ) : (
                <Text style={s.cellOut}>{tr('Out')}</Text>
              )}
              {isBest && <View style={s.bestTag}><Text style={s.bestTagText}>{tr('BEST')}</Text></View>}
            </View>
          );
        })}
      </View>
    </PressableScale>
  );
});

const useStyles = makeStyles((t) => ({
  row: {
    height: ROW_HEIGHT, marginBottom: ROW_GAP, marginHorizontal: space.lg,
    backgroundColor: t.surface, borderRadius: radius.lg, padding: 14, justifyContent: 'space-between',
    borderWidth: t.dark ? 1 : 0, borderColor: t.border, ...elevation(t, 1),
  },
  top: { flexDirection: 'row', gap: space.md },
  info: { flex: 1, gap: 3, paddingTop: 2 },
  name: { fontSize: 15, fontWeight: '700', color: t.text, lineHeight: 20, letterSpacing: -0.1 },
  meta: { fontSize: 12, color: t.textMuted, fontWeight: '500' },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  price: { fontSize: 18, fontWeight: '800', color: t.text, letterSpacing: -0.3 },
  savePill: { backgroundColor: t.accentSoft, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  saveText: { fontSize: 11, fontWeight: '700', color: t.accent },
  qty: { justifyContent: 'flex-end' },

  strip: { flexDirection: 'row', gap: 6 },
  cell: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5, height: 38,
    borderRadius: radius.sm, backgroundColor: t.surfaceAlt, paddingHorizontal: 6,
    borderWidth: 1.5, borderColor: 'transparent',
  },
  cellBest: { backgroundColor: t.primarySoft, borderColor: t.primary },
  cellPrice: { fontSize: 12, fontWeight: '600', color: t.textMuted, flexShrink: 1 },
  cellPriceBest: { color: t.primary, fontWeight: '800' },
  cellOut: { fontSize: 12, color: t.textSubtle, fontWeight: '500' },
  bestTag: {
    position: 'absolute', top: -8, right: 4, backgroundColor: t.primary, borderRadius: 5,
    paddingHorizontal: 4, paddingVertical: 1,
  },
  bestTagText: { fontSize: 8, fontWeight: '800', color: t.onPrimary, letterSpacing: 0.5 },
}));
