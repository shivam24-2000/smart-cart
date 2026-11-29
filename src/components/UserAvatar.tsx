import React, { memo, useMemo } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { avatarSvg, type AvatarConfig } from '../lib/avatar';
import { tr } from '../i18n';

interface Props {
  size: number;
  avatar: AvatarConfig | null;
  /** Fallback when there's no avatar: initial on a coloured circle. */
  initial: string;
  color: string;
  style?: StyleProp<ViewStyle>;
}

/** Profile picture: the user's created avatar, or their initial. */
export const UserAvatar = memo(function UserAvatar({ size, avatar, initial, color, style }: Props) {
  const xml = useMemo(() => (avatar ? avatarSvg(avatar) : null), [avatar]);
  const circle = { width: size, height: size, borderRadius: size / 2, overflow: 'hidden' as const };
  if (xml) {
    return (
      <View style={[circle, style]} accessibilityRole="image" accessibilityLabel={tr('Your avatar')}>
        <SvgXml xml={xml} width={size} height={size} />
      </View>
    );
  }
  return (
    <View style={[circle, { backgroundColor: color, alignItems: 'center', justifyContent: 'center' }, style]}
      accessibilityRole="image" accessibilityLabel={tr('Initial {letter}', { letter: initial })}>
      <Text style={{ color: '#FFFFFF', fontSize: size * 0.42, fontFamily: 'PlusJakartaSans_800ExtraBold' }}>{initial}</Text>
    </View>
  );
});
