import {
  BottomSheetFlatList,
  BottomSheetTextInput,
  BottomSheetView,
} from '@gorhom/bottom-sheet';
import { Minus, Plus, Search, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { authColors } from '../../theme/colors';
import { authRadius, authSpacing } from '../../theme/spacing';
import { authTypography } from '../../theme/typography';
import type { FriendProfile } from '../../types/profile';
import { ProfileAvatar } from '../profile/ProfileAvatar';
import { AppIcon } from '../ui/AppIcon';
import { AppText } from '../ui/AppText';
import { InteractionSheet } from '../ui/InteractionSheet';

type FriendPickerSheetProps = {
  friends: FriendProfile[];
  maxPlayersReached?: boolean;
  selectedFriendIds: string[];
  visible: boolean;
  onClose: () => void;
  onToggleFriend: (friend: FriendProfile) => void;
};

const colors = {
  card: authColors.tableCard,
  gold: authColors.goldHighlight,
  input: authColors.tableBackgroundMid,
  muted: authColors.textMuted,
  soft: authColors.textFaint,
  text: authColors.textPrimary,
};

export function FriendPickerSheet({
  friends,
  maxPlayersReached = false,
  selectedFriendIds,
  visible,
  onClose,
  onToggleFriend,
}: FriendPickerSheetProps) {
  const [query, setQuery] = useState('');
  const selectedFriendIdSet = useMemo(
    () => new Set(selectedFriendIds),
    [selectedFriendIds],
  );

  const filteredFriends = useMemo(() => {
    const search = query.trim().toLowerCase();

    if (!search) {
      return friends;
    }

    return friends.filter((friend) =>
      friend.username.toLowerCase().includes(search),
    );
  }, [friends, query]);

  return (
    <InteractionSheet visible={visible} onClose={onClose}>
      <BottomSheetView style={{ flex: 1, paddingHorizontal: authSpacing.xl }}>
        <View style={styles.header}>
          <View>
            <AppText style={styles.title}>Freunde hinzufügen</AppText>
            <AppText style={styles.subtitle}>
              Beim Start bekommen sie eine Einladung auf ihren Platz. Erst nach
              dem Annehmen sehen sie den Tisch in ihrer App.
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeButton,
              pressed && styles.pressed,
            ]}
          >
            <AppIcon icon={X} size="md" weight="strong" color={colors.gold} />
          </Pressable>
        </View>

        <View style={styles.searchBox}>
          <AppIcon icon={Search} size="sm" color={colors.soft} />
          <BottomSheetTextInput
            keyboardAppearance="dark"
            onChangeText={setQuery}
            placeholder="Freunde suchen"
            placeholderTextColor={colors.soft}
            selectionColor={colors.gold}
            style={styles.searchInput}
            value={query}
          />
        </View>

        <BottomSheetFlatList<FriendProfile>
          contentContainerStyle={styles.listContent}
          data={filteredFriends}
          keyExtractor={(friend) => friend.id}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            const isSelected = selectedFriendIdSet.has(item.id);
            const isDisabled = maxPlayersReached && !isSelected;

            return (
              <Pressable
                accessibilityLabel={`${item.username} ${
                  isSelected ? 'entfernen' : 'hinzufügen'
                }`}
                accessibilityRole="button"
                accessibilityState={{
                  disabled: isDisabled,
                  selected: isSelected,
                }}
                disabled={isDisabled}
                onPress={() => onToggleFriend(item)}
                style={({ pressed }) => [
                  styles.friendRow,
                  isSelected && {
                    borderColor: item.accentColor,
                    shadowColor: item.accentColor,
                  },
                  isDisabled && styles.friendRowDisabled,
                  pressed && styles.rowPressed,
                ]}
              >
                <View>
                  <ProfileAvatar
                    size={48}
                    profile={{
                      avatarKind: item.avatarKind ?? 'animal',
                      animalId: item.avatarId,
                      accentId: item.accentId ?? 'forestGreen',
                      photoPath: item.photoPath ?? null,
                    }}
                  />
                  {item.isOnline ? <View style={styles.onlineDot} /> : null}
                </View>
                <View style={styles.friendBody}>
                  <Text numberOfLines={1} style={styles.friendName}>
                    {item.username}
                  </Text>
                  <AppText style={styles.friendMeta}>
                    {item.isOnline ? 'Gerade online' : 'Stammtisch-Freund'}
                  </AppText>
                </View>
                <View
                  style={[
                    styles.toggleButton,
                    isSelected && { backgroundColor: item.accentColor },
                    isDisabled && styles.toggleButtonDisabled,
                  ]}
                >
                  {isSelected ? (
                    <AppIcon
                      icon={Minus}
                      size="sm"
                      weight="strong"
                      color={authColors.onGold}
                    />
                  ) : (
                    <AppIcon
                      icon={Plus}
                      size="sm"
                      weight="strong"
                      color={isDisabled ? authColors.textFaint : colors.gold}
                    />
                  )}
                </View>
              </Pressable>
            );
          }}
          showsVerticalScrollIndicator={false}
        />
      </BottomSheetView>
    </InteractionSheet>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  title: {
    color: colors.text,
    fontSize: authTypography.metric,
    fontWeight: '900',
  },
  subtitle: {
    color: colors.muted,
    fontSize: authTypography.caption,
    marginTop: authSpacing.xs,
  },
  closeButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(245, 245, 245, 0.07)',
    borderRadius: authRadius.pill,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }],
  },
  searchBox: {
    alignItems: 'center',
    backgroundColor: colors.input,
    borderColor: 'rgba(242, 201, 76, 0.18)',
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: 'row',
    gap: authSpacing.sm,
    marginTop: authSpacing.lg,
    minHeight: 54,
    paddingHorizontal: authSpacing.lg,
  },
  searchInput: {
    color: colors.text,
    flex: 1,
    fontSize: authTypography.body,
    fontWeight: '700',
  },
  listContent: {
    gap: authSpacing.sm,
    paddingTop: authSpacing.lg,
  },
  friendRow: {
    alignItems: 'center',
    backgroundColor: 'rgba(16, 36, 28, 0.72)',
    borderColor: authColors.borderSoft,
    borderRadius: 24,
    borderWidth: 1,
    flexDirection: 'row',
    gap: authSpacing.md,
    minHeight: 78,
    padding: authSpacing.md,
    shadowOffset: { height: 8, width: 0 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
  },
  rowPressed: {
    opacity: 0.84,
    transform: [{ scale: 0.985 }],
  },
  friendRowDisabled: {
    opacity: 0.45,
  },
  onlineDot: {
    backgroundColor: authColors.accentGreen,
    borderColor: colors.card,
    borderRadius: 999,
    borderWidth: 2,
    bottom: 1,
    height: 13,
    position: 'absolute',
    right: 1,
    width: 13,
  },
  friendBody: {
    flex: 1,
  },
  friendName: {
    color: colors.text,
    fontSize: authTypography.body,
    fontWeight: '900',
  },
  friendMeta: {
    color: colors.soft,
    fontSize: authTypography.control,
    fontWeight: '800',
    marginTop: 3,
  },
  toggleButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(242, 201, 76, 0.12)',
    borderRadius: authRadius.pill,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  toggleButtonDisabled: {
    backgroundColor: authColors.borderSoft,
  },
});
