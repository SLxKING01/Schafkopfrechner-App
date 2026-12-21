import {
  type NavigationAction,
  usePreventRemove,
} from '@react-navigation/native';
import * as crypto from 'expo-crypto';
import { Pencil } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { AuthBackground } from '../../components/auth/AuthBackground';
import { AuthInput } from '../../components/auth/AuthInput';
import { GoldButton } from '../../components/auth/GoldButton';
import { BirthDatePicker } from '../../components/profile/BirthDatePicker';
import { ProfileAvatar } from '../../components/profile/ProfileAvatar';
import { ProfilePictureSheet } from '../../components/profile/ProfilePictureSheet';
import { AppButton } from '../../components/ui/AppButton';
import { AppIcon } from '../../components/ui/AppIcon';
import { AppText } from '../../components/ui/AppText';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import { useOwnProfile } from '../../hooks/useOwnProfile';
import type { AppStackScreenProps } from '../../navigation/types';
import {
  removeLocalProfilePhoto,
  selectProfilePhoto,
} from '../../services/profile/profilePhoto';
import {
  assertProfileActor,
  readOwnProfile,
  saveOwnProfile,
} from '../../services/profile/profiles';
import {
  keepProfileDraft,
  removeProfileDraft,
  restoreProfileDraft,
} from '../../services/profile/profileStorage';
import { useAuthStore } from '../../store/authStore';
import { useProfileAppearanceStore } from '../../store/profileAppearanceStore';
import { acceptOwnProfile, refreshOwnProfile } from '../../store/profileStore';
import { authColors as c, authRadius, authSpacing as sp } from '../../theme';
import { authTypography } from '../../theme/typography';
import type {
  OwnProfile,
  ProfileDraft,
  ProfileFields,
} from '../../types/profile';
import {
  birthDateInput,
  profileFields,
  validateProfile,
} from '../../utils/profile';

export function EditProfileScreen({
  navigation,
}: AppStackScreenProps<'EditProfile'>) {
  const { profile, error, loading } = useOwnProfile();
  const actor = useAuthStore((state) => state.user?.id);
  const closeRef = useRef<() => void>(() => {});
  const action = useRef<NavigationAction | null>(null);
  const [allowLeave, setAllowLeave] = useState(false);
  usePreventRemove(!allowLeave && !!profile, ({ data }) => {
    action.current = data.action;
    closeRef.current();
  });
  useEffect(() => {
    if (allowLeave) {
      if (action.current) navigation.dispatch(action.current);
      else navigation.goBack();
    }
  }, [allowLeave, navigation]);
  useEffect(() => {
    if (actor) void refreshOwnProfile(actor);
  }, [actor]);
  if (profile)
    return (
      <ProfileEditor
        key={profile.id}
        initialProfile={profile}
        onDone={() => setAllowLeave(true)}
        requestCloseRef={closeRef}
      />
    );
  return (
    <AuthBackground>
      <ScrollView
        contentContainerStyle={s.content}
        contentInsetAdjustmentBehavior="automatic"
      >
        <AppText variant="subtitle">
          {loading
            ? 'Profil wird geladen …'
            : 'Profil konnte nicht geladen werden'}
        </AppText>
        {error ? (
          <AppText selectable accessibilityRole="alert">
            {error}
          </AppText>
        ) : null}
        <GoldButton
          title="Erneut laden"
          disabled={loading || !actor}
          onPress={() => actor && refreshOwnProfile(actor)}
        />
        <GoldButton title="Zurück" onPress={() => navigation.goBack()} />
      </ScrollView>
    </AuthBackground>
  );
}

