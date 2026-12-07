import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { type ComponentRef, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { authColors as c, authRadius, authSpacing as sp } from '../../theme';
import { authTypography } from '../../theme/typography';
import { birthDateInput } from '../../utils/profile';
import { AppButton } from '../ui/AppButton';
import { AppIcon } from '../ui/AppIcon';
import { AppText } from '../ui/AppText';

const MONTHS = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
];
const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const FIRST_YEAR = 1900;
/** Year shown first when no birth date is set yet. */
const DEFAULT_YEAR = 1995;

type CalendarMode = 'days' | 'months' | 'years';

const pad = (value: number) => String(value).padStart(2, '0');
const iso = (year: number, month: number, day: number) =>
  `${year}-${pad(month + 1)}-${pad(day)}`;

/** Days of a month as a Monday-first grid; null marks empty cells. */
export function monthGrid(year: number, month: number) {
  const first = new Date(year, month, 1).getDay();
  const offset = (first + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  return [
    ...Array<null>(offset).fill(null),
    ...Array.from({ length: days }, (_, i) => i + 1),
  ];
}

export function BirthDatePicker({
  value,
  onChange,
  disabled,
  hasError,
  today = new Date(),
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
  hasError?: boolean;
  today?: Date;
}) {
  const yearList = useRef<ComponentRef<typeof ScrollView>>(null);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<CalendarMode>('days');
  const [year, setYear] = useState(DEFAULT_YEAR);
  const [month, setMonth] = useState(0);
  const todayIso = iso(today.getFullYear(), today.getMonth(), today.getDate());
  const lastYear = today.getFullYear();

  function show() {
    if (disabled) return;
    const match = value ? /^(\d{4})-(\d{2})-\d{2}$/.exec(value) : null;
    setYear(match ? Number(match[1]) : DEFAULT_YEAR);
    setMonth(match ? Number(match[2]) - 1 : 0);
    setMode(match ? 'days' : 'years');
    setOpen(true);
  }
  function step(delta: number) {
    const next = new Date(year, month + delta, 1);
    if (next.getFullYear() < FIRST_YEAR || next.getFullYear() > lastYear)
      return;
    setYear(next.getFullYear());
    setMonth(next.getMonth());
  }
  function pick(next: string | null) {
    onChange(next);
    setOpen(false);
  }

  const years = Array.from(
    { length: lastYear - FIRST_YEAR + 1 },
    (_, i) => lastYear - i,
  );
  const atEnd = year === lastYear && month === today.getMonth();
  const atStart = year === FIRST_YEAR && month === 0;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Geburtsdatum"
        accessibilityValue={{ text: birthDateInput(value) || 'Nicht gesetzt' }}
        disabled={disabled}
        onPress={show}
        style={[
          s.field,
          { borderColor: hasError ? c.errorBorder : c.borderGold },
        ]}
      >
        <AppIcon icon={CalendarDays} size="md" color={c.gold} />
        <AppText style={[s.fieldText, !value && s.placeholder]}>
          {birthDateInput(value) || 'Auswählen'}
        </AppText>
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable
          accessibilityLabel="Kalender schließen"
          style={s.backdrop}
          onPress={() => setOpen(false)}
        >
          <Pressable style={s.sheet} onPress={() => {}}>
            <View style={s.header}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Vorheriger Monat"
                disabled={mode !== 'days' || atStart}
                onPress={() => step(-1)}
                style={[s.arrow, (mode !== 'days' || atStart) && s.hidden]}
              >
                <AppIcon icon={ChevronLeft} size="md" color={c.gold} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Monat und Jahr wählen"
                onPress={() => setMode(mode === 'days' ? 'years' : 'days')}
                style={s.title}
              >
                <AppText style={s.titleText}>
                  {mode === 'years'
                    ? 'Jahr'
                    : mode === 'months'
                      ? String(year)
                      : `${MONTHS[month]} ${year}`}
                </AppText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Nächster Monat"
                disabled={mode !== 'days' || atEnd}
                onPress={() => step(1)}
                style={[s.arrow, (mode !== 'days' || atEnd) && s.hidden]}
              >
                <AppIcon icon={ChevronRight} size="md" color={c.gold} />
              </Pressable>
            </View>
            {mode === 'years' ? (
              <ScrollView
                style={s.yearList}
                contentContainerStyle={s.grid}
                ref={yearList}
                onLayout={() =>
                  yearList.current?.scrollTo({
                    y: Math.max(0, Math.floor((lastYear - year) / 4) - 2) * 52,
                    animated: false,
                  })
                }
              >
                {years.map((y) => (
                  <Cell
                    key={y}
                    label={String(y)}
                    width="25%"
                    selected={y === year}
                    onPress={() => {
                      setYear(y);
                      setMode('months');
                    }}
                  />
                ))}
              </ScrollView>
            ) : mode === 'months' ? (
              <View style={s.grid}>
                {MONTHS.map((name, m) => (
                  <Cell
                    key={name}
                    label={name.slice(0, 3)}
                    accessibilityLabel={name}
                    width="33.33%"
                    selected={m === month}
                    disabled={year === lastYear && m > today.getMonth()}
                    onPress={() => {
                      setMonth(m);
                      setMode('days');
                    }}
                  />
                ))}
              </View>
            ) : (
              <View>
                <View style={s.grid}>
                  {WEEKDAYS.map((day) => (
                    <View key={day} style={[s.cell, { width: '14.28%' }]}>
                      <AppText style={s.weekday}>{day}</AppText>
                    </View>
                  ))}
                </View>
                <View style={s.grid}>
                  {monthGrid(year, month).map((day, i) =>
                    day === null ? (
                      <View
                        key={`e${i}`}
                        style={[s.cell, { width: '14.28%' }]}
                      />
                    ) : (
                      <Cell
                        key={day}
                        label={String(day)}
                        accessibilityLabel={`${day}. ${MONTHS[month]} ${year}`}
                        width="14.28%"
                        round
                        selected={value === iso(year, month, day)}
                        disabled={iso(year, month, day) > todayIso}
                        onPress={() => pick(iso(year, month, day))}
                      />
                    ),
                  )}
                </View>
              </View>
            )}
            <View style={s.footer}>
              {value ? (
                <AppButton
                  title="Entfernen"
                  variant="secondary"
                  onPress={() => pick(null)}
                  style={s.footerButton}
                />
              ) : null}
              <AppButton
                title="Schließen"
                variant="secondary"
                onPress={() => setOpen(false)}
                style={s.footerButton}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

function Cell({
  label,
  accessibilityLabel,
  width,
  selected,
  disabled,
  round,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  width: `${number}%`;
  selected: boolean;
  disabled?: boolean;
  round?: boolean;
  onPress: () => void;
}) {
  return (
    <View style={[s.cell, { width }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ selected, disabled: !!disabled }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          s.cellButton,
          round && s.round,
          selected && s.selected,
          pressed && s.pressed,
        ]}
      >
        <AppText
          style={[
            s.cellText,
            selected && s.selectedText,
            disabled && s.disabledText,
          ]}
        >
          {label}
        </AppText>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  field: {
    alignItems: 'center',
    backgroundColor: c.inputFill,
    borderRadius: authRadius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    flexDirection: 'row',
    gap: sp.md,
    minHeight: 58,
    paddingHorizontal: sp.lg,
  },
  fieldText: { color: c.textPrimary, fontSize: authTypography.body },
  placeholder: { color: c.textFaint },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: sp.lg,
    backgroundColor: c.overlay,
  },
  sheet: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 420,
    padding: sp.md,
    gap: sp.sm,
    borderRadius: authRadius.lg,
    borderWidth: 1,
    borderColor: c.borderGold,
    backgroundColor: c.surface,
  },
  header: { flexDirection: 'row', alignItems: 'center' },
  arrow: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hidden: { opacity: 0 },
  title: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleText: {
    color: c.goldHighlight,
    fontSize: authTypography.body,
    fontWeight: '700',
  },
  yearList: { maxHeight: 312 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { height: 52, padding: 3 },
  cellButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: authRadius.md,
  },
  round: { borderRadius: 999 },
  selected: { backgroundColor: c.gold },
  pressed: { backgroundColor: c.selectedSurface },
  cellText: { color: c.textPrimary, fontSize: authTypography.label },
  selectedText: { color: c.onGold, fontWeight: '700' },
  disabledText: { color: c.textFaint },
  weekday: {
    textAlign: 'center',
    lineHeight: 46,
    color: c.textSecondary,
    fontSize: authTypography.caption,
  },
  footer: { flexDirection: 'row', gap: sp.sm, marginTop: sp.xs },
  footerButton: { flex: 1 },
});
