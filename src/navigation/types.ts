import type { NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { LegalPage } from '../constants/legal';

export type AuthStackParamList = {
  Onboarding: undefined;
  Login: undefined;
  RequestPassword: { email?: string } | undefined;
  Register: undefined;
  Legal: { page: LegalPage };
  MainTabs: NavigatorScreenParams<AppStackParamList> | undefined;
  MatchDayDetails: { matchDayId: string };
};

export type AppStackParamList = {
  ModeSelect: undefined;
  PersonalSettlements: undefined;
  Legal: { page: LegalPage };
  TableInvitations: { tableId?: string; playerId?: string } | undefined;
  Friends: { code?: string } | undefined;
  EditProfile: undefined;
  PayPalMe: undefined;
  RequestPassword: { email?: string; fromAccount: true };
  AppTabs: NavigatorScreenParams<AppTabParamList> | undefined;
  CreateTable: { templateTableId?: string; mode?: 'watten' } | undefined;
  EditTable: undefined;
  /** Rules every new table starts with (gear in the Tische tab). */
  TableDefaults: { game: 'schafkopf' | 'watten' };
  MatchDayDetails: { matchDayId: string };
  ActiveGame: { roundId?: string; quickRound?: true | string } | undefined;
  QuickRound: undefined;
  /** Watten counting screen for the open Watten table. */
  WattenGame: undefined;
  TableStatistics: { tableKey: string };
  StatisticsGameType: { gameType: string; period: 'month' | 'all' };
  StatisticsPositions: { period: 'month' | 'all' };
  Settlement: { tableId: string; roundId?: string } | undefined;
};

export type AppTabParamList = {
  Dashboard: undefined;
  Statistics: undefined;
  GameLobby: undefined;
  Profile: undefined;
};

export type MainTabParamList = {
  Games: undefined;
  CreateGame: { gameId?: string } | undefined;
  Statistics: undefined;
  History: undefined;
  Players: undefined;
};

export type RootStackParamList = {
  AuthStack: NavigatorScreenParams<AuthStackParamList> | undefined;
  AppStack: NavigatorScreenParams<AppStackParamList> | undefined;
  MainTabs: undefined;
  MatchDayDetails: { matchDayId: string };
};

export type RootStackScreenProps<T extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, T>;

export type AuthStackScreenProps<T extends keyof AuthStackParamList> =
  NativeStackScreenProps<AuthStackParamList, T>;

export type AppStackScreenProps<T extends keyof AppStackParamList> =
  NativeStackScreenProps<AppStackParamList, T>;
