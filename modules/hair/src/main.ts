import { createApp } from 'vue';
import '@/styles/tokens.css';
import '@/styles/ui.css';
import './styles/studio.css';
import App from './App.vue';

document.documentElement.classList.add('dark');
createApp(App).mount('#app');
