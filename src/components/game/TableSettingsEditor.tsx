import { Info, Minus, Plus, X } from 'lucide-react-native';
import { memo, useCallback, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  bonusRuleDefinitions,
  gameRuleDefinitions,
  normalizeTableSettings,
  type TableSettingDefinition,
} from '../../constants/tableSettings';
import { stepHaptic } from '../../lib/stepHaptics';
import { authColors } from '../../theme/colors';
import { authRadius, authSpacing } from '../../theme/spacing';
import { authTypography } from '../../theme/typography';
import type {
  BonusRuleId,
  TableGameTypeId,
  TableSettingEntry,
  TableSettings,
  WattenSettings,
} from '../../types/game';
import { parseCustomAmountCents } from '../../utils/customRound';
import { stockMode } from '../../utils/stockRules';
import { AppButton } from '../ui/AppButton';
import { AppIcon } from '../ui/AppIcon';
import { AppSwitch } from '../ui/AppSwitch';
import { AppText } from '../ui/AppText';
import { SwipeDownToClose } from '../ui/SwipeDownToClose';

type TableSettingsEditorProps = {
  settings: TableSettings;
  stockBalanceCents?: number;
  onChange: (settings: TableSettings) => void;
  /** Watten: how this phone shows the columns. Not a rule of the table. */
  sumPoints?: { value: boolean; onChange: (value: boolean) => void };
};

type InfoState = {
  description: string;
  label: string;
  warning?: boolean;
} | null;

type RowDefinition = TableSettingDefinition<TableGameTypeId | BonusRuleId>;

const gameDefinition = (id: TableGameTypeId) =>
  gameRuleDefinitions.find((definition) => definition.id === id)!;
const bonusDefinition = (id: BonusRuleId) =>
  bonusRuleDefinitions.find((definition) => definition.id === id)!;

/** Stoß is entered per round, so its table factor is not offered here. */
const baseGames = (['rufspiel', 'solo'] as const).map(gameDefinition);
const baseBonuses = (
  ['laufende', 'schneider', 'schwarz', 'leger'] as const
).map(bonusDefinition);
const passGames = (['ramsch', 'stock'] as const).map(gameDefinition);
const variantGames = gameRuleDefinitions.filter(
  ({ id }) => !['rufspiel', 'solo', 'ramsch', 'stock'].includes(id),
);

const WATTEN_ROWS = {
  target: {
    id: 'targetPoints',
    label: 'Zielpunkte',
    description:
      'Die Partie endet, sobald ein Paar so viele Punkte erreicht. Üblich sind 13 oder 15.',
  },
  tension: {
    id: 'tensionAt',
    label: 'Gespannt',
    description:
      'Ab diesem Punktestand ist ein Paar gespannt und darf nicht mehr bieten. Üblich ist Ziel − 2.',
  },
  tensionMark: {
    id: 'tensionMark',
    label: 'Gespannt-Strich',
    description:
      'Automatisch: Die App zieht den Strich, sobald ein Paar gespannt ist. Von Hand: Ihr setzt ihn selbst; der Knopf dafür erscheint erst, wenn ein Paar gespannt sein kann. Für den Retourschneider zählt dann der gesetzte Strich.',
  },
  stake: {
    id: 'stakePerLoser',
    label: 'Betrag',
    description:
      'Jeder Verlierer zahlt diesen Betrag pro Partie, jeder Gewinner erhält ihn. Schneider und Retourschneider vervielfachen ihn. Vor jeder Partie lässt er sich für diese eine Partie erhöhen.',
  },
  schneider: {
    id: 'schneider',
    label: 'Schneider',
    description:
      'Die Verlierer haben bei Partie-Ende 0 Punkte. Der Betrag wird mit dem Faktor multipliziert.',
  },
  retourSchneider: {
    id: 'retourSchneider',
    label: 'Retourschneider',
    description:
      'Ein Paar war gespannt, als das andere noch 0 Punkte hatte, und das Paar mit 0 gewinnt die Partie noch. Der Betrag wird mit dem Faktor multipliziert.',
  },
};
const WATTEN_MAX_TARGET = 51;

