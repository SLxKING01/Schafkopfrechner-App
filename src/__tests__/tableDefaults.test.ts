import { createDefaultTableSettings } from '../constants/tableSettings';
import {
  appTableDefaults,
  initialTableSettings,
  resolveTableDefaults,
  useTableDefaultsStore,
} from '../store/tableDefaultsStore';
import { createWattenSettings } from '../utils/watten';

describe('table defaults (#87)', () => {
  beforeEach(() => {
    useTableDefaultsStore.getState().reset('schafkopf');
    useTableDefaultsStore.getState().reset('watten');
  });

  it('uses the app defaults when nothing is saved', () => {
    expect(resolveTableDefaults(null)).toEqual(appTableDefaults());
    expect(resolveTableDefaults('kaputt')).toEqual(appTableDefaults());
  });

  it('keeps saved values and fills rules a later version added', () => {
    const saved = createDefaultTableSettings();
    saved.games.solo = { ...saved.games.solo, value: 1.5 };
    // An older save without some games, bonus rules and per-game rules.
    const { wenz: _wenz, ...games } = saved.games;
    const { rufspiel: _rufspiel, ...gameRules } = saved.gameRules!;
    const resolved = resolveTableDefaults({
      schafkopf: { ...saved, games, gameRules, bonusRules: {} },
    });
    const app = appTableDefaults();
    expect(resolved.schafkopf.games.solo.value).toBe(1.5);
    expect(resolved.schafkopf.games.wenz).toEqual(app.schafkopf.games.wenz);
    expect(resolved.schafkopf.bonusRules).toEqual(app.schafkopf.bonusRules);
    expect(resolved.schafkopf.gameRules?.rufspiel).toEqual(
      app.schafkopf.gameRules?.rufspiel,
    );
    expect(resolved.watten).toEqual(app.watten);
  });

  it('drops broken Watten defaults', () => {
    const watten = createWattenSettings({ targetPoints: 15 });
    expect(resolveTableDefaults({ watten }).watten).toEqual(watten);
    expect(
      resolveTableDefaults({ watten: { ...watten, tensionAt: 99 } }).watten,
    ).toEqual(createWattenSettings());
  });

  it('starts a new table with the defaults, a copy with its original', () => {
    const defaults = appTableDefaults();
    defaults.schafkopf.games.solo = {
      ...defaults.schafkopf.games.solo,
      value: 2,
    };
    defaults.watten = createWattenSettings({ targetPoints: 15 });
    expect(initialTableSettings(null, defaults)).toEqual(defaults);

    const original = createDefaultTableSettings();
    const copied = initialTableSettings(original, defaults);
    expect(copied.schafkopf).toEqual(original);
    expect(copied.schafkopf.games.solo.value).not.toBe(2);

    const wattenOriginal = {
      ...original,
      watten: createWattenSettings({ targetPoints: 11 }),
    };
    expect(initialTableSettings(wattenOriginal, defaults).watten).toEqual(
      wattenOriginal.watten,
    );
  });

  it('keeps the two games apart when saving and resetting', () => {
    const store = useTableDefaultsStore.getState;
    const watten = createWattenSettings({ targetPoints: 15 });
    const schafkopf = createDefaultTableSettings();
    schafkopf.games.solo = { ...schafkopf.games.solo, value: 2 };
    store().save('watten', watten);
    store().save('schafkopf', schafkopf);
    let resolved = resolveTableDefaults(store().saved);
    expect(resolved.watten.targetPoints).toBe(15);
    expect(resolved.schafkopf.games.solo.value).toBe(2);

    store().reset('schafkopf');
    resolved = resolveTableDefaults(store().saved);
    expect(resolved.schafkopf).toEqual(appTableDefaults().schafkopf);
    expect(resolved.watten.targetPoints).toBe(15);

    store().reset('watten');
    expect(store().saved).toBeNull();
  });
});
