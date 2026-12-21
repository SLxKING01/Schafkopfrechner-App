import { useIsFocused } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import * as crypto from 'expo-crypto';
import {
  Check,
  MoreHorizontal,
  QrCode as QrCodeIcon,
  ScanLine,
  Search,
  X,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  SectionList,
  Share,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { AuthBackground } from '../../components/auth/AuthBackground';
import { AuthInput } from '../../components/auth/AuthInput';
import { GoldButton } from '../../components/auth/GoldButton';
import { QrCode } from '../../components/friends/QrCode';
import { ProfileAvatar } from '../../components/profile/ProfileAvatar';
import { AppButton } from '../../components/ui/AppButton';
import { AppIcon } from '../../components/ui/AppIcon';
import { AppText } from '../../components/ui/AppText';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import type { AppStackScreenProps } from '../../navigation/types';
import { assertFriendActor, findFriend } from '../../services/friends/friends';
import {
  canScanFriendCode,
  scanFriendCode,
} from '../../services/friends/scanFriendCode';
import {
  REPORT_DETAILS_MAX,
  REPORT_REASONS,
  reportProfile,
  type ReportReason,
} from '../../services/moderation/reportProfile';
import { useAuthStore } from '../../store/authStore';
import {
  refreshFriends,
  runFriendCommand,
  useFriendsStore,
} from '../../store/friendsStore';
import { authColors as c, authRadius, authSpacing as sp } from '../../theme';
import { authTypography } from '../../theme/typography';
import type {
  FriendAction,
  FriendCommand,
  FriendEntry,
  FriendRelation,
  FriendSearch,
} from '../../types/friends';
import { friendLink } from '../../utils/friendLink';
import {
  extractFriendCode,
  formatFriendCode,
  normalizeFriendCode,
  validFriendCode,
} from '../../utils/friends';

type Mode = 'friends' | 'requests' | 'blocked';
type Confirmation = {
  action: 'remove' | 'block' | 'unblock';
  entry: FriendEntry;
};
export function FriendsScreen({
  navigation,
  route,
}: AppStackScreenProps<'Friends'>) {
  const actor = useAuthStore((state) => state.user?.id);
  const focused = useIsFocused();
  if (!actor)
    return (
      <AuthBackground>
        <View style={s.content}>
          <AppText>Bitte zuerst anmelden.</AppText>
          <GoldButton title="Zurück" onPress={() => navigation.goBack()} />
        </View>
      </AuthBackground>
    );
  return (
    <FriendsContent
      key={actor}
      actor={actor}
      active={focused}
      linkCode={route.params?.code}
      onLinkCodeUsed={() => navigation.setParams({ code: undefined })}
      onBack={() => navigation.goBack()}
    />
  );
}

export function FriendsContent({
  actor,
  active = true,
  linkCode,
  onLinkCodeUsed,
  onBack,
}: {
  actor: string;
  active?: boolean;
  /** Code from a friend link: filled in and searched automatically. */
  linkCode?: string;
  onLinkCodeUsed?: () => void;
  onBack: () => void;
}) {
  const currentActor = useAuthStore((state) => state.user?.id);
  const cache = useFriendsStore();
  const own = cache.ownerId === actor && currentActor === actor;
  const data = own ? cache.state : null;
  const pending = own ? cache.pending : null;
  const busy = own && cache.busy;
  const loading = !own || cache.loading;
  const unavailable =
    !data ||
    loading ||
    busy ||
    !!pending ||
    cache.storageBlocked ||
    currentActor !== actor;
  const [mode, setMode] = useState<Mode>('friends');
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState('');
  const [result, setResult] = useState<FriendSearch | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [canScan] = useState(canScanFriendCode);
  const stopScan = useRef<(() => void) | null>(null);
  useEffect(() => () => stopScan.current?.(), []);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [report, setReport] = useState<{
    entry: FriendEntry;
    reason: ReportReason | null;
    details: string;
    sending: boolean;
    error: string;
  } | null>(null);
  const searchSequence = useRef(0);
  const searchLinkCode = useRef(false);
  const mutationLock = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (!active || currentActor !== actor) return;
    void refreshFriends(actor);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshFriends(actor);
    });
    return () => subscription.remove();
  }, [actor, active, currentActor]);
  function updateCode(value: string) {
    searchSequence.current++;
    setSearching(false);
    setCode(extractFriendCode(value) ?? value);
    setResult(null);
    setSearchError('');
    setNotice('');
  }
  async function search() {
    if (searching || unavailable || !validFriendCode(code)) return;
    const sequence = ++searchSequence.current;
    setSearching(true);
    setSearchError('');
    setResult(null);
    setNotice('');
    try {
      const found = await findFriend(actor, code);
      if (
        alive.current &&
        sequence === searchSequence.current &&
        useAuthStore.getState().user?.id === actor
      )
        setResult(found);
    } catch (reason) {
      if (
        alive.current &&
        sequence === searchSequence.current &&
        useAuthStore.getState().user?.id === actor
      )
        setSearchError(
          reason instanceof Error
            ? reason.message
            : 'Die Suche ist fehlgeschlagen. Bitte erneut versuchen.',
        );
    } finally {
      if (alive.current && sequence === searchSequence.current)
        setSearching(false);
    }
  }
  // A new code from a friend link opens the search with the code filled in.
  const [seenLinkCode, setSeenLinkCode] = useState<string | undefined>();
  if (linkCode !== seenLinkCode) {
    setSeenLinkCode(linkCode);
    if (linkCode && validFriendCode(linkCode)) {
      setMode('friends');
      setAdding(true);
      setCode(formatFriendCode(linkCode));
      setSearching(false);
      setResult(null);
      setSearchError('');
      setNotice('');
    }
  }
  useEffect(() => {
    if (!linkCode || !validFriendCode(linkCode)) return;
    searchLinkCode.current = true;
    onLinkCodeUsed?.();
    // Only a new link code matters, not a new callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkCode]);
  useEffect(() => {
    // Search as soon as the friends list is ready for it.
    if (!searchLinkCode.current || unavailable || !validFriendCode(code))
      return;
    searchLinkCode.current = false;
    void search();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, unavailable]);
  async function shareCode() {
    if (!data) return;
    try {
      await Share.share({
        message: `Füg mich im Stammtischrechner als Freund hinzu:\n${friendLink(data.code)}\n\nOder gib den Code ein: ${formatFriendCode(data.code)}`,
      });
    } catch {
      setNotice(
        'Teilen nicht möglich. Du kannst den Code kopieren und selbst verschicken.',
      );
    }
  }
  /** Scanned code: same path as a friend link, the search runs at once. */
  async function scanCode() {
    setNotice('');
    stopScan.current?.();
    try {
      stopScan.current = await scanFriendCode((outcome) => {
        if (!alive.current || useAuthStore.getState().user?.id !== actor)
          return;
        if (outcome.status === 'code') {
          setMode('friends');
          setAdding(true);
          updateCode(formatFriendCode(outcome.code));
          searchLinkCode.current = true;
        } else
          setNotice(
            outcome.status === 'denied'
              ? 'Ohne Kamera-Zugriff kann die App keinen QR-Code scannen. Du kannst ihn in den iPhone-Einstellungen erlauben oder den Code eintippen.'
              : outcome.status === 'other'
                ? 'Das ist kein Freundescode aus dem Stammtischrechner.'
                : 'Scannen nicht möglich. Du kannst den Code eintippen.',
          );
      });
    } catch {
      setNotice('Scannen nicht möglich. Du kannst den Code eintippen.');
    }
  }
  async function copyCode() {
    if (!data) return;
    try {
      // Keep clipboard invocation in the user gesture, including Safari/WebKit.
      await Clipboard.setStringAsync(formatFriendCode(data.code), {
        android: { isSensitive: true },
      });
      assertFriendActor(actor);
      if (alive.current) {
        // The button itself confirms the copy; screen readers get an announcement.
        setCopied(true);
        if (copiedTimer.current) clearTimeout(copiedTimer.current);
        copiedTimer.current = setTimeout(() => setCopied(false), 2000);
        AccessibilityInfo.announceForAccessibility('Freundescode kopiert.');
      }
    } catch {
      if (alive.current && useAuthStore.getState().user?.id === actor)
        setNotice(
          'Kopieren nicht möglich. Du kannst den angezeigten Code markieren und kopieren.',
        );
    }
  }
  async function act(
    action: FriendAction,
    entry: FriendEntry,
    retry?: FriendCommand,
  ) {
    if (
      mutationLock.current ||
      busy ||
      currentActor !== actor ||
      (!retry && unavailable)
    )
      return;
    mutationLock.current = true;
    setNotice('');
    setSearchError('');
    searchSequence.current++;
    setSearching(false);
    const command: FriendCommand = retry ?? {
      action,
      targetId: entry.profile.id,
      expectedVersion: entry.pairVersion,
      referenceId:
        action === 'unblock'
          ? entry.blockId
          : ['accept', 'decline', 'cancel'].includes(action)
            ? entry.requestId
            : null,
      code: action === 'send' ? normalizeFriendCode(code) : null,
      operationId: crypto.randomUUID(),
    };
    try {
      const outcome = await runFriendCommand(actor, command);
      if (!alive.current || useAuthStore.getState().user?.id !== actor) return;
      if (outcome.success) {
        setConfirmation(null);
        setResult(null);
        setNotice(
          retry
            ? 'Erneut geprüft. Der aktuelle Stand ist geladen.'
            : 'Erledigt. Die Liste ist aktualisiert.',
        );
        if (action === 'send') setMode('requests');
        if (action === 'block') setMode('blocked');
      } else if (
        ['STALE', 'CONTACT_UNAVAILABLE'].includes(outcome.code ?? '')
      ) {
        setConfirmation(null);
        setResult(null);
      }
    } finally {
      mutationLock.current = false;
    }
  }
  async function retryPending() {
    if (!pending || busy || mutationLock.current) return;
    // The old row need no longer exist. Retry the persisted command unchanged.
    const entry = {
      profile: { id: pending.targetId },
      pairVersion: pending.expectedVersion,
    } as FriendEntry;
    await act(pending.action, entry, pending);
  }
  async function sendReport() {
    if (!report?.reason || report.sending) return;
    setReport({ ...report, sending: true, error: '' });
    const outcome = await reportProfile(
      report.entry.profile.id,
      report.reason,
      report.details,
    );
    if (!alive.current) return;
    if (outcome.ok) {
      setReport(null);
      setNotice(
        `Danke, deine Meldung zu ${report.entry.profile.displayName} ist eingegangen. Wir prüfen sie zeitnah. Du kannst den Kontakt zusätzlich blockieren.`,
      );
    } else setReport({ ...report, sending: false, error: outcome.message });
  }
  function openReport(entry: FriendEntry) {
    setReport({ entry, reason: null, details: '', sending: false, error: '' });
  }
  function rowActions(
    entry: FriendEntry,
    relation: FriendRelation | 'blocked',
  ) {
    const actions = mainActions(entry, relation);
    if (relation === 'friend') return actions;
    return (
      <>
        {actions}
        <TextAction
          title="Melden"
          disabled={currentActor !== actor}
          onPress={() => openReport(entry)}
        />
      </>
    );
  }
  // Incoming requests in the list: accept or decline up front, reporting
  // behind the ⋯ button of the card.
  function incomingActions(entry: FriendEntry) {
    return (
      <>
        {mainActions(entry, 'incoming')}
        {openMenu === entry.profile.id ? (
          <View style={s.menu}>
            <TextAction
              title="Melden"
              disabled={currentActor !== actor}
              onPress={() => {
                setOpenMenu(null);
                openReport(entry);
              }}
            />
          </View>
        ) : null}
      </>
    );
  }
  function mainActions(
    entry: FriendEntry,
    relation: FriendRelation | 'blocked',
  ) {
    if (relation === 'none')
      return (
        <GoldButton
          title="Anfrage senden"
          disabled={unavailable}
          onPress={() => act('send', entry)}
        />
      );
    if (relation === 'incoming')
      return (
        <View style={s.buttonRow}>
          <GoldButton
            title="Annehmen"
            compact
            icon={
              <AppIcon
                icon={Check}
                size="sm"
                weight="strong"
                color={c.onGold}
              />
            }
            disabled={unavailable}
            onPress={() => act('accept', entry)}
            style={s.flex}
          />
          <AppButton
            title="Ablehnen"
            variant="secondary"
            icon={<AppIcon icon={X} size="sm" color={c.textPrimary} />}
            disabled={unavailable}
            onPress={() => act('decline', entry)}
            style={[s.flex, s.pill]}
          />
        </View>
      );
    if (relation === 'outgoing')
      return (
        <AppButton
          title="Anfrage zurückziehen"
          variant="secondary"
          disabled={unavailable}
          onPress={() => act('cancel', entry)}
        />
      );
    if (relation === 'blocked')
      return (
        <AppButton
          title="Entblockieren"
          variant="secondary"
          disabled={unavailable}
          onPress={() => setConfirmation({ action: 'unblock', entry })}
        />
      );
    // Friends: rare actions live behind the ⋯ button of the row.
    return openMenu === entry.profile.id ? (
      <View style={s.menu}>
        <TextAction
          title="Freund entfernen"
          disabled={unavailable}
          onPress={() => {
            setOpenMenu(null);
            setConfirmation({ action: 'remove', entry });
          }}
        />
        <TextAction
          title="Melden"
          disabled={currentActor !== actor}
          onPress={() => {
            setOpenMenu(null);
            openReport(entry);
          }}
        />
        <TextAction
          title="Blockieren"
          danger
          disabled={unavailable}
          onPress={() => {
            setOpenMenu(null);
            setConfirmation({ action: 'block', entry });
          }}
        />
      </View>
    ) : null;
  }
  const sections: {
    key: string;
    title: string;
    relation: FriendRelation | 'blocked';
    data: FriendEntry[];
  }[] =
    mode === 'friends'
      ? [
          {
            key: 'friends',
            title: '',
            relation: 'friend',
            data: data?.friends ?? [],
          },
        ]
      : mode === 'blocked'
        ? [
            {
              key: 'blocked',
              title: '',
              relation: 'blocked',
              data: data?.blocked ?? [],
            },
          ]
        : [
            {
              key: 'incoming',
              title: 'Eingehende Anfragen',
              relation: 'incoming',
              data: data?.incoming ?? [],
            },
            {
              key: 'outgoing',
              title: 'Ausgehende Anfragen',
              relation: 'outgoing',
              data: data?.outgoing ?? [],
            },
          ];
  if (currentActor !== actor)
    return (
      <AuthBackground>
        <View style={s.content}>
          <AppText>
            Das Konto hat sich geändert. Bitte die Freunde-Ansicht erneut
            öffnen.
          </AppText>
          <TextAction title="Zurück" onPress={onBack} />
        </View>
      </AuthBackground>
    );
  const incomingCount = data?.incoming.length ?? 0;
  const header = (
    <View style={s.header}>
      <PageHeader title="Freunde" onBack={onBack} />
      {data ? (
        <View style={[s.card, s.codeCard]}>
          {copied ? (
            <View style={s.copiedContent}>
              <AppIcon icon={Check} size="sm" color={c.accentGreen} />
              <AppText style={s.copiedText}>Kopiert</AppText>
            </View>
          ) : (
            <AppText style={s.hint}>Dein Code</AppText>
          )}
          <View style={s.codeRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                copied
                  ? 'Freundescode kopiert'
                  : `Freundescode ${formatFriendCode(data.code)} kopieren`
              }
              onPress={copyCode}
              style={({ pressed }) => [s.flex, pressed && { opacity: 0.7 }]}
            >
              <AppText
                // The web cannot shrink text to fit; let it wrap instead.
                numberOfLines={Platform.OS === 'web' ? undefined : 1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                style={s.code}
              >
                {formatFriendCode(data.code)}
              </AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Freundescode als QR-Code zeigen"
              hitSlop={4}
              onPress={() => setShowQr(true)}
              style={({ pressed }) => [
                s.iconButton,
                pressed && { opacity: 0.8 },
              ]}
            >
              <AppIcon icon={QrCodeIcon} size="md" color={c.goldHighlight} />
            </Pressable>
            <AppButton
              title="Teilen"
              variant="secondary"
              onPress={() => void shareCode()}
              style={s.shareButton}
            />
          </View>
        </View>
      ) : null}
      <GoldButton
        title={adding ? 'Freundessuche schließen' : 'Freund hinzufügen'}
        onPress={() => {
          setAdding(!adding);
          setSearchError('');
        }}
        disabled={loading && !data}
      />
      {adding ? (
        <View style={s.card}>
          <AppText>Vollständiger Freundescode</AppText>
          <AuthInput
            icon={Search}
            accessibilityLabel="Freundescode eingeben"
            placeholder="XXXX-XXXX-XXXX"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={300}
            value={code}
            onChangeText={updateCode}
            editable={!busy && !pending}
            onSubmitEditing={search}
          />
          {code && !validFriendCode(code) ? (
            <AppText style={s.hint}>
              Bitte alle zwölf Zeichen des Codes eingeben.
            </AppText>
          ) : (
            <AppText style={s.hint}>
              Du kannst auch die ganze Nachricht mit dem Code einfügen.
            </AppText>
          )}
          <GoldButton
            title={searching ? 'Kontakt wird gesucht …' : 'Kontakt suchen'}
            loading={searching}
            disabled={searching || unavailable || !validFriendCode(code)}
            onPress={search}
          />
          {canScan ? (
            <AppButton
              title="QR-Code scannen"
              accessibilityLabel="QR-Code eines Freundes scannen"
              variant="secondary"
              icon={
                <AppIcon icon={ScanLine} size="sm" color={c.goldHighlight} />
              }
              onPress={() => void scanCode()}
            />
          ) : null}
          {searchError ? <Notice>{searchError}</Notice> : null}
          {result?.status === 'not_found' ? (
            <AppText style={s.hint}>
              Kein verfügbarer Kontakt für diesen Code gefunden. Bitte prüfe den
              vollständigen Code.
            </AppText>
          ) : null}
          {result?.status === 'self' ? (
            <AppText style={s.hint}>
              Das ist dein eigener Code. Du kannst dir selbst keine Anfrage
              senden.
            </AppText>
          ) : null}
          {result?.status === 'invalid' ? (
            <AppText style={s.hint}>
              Bitte einen gültigen vollständigen Freundescode eingeben.
            </AppText>
          ) : null}
          {result?.entry ? (
            <View style={s.found}>
              <ContactIdentity entry={result.entry} />
              <AppText style={s.hint}>
                {result.relation === 'incoming'
                  ? 'Diese Person hat dir bereits eine Anfrage gesendet. Du kannst sie ausdrücklich annehmen.'
                  : result.relation === 'outgoing'
                    ? 'Deine Anfrage ist bereits offen.'
                    : result.relation === 'friend'
                      ? 'Ihr seid bereits befreundet.'
                      : 'Prüfe Name und Bild, bevor du die Anfrage sendest.'}
              </AppText>
              {rowActions(result.entry, result.relation ?? 'none')}
            </View>
          ) : null}
        </View>
      ) : null}
      <View accessibilityRole="tablist" style={s.tabs}>
        {(['friends', 'requests', 'blocked'] as Mode[]).map((item) => (
          <Pressable
            key={item}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === item }}
            accessibilityLabel={
              item === 'friends'
                ? 'Freundesliste'
                : item === 'requests'
                  ? 'Anfragen'
                  : 'Blockierte Kontakte'
            }
            onPress={() => setMode(item)}
            style={[s.tab, mode === item && s.selected]}
          >
            <AppText
              numberOfLines={1}
              style={[s.tabText, mode === item && s.tabTextSelected]}
            >
              {item === 'friends'
                ? `Freunde ${data?.friends.length ?? 0}`
                : item === 'requests'
                  ? 'Anfragen'
                  : 'Blockiert'}
            </AppText>
            {item === 'requests' && incomingCount ? (
              <View style={s.badge}>
                <AppText style={s.badgeText}>{incomingCount}</AppText>
              </View>
            ) : null}
          </Pressable>
        ))}
      </View>
      {pending ? (
        <View style={s.card}>
          <AppText selectable>
            Eine Änderung ist noch nicht abschließend bestätigt. Prüfe sie
            erneut; weitere Änderungen an Kontakten sind bis dahin gesperrt.
          </AppText>
          <GoldButton
            title="Erneut prüfen"
            disabled={busy}
            loading={busy}
            onPress={retryPending}
          />
        </View>
      ) : null}
      {own && cache.error ? <Notice>{cache.error}</Notice> : null}
      {notice ? <Notice tone="info">{notice}</Notice> : null}
      {loading && !data ? (
        <Notice tone="info">Freunde werden geladen …</Notice>
      ) : null}
    </View>
  );
  return (
    <AuthBackground>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <SectionList<FriendEntry, (typeof sections)[number]>
          sections={data ? sections : []}
          keyExtractor={(item) => item.profile.id}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          stickySectionHeadersEnabled={false}
          contentContainerStyle={s.content}
          ListHeaderComponent={header}
          refreshing={loading && !!data}
          onRefresh={() => refreshFriends(actor)}
          renderSectionHeader={({ section }) => (
            <View style={s.section}>
              {section.title ? (
                <AppText accessibilityRole="header" variant="subtitle">
                  {section.title}
                </AppText>
              ) : null}
              {!section.data.length ? (
                <AppText style={s.hint}>
                  {section.key === 'friends'
                    ? 'Noch keine Freunde. Füge jemanden über seinen Freundescode hinzu.'
                    : section.key === 'blocked'
                      ? 'Du hast keine Kontakte blockiert.'
                      : 'Hier sind gerade keine offenen Anfragen.'}
                </AppText>
              ) : null}
            </View>
          )}
          renderItem={({ item, section, index }) => (
            <View
              style={
                section.relation === 'incoming'
                  ? [s.card, s.incoming]
                  : [
                      s.listRow,
                      index === 0 && s.listFirst,
                      index === section.data.length - 1 && s.listLast,
                    ]
              }
            >
              <View style={s.rowHead}>
                <ContactIdentity
                  entry={item}
                  subtitle={
                    section.relation === 'incoming'
                      ? 'möchte mit dir befreundet sein'
                      : undefined
                  }
                />
                {section.relation === 'friend' ||
                section.relation === 'incoming' ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Aktionen für ${item.profile.displayName}`}
                    accessibilityState={{
                      expanded: openMenu === item.profile.id,
                    }}
                    hitSlop={8}
                    onPress={() =>
                      setOpenMenu(
                        openMenu === item.profile.id ? null : item.profile.id,
                      )
                    }
                    style={s.more}
                  >
                    <AppIcon icon={MoreHorizontal} color={c.textSecondary} />
                  </Pressable>
                ) : null}
              </View>
              {section.relation === 'incoming'
                ? incomingActions(item)
                : rowActions(item, section.relation)}
            </View>
          )}
          ItemSeparatorComponent={ContactSeparator}
        />
      </KeyboardAvoidingView>
      <Modal
        visible={showQr && !!data}
        transparent
        animationType="none"
        onRequestClose={() => setShowQr(false)}
      >
        {data ? (
          <View style={s.modal}>
            <ScrollView
              style={s.dialog}
              contentContainerStyle={[s.card, s.qrCard]}
            >
              <AppText accessibilityRole="header" variant="subtitle">
                Dein Freundescode
              </AppText>
              <View style={s.qrFrame}>
                <QrCode
                  value={friendLink(data.code)}
                  size={232}
                  accessibilityLabel={`QR-Code für den Freundescode ${formatFriendCode(data.code)}`}
                />
              </View>
              <AppText selectable style={s.code}>
                {formatFriendCode(data.code)}
              </AppText>
              <AppText style={[s.hint, s.qrHint]}>
                Dein Freund scannt ihn unter „Freunde“ mit „Scannen“ oder mit
                der Handykamera.
              </AppText>
              <TextAction title="Schließen" onPress={() => setShowQr(false)} />
            </ScrollView>
          </View>
        ) : null}
      </Modal>
      <Modal
        visible={!!confirmation}
        transparent
        animationType="none"
        onRequestClose={() => {
          if (!busy) setConfirmation(null);
        }}
      >
        {confirmation ? (
          <View style={s.modal}>
            <ScrollView style={s.dialog} contentContainerStyle={s.card}>
              <AppText accessibilityRole="header" variant="subtitle">
                {confirmation.action === 'block'
                  ? 'Kontakt blockieren?'
                  : confirmation.action === 'remove'
                    ? 'Freund entfernen?'
                    : 'Kontakt entblockieren?'}
              </AppText>
              <ContactIdentity entry={confirmation.entry} />
              <AppText selectable>
                {confirmation.action === 'block'
                  ? 'Freundschaft und Anfragen werden entfernt, neue Anfragen sind gesperrt. Tischrechte bleiben erhalten.'
                  : confirmation.action === 'remove'
                    ? 'Eine neue Anfrage ist später wieder möglich.'
                    : 'Eine frühere Freundschaft wird nicht wiederhergestellt.'}
              </AppText>
              {own && cache.error ? <Notice>{cache.error}</Notice> : null}
              <GoldButton
                title={
                  pending
                    ? 'Erneut prüfen'
                    : confirmation.action === 'block'
                      ? 'Jetzt blockieren'
                      : confirmation.action === 'remove'
                        ? 'Jetzt entfernen'
                        : 'Jetzt entblockieren'
                }
                loading={busy}
                disabled={busy || cache.storageBlocked}
                onPress={() =>
                  pending
                    ? retryPending()
                    : act(confirmation.action, confirmation.entry)
                }
              />
              <TextAction
                title={pending ? 'Schließen' : 'Abbrechen'}
                disabled={busy}
                onPress={() => setConfirmation(null)}
              />
            </ScrollView>
          </View>
        ) : null}
      </Modal>
      <Modal
        visible={!!report}
        transparent
        animationType="none"
        onRequestClose={() => {
          if (!report?.sending) setReport(null);
        }}
      >
        {report ? (
          <View style={s.modal}>
            <ScrollView
              style={s.dialog}
              contentContainerStyle={s.card}
              keyboardShouldPersistTaps="handled"
            >
              <AppText accessibilityRole="header" variant="subtitle">
                Konto melden
              </AppText>
              <ContactIdentity entry={report.entry} />
              <AppText>
                Was ist das Problem? Wir prüfen die Meldung und entfernen
                unangemessene Inhalte. Die gemeldete Person erfährt nicht, wer
                gemeldet hat.
              </AppText>
              <View accessibilityRole="radiogroup" style={s.reasons}>
                {REPORT_REASONS.map((reason) => (
                  <Pressable
                    key={reason.id}
                    accessibilityRole="radio"
                    accessibilityState={{
                      selected: report.reason === reason.id,
                    }}
                    disabled={report.sending}
                    onPress={() => setReport({ ...report, reason: reason.id })}
                    style={[s.tab, report.reason === reason.id && s.selected]}
                  >
                    <AppText>{reason.label}</AppText>
                  </Pressable>
                ))}
              </View>
              <TextInput
                accessibilityLabel="Beschreibung der Meldung"
                placeholder="Optional: Was ist passiert?"
                placeholderTextColor={c.textFaint}
                multiline
                maxLength={REPORT_DETAILS_MAX}
                editable={!report.sending}
                value={report.details}
                onChangeText={(details) => setReport({ ...report, details })}
                style={s.reportInput}
              />
              {report.error ? (
                <AppText selectable accessibilityRole="alert" style={s.error}>
                  {report.error}
                </AppText>
              ) : null}
              <GoldButton
                title="Meldung senden"
                loading={report.sending}
                disabled={!report.reason || report.sending}
                onPress={() => void sendReport()}
              />
              <TextAction
                title="Abbrechen"
                disabled={report.sending}
                onPress={() => setReport(null)}
              />
            </ScrollView>
          </View>
        ) : null}
      </Modal>
    </AuthBackground>
  );
}
function ContactIdentity({
  entry,
  subtitle,
}: {
  entry: FriendEntry;
  subtitle?: string;
}) {
  return (
    <View style={s.identity}>
      <ProfileAvatar
        profile={entry.profile}
        name={entry.profile.displayName}
        size={44}
      />
      <View style={s.identityText}>
        <AppText selectable style={s.name}>
          {entry.profile.displayName}
        </AppText>
        {subtitle ? <AppText style={s.subtitle}>{subtitle}</AppText> : null}
      </View>
    </View>
  );
}
function ContactSeparator({
  section,
}: {
  section: { relation: FriendRelation | 'blocked' };
}) {
  return section.relation === 'incoming' ? (
    <View style={{ height: sp.md }} />
  ) : null;
}
function TextAction({
  title,
  disabled,
  danger,
  onPress,
}: {
  title: string;
  disabled?: boolean;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      style={[s.action, disabled && { opacity: 0.45 }]}
    >
      <AppText style={danger ? s.dangerText : undefined}>{title}</AppText>
    </Pressable>
  );
}
const s = StyleSheet.create({
  content: {
    padding: sp.lgPlus,
    paddingBottom: sp.xxl,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  header: { gap: sp.md },
  heading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: sp.md,
  },
  card: {
    backgroundColor: c.surfaceElevated,
    borderColor: c.borderSoft,
    borderWidth: 1,
    borderRadius: authRadius.lg,
    padding: sp.lg,
    gap: sp.md,
  },
  code: {
    fontSize: authTypography.body,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: c.gold,
  },
  hint: {
    color: c.textSecondary,
    fontSize: authTypography.caption,
    lineHeight: 20,
  },
  error: { color: c.errorText, lineHeight: 21 },
  tabs: {
    flexDirection: 'row',
    padding: 4,
    gap: 4,
    borderRadius: authRadius.pill,
    backgroundColor: c.surfaceElevated,
    borderWidth: 1,
    borderColor: c.borderSoft,
  },
  tab: {
    flex: 1,
    minHeight: 40,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: authRadius.pill,
    paddingHorizontal: sp.sm,
  },
  selected: { backgroundColor: c.gold },
  tabText: {
    color: c.textSecondary,
    fontSize: authTypography.label,
    fontWeight: '700',
  },
  tabTextSelected: { color: c.onGold },
  badge: {
    minWidth: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: c.goldHighlight,
  },
  badgeText: {
    color: c.onGold,
    fontSize: authTypography.control,
    fontWeight: '800',
    textAlign: 'center',
  },
  codeCard: { borderColor: c.borderGold, gap: sp.xs },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: c.borderGold,
  },
  shareButton: { minHeight: 44, paddingHorizontal: sp.md },
  listRow: {
    backgroundColor: c.surfaceElevated,
    borderColor: c.borderSoft,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: sp.lg,
    paddingVertical: sp.md,
    gap: sp.sm,
  },
  listFirst: {
    borderTopWidth: 1,
    borderTopLeftRadius: authRadius.lg,
    borderTopRightRadius: authRadius.lg,
  },
  listLast: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: authRadius.lg,
    borderBottomRightRadius: authRadius.lg,
  },
  qrCard: { alignItems: 'center' },
  qrFrame: {
    backgroundColor: '#FFFFFF',
    borderRadius: authRadius.md,
    padding: sp.sm,
  },
  qrHint: { textAlign: 'center' },
  buttonRow: { flexDirection: 'row', gap: sp.sm },
  flex: { flex: 1 },
  secondaryButton: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.borderGold,
  },
  secondaryText: { color: c.goldHighlight, fontWeight: '600' },
  copiedButton: {
    backgroundColor: 'rgba(107, 163, 110, 0.18)',
    borderColor: c.accentGreen,
  },
  copiedContent: { flexDirection: 'row', alignItems: 'center', gap: sp.xs },
  copiedText: { color: c.accentGreen, fontWeight: '600' },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  more: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menu: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.borderSoft,
  },
  dangerText: { color: c.errorText },
  section: { paddingVertical: sp.lg, gap: sp.sm },
  identity: {
    flexGrow: 1,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: sp.md,
  },
  identityText: { flex: 1, flexShrink: 1, gap: 2 },
  subtitle: { color: c.textSecondary, fontSize: authTypography.caption },
  incoming: { borderColor: c.borderGold },
  pill: { borderRadius: authRadius.pill },
  name: {
    fontWeight: '600',
    fontSize: authTypography.button,
  },
  actions: { gap: sp.xs },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm },
  reportInput: {
    minHeight: 96,
    borderColor: c.inputBorder,
    borderWidth: 1,
    borderRadius: authRadius.md,
    padding: sp.md,
    color: c.textPrimary,
    fontSize: authTypography.body,
    textAlignVertical: 'top',
  },
  action: { padding: sp.sm, minHeight: 48, justifyContent: 'center' },
  found: { gap: sp.md },
  modal: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: sp.lg,
  },
  dialog: {
    maxHeight: '90%',
    flexGrow: 0,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
});
