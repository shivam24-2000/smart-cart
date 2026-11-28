import { Image } from 'expo-image';
import React, { memo, useState } from 'react';
import { StyleProp, Text, View, ViewStyle } from 'react-native';
import { CATEGORY_META, categoryTint } from '../brand';
import { sizedImage } from '../lib/format';
import { useTheme } from '../theme';
import type { GroceryItem } from '../types';

/**
 * Bundled, pre-composed square images for the catalogue (instant, offline, uniform).
 * Products without one fall back to the remote URL, then to the category emoji.
 */
const BUNDLED: Record<string, number> = {
  '1': require('../../assets/products/1.jpg'),
  '2': require('../../assets/products/2.jpg'),
  '3': require('../../assets/products/3.jpg'),
  '4': require('../../assets/products/4.jpg'),
  '5': require('../../assets/products/5.jpg'),
  '6': require('../../assets/products/6.jpg'),
  '7': require('../../assets/products/7.jpg'),
  '8': require('../../assets/products/8.jpg'),
  '9': require('../../assets/products/9.jpg'),
  '10': require('../../assets/products/10.jpg'),
  '11': require('../../assets/products/11.jpg'),
  '12': require('../../assets/products/12.jpg'),
  '13': require('../../assets/products/13.jpg'),
  '14': require('../../assets/products/14.jpg'),
  '15': require('../../assets/products/15.jpg'),
  '16': require('../../assets/products/16.jpg'),
  '17': require('../../assets/products/17.jpg'),
  '18': require('../../assets/products/18.jpg'),
  '19': require('../../assets/products/19.jpg'),
  '20': require('../../assets/products/20.jpg'),
  '21': require('../../assets/products/21.jpg'),
  '22': require('../../assets/products/22.jpg'),
  '23': require('../../assets/products/23.jpg'),
};

interface Props {
  product: Pick<GroceryItem, 'id' | 'image' | 'category'>;
  size: number | '100%';
  radius?: number;
  style?: StyleProp<ViewStyle>;
}

export const ProductImage = memo(function ProductImage({ product, size, radius = 14, style }: Props) {
  const t = useTheme();
  const [failed, setFailed] = useState(false);
  const local = BUNDLED[product.id];
  const box = { width: size, height: size, borderRadius: radius, overflow: 'hidden' as const, backgroundColor: categoryTint(product.category, t.dark) };

  if (!local && (failed || !product.image)) {
    const emoji = (CATEGORY_META[product.category] ?? CATEGORY_META.All).emoji;
    return (
      <View style={[box, { alignItems: 'center', justifyContent: 'center' }, style]} accessibilityIgnoresInvertColors>
        <Text style={{ fontSize: typeof size === 'number' ? size * 0.42 : 56 }}>{emoji}</Text>
      </View>
    );
  }
  return (
    <View style={[box, style]}>
      <Image
        source={local ?? sizedImage(product.image, 400)}
        style={{ width: '100%', height: '100%' }}
        contentFit="cover"
        cachePolicy="memory-disk"
        recyclingKey={product.id}
        transition={local ? 0 : 150}
        onError={() => setFailed(true)}
        accessibilityIgnoresInvertColors
      />
    </View>
  );
});
