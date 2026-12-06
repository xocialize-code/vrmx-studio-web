// The Avatar Editor as a module of VRMX Studio for the web (src/modules.ts): its root component. Its frame is the hair
// designer's stylesheet, so the two modules share one frame; sql.js is set up for a bundle's database here, in the
// browser, so the store stays runnable in plain Node.
import '@hair/styles/studio.css';
import './styles/avatar.css';
// @ts-ignore: plain JavaScript
import { useBrowserSqlJs } from './character/sqljs.js';
import App from './App.vue';

useBrowserSqlJs();
export default App;
