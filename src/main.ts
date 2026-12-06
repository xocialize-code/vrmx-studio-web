// VRMX Studio for the web: the shell. It holds the modules (src/modules.ts) under one top row; see Shell.vue.
import { createApp } from 'vue';
import '@/styles/tokens.css';
import '@/styles/ui.css';
import Shell from './Shell.vue';

document.documentElement.classList.add('dark');
createApp(Shell).mount('#app');