export function ProfileEditor({
  initialProfile,
  onDone,
  requestCloseRef,
}: {
  initialProfile: OwnProfile;
  onDone: () => void;
  requestCloseRef?: { current: () => void };
}) {
  const actor = initialProfile.id;
  const userId = useAuthStore((state) => state.user?.id);
  const [draft, setDraft] = useState<ProfileDraft>(() => ({
    fields: profileFields(initialProfile),
    version: initialProfile.version,
    operationId: crypto.randomUUID(),
  }));
  const [loading, setLoading] = useState(true);
  const [draftLoadFailed, setDraftLoadFailed] = useState(false);
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');
  const [closeChoice, setCloseChoice] = useState(false);
  const [showPicture, setShowPicture] = useState(false);
  const [conflict, setConflict] = useState<OwnProfile | null>(null);
  const [showConflict, setShowConflict] = useState(false);
  const lock = useRef(false);
  const alive = useRef(true);
  const saved = useRef<OwnProfile | null>(null);
  const oldLook = useProfileAppearanceStore();
  const errors = validateProfile(draft.fields);
  const disabled =
    busy ||
    picking ||
    loading ||
    draftLoadFailed ||
    !!draft.uncertain ||
    userId !== actor;
  const dirty =
    !!draft.photoUri ||
    JSON.stringify(draft.fields) !==
      JSON.stringify(profileFields(initialProfile));
  useEffect(() => {
    alive.current = true;
    void restoreProfileDraft(actor)
      .then((restored) => {
        if (
          !alive.current ||
          useAuthStore.getState().user?.id !== actor ||
          !restored
        )
          return;
        setDraft(restored);
      })
      .catch(() => {
        if (alive.current) {
          setDraftLoadFailed(true);
          setError(
            'Der gespeicherte Entwurf konnte nicht geladen werden. Bitte erneut öffnen, bevor du Änderungen speicherst.',
          );
        }
      })
      .finally(() => {
        if (alive.current) setLoading(false);
      });
    return () => {
      alive.current = false;
    };
  }, [actor, restoreAttempt]);

  function patch(fields: Partial<ProfileFields>, photoUri?: string | null) {
    if (disabled) return;
    setDraft((previous) => ({
      ...previous,
      fields: { ...previous.fields, ...fields },
      operationId: crypto.randomUUID(),
      uncertain: false,
      ...(photoUri !== undefined ? { photoUri: photoUri ?? undefined } : {}),
    }));
    setError('');
  }
  async function choosePhoto(): Promise<boolean> {
    if (disabled || lock.current) return false;
    lock.current = true;
    setPicking(true);
    setError('');
    try {
      const uri = await selectProfilePhoto(actor);
      if (!alive.current || !uri || useAuthStore.getState().user?.id !== actor)
        return false;
      setDraft((previous) => ({
        ...previous,
        photoUri: uri,
        fields: { ...previous.fields, avatarKind: 'photo' },
        operationId: crypto.randomUUID(),
        uncertain: false,
      }));
      return true;
    } catch (reason) {
      if (alive.current)
        setError(
          reason instanceof Error
            ? reason.message
            : 'Das Foto konnte nicht ausgewählt werden.',
        );
      return false;
    } finally {
      lock.current = false;
      if (alive.current) setPicking(false);
    }
  }
  async function save() {
    if (
      lock.current ||
      loading ||
      draftLoadFailed ||
      userId !== actor ||
      (!draft.uncertain && Object.keys(errors).length)
    )
      return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const profile = saved.current ?? (await saveOwnProfile(actor, draft));
      saved.current = profile;
      assertProfileActor(actor);
      acceptOwnProfile(profile);
      await removeProfileDraft(actor);
      removeLocalProfilePhoto(actor, draft.photoUri);
      if (alive.current && useAuthStore.getState().user?.id === actor) onDone();
    } catch (reason) {
      if (!alive.current || useAuthStore.getState().user?.id !== actor) return;
      const failure = reason as { code?: string; mayHaveCommitted?: boolean };
      const uncertain = !!saved.current || failure.mayHaveCommitted === true;
      setDraft((previous) => ({ ...previous, uncertain }));
      if (failure.code === '23505' && !saved.current) {
        setError(
          'Dieser Anzeigename ist schon vergeben. Bitte wähle einen anderen.',
        );
        return;
      }
      setError(
        `${saved.current ? 'Profil gespeichert; der lokale Entwurf konnte noch nicht entfernt werden.' : 'Speichern nicht bestätigt. Deine Eingabe bleibt erhalten.'} ${reason instanceof Error ? reason.message : 'Bitte erneut versuchen.'}${uncertain ? ' Bitte erneut speichern, um den Stand zu bestätigen. Bis dahin ist die Bearbeitung gesperrt.' : ''}`,
      );
      if (failure.code === 'PT409') {
        try {
          const current = await readOwnProfile(actor);
          if (alive.current) setConflict(current);
        } catch {
          /* Retry remains available. */
        }
      }
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function leave(keep: boolean) {
    if (lock.current || userId !== actor) return;
    lock.current = true;
    setBusy(true);
    try {
      if (keep) await keepProfileDraft(actor, draft);
      else {
        await removeProfileDraft(actor);
        removeLocalProfilePhoto(actor, draft.photoUri);
      }
      assertProfileActor(actor);
      onDone();
    } catch {
      if (alive.current)
        setError(
          'Der Entwurf konnte nicht gesichert oder entfernt werden. Bitte erneut versuchen.',
        );
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  function rebase(keep: boolean) {
    if (!conflict || busy) return;
    const fields = keep ? draft.fields : profileFields(conflict);
    if (!keep) removeLocalProfilePhoto(actor, draft.photoUri);
    setDraft({
      fields,
      version: conflict.version,
      operationId: crypto.randomUUID(),
      ...(keep && draft.photoUri ? { photoUri: draft.photoUri } : {}),
    });
    setConflict(null);
    setShowConflict(false);
    setError('');
  }
  const requestClose = () => {
    if (lock.current || loading) return;
    if (dirty || draft.uncertain) setCloseChoice(true);
    else onDone();
  };
  useEffect(() => {
    if (requestCloseRef) requestCloseRef.current = requestClose;
  });
  return (
    <AuthBackground>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.content}
        >
          <PageHeader title="Profil bearbeiten" onBack={requestClose} />
          <View style={s.preview}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Profilbild ändern"
              disabled={disabled}
              onPress={() => setShowPicture(true)}
              style={({ pressed }) => pressed && s.pressed}
            >
              <ProfileAvatar
                profile={draft.fields}
                previewUri={draft.photoUri}
                size={96}
              />
              <View style={s.cameraBadge}>
                <AppIcon
                  icon={Pencil}
                  size="sm"
                  weight="strong"
                  color={c.onGold}
                />
              </View>
            </Pressable>
          </View>
          <AppText style={s.label}>Anzeigename</AppText>
          <AuthInput
            accessibilityLabel="Anzeigename"
            value={draft.fields.displayName}
            editable={!disabled}
            maxLength={80}
            onChangeText={(displayName) => patch({ displayName })}
            hasError={!!errors.displayName}
          />
          {errors.displayName ? (
            <AppText selectable style={s.error}>
              {errors.displayName}
            </AppText>
          ) : null}
          <AppText accessibilityRole="header" style={s.section}>
            Privat <AppText style={s.private}>· nur für dich</AppText>
          </AppText>
          <AppText style={s.label}>Vorname</AppText>
          <AuthInput
            accessibilityLabel="Vorname"
            value={draft.fields.firstName}
            editable={!disabled}
            maxLength={160}
            autoComplete="given-name"
            onChangeText={(firstName) => patch({ firstName })}
          />
          {errors.firstName ? (
            <AppText style={s.error}>{errors.firstName}</AppText>
          ) : null}
          <AppText style={s.label}>Nachname</AppText>
          <AuthInput
            accessibilityLabel="Nachname"
            value={draft.fields.lastName}
            editable={!disabled}
            maxLength={160}
            autoComplete="family-name"
            onChangeText={(lastName) => patch({ lastName })}
          />
          {errors.lastName ? (
            <AppText style={s.error}>{errors.lastName}</AppText>
          ) : null}
          <AppText style={s.label}>Geburtsdatum</AppText>
          <BirthDatePicker
            value={draft.fields.birthDate}
            disabled={disabled}
            hasError={!!errors.birthDate}
            onChange={(birthDate) => patch({ birthDate })}
          />
          {errors.birthDate ? (
            <AppText selectable style={s.error}>
              {errors.birthDate}
            </AppText>
          ) : null}
          {error ? <Notice>{error}</Notice> : null}
          {conflict ? (
            <View style={s.card}>
              <AppText>
                Das Profil wurde auf einem anderen Gerät geändert.
              </AppText>
              <AppButton
                variant="secondary"
                title={
                  showConflict
                    ? 'Serverstand ausblenden'
                    : 'Aktuellen Stand ansehen'
                }
                disabled={busy}
                onPress={() => setShowConflict(!showConflict)}
              />
              {showConflict ? (
                <>
                  <ProfileAvatar profile={conflict} />
                  <AppText selectable>
                    {conflict.displayName}
                    {'\n'}Vorname: {conflict.firstName || '—'}
                    {'\n'}Nachname: {conflict.lastName || '—'}
                    {'\n'}Geburtsdatum:{' '}
                    {birthDateInput(conflict.birthDate) || '—'}
                  </AppText>
                </>
              ) : null}
              <AppButton
                variant="secondary"
                title="Serverstand übernehmen"
                disabled={busy}
                onPress={() => rebase(false)}
              />
              <AppButton
                variant="secondary"
                title="Eigene Änderungen auf diesen Stand anwenden"
                disabled={busy}
                onPress={() => rebase(true)}
              />
            </View>
          ) : null}
          {draftLoadFailed ? (
            <AppButton
              variant="secondary"
              title="Entwurf erneut laden"
              onPress={() => {
                setLoading(true);
                setDraftLoadFailed(false);
                setError('');
                setRestoreAttempt((value) => value + 1);
              }}
            />
          ) : null}
        </ScrollView>
        <View style={s.bottomBar}>
          {!dirty && !draft.uncertain && initialProfile.setupCompleted ? (
            <View accessibilityRole="text" style={s.unchanged}>
              <AppText style={s.unchangedText}>Keine Änderungen</AppText>
            </View>
          ) : (
            <GoldButton
              title={draft.uncertain ? 'Speicherstand prüfen' : 'Speichern'}
              disabled={
                loading ||
                draftLoadFailed ||
                picking ||
                busy ||
                userId !== actor ||
                (!draft.uncertain && Object.keys(errors).length > 0) ||
                !!conflict
              }
              loading={busy}
              onPress={save}
            />
          )}
        </View>
      </KeyboardAvoidingView>
      {showPicture ? (
        <ProfilePictureSheet
          visible
          fields={draft.fields}
          photoUri={draft.photoUri}
          disabled={disabled}
          picking={picking}
          deviceLook={
            initialProfile.avatarKind === 'none' && !initialProfile.photoPath
              ? oldLook
              : null
          }
          onChoosePhoto={choosePhoto}
          onApply={(fields) =>
            patch(fields, fields.avatarKind === 'photo' ? undefined : null)
          }
          onClose={() => setShowPicture(false)}
        />
      ) : null}
      <Modal
        visible={closeChoice}
        transparent
        animationType="none"
        onRequestClose={() => {
          if (!busy) setCloseChoice(false);
        }}
      >
        <View style={s.modal}>
          <ScrollView contentContainerStyle={s.card} style={s.dialog}>
            <AppText accessibilityRole="header" variant="subtitle">
              Änderungen behalten?
            </AppText>
            <AppText>
              {draft.uncertain
                ? 'Die Serverantwort ist unklar. Behalte den Entwurf und prüfe den Speicherstand erneut.'
                : 'Deine Änderungen sind noch nicht gespeichert.'}
            </AppText>
            {error ? <Notice>{error}</Notice> : null}
            <GoldButton
              title="Weiter bearbeiten"
              disabled={busy}
              onPress={() => setCloseChoice(false)}
            />
            <AppButton
              title="Entwurf behalten"
              variant="secondary"
              disabled={busy}
              onPress={() => leave(true)}
            />
            {!draft.uncertain ? (
              <AppButton
                title="Änderungen verwerfen"
                variant="danger"
                disabled={busy}
                onPress={() => leave(false)}
              />
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </AuthBackground>
  );
}

const s = StyleSheet.create({
  content: {
    padding: sp.lgPlus,
    paddingBottom: sp.xxl,
    gap: sp.md,
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  label: {
    color: c.textPrimary,
    fontSize: authTypography.label,
    fontWeight: '700',
  },
  private: {
    color: c.textSecondary,
    fontSize: authTypography.label,
    fontWeight: '400',
  },
  section: {
    color: c.textPrimary,
    fontSize: authTypography.label,
    fontWeight: '700',
    marginTop: sp.md,
  },
  bottomBar: {
    backgroundColor: c.background,
    borderTopColor: c.borderSoft,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: sp.lgPlus,
    paddingVertical: sp.md,
  },
  preview: { alignItems: 'center', paddingVertical: sp.sm },
  pressed: { opacity: 0.8 },
  cameraBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.gold,
    borderWidth: 2,
    borderColor: c.background,
  },
  unchanged: {
    alignItems: 'center',
    borderColor: c.borderSoft,
    borderRadius: authRadius.lg,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 52,
  },
  unchangedText: {
    color: c.textSecondary,
    fontSize: authTypography.body,
    fontWeight: '600',
  },
  error: { color: c.errorText, lineHeight: 21 },
  card: {
    padding: sp.lg,
    gap: sp.md,
    borderRadius: authRadius.lg,
    backgroundColor: c.surfaceElevated,
  },
  modal: {
    flex: 1,
    padding: sp.lg,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
  },
  dialog: {
    maxHeight: '90%',
    flexGrow: 0,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
});
