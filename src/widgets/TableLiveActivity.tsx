import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  background,
  font,
  foregroundStyle,
  lineLimit,
  monospacedDigit,
  padding,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity } from 'expo-widgets';

import type { LockScreenProps } from './lockScreenTheme';

/**
 * iOS Live Activity for the running table: lock screen banner and
 * Dynamic Island. Runs in the widget runtime: everything it needs comes
 * in through props (see lockScreenTheme), nothing from outside this function.
 */
export default createLiveActivity<LockScreenProps>('RunningTable', (props) => {
  'widget';
  const t = props.theme;
  const toneColor = (tone: string) =>
    tone === 'positive'
      ? t.positive
      : tone === 'negative'
        ? t.negative
        : t.text;
  const chip = (label: string, value: string, gold: boolean) => (
    <VStack
      alignment="leading"
      spacing={0}
      modifiers={[
        padding({ horizontal: t.gapMd, vertical: t.gapSm }),
        background(
          t.chip,
          shapes.roundedRectangle({ cornerRadius: t.radiusChip }),
        ),
      ]}
    >
      <Text modifiers={[font({ size: t.tiny }), foregroundStyle(t.muted)]}>
        {label}
      </Text>
      <Text
        modifiers={[
          font({ size: t.value, weight: 'bold' }),
          foregroundStyle(gold ? t.gold : t.text),
          monospacedDigit(),
          lineLimit(1),
        ]}
      >
        {value}
      </Text>
    </VStack>
  );
  const header = (
    <HStack alignment="firstTextBaseline" spacing={t.gapSm}>
      <Text
        modifiers={[
          font({ size: t.title, weight: 'semibold' }),
          foregroundStyle(t.text),
          lineLimit(1),
        ]}
      >
        {props.tableName}
      </Text>
      <Spacer />
      <Text
        modifiers={[
          font({ size: t.caption }),
          foregroundStyle(t.muted),
          monospacedDigit(),
          lineLimit(1),
        ]}
      >
        {props.raisedStake ? `${props.detail} · ` : props.detail}
      </Text>
      {props.raisedStake ? (
        <Text
          modifiers={[
            font({ size: t.caption }),
            foregroundStyle(t.gold),
            monospacedDigit(),
          ]}
        >
          {props.raisedStake}
        </Text>
      ) : null}
    </HStack>
  );
  const schafkopf = (
    <VStack alignment="leading" spacing={t.gapMd}>
      <HStack alignment="bottom" spacing={t.gapMd}>
        {chip('Geber', props.dealer, true)}
        {props.factor ? chip('Faktor', props.factor, true) : null}
        <Spacer />
        {props.ownLabel ? (
          <VStack alignment="trailing" spacing={0}>
            <Text
              modifiers={[font({ size: t.tiny }), foregroundStyle(t.muted)]}
            >
              {props.ownLabel}
            </Text>
            <Text
              modifiers={[
                font({ size: t.metric, weight: 'bold' }),
                foregroundStyle(toneColor(props.ownTone)),
                monospacedDigit(),
              ]}
            >
              {props.ownAmount}
            </Text>
          </VStack>
        ) : null}
      </HStack>
      {props.lastRound ? (
        <HStack spacing={t.gapSm}>
          <Text
            modifiers={[font({ size: t.caption }), foregroundStyle(t.muted)]}
          >
            Letzte Runde
          </Text>
          <Spacer />
          <Text
            modifiers={[
              font({ size: t.caption, weight: 'bold' }),
              foregroundStyle(toneColor(props.lastRoundTone)),
              lineLimit(1),
            ]}
          >
            {props.lastRound}
          </Text>
        </HStack>
      ) : null}
    </VStack>
  );
  const watten = props.leftScore ? (
    <HStack spacing={t.gapSm}>
      <Text
        modifiers={[
          font({ size: t.caption }),
          foregroundStyle(t.muted),
          lineLimit(1),
        ]}
      >
        {props.leftPair}
      </Text>
      <Spacer />
      <Text
        modifiers={[
          font({ size: t.metric, weight: 'bold' }),
          foregroundStyle(t.text),
          monospacedDigit(),
        ]}
      >
        {`${props.leftScore} : ${props.rightScore}`}
      </Text>
      <Spacer />
      <Text
        modifiers={[
          font({
            size: t.caption,
            weight: props.rightIsOwn ? 'bold' : 'regular',
          }),
          foregroundStyle(props.rightIsOwn ? t.text : t.muted),
          lineLimit(1),
        ]}
      >
        {props.rightPair}
      </Text>
    </HStack>
  ) : null;
  const body = props.mode === 'watten' ? watten : schafkopf;
  const compactValue =
    props.mode === 'watten'
      ? props.leftScore
        ? `${props.leftScore} : ${props.rightScore}`
        : 'Watten'
      : props.detail.replace('Schafkopf · ', '');

  return {
    banner: (
      <VStack
        alignment="leading"
        spacing={t.gapMd}
        modifiers={[padding({ all: t.gapLg }), background(t.surface)]}
      >
        {header}
        {body}
      </VStack>
    ),
    compactLeading: (
      <Text
        modifiers={[
          font({ size: t.caption, weight: 'semibold' }),
          foregroundStyle(t.text),
          monospacedDigit(),
        ]}
      >
        {compactValue}
      </Text>
    ),
    compactTrailing:
      props.mode === 'schafkopf' ? (
        props.ownAmount ? (
          <Text
            modifiers={[
              font({ size: t.caption, weight: 'semibold' }),
              foregroundStyle(toneColor(props.ownTone)),
              monospacedDigit(),
            ]}
          >
            {`${props.ownTone === 'negative' ? '−' : '+'}${props.ownAmount}`}
          </Text>
        ) : (
          <Text
            modifiers={[
              font({ size: t.caption, weight: 'semibold' }),
              foregroundStyle(t.gold),
              lineLimit(1),
            ]}
          >
            {props.dealer}
          </Text>
        )
      ) : (
        <Text modifiers={[font({ size: t.caption }), foregroundStyle(t.muted)]}>
          {props.detail.split(' · ')[0]}
        </Text>
      ),
    minimal: (
      <Text
        modifiers={[
          font({ size: t.tiny, weight: 'bold' }),
          foregroundStyle(t.text),
          monospacedDigit(),
        ]}
      >
        {props.mode === 'watten'
          ? props.leftScore
            ? `${props.leftScore}:${props.rightScore}`
            : 'W'
          : compactValue.replace('Spiel ', '')}
      </Text>
    ),
    expandedLeading: (
      <Text
        modifiers={[
          font({ size: t.value, weight: 'semibold' }),
          foregroundStyle(t.text),
          lineLimit(1),
          padding({ leading: t.gapSm }),
        ]}
      >
        {props.tableName}
      </Text>
    ),
    expandedTrailing: (
      <Text
        modifiers={[
          font({ size: t.caption }),
          foregroundStyle(t.muted),
          monospacedDigit(),
          lineLimit(1),
          padding({ trailing: t.gapSm }),
        ]}
      >
        {props.detail}
      </Text>
    ),
    expandedBottom: body,
  };
});
