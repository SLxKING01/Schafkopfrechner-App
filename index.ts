import { registerRootComponent } from 'expo';

import App from './App';
import { hideWebScrollbars } from './src/lib/webScrollbars';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
hideWebScrollbars();
registerRootComponent(App);
