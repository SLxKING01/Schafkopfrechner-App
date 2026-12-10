import { StyleSheet, View } from 'react-native';

import { theme } from '../theme';
import { AppText } from './ui/AppText';
import { CardShuffleLoader } from './ui/CardShuffleLoader';

export function AppLoadingScreen() {
  return (
    <View style={styles.container}>
      <CardShuffleLoader accessibilityLabel="Stammtischrechner wird geladen" />
      <AppText variant="caption">Stammtischrechner wird geladen...</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    backgroundColor: theme.colors.background,
    flex: 1,
    gap: theme.spacing.md,
    justifyContent: 'center',
    padding: theme.spacing.xl,
  },
});