/** Next Watten rules after one row changed; keeps gespannt below the target. */
function nextWattenSettings(
  current: WattenSettings,
  change: Partial<WattenSettings>,
): WattenSettings {
  const next = { ...current, ...change };
  if (change.targetPoints !== undefined) {
    next.tensionAt =
      current.tensionAt === current.targetPoints - 2
        ? Math.max(1, change.targetPoints - 2)
        : Math.min(current.tensionAt, change.targetPoints - 1);
  }
  next.stakePerLoser = Math.max(0.1, next.stakePerLoser);
  return next;
}

const MISDEAL_INFO =
  'Vergibt derselbe Geber zweimal hintereinander, zahlt er jedem Mitspieler den Solo-Tarif.';

function formatValue(value: number, mode: TableSettingEntry['mode']) {
  if (mode === 'multiplier') {
    return `×${value.toFixed(0)}`;
  }

  return value.toFixed(2).replace('.', ',');
}

function cloneSettings(settings: TableSettings) {
  return normalizeTableSettings(settings);
}

export const TableSettingsEditor = memo(function TableSettingsEditor({
  settings,
  stockBalanceCents = 0,
  onChange,
  sumPoints,
}: TableSettingsEditorProps) {
  const { fontScale } = useWindowDimensions();
  const safeSettings = useMemo(
    () => normalizeTableSettings(settings),
    [settings],
  );
  const [modeError, setModeError] = useState('');
  const [info, setInfo] = useState<InfoState>(null);
  const mode = stockMode(safeSettings);
  const chooseMode = (nextMode: 'stock' | 'ramsch' | 'off') => {
    if (nextMode !== mode && stockBalanceCents > 0) {
      const description =
        'Der Stock ist noch gefüllt. Ein Wechsel ist erst bei 0,00 € möglich.';
      setModeError(description);
      setInfo({ label: 'Wechsel nicht möglich', description, warning: true });
      return;
    }
    setModeError('');
    onChange({
      ...safeSettings,
      stockStakeConfigured:
        nextMode === 'stock' ? true : safeSettings.stockStakeConfigured,
      games: {
        ...safeSettings.games,
        stock: {
          ...safeSettings.games.stock,
          enabled: nextMode === 'stock',
          value:
            nextMode === 'stock' && safeSettings.stockStakeConfigured === false
              ? safeSettings.games.rufspiel.value
              : safeSettings.games.stock.value,
        },
        ramsch: {
          ...safeSettings.games.ramsch,
          enabled: nextMode === 'ramsch',
        },
      },
    });
  };
  const updateEntry = useCallback(
    (
      group: 'games' | 'bonusRules',
      id: TableGameTypeId | BonusRuleId,
      nextEntry: Partial<TableSettingEntry>,
    ) => {
      const nextSettings = cloneSettings(safeSettings);
      const currentEntry =
        group === 'games'
          ? nextSettings.games[id as TableGameTypeId]
          : nextSettings.bonusRules[id as BonusRuleId];

      if (group === 'games') {
        nextSettings.games[id as TableGameTypeId] = {
          ...currentEntry,
          ...nextEntry,
        };
      } else {
        nextSettings.bonusRules[id as BonusRuleId] = {
          ...currentEntry,
          ...nextEntry,
        };
      }

      if (group === 'games' && id === 'stock' && nextEntry.value !== undefined)
        nextSettings.stockStakeConfigured = true;
      onChange(nextSettings);
    },
    [onChange, safeSettings],
  );

  const row = (
    group: 'games' | 'bonusRules',
    definition: RowDefinition,
    index: number,
    hideToggle = false,
  ) => (
    <SettingRow
      key={definition.id}
      divided={index > 0}
      hideToggle={hideToggle}
      definition={definition}
      entry={
        group === 'games'
          ? safeSettings.games[definition.id as TableGameTypeId]
          : safeSettings.bonusRules[definition.id as BonusRuleId]
      }
      onInfo={() =>
        setInfo({
          description: definition.description,
          label: definition.label,
        })
      }
      onToggle={(enabled) => updateEntry(group, definition.id, { enabled })}
      onValueChange={(value) => updateEntry(group, definition.id, { value })}
    />
  );
  const misdealEnabled = safeSettings.misdealPenaltyEnabled ?? false;
  const watten = safeSettings.watten;
  const changeWatten = (change: Partial<WattenSettings>) =>
    watten &&
    onChange({
      ...safeSettings,
      watten: nextWattenSettings(watten, change),
    });
  const showInfo = (definition: { label: string; description: string }) =>
    setInfo({ label: definition.label, description: definition.description });

  const sections = watten ? (
    <View style={styles.root}>
      <View style={styles.section}>
        <AppText style={styles.sectionTitle}>Partie</AppText>
        <View style={styles.card}>
          <SettingRow
            divided={false}
            hideToggle
            points={{ min: 3, max: WATTEN_MAX_TARGET }}
            definition={WATTEN_ROWS.target}
            entry={{
              enabled: true,
              value: watten.targetPoints,
              mode: 'multiplier',
            }}
            onInfo={() => showInfo(WATTEN_ROWS.target)}
            onToggle={() => undefined}
            onValueChange={(value) => changeWatten({ targetPoints: value })}
          />
          <SettingRow
            divided
            hideToggle
            points={{ min: 1, max: watten.targetPoints - 1 }}
            definition={WATTEN_ROWS.tension}
            entry={{
              enabled: true,
              value: watten.tensionAt,
              mode: 'multiplier',
            }}
            onInfo={() => showInfo(WATTEN_ROWS.tension)}
            onToggle={() => undefined}
            onValueChange={(value) => changeWatten({ tensionAt: value })}
          />
          <View style={[styles.row, styles.rowDivider]}>
            <View style={styles.rowLine}>
              <Pressable
                accessibilityLabel={`Info zu ${WATTEN_ROWS.tensionMark.label}`}
                accessibilityRole="button"
                onPress={() => showInfo(WATTEN_ROWS.tensionMark)}
                style={({ pressed }) => [
                  styles.nameButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text numberOfLines={1} style={styles.rowLabel}>
                  {WATTEN_ROWS.tensionMark.label}
                </Text>
                <AppIcon icon={Info} size="sm" color={INFO_ICON_COLOR} />
              </Pressable>
            </View>
            <View
              style={[
                styles.markChoices,
                fontScale >= 1.3 && styles.modeChoicesStacked,
              ]}
            >
              {(
                [
                  ['auto', 'Automatisch'],
                  ['manual', 'Von Hand'],
                ] as const
              ).map(([id, label]) => {
                const checked = (watten.tensionMark ?? 'auto') === id;
                return (
                  <Pressable
                    key={id}
                    testID={`watten-mark-${id}`}
                    accessibilityRole="radio"
                    accessibilityLabel={`Gespannt-Strich ${label}`}
                    accessibilityState={{ checked }}
                    aria-checked={checked}
                    onPress={() => changeWatten({ tensionMark: id })}
                    style={[
                      styles.modeChoice,
                      fontScale < 1.3 && styles.modeChoiceFlex,
                      checked && styles.modeChoiceActive,
                    ]}
                  >
                    <AppText
                      style={[
                        styles.modeChoiceText,
                        checked && styles.modeChoiceTextActive,
                      ]}
                    >
                      {label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>
          {sumPoints ? (
            <View style={[styles.row, styles.rowDivider, styles.rowLine]}>
              <AppSwitch
                accessibilityLabel="Punkte aufsummieren"
                {...switchColors}
                value={sumPoints.value}
                onValueChange={sumPoints.onChange}
              />
              <Text style={styles.rowLabel}>Punkte aufsummieren</Text>
            </View>
          ) : null}
        </View>
      </View>
      <View style={styles.section}>
        <AppText style={styles.sectionTitle}>Abrechnung</AppText>
        <View style={styles.card}>
          <SettingRow
            divided={false}
            hideToggle
            definition={WATTEN_ROWS.stake}
            entry={{
              enabled: true,
              value: watten.stakePerLoser,
              mode: 'price',
            }}
            onInfo={() => showInfo(WATTEN_ROWS.stake)}
            onToggle={() => undefined}
            onValueChange={(value) => changeWatten({ stakePerLoser: value })}
          />
          {(['schneider', 'retourSchneider'] as const).map((id) => (
            <SettingRow
              key={id}
              divided
              definition={WATTEN_ROWS[id]}
              entry={watten[id]}
              onInfo={() => showInfo(WATTEN_ROWS[id])}
              onToggle={(enabled) =>
                changeWatten({ [id]: { ...watten[id], enabled } })
              }
              onValueChange={(value) =>
                changeWatten({ [id]: { ...watten[id], value } })
              }
            />
          ))}
        </View>
      </View>
    </View>
  ) : null;

  return (
    <>
      {sections ?? (
        <View style={styles.root}>
          <View style={styles.section}>
            <AppText style={styles.sectionTitle}>Grundeinstellungen</AppText>
            <View style={styles.card}>
              {baseGames.map((definition, index) =>
                row('games', definition, index),
              )}
              {baseBonuses.map((definition, index) =>
                row('bonusRules', definition, baseGames.length + index),
              )}
            </View>
          </View>
          <View style={styles.section}>
            <AppText style={styles.sectionTitle}>
              Wenn alle weiter sagen
            </AppText>
            <View style={styles.card}>
              <View
                style={[
                  styles.modeChoices,
                  fontScale >= 1.3 && styles.modeChoicesStacked,
                ]}
              >
                {(
                  [
                    ['stock', 'Stock'],
                    ['ramsch', 'Ramsch'],
                    ['off', 'Beides aus'],
                  ] as const
                ).map(([id, label]) => (
                  <Pressable
                    key={id}
                    accessibilityRole="radio"
                    accessibilityLabel={`Weiter-Regel ${label}`}
                    accessibilityState={{ checked: mode === id }}
                    aria-checked={mode === id}
                    onPress={() => chooseMode(id)}
                    style={[
                      styles.modeChoice,
                      fontScale < 1.3 && styles.modeChoiceFlex,
                      mode === id && styles.modeChoiceActive,
                    ]}
                  >
                    <AppText
                      style={[
                        styles.modeChoiceText,
                        mode === id && styles.modeChoiceTextActive,
                      ]}
                    >
                      {label}
                    </AppText>
                  </Pressable>
                ))}
              </View>
              {stockBalanceCents > 0 || modeError || mode === 'stock' ? (
                <View style={styles.modeNotes}>
                  {stockBalanceCents > 0 ? (
                    <AppText style={styles.infoDescription}>
                      Stock:{' '}
                      {(stockBalanceCents / 100).toFixed(2).replace('.', ',')} €
                      · Wechsel erst bei leerem Stock.
                    </AppText>
                  ) : null}
                  {modeError ? (
                    <AppText
                      accessibilityRole="alert"
                      style={styles.infoDescription}
                    >
                      {modeError}
                    </AppText>
                  ) : null}
                  {mode === 'stock' ? (
                    <AppText style={styles.infoDescription}>
                      Einsatz pro Spieler. Beim Speichern wählst du, ob neue
                      Tarife nur ab jetzt oder auch für bisherige Spiele gelten.
                    </AppText>
                  ) : null}
                </View>
              ) : null}
              {passGames.map((definition) => row('games', definition, 1, true))}
            </View>
          </View>
          <View style={styles.section}>
            <AppText style={styles.sectionTitle}>
              Weitere Spielvarianten
            </AppText>
            <View style={styles.card}>
              {variantGames.map((definition, index) =>
                row('games', definition, index),
              )}
            </View>
          </View>
          <View style={styles.section}>
            <AppText style={styles.sectionTitle}>Sonstiges</AppText>
            <View style={styles.card}>
              <View style={[styles.row, styles.rowLine]}>
                <AppSwitch
                  accessibilityLabel="Strafe bei zweimaligem Vergeben"
                  {...switchColors}
                  value={misdealEnabled}
                  onValueChange={(next) =>
                    onChange({ ...safeSettings, misdealPenaltyEnabled: next })
                  }
                />
                <Pressable
                  accessibilityLabel="Info zu Strafe bei zweimaligem Vergeben"
                  accessibilityRole="button"
                  onPress={() =>
                    setInfo({
                      description: MISDEAL_INFO,
                      label: 'Strafe bei zweimaligem Vergeben',
                    })
                  }
                  style={({ pressed }) => [
                    styles.nameButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.rowLabel,
                      !misdealEnabled && styles.labelDisabled,
                    ]}
                  >
                    Strafe bei 2× Vergeben
                  </Text>
                  <AppIcon icon={Info} size="sm" color={INFO_ICON_COLOR} />
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      )}
      <Modal
        animationType="fade"
        onRequestClose={() => setInfo(null)}
        transparent
        visible={info !== null}
      >
        <SafeAreaView
          style={[styles.modalRoot, info?.warning && styles.warningRoot]}
        >
          <Pressable
            accessible={false}
            importantForAccessibility="no"
            onPress={() => setInfo(null)}
            style={styles.modalBackdrop}
          />
          {info?.warning ? (
            <View style={styles.warningDialog} accessibilityViewIsModal>
              <ScrollView
                style={styles.warningScroll}
                contentContainerStyle={styles.warningContent}
              >
                <AppText accessibilityRole="header" style={styles.warningTitle}>
                  {info.label}
                </AppText>
                <AppText
                  accessibilityRole="alert"
                  style={styles.warningDescription}
                >
                  {info.description}
                </AppText>
              </ScrollView>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Verstanden"
                onPress={() => setInfo(null)}
                style={({ pressed }) => [
                  styles.warningConfirm,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <AppText style={styles.warningConfirmText}>Verstanden</AppText>
              </Pressable>
            </View>
          ) : (
            <SwipeDownToClose
              key={info?.label}
              onClose={() => setInfo(null)}
              style={styles.infoSheet}
            >
              <View style={styles.infoHeader}>
                <View style={styles.infoHeading}>
                  <AppText style={styles.infoKicker}>
                    {info?.warning ? 'Warnung' : 'Regelinfo'}
                  </AppText>
                  <AppText style={styles.infoTitle}>{info?.label}</AppText>
                </View>
                <Pressable
                  accessibilityLabel={
                    info?.warning ? 'Warnung schließen' : 'Info schließen'
                  }
                  accessibilityRole="button"
                  onPress={() => setInfo(null)}
                  style={({ pressed }) => [
                    styles.infoClose,
                    pressed && styles.pressed,
                  ]}
                >
                  <AppIcon
                    icon={X}
                    size="md"
                    weight="strong"
                    color={authColors.goldHighlight}
                  />
                </Pressable>
              </View>
              <AppText
                accessibilityRole={info?.warning ? 'alert' : undefined}
                style={styles.infoDescription}
              >
                {info?.description ?? ''}
              </AppText>
            </SwipeDownToClose>
          )}
        </SafeAreaView>
      </Modal>
    </>
  );
});

const INFO_ICON_COLOR = 'rgba(245, 245, 245, 0.45)';

// Gold when on, like Durchmarsch in the round entry. The off track stays
// light grey: the dark `control` green vanishes on the settings cards.
const switchColors = {
  ios_backgroundColor: authColors.controlSeparator,
  thumbColor: authColors.textPrimary,
  trackColor: {
    false: authColors.controlSeparator,
    true: authColors.gold,
  },
};

const STEP_HIT_SLOP = { top: 4, bottom: 4, left: 4, right: 4 };

type SettingRowProps = {
  divided: boolean;
  hideToggle?: boolean;
  definition: Pick<RowDefinition, 'label'>;
  /** Whole points instead of euro or a factor (Watten target and gespannt). */
  points?: { min: number; max: number };
  entry: TableSettingEntry;
  onInfo: () => void;
  onToggle: (enabled: boolean) => void;
  onValueChange: (value: number) => void;
};

const SettingRow = memo(function SettingRow({
  divided,
  hideToggle = false,
  definition,
  points,
  entry,
  onInfo,
  onToggle,
  onValueChange,
}: SettingRowProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [invalidTariff, setInvalidTariff] = useState(false);
  const isMultiplier = entry.mode === 'multiplier';
  const label = definition.label;
  const editing = entry.enabled && draft !== null;
  // Tariffs go in 10-cent steps; say so while typing instead of rounding silently.
  const draftCents = draft === null ? null : parseCustomAmountCents(draft);
  const roundedDraftCents =
    draftCents === null ? null : Math.round(draftCents / 10) * 10;

  function closeTariffInput() {
    setDraft(null);
    setInvalidTariff(false);
  }

  function confirmTariff() {
    if (draft === null || !entry.enabled) return;
    const cents = parseCustomAmountCents(draft);
    const roundedCents = cents === null ? NaN : Math.round(cents / 10) * 10;
    if (!Number.isSafeInteger(roundedCents)) {
      setInvalidTariff(true);
      return;
    }
    onValueChange(roundedCents / 100);
    closeTariffInput();
  }

  const lowest = points ? points.min : isMultiplier ? 1 : 0;
  const canDecrease = entry.enabled && entry.value > lowest;
  const canIncrease = entry.enabled && (!points || entry.value < points.max);
  const decrease = () => {
    const next = isMultiplier
      ? entry.value - 1
      : Math.max(0, Math.round(entry.value * 100) - 10) / 100;
    stepHaptic(next === lowest);
    onValueChange(next);
  };
  const increase = () => {
    const next = isMultiplier
      ? entry.value + 1
      : (Math.round(entry.value * 100) + 10) / 100;
    stepHaptic(points !== undefined && next === points.max);
    onValueChange(next);
  };
  const value = points
    ? String(entry.value)
    : formatValue(entry.value, entry.mode);

  return (
    <View style={[styles.row, divided && styles.rowDivider]}>
      <View style={styles.rowLine}>
        {!hideToggle ? (
          <AppSwitch
            accessibilityLabel={`${label} aktivieren`}
            {...switchColors}
            value={entry.enabled}
            onValueChange={(enabled) => {
              closeTariffInput();
              onToggle(enabled);
            }}
          />
        ) : null}
        <Pressable
          accessibilityLabel={`Info zu ${label}`}
          accessibilityRole="button"
          onPress={onInfo}
          style={({ pressed }) => [
            styles.nameButton,
            pressed && styles.pressed,
          ]}
        >
          <Text
            numberOfLines={1}
            style={[styles.rowLabel, !entry.enabled && styles.labelDisabled]}
          >
            {label}
          </Text>
          <AppIcon icon={Info} size="sm" color={INFO_ICON_COLOR} />
        </Pressable>
        {editing ? (
          <TextInput
            accessibilityLabel={`${label}: Tarif in Euro`}
            autoFocus
            selectTextOnFocus
            keyboardType="decimal-pad"
            returnKeyType="done"
            value={draft}
            onChangeText={(next) => {
              setDraft(next);
              setInvalidTariff(false);
            }}
            onSubmitEditing={confirmTariff}
            style={[styles.valueBox, styles.valueText, styles.tariffInput]}
          />
        ) : (
          <View
            style={[styles.valueBox, !entry.enabled && styles.valueBoxDisabled]}
          >
            <Pressable
              accessibilityLabel={
                points
                  ? `${label}: einen Punkt weniger`
                  : isMultiplier
                    ? `${label}: Faktor senken`
                    : `${label}: Tarif um 0,10 € senken`
              }
              accessibilityRole="button"
              accessibilityState={{ disabled: !canDecrease }}
              disabled={!canDecrease}
              hitSlop={STEP_HIT_SLOP}
              onPress={decrease}
              style={({ pressed }) => [
                styles.stepButton,
                !canDecrease && styles.stepDisabled,
                pressed && styles.pressed,
              ]}
            >
              <AppIcon
                icon={Minus}
                size="sm"
                color={authColors.goldHighlight}
              />
            </Pressable>
            {isMultiplier ? (
              <View style={styles.valueSlot}>
                <Text
                  accessibilityLabel={
                    points
                      ? `${label}: ${entry.value} Punkte`
                      : `${label}: Faktor ${entry.value}`
                  }
                  style={styles.valueText}
                >
                  {value}
                </Text>
              </View>
            ) : (
              <Pressable
                accessibilityLabel={`${label}: ${value} Euro`}
                accessibilityHint="Tarif per Tastatur bearbeiten"
                accessibilityRole="button"
                accessibilityState={{ disabled: !entry.enabled }}
                disabled={!entry.enabled}
                onPress={() => setDraft(value)}
                style={styles.valueSlot}
              >
                <Text style={styles.valueText}>{value} €</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityLabel={
                points
                  ? `${label}: einen Punkt mehr`
                  : isMultiplier
                    ? `${label}: Faktor erhöhen`
                    : `${label}: Tarif um 0,10 € erhöhen`
              }
              accessibilityRole="button"
              accessibilityState={{ disabled: !canIncrease }}
              disabled={!canIncrease}
              hitSlop={STEP_HIT_SLOP}
              onPress={increase}
              style={({ pressed }) => [
                styles.stepButton,
                !canIncrease && styles.stepDisabled,
                pressed && styles.pressed,
              ]}
            >
              <AppIcon icon={Plus} size="sm" color={authColors.goldHighlight} />
            </Pressable>
          </View>
        )}
      </View>
      {editing ? (
        <View style={styles.tariffInputGroup}>
          {invalidTariff ? (
            <AppText accessibilityRole="alert" style={styles.tariffError}>
              Gib einen gültigen Eurobetrag ein, z. B. 0,30.
            </AppText>
          ) : draftCents !== null &&
            roundedDraftCents !== null &&
            roundedDraftCents !== draftCents ? (
            <AppText accessibilityLiveRegion="polite" style={styles.tariffNote}>
              Tarife gehen in 10-Cent-Schritten: wird{' '}
              {formatValue(roundedDraftCents / 100, entry.mode)} €.
            </AppText>
          ) : null}
          <View style={styles.tariffInputActions}>
            <AppButton
              title="Abbrechen"
              variant="secondary"
              onPress={closeTariffInput}
              style={styles.flex}
            />
            <AppButton
              title="Übernehmen"
              onPress={confirmTariff}
              style={styles.flex}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    gap: authSpacing.xl,
  },
  section: {
    gap: authSpacing.sm,
  },
  sectionTitle: {
    color: authColors.textPrimary,
    fontSize: authTypography.body,
    fontWeight: '900',
    paddingHorizontal: authSpacing.xs,
  },
  card: {
    backgroundColor: 'rgba(245, 245, 245, 0.035)',
    borderColor: 'rgba(245, 245, 245, 0.07)',
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: {
    gap: authSpacing.sm,
    paddingLeft: authSpacing.md,
    paddingRight: authSpacing.sm,
    paddingVertical: authSpacing.xs,
  },
  rowDivider: {
    borderTopColor: 'rgba(245, 245, 245, 0.06)',
    borderTopWidth: 1,
  },
  rowLine: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: authSpacing.sm,
    minHeight: 48,
  },
  nameButton: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    minHeight: 44,
    minWidth: 0,
  },
  rowLabel: {
    color: authColors.textPrimary,
    flexShrink: 1,
    fontSize: authTypography.body,
    fontWeight: '700',
  },
  labelDisabled: {
    color: 'rgba(245, 245, 245, 0.55)',
  },
  modeChoices: {
    flexDirection: 'row',
    gap: authSpacing.sm,
    padding: authSpacing.sm,
  },
  // Under the label, flush with the row content (row pads left md, right sm).
  markChoices: {
    flexDirection: 'row',
    gap: authSpacing.sm,
    paddingRight: authSpacing.xs,
  },
  modeChoicesStacked: {
    flexDirection: 'column',
  },
  modeChoice: {
    alignItems: 'center',
    borderColor: authColors.borderSoft,
    borderRadius: authRadius.md,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 0,
    paddingHorizontal: 4,
    paddingVertical: 10,
  },
  modeChoiceFlex: {
    flex: 1,
  },
  modeChoiceActive: {
    backgroundColor: 'rgba(231, 198, 92, 0.18)',
    borderColor: authColors.goldHighlight,
  },
  modeChoiceText: {
    color: authColors.textSecondary,
    fontSize: authTypography.label,
    textAlign: 'center',
  },
  modeChoiceTextActive: {
    color: authColors.goldHighlight,
  },
  modeNotes: {
    gap: authSpacing.xs,
    paddingBottom: authSpacing.sm,
    paddingHorizontal: authSpacing.md,
  },
  flex: {
    flex: 1,
  },
  tariffInputGroup: {
    gap: authSpacing.sm,
    paddingBottom: authSpacing.sm,
  },
  tariffInput: {
    minHeight: 40,
    paddingHorizontal: authSpacing.sm,
    textAlign: 'right',
    width: 124,
  },
  tariffInputActions: {
    flexDirection: 'row',
    gap: authSpacing.sm,
  },
  tariffError: {
    color: authColors.textPrimary,
  },
  tariffNote: {
    color: authColors.textSecondary,
  },
  valueBox: {
    alignItems: 'center',
    backgroundColor: 'rgba(7, 17, 11, 0.72)',
    borderColor: 'rgba(242, 201, 76, 0.16)',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    height: 40,
  },
  valueBoxDisabled: {
    opacity: 0.45,
  },
  stepButton: {
    alignItems: 'center',
    height: 40,
    justifyContent: 'center',
    width: 36,
  },
  stepDisabled: {
    opacity: 0.35,
  },
  valueSlot: {
    alignItems: 'center',
    height: 40,
    justifyContent: 'center',
    minWidth: 56,
  },
  valueText: {
    color: authColors.textPrimary,
    fontSize: authTypography.label,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
    textAlign: 'center',
  },
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
  },
  infoSheet: {
    backgroundColor: authColors.tableBackgroundMid,
    borderColor: 'rgba(242, 201, 76, 0.18)',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    borderWidth: 1,
    gap: authSpacing.lg,
    paddingBottom: authSpacing.xl,
    paddingHorizontal: authSpacing.xl,
    paddingTop: authSpacing.lg,
  },
  infoHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: authSpacing.sm,
  },
  infoHeading: { flex: 1, minWidth: 0 },
  warningRoot: { justifyContent: 'center', padding: authSpacing.xl },
  warningDialog: {
    width: '100%',
    maxWidth: 360,
    maxHeight: '90%',
    alignSelf: 'center',
    backgroundColor: authColors.tableBackgroundMid,
    borderRadius: authRadius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: authColors.borderSoft,
    padding: authSpacing.xl,
    gap: authSpacing.xl,
  },
  warningScroll: { flexGrow: 0, flexShrink: 1 },
  warningContent: { gap: authSpacing.md },
  warningTitle: {
    color: authColors.textPrimary,
    fontSize: authTypography.subtitle,
    fontWeight: '600',
  },
  warningDescription: {
    color: authColors.textSecondary,
    fontSize: authTypography.label,
    lineHeight: 22,
  },
  warningConfirm: {
    minHeight: 48,
    flexShrink: 0,
    padding: authSpacing.md,
    borderRadius: authRadius.sm,
    backgroundColor: authColors.goldHighlight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  warningConfirmText: {
    color: authColors.onGold,
    fontSize: authTypography.body,
    fontWeight: '600',
  },
  infoKicker: {
    color: authColors.goldHighlight,
    fontSize: authTypography.control,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  infoTitle: {
    color: authColors.textPrimary,
    fontSize: authTypography.metric,
    fontWeight: '900',
    marginTop: 2,
  },
  infoClose: {
    alignItems: 'center',
    backgroundColor: 'rgba(245, 245, 245, 0.07)',
    borderRadius: authRadius.pill,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  infoDescription: {
    color: 'rgba(245, 245, 245, 0.7)',
    fontSize: authTypography.label,
    fontWeight: '700',
    lineHeight: 22,
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.97 }],
  },
});
