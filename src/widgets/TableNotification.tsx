import { Column, Row, Text } from '@expo/ui/jetpack-compose';
import {
  background,
  cornerRadius,
  fillMaxWidth,
  padding,
  paddingAll,
} from '@expo/ui/jetpack-compose/modifiers';
import { createCustomNotification } from 'expo-widgets';

import type { LockScreenProps } from './lockScreenTheme';

/**
 * Android ongoing notification for the running table. Runs in the widget
 * runtime: everything it needs comes in through props (see lockScreenTheme).
 */
export default createCustomNotification<LockScreenProps>(
  'RunningTable',
  (props) => {
    'widget';
    const t = props.theme;
    const toneColor = (tone: string) =>
      tone === 'positive'
        ? t.positive
        : tone === 'negative'
          ? t.negative
          : t.text;
    const header = (
      <Row
        horizontalArrangement="spaceBetween"
        verticalAlignment="center"
        modifiers={[fillMaxWidth()]}
      >
        <Text
          color={t.text}
          maxLines={1}
          overflow="ellipsis"
          style={{ fontSize: t.title, fontWeight: '600' }}
        >
          {props.tableName}
        </Text>
        <Row>
          <Text color={t.muted} maxLines={1} style={{ fontSize: t.caption }}>
            {props.raisedStake ? `${props.detail} · ` : props.detail}
          </Text>
          {props.raisedStake ? (
            <Text color={t.gold} style={{ fontSize: t.caption }}>
              {props.raisedStake}
            </Text>
          ) : null}
        </Row>
      </Row>
    );
    const chip = (label: string, value: string) => (
      <Column
        modifiers={[
          background(t.chip),
          cornerRadius(t.radiusChip),
          padding(t.gapMd, t.gapXs, t.gapMd, t.gapXs),
        ]}
      >
        <Text color={t.muted} style={{ fontSize: t.tiny }}>
          {label}
        </Text>
        <Text
          color={t.gold}
          maxLines={1}
          style={{ fontSize: t.value, fontWeight: '700' }}
        >
          {value}
        </Text>
      </Column>
    );
    const schafkopf = (
      <Column
        verticalArrangement={{ spacedBy: t.gapSm }}
        modifiers={[fillMaxWidth()]}
      >
        <Row
          horizontalArrangement="spaceBetween"
          verticalAlignment="bottom"
          modifiers={[fillMaxWidth()]}
        >
          <Row horizontalArrangement={{ spacedBy: t.gapSm }}>
            {chip('Geber', props.dealer)}
            {props.factor ? chip('Faktor', props.factor) : null}
          </Row>
          {props.ownLabel ? (
            <Column horizontalAlignment="end">
              <Text color={t.muted} style={{ fontSize: t.tiny }}>
                {props.ownLabel}
              </Text>
              <Text
                color={toneColor(props.ownTone)}
                style={{ fontSize: t.metric, fontWeight: '700' }}
              >
                {props.ownAmount}
              </Text>
            </Column>
          ) : null}
        </Row>
        {props.lastRound ? (
          <Row
            horizontalArrangement="spaceBetween"
            modifiers={[fillMaxWidth()]}
          >
            <Text color={t.muted} style={{ fontSize: t.caption }}>
              Letzte Runde
            </Text>
            <Text
              color={toneColor(props.lastRoundTone)}
              maxLines={1}
              overflow="ellipsis"
              style={{ fontSize: t.caption, fontWeight: '700' }}
            >
              {props.lastRound}
            </Text>
          </Row>
        ) : null}
      </Column>
    );
    const watten = props.leftScore ? (
      <Row
        horizontalArrangement="spaceBetween"
        verticalAlignment="center"
        modifiers={[fillMaxWidth()]}
      >
        <Text color={t.muted} maxLines={1} style={{ fontSize: t.caption }}>
          {props.leftPair}
        </Text>
        <Text color={t.text} style={{ fontSize: t.metric, fontWeight: '700' }}>
          {`${props.leftScore} : ${props.rightScore}`}
        </Text>
        <Text
          color={props.rightIsOwn ? t.text : t.muted}
          maxLines={1}
          style={{
            fontSize: t.caption,
            fontWeight: props.rightIsOwn ? '700' : '400',
          }}
        >
          {props.rightPair}
        </Text>
      </Row>
    ) : null;
    // Collapsed (about 64 dp): dealer and own amount in one line.
    const schafkopfCompact = (
      <Row
        horizontalArrangement="spaceBetween"
        verticalAlignment="center"
        modifiers={[fillMaxWidth()]}
      >
        <Row horizontalArrangement={{ spacedBy: t.gapXs }}>
          <Text color={t.muted} style={{ fontSize: t.caption }}>
            Geber
          </Text>
          <Text
            color={t.gold}
            maxLines={1}
            style={{ fontSize: t.caption, fontWeight: '700' }}
          >
            {props.factor ? `${props.dealer} · ${props.factor}` : props.dealer}
          </Text>
        </Row>
        {props.ownLabel ? (
          <Text
            color={toneColor(props.ownTone)}
            style={{ fontSize: t.caption, fontWeight: '700' }}
          >
            {`${props.ownLabel} ${props.ownAmount}`}
          </Text>
        ) : null}
      </Row>
    );
    const card = (compact: boolean) => (
      <Column
        verticalArrangement={{ spacedBy: compact ? t.gapXs : t.gapMd }}
        modifiers={[
          fillMaxWidth(),
          background(t.surface),
          cornerRadius(t.radiusCard),
          paddingAll(compact ? t.gapSm : t.gapMd),
        ]}
      >
        {header}
        {props.mode === 'watten'
          ? watten
          : compact
            ? schafkopfCompact
            : schafkopf}
      </Column>
    );
    return { collapsed: card(true), expanded: card(false) };
  },
);
