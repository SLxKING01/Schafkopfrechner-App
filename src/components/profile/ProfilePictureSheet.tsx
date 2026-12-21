import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import {
  ANIMAL_AVATAR_IDS,
  ANIMAL_AVATAR_LABELS,
  PROFILE_ACCENT_LABELS,
  PROFILE_ACCENTS,
} from '../../constants/profileCustomization';
import { authColors as c, authRadius, authSpacing as sp } from '../../theme';
import { authTypography } from '../../theme/typography';
import type {
  AnimalAvatarId,
  ProfileAccentId,
  ProfileFields,
} from '../../types/profile';
import { GoldButton } from '../auth/GoldButton';
import { AnimalAvatar } from '../game/AnimalAvatar';
import { AppButton } from '../ui/AppButton';
import { AppText } from '../ui/AppText';
import { InteractionSheet } from '../ui/InteractionSheet';
import { ProfileAvatar } from './ProfileAvatar';

type Kind = ProfileFields['avatarKind'];

const KINDS: { id: Kind; title: string }[] = [
  { id: 'photo', title: 'Foto' },
  { id: 'animal', title: 'Tier' },
  { id: 'none', title: 'Keins' },
];

/**
 * Bottom sheet for the profile picture: photo, animal (with colour) or
 * nothing. The choice only reaches the draft with „Übernehmen“; a picked
 * photo is taken over at once.
 */
export function ProfilePictureSheet({
  visible,
  fields,
  photoUri,
  disabled,
  picking,
  deviceLook,
  onChoosePhoto,
  onApply,
  onClose,
}: {
  visible: boolean;
  fields: ProfileFields;
  photoUri?: string;
  disabled: boolean;
  picking: boolean;
  /** Animal and colour once chosen on this device, offered if no picture is set. */
  deviceLook?: { avatarId: AnimalAvatarId; accentId: ProfileAccentId } | null;
  onChoosePhoto: () => Promise<boolean>;
  onApply: (fields: Partial<ProfileFields>) => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<Kind>(fields.avatarKind);
  const [animalId, setAnimalId] = useState<AnimalAvatarId>(
    fields.animalId ?? deviceLook?.avatarId ?? ANIMAL_AVATAR_IDS[0],
  );
  const [accentId, setAccentId] = useState<ProfileAccentId>(fields.accentId);
  const hasPhoto = !!photoUri || !!fields.photoPath;

  async function pickPhoto() {
    setKind('photo');
    if (await onChoosePhoto()) onClose();
  }

  function apply() {
    if (kind === 'animal')
      onApply({ avatarKind: 'animal', animalId, accentId, photoPath: null });
    else if (kind === 'none')
      onApply({ avatarKind: 'none', animalId: null, photoPath: null });
    else if (hasPhoto) onApply({ avatarKind: 'photo' });
    onClose();
  }

  const preview: ProfileFields = {
    ...fields,
    avatarKind: kind,
    animalId: kind === 'animal' ? animalId : fields.animalId,
    accentId: kind === 'animal' ? accentId : fields.accentId,
  };

  return (
    <InteractionSheet visible={visible} onClose={onClose}>
      <ScrollView contentContainerStyle={s.content}>
        <AppText accessibilityRole="header" style={s.title}>
          Profilbild
        </AppText>
        <View style={s.preview}>
          <ProfileAvatar
            profile={preview}
            previewUri={kind === 'photo' ? photoUri : undefined}
            size={88}
          />
        </View>
        <View accessibilityRole="tablist" style={s.tabs}>
          {KINDS.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityLabel={item.title}
              accessibilityState={{ selected: kind === item.id, disabled }}
              disabled={disabled}
              onPress={() =>
                item.id === 'photo' ? void pickPhoto() : setKind(item.id)
              }
              style={[s.tab, kind === item.id && s.tabSelected]}
            >
              <AppText
                style={[s.tabText, kind === item.id && s.tabTextSelected]}
              >
                {item.id === 'photo' && picking ? 'Lädt …' : item.title}
              </AppText>
            </Pressable>
          ))}
        </View>
        {kind === 'photo' ? (
          <AppButton
            title={hasPhoto ? 'Anderes Foto' : 'Foto wählen'}
            variant="secondary"
            disabled={disabled}
            onPress={() => void pickPhoto()}
          />
        ) : null}
        {kind === 'animal' ? (
          <>
            <View style={s.animals}>
              {ANIMAL_AVATAR_IDS.map((id) => (
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  accessibilityLabel={`Tieravatar ${ANIMAL_AVATAR_LABELS[id]}`}
                  accessibilityState={{ selected: animalId === id }}
                  disabled={disabled}
                  onPress={() => setAnimalId(id)}
                  style={[s.animal, animalId === id && s.animalSelected]}
                >
                  <AnimalAvatar
                    animalId={id}
                    accentColor={PROFILE_ACCENTS[accentId]}
                  />
                </Pressable>
              ))}
            </View>
            <View style={s.swatches}>
              {(Object.keys(PROFILE_ACCENTS) as ProfileAccentId[]).map((id) => (
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  accessibilityLabel={`Akzentfarbe ${PROFILE_ACCENT_LABELS[id]}`}
                  accessibilityState={{ selected: accentId === id }}
                  disabled={disabled}
                  onPress={() => setAccentId(id)}
                  style={[
                    s.swatch,
                    {
                      backgroundColor: PROFILE_ACCENTS[id],
                      borderColor: accentId === id ? c.gold : c.borderSoft,
                    },
                  ]}
                />
              ))}
            </View>
          </>
        ) : null}
        <GoldButton
          title="Übernehmen"
          disabled={disabled || (kind === 'photo' && !hasPhoto)}
          onPress={apply}
        />
      </ScrollView>
    </InteractionSheet>
  );
}

const s = StyleSheet.create({
  content: {
    gap: sp.md,
    paddingBottom: sp.xxl,
    paddingHorizontal: sp.lgPlus,
    paddingTop: sp.sm,
  },
  title: {
    color: c.textPrimary,
    fontSize: authTypography.subtitle,
    fontWeight: '800',
  },
  preview: { alignItems: 'center' },
  tabs: {
    backgroundColor: c.surfaceElevated,
    borderColor: c.borderSoft,
    borderRadius: authRadius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    padding: 4,
  },
  tab: {
    alignItems: 'center',
    borderRadius: authRadius.pill,
    flex: 1,
    justifyContent: 'center',
    minHeight: 40,
  },
  tabSelected: { backgroundColor: c.gold },
  tabText: {
    color: c.textSecondary,
    fontSize: authTypography.label,
    fontWeight: '700',
  },
  tabTextSelected: { color: c.onGold },
  animals: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: sp.sm,
    justifyContent: 'center',
  },
  animal: {
    alignItems: 'center',
    borderColor: 'transparent',
    borderRadius: authRadius.lg,
    borderWidth: 2,
    justifyContent: 'center',
    minHeight: 56,
    minWidth: 56,
    padding: sp.xs,
  },
  animalSelected: { borderColor: c.gold },
  swatches: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: sp.sm,
    justifyContent: 'center',
  },
  swatch: { borderRadius: 20, borderWidth: 3, height: 40, width: 40 },
});
